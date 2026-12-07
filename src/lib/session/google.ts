import { createHash, randomBytes } from "node:crypto";
import { secureCookies } from "./cookies";

export const GOOGLE_COOKIE = "lv_google";
export const GOOGLE_CALLBACK_PATH = "/auth/google/callback";
export const SECURITY_PATH = "/settings/security";

export type GoogleIntent = "sign-in" | "link";

export type GooglePending = { state: string; verifier: string; intent: GoogleIntent; redirect_uri: string };

const TEN_MINUTES = 600;

const base64url = (bytes: Buffer) => bytes.toString("base64url");

export function newGoogleHandshake() {
  const state = base64url(randomBytes(24));
  const verifier = base64url(randomBytes(32));
  const challenge = base64url(createHash("sha256").update(verifier).digest());
  return { state, verifier, challenge };
}

export function googleCookie(pending: GooglePending) {
  return {
    name: GOOGLE_COOKIE,
    value: JSON.stringify(pending),
    httpOnly: true,
    sameSite: "lax",
    secure: secureCookies(),
    path: "/",
    maxAge: TEN_MINUTES,
  } as const;
}

export function readGooglePending(raw: string | undefined): GooglePending | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<GooglePending>;
    if (typeof value.state !== "string" || typeof value.verifier !== "string" || typeof value.redirect_uri !== "string") return null;
    if (value.intent !== "sign-in" && value.intent !== "link") return null;
    return value as GooglePending;
  } catch {
    return null;
  }
}
