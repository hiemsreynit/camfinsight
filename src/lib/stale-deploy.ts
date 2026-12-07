/**
 * After a deploy, a tab opened before it still calls the old server functions (Server Actions), which the
 * new server no longer has: "Server Action "…" was not found on the server". Nothing is wrong with what
 * the user did, so instead of showing that message the page reloads once, onto the new version.
 * https://nextjs.org/docs/messages/failed-to-find-server-action
 */

const STALE = /Server Action ".*?" was not found on the server|failed-to-find-server-action/i;
const LAST_RELOAD_KEY = "camfinsight:stale-deploy-reload";
// At most one automatic reload a minute: if the error came back right away, a reload isn't the cure
const RELOAD_GAP_MS = 60_000;
const RELOAD_DELAY_MS = 150;

/** Fired just before the reload, so a page can keep what the user hasn't sent (the Advisor's draft) */
export const BEFORE_STALE_RELOAD = "camfinsight:before-stale-reload";

export function isStaleDeployError(value: unknown): boolean {
  if (typeof value === "string") return STALE.test(value);
  if (value instanceof Error) return STALE.test(value.message) || STALE.test(String(value.cause ?? ""));
  if (value && typeof value === "object" && "message" in value) return STALE.test(String((value as { message: unknown }).message));
  return false;
}

/** Reloads onto the new version; false (and no reload) when it already did so in the last minute */
export function reloadForNewVersion(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const last = Number(sessionStorage.getItem(LAST_RELOAD_KEY) ?? 0);
    if (Date.now() - last < RELOAD_GAP_MS) return false;
    sessionStorage.setItem(LAST_RELOAD_KEY, String(Date.now()));
  } catch {
    // Storage blocked: reload anyway, the guard against a loop is lost but a reload is still the fix
  }
  window.dispatchEvent(new Event(BEFORE_STALE_RELOAD));
  // A moment first: the screen that hit the error puts the user's text back (the Advisor's question),
  // and React saves it to this tab's storage before the page goes
  window.setTimeout(() => window.location.reload(), RELOAD_DELAY_MS);
  return true;
}
