import { meetsPolicy, passwordChecks, type PasswordIdentity } from "@/lib/password-policy";
import { fieldErrors } from "./content";

export const LIMITS = {
  userName: 50, // users.user_name
  email: 50, // users.email, businesses.email
  businessName: 50, // businesses.business_name
  phoneNumber: 20, // businesses.phone_number
  country: 50, // businesses.country
  rateMin: 1,
  rateMax: 100_000,
  pictureBytes: 2 * 1024 * 1024,
} as const;

const EMAIL_FORMAT = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function userNameError(value: string): string | undefined {
  return value.trim() === "" ? fieldErrors.userName : undefined;
}

export function emailError(value: string): string | undefined {
  return EMAIL_FORMAT.test(value.trim()) ? undefined : fieldErrors.email;
}

export function businessNameError(value: string): string | undefined {
  return value.trim() === "" ? fieldErrors.businessName : undefined;
}

export function requiredPasswordError(value: string): string | undefined {
  return value === "" ? fieldErrors.required : undefined;
}

export function newPasswordError(password: string, identity: PasswordIdentity): string | undefined {
  if (password === "") return fieldErrors.required;
  const checks = passwordChecks(password, identity);
  if (!meetsPolicy(checks)) return fieldErrors.passwordPolicy;
  if (!checks.identity) return fieldErrors.containsIdentity;
  return undefined;
}

export function confirmError(password: string, confirm: string): string | undefined {
  if (confirm === "") return fieldErrors.required;
  return confirm === password ? undefined : fieldErrors.mismatch;
}

export function codeError(code: string): string | undefined {
  return /^\d{6}$/.test(code) ? undefined : fieldErrors.code;
}

export function exchangeRateValid(value: string): boolean {
  if (!/^\d+$/.test(value.trim())) return false;
  const rate = Number(value.trim());
  return rate >= LIMITS.rateMin && rate <= LIMITS.rateMax;
}

export type PictureCheck = "INVALID_PROFILE_PICTURE_FILE" | "PROFILE_PICTURE_TOO_LARGE" | "ok";

export async function checkPicture(file: File): Promise<PictureCheck> {
  if (file.size === 0) return "INVALID_PROFILE_PICTURE_FILE";
  const head = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  const starts = (bytes: number[]) => bytes.every((byte, i) => head[i] === byte);
  const png = starts([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const jpeg = starts([0xff, 0xd8, 0xff]);
  if (!png && !jpeg) return "INVALID_PROFILE_PICTURE_FILE";
  return file.size > LIMITS.pictureBytes ? "PROFILE_PICTURE_TOO_LARGE" : "ok";
}
