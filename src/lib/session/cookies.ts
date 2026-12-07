export const ACCESS_COOKIE = "lv_access";
export const REFRESH_COOKIE = "lv_refresh";

export const HOME_PATH = "/dashboard";
export const SIGN_IN_PATH = "/sign-in";

export type Tokens = {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  refresh_expires_in: number;
};

/**
 * The access cookie ends this long before the token (but lasts at least half of it), so the proxy renews the token
 * while a request still has time to finish. A voice note or an Advisor question waits up to two minutes inside one
 * request with the token it started with: seen live, "The access token has expired" after a 68-second transcription.
 */
const ACCESS_MARGIN_SECONDS = 150;

const accessCookieSeconds = (expiresIn: number) =>
  Math.max(expiresIn - ACCESS_MARGIN_SECONDS, Math.floor(expiresIn / 2), 1);

/**
 * Whether the session cookies are `Secure` (sent over HTTPS only): always in production, unless
 * SESSION_COOKIE_SECURE="false". That switch is only for a deployment without HTTPS yet (the staging IP):
 * browsers drop Secure cookies over plain HTTP, so every sign-in would return to the sign-in page.
 * Remove it as soon as the site has HTTPS. Read at runtime, so one image serves both.
 */
export const secureCookies = (): boolean =>
  process.env.NODE_ENV === "production" && process.env.SESSION_COOKIE_SECURE !== "false";

const base = () =>
  ({
    httpOnly: true,
    sameSite: "lax",
    secure: secureCookies(),
    path: "/",
  }) as const;

export function sessionCookies(tokens: Tokens) {
  return [
    { ...base(), name: ACCESS_COOKIE, value: tokens.access_token, maxAge: accessCookieSeconds(tokens.expires_in) },
    { ...base(), name: REFRESH_COOKIE, value: tokens.refresh_token, maxAge: tokens.refresh_expires_in },
  ];
}

const ENDED_REASONS = ["SESSION_EXPIRED", "SESSION_REVOKED", "ACCOUNT_DEACTIVATED"] as const;
export type EndedReason = (typeof ENDED_REASONS)[number];

export const isEndedReason = (value: string | null | undefined): value is EndedReason =>
  (ENDED_REASONS as readonly (string | null | undefined)[]).includes(value);

export const signInAfter = (reason: EndedReason) => `${SIGN_IN_PATH}?reason=${reason}`;
