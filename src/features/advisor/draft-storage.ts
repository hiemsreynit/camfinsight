/** The Advisor's unsent questions, kept in this tab so a reload (e.g. onto a new deploy) doesn't lose them */
export const ADVISOR_DRAFTS_KEY = "camfinsight:advisor-drafts";

export function readSavedDrafts(): Record<string, string> | null {
  try {
    const raw = sessionStorage.getItem(ADVISOR_DRAFTS_KEY);
    sessionStorage.removeItem(ADVISOR_DRAFTS_KEY);
    const saved: unknown = raw ? JSON.parse(raw) : null;
    if (!saved || typeof saved !== "object") return null;
    return Object.fromEntries(Object.entries(saved as Record<string, unknown>).filter((entry): entry is [string, string] => typeof entry[1] === "string"));
  } catch {
    return null;
  }
}

export function saveDrafts(drafts: Record<string, string>) {
  try {
    const kept = Object.fromEntries(Object.entries(drafts).filter(([, text]) => text.trim() !== ""));
    if (Object.keys(kept).length > 0) sessionStorage.setItem(ADVISOR_DRAFTS_KEY, JSON.stringify(kept));
    else sessionStorage.removeItem(ADVISOR_DRAFTS_KEY);
  } catch {
    // Storage blocked: the draft lives until the page reloads, as before
  }
}
