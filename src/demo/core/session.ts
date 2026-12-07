import "server-only";

/**
 * Demo tokens: opaque to the app, readable here. `<kind>.<sandbox id>.<user id>.<expires at ms>`.
 * No secret is needed: a token only opens a sandbox of sample data.
 */

export const ACCESS_SECONDS = 60 * 60;
export const REFRESH_SECONDS = 7 * 24 * 60 * 60;

export type DemoToken = { kind: "a" | "r"; sid: string; userId: string; expiresAt: number };

export function issueTokens(sid: string, userId: string) {
  const at = Date.now();
  return {
    access_token: `demo-a.${sid}.${userId}.${at + ACCESS_SECONDS * 1000}`,
    refresh_token: `demo-r.${sid}.${userId}.${at + REFRESH_SECONDS * 1000}`,
    expires_in: ACCESS_SECONDS,
    refresh_expires_in: REFRESH_SECONDS,
  };
}

export function readToken(token: string | null | undefined): DemoToken | null {
  if (!token) return null;
  const match = /^demo-(a|r)\.([\w-]+)\.([\w-]+)\.(\d+)$/.exec(token.trim());
  if (!match) return null;
  return { kind: match[1] as "a" | "r", sid: match[2], userId: match[3], expiresAt: Number(match[4]) };
}

export const bearer = (headers: Headers) => readToken(headers.get("authorization")?.replace(/^Bearer\s+/i, ""));
