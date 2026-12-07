"use server";

import { revalidatePath } from "next/cache";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import {
  acceptInvitation,
  changePassword,
  confirmEmailChange,
  createTelegramLinkCode,
  forgotPassword,
  getProfile,
  getTelegramStatus,
  googleAuthorizationUrl,
  googleUnlink,
  removeProfilePicture,
  requestEmailChange,
  resendVerification,
  resetPassword,
  signIn,
  signOut,
  signUp,
  unlinkTelegram,
  updateProfile,
  uploadProfilePicture,
  verifyEmail,
  verifyResetCode,
  type Profile,
} from "@/lib/api/auth";
import {
  acceptOwnershipTransfer,
  cancelOwnershipTransfer,
  declineOwnershipTransfer,
  deleteBusiness,
  getMyBusiness,
  getOwnershipTransferOffer,
  getPendingOwnershipTransfer,
  listManagers,
  restoreBusiness,
  setupBusiness,
  startOwnershipTransfer,
  updateMyBusiness,
  type BusinessSettings,
  type BusinessSettingsRequest,
  type BusinessSetupRequest,
} from "@/lib/api/business";
import { api } from "@/lib/api/client";
import { ApiError, INTERNAL_ERROR } from "@/lib/api/gateway";
import type { Language } from "@/lib/types/authentication";
import { ACCESS_COOKIE, REFRESH_COOKIE, sessionCookies, SIGN_IN_PATH } from "./cookies";
import { GOOGLE_CALLBACK_PATH, googleCookie, newGoogleHandshake, type GoogleIntent } from "./google";

export type SignInResult = { ok: true } | { ok: false; code: string };

export type ActionResult<T = null> =
  | { ok: true; data: T }
  | { ok: false; code: string; fields?: Record<string, string>; data?: unknown };

const isTextRecord = (value: unknown): value is Record<string, string> =>
  typeof value === "object" && value !== null && Object.values(value).every((entry) => typeof entry === "string");

async function attempt<T>(call: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await call() };
  } catch (error) {
    if (error instanceof ApiError && error.status > 0 && error.status < 500) {
      const fields = error.code === "VALIDATION_FAILED" && isTextRecord(error.data) ? error.data : undefined;
      return { ok: false, code: error.code, fields, data: error.data };
    }
    return { ok: false, code: INTERNAL_ERROR };
  }
}

export async function signInAction(email: string, password: string): Promise<SignInResult> {
  try {
    const tokens = await signIn(email.trim(), password);
    const store = await cookies();
    for (const cookie of sessionCookies(tokens)) store.set(cookie);
    return { ok: true };
  } catch (error) {
    if (error instanceof ApiError && error.code === "NETWORK_ERROR") return { ok: false, code: "NETWORK_ERROR" };
    if (error instanceof ApiError && error.status > 0 && error.status < 500) return { ok: false, code: error.code };
    return { ok: false, code: INTERNAL_ERROR };
  }
}

/** Ends the session; the caller leaves with `freshPage(SIGN_IN_PATH)`, a full page load, so no
 * data of this user stays in the tab for the next one */
export async function endSessionAction(): Promise<void> {
  const store = await cookies();
  const refresh = store.get(REFRESH_COOKIE)?.value;
  store.delete(ACCESS_COOKIE);
  store.delete(REFRESH_COOKIE);
  if (refresh) await signOut(refresh).catch(() => null);
}

/** For a plain form without JavaScript: ends the session and redirects */
export async function signOutAction(): Promise<void> {
  await endSessionAction();
  redirect(SIGN_IN_PATH);
}

export async function signUpAction(user_name: string, email: string, password: string) {
  return attempt(() => signUp(user_name.trim(), email.trim(), password));
}

export async function verifyEmailAction(email: string, otp: string) {
  return attempt(() => verifyEmail(email.trim(), otp));
}

export async function resendVerificationAction(email: string) {
  return attempt(() => resendVerification(email.trim()));
}

export async function forgotPasswordAction(email: string) {
  return attempt(() => forgotPassword(email.trim()));
}

export async function verifyResetCodeAction(email: string, code: string) {
  return attempt(() => verifyResetCode(email.trim(), code));
}

export async function resetPasswordAction(email: string, code: string, new_password: string) {
  return attempt(() => resetPassword(email.trim(), code, new_password));
}

export async function acceptInvitationAction(token: string) {
  return attempt(() => acceptInvitation(token));
}

export async function changePasswordAction(current_password: string, new_password: string): Promise<ActionResult> {
  const result = await attempt(() => changePassword(current_password, new_password));
  if (!result.ok) return result;
  const store = await cookies();
  for (const cookie of sessionCookies(result.data)) store.set(cookie);
  return { ok: true, data: null };
}

export async function businessSetupAction(formData: FormData) {
  return attempt(async () => {
    const dataString = formData.get("data");
    if (typeof dataString !== "string") throw new ApiError(400, "VALIDATION_FAILED", "Missing data");
    const data = JSON.parse(dataString) as BusinessSetupRequest;
    const file = formData.get("logo") as File | null;
    return await setupBusiness(data, file);
  });
}

export async function restoreBusinessAction() {
  return attempt(() => restoreBusiness());
}

export async function getProfileAction() {
  return attempt(() => getProfile());
}

export async function updateProfileAction(formData: FormData): Promise<ActionResult<Profile>> {
  return attempt(async () => {
    const userName = String(formData.get("user_name") ?? "").trim();
    const language = (formData.get("language") as Language | null) ?? "English";
    const file = formData.get("profile_picture") as File | null;
    let profile = await updateProfile(userName, language);
    if (file && file.size > 0) {
      profile = await uploadProfilePicture(file);
    }
    revalidatePath("/", "layout");
    return profile;
  });
}

export async function removeProfilePictureAction(): Promise<ActionResult<Profile>> {
  return attempt(async () => {
    const profile = await removeProfilePicture();
    revalidatePath("/", "layout");
    return profile;
  });
}

export async function requestEmailChangeAction(new_email: string, password: string) {
  return attempt(() => requestEmailChange(new_email.trim(), password));
}

export async function confirmEmailChangeAction(otp: string): Promise<ActionResult> {
  const store = await cookies();
  const refresh = store.get(REFRESH_COOKIE)?.value ?? "";
  const result = await attempt(() => confirmEmailChange(otp.trim(), refresh));
  if (!result.ok) return result;
  for (const cookie of sessionCookies(result.data)) store.set(cookie);
  revalidatePath("/", "layout");
  return { ok: true, data: null };
}

export async function getBusinessAction(): Promise<ActionResult<BusinessSettings>> {
  return attempt(() => getMyBusiness());
}

/** `businesses.exchange_rate` defaults to 4100 (identity V1 migration) */
const DEFAULT_EXCHANGE_RATE = 4100;

/**
 * The business's KHR rate for a branch manager. The business settings are owner-only (GET /businesses/me answers 403
 * to a manager), but every posted transaction records the business's rate when it was posted, and a manager may list
 * their branch's transactions. A branch with no transaction yet gets the database default.
 */
export async function getBusinessRateAction(): Promise<ActionResult<number>> {
  return attempt(async () => {
    const page = await api<{ items?: { exchange_rate?: number | string }[]; content?: { exchange_rate?: number | string }[] }>(
      "/bank-statements/transactions?status=POSTED&page=0&size=1",
    );
    const rate = Number((page.items ?? page.content ?? [])[0]?.exchange_rate);
    return Number.isFinite(rate) && rate > 0 ? Math.round(rate) : DEFAULT_EXCHANGE_RATE;
  });
}

export async function updateBusinessAction(formData: FormData): Promise<ActionResult<BusinessSettings>> {
  return attempt(async () => {
    const dataString = formData.get("data");
    if (typeof dataString !== "string") throw new ApiError(400, "VALIDATION_FAILED", "Missing data");
    const data = JSON.parse(dataString) as BusinessSettingsRequest;
    const file = formData.get("logo") as File | null;
    const updated = await updateMyBusiness(data, file && file.size > 0 ? file : null);
    revalidatePath("/", "layout");
    return updated;
  });
}

export async function deleteBusinessAction(business_name: string, password: string, remove_members: boolean) {
  const result = await attempt(() => deleteBusiness(business_name.trim(), password, remove_members));
  if (!result.ok) return result;
  const store = await cookies();
  const refresh = store.get(REFRESH_COOKIE)?.value;
  store.delete(ACCESS_COOKIE);
  store.delete(REFRESH_COOKIE);
  if (refresh) await signOut(refresh).catch(() => null);
  return result;
}

export async function getTelegramStatusAction() {
  return attempt(() => getTelegramStatus());
}

export async function createTelegramLinkCodeAction() {
  return attempt(() => createTelegramLinkCode());
}

export async function unlinkTelegramAction() {
  return attempt(() => unlinkTelegram());
}

export async function getDeleteSecurityContextAction() {
  return attempt(async () => {
    const [business, pendingTransfer, managers] = await Promise.all([
      getMyBusiness(),
      getPendingOwnershipTransfer(),
      listManagers(),
    ]);
    return { business, pendingTransfer, managers };
  });
}

export async function startOwnershipTransferAction(to_user_id: string, password: string) {
  return attempt(() => startOwnershipTransfer(to_user_id, password));
}

export async function cancelOwnershipTransferAction() {
  return attempt(() => cancelOwnershipTransfer());
}

export async function getOwnershipTransferOfferAction(token: string) {
  return attempt(() => getOwnershipTransferOffer(token));
}

export async function acceptOwnershipTransferAction(token: string, password: string) {
  return attempt(async () => {
    const profile = await acceptOwnershipTransfer(token, password);
    revalidatePath("/", "layout");
    return profile;
  });
}

export async function declineOwnershipTransferAction(token: string) {
  return attempt(() => declineOwnershipTransfer(token));
}

async function appOrigin(): Promise<string> {
  const incoming = await headers();
  const host = incoming.get("host") ?? "";
  const proto = incoming.get("x-forwarded-proto") ?? (process.env.NODE_ENV === "production" ? "https" : "http");
  return `${proto}://${host}`;
}

export async function startGoogleAction(intent: GoogleIntent): Promise<ActionResult<{ url: string }>> {
  const redirect_uri = `${await appOrigin()}${GOOGLE_CALLBACK_PATH}`;
  const { state, verifier, challenge } = newGoogleHandshake();
  const result = await attempt(() => googleAuthorizationUrl(redirect_uri, state, challenge));
  if (!result.ok) return result;
  (await cookies()).set(googleCookie({ state, verifier, intent, redirect_uri }));
  return { ok: true, data: { url: result.data.authorization_url } };
}

export async function unlinkGoogleAction() {
  return attempt(() => googleUnlink());
}
