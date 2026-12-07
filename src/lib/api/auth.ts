import "server-only";

import type { Tokens } from "@/lib/session/cookies";
import type { Language, RoleName } from "@/lib/types/authentication";
import { api } from "./client";
import { callGateway, normalizeStorageUrl } from "./gateway";

function normalizeMe(me: Me): Me {
  return { ...me, profile_picture: normalizeStorageUrl(me.profile_picture) };
}

function normalizeProfile(profile: Profile): Profile {
  return { ...profile, profile_picture: normalizeStorageUrl(profile.profile_picture) };
}

export type Me = {
  user_id: string;
  user_name: string;
  email: string;
  profile_picture: string | null;
  role_name: RoleName;
  business_id: string | null;
  branch_id: string | null;
  is_email_verified: boolean;
  requires_password_change: boolean;
  language: Language;
  business: { business_id: string; business_name: string; deleted_at: string | null } | null;
};

export type Profile = {
  user_id: string;
  user_name: string;
  email: string;
  profile_picture: string | null;
  language: Language;
  role_name: RoleName;
  branch: { branch_id: string; branch_name: string } | null;
};

export type TelegramLinkCode = {
  code: string;
  expires_at: string;
  bot_url: string;
};

export type GoogleCode = { code: string; redirect_uri: string; code_verifier: string };

export const signIn = (email: string, password: string) =>
  callGateway<Tokens>("/auth/sign-in", { method: "POST", body: { email, password } });

export const signOut = (refresh_token: string) =>
  callGateway<null>("/auth/sign-out", { method: "POST", body: { refresh_token } });

export const signUp = (user_name: string, email: string, password: string) =>
  callGateway<{ email: string; email_sent: boolean }>("/auth/sign-up", { method: "POST", body: { user_name, email, password } });

export const verifyEmail = (email: string, otp: string) =>
  callGateway<null>("/auth/verify-email", { method: "POST", body: { email, otp } });

export const resendVerification = (email: string) =>
  callGateway<{ email_sent: boolean }>("/auth/verify-email/resend", { method: "POST", body: { email } });

export const forgotPassword = (email: string) =>
  callGateway<null>("/auth/forgot-password", { method: "POST", body: { email } });

/** Checks the code before the new password is asked for; it is not used up, the reset checks it again */
export const verifyResetCode = (email: string, code: string) =>
  callGateway<null>("/auth/reset-password/verify", { method: "POST", body: { email, code } });

export const resetPassword = (email: string, code: string, new_password: string) =>
  callGateway<null>("/auth/reset-password", { method: "POST", body: { email, code, new_password } });

export const acceptInvitation = (verification_token: string) =>
  callGateway<{ email: string }>(`/auth/invitations/${encodeURIComponent(verification_token)}/accept`, { method: "POST" });

export function googleAuthorizationUrl(redirect_uri: string, state: string, code_challenge: string) {
  const query = new URLSearchParams({ redirect_uri, state, code_challenge });
  return callGateway<{ authorization_url: string }>(`/auth/google/authorization-url?${query}`);
}

export const googleSignIn = (body: GoogleCode) => callGateway<Tokens>("/auth/google/sign-in", { method: "POST", body });

export const getMe = async () => normalizeMe(await api<Me>("/auth/me"));

export const getProfile = async () => normalizeProfile(await api<Profile>("/users/me"));

export const updateProfile = async (user_name: string, language: Language) =>
  normalizeProfile(await api<Profile>("/users/me", { method: "PUT", body: { user_name, language } }));

export async function uploadProfilePicture(file: File | Blob) {
  const form = new FormData();
  form.append("profile_picture", file);
  return normalizeProfile(await api<Profile>("/users/me/profile-picture", { method: "PUT", body: form }));
}

export const removeProfilePicture = async () =>
  normalizeProfile(await api<Profile>("/users/me/profile-picture", { method: "DELETE" }));

export const requestEmailChange = (new_email: string, password: string) =>
  api<{ new_email: string; email_sent: boolean }>("/users/me/email-change", { method: "POST", body: { new_email, password } });

export const confirmEmailChange = (otp: string, refresh_token: string) =>
  api<Tokens>("/users/me/email-change/confirm", { method: "POST", body: { otp, refresh_token } });

export const changePassword = (current_password: string, new_password: string) =>
  api<Tokens>("/auth/change-password", { method: "POST", body: { current_password, new_password } });

export const googleLink = (body: GoogleCode, token: string | undefined) =>
  callGateway<null>("/auth/google/link", { method: "POST", body, token });

export const googleUnlink = () => api<null>("/auth/google/link", { method: "DELETE" });

export const createTelegramLinkCode = () =>
  api<TelegramLinkCode>("/users/me/telegram/link-code", { method: "POST" });

export const getTelegramStatus = () => api<{ linked: boolean }>("/users/me/telegram");

export const unlinkTelegram = () => api<null>("/users/me/telegram", { method: "DELETE" });
