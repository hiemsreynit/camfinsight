import { meetsPolicy, passwordChecks, PASSWORD_MAX, PASSWORD_MIN, type PasswordIdentity } from "@/lib/password-policy";
import { fieldErrors, fill, type MessageCode } from "./content";

export const LIMITS = {
  userName: 50, // users.user_name
  email: 50, // users.email, businesses.email
  businessName: 50,
  phoneNumber: 20,
  country: 50,
  branchName: 50,
  passwordMin: PASSWORD_MIN,
  passwordMax: PASSWORD_MAX,
  codeLength: 6,
} as const;

const EMAIL_FORMAT = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function textError(value: string, max: number, required = true): string | undefined {
  if (required && value.trim() === "") return fieldErrors.required;
  if (value.length > max) return fill(fieldErrors.maxLength, { max });
  return undefined;
}

export function emailError(value: string): string | undefined {
  const text = textError(value, LIMITS.email);
  if (text) return text;
  return EMAIL_FORMAT.test(value.trim()) ? undefined : fieldErrors.email;
}

/** The sign-in password only has to be there (the policy applies to chosen passwords) */
export function requiredPasswordError(value: string): string | undefined {
  return value === "" ? fieldErrors.required : undefined;
}

// The password policy itself is src/lib/password-policy.ts

export function passwordError(password: string, identity: PasswordIdentity = {}): string | undefined {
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

export const RESEND_SECONDS = 60;
export const COOLDOWN_SECONDS = 42;

export type ActivationOutcome =
  | { kind: "verified"; email: string }
  | { kind: "refused"; code: MessageCode; body: "not-valid" | "own" | "already-active" | "none"; backTo: "back" | "go" };
