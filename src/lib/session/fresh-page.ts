import { BRANCH_KEY } from "@/lib/branch-selection";
import { VOICE_DRAFT_KEY } from "@/features/sales-management/voice-handoff";
import { ADVISOR_DRAFTS_KEY } from "@/features/advisor/draft-storage";

/**
 * What one signed-in user leaves in this tab's storage that the next must not see: the
 * branch picked in the top bar, a voice invoice draft and unsent Advisor questions. (Device choices, theme and the
 * sidebar, stay; cached pictures are keyed by their owner.)
 */
const USER_KEYS = [BRANCH_KEY, VOICE_DRAFT_KEY, ADVISOR_DRAFTS_KEY];

export function forgetUserState() {
  for (const key of USER_KEYS) {
    try {
      sessionStorage.removeItem(key);
    } catch {
      // Storage blocked: nothing was kept there either
    }
  }
}

/**
 * Leaves for `path` with a full page load whenever the signed-in user changes (sign-in,
 * sign-out, a new business, a restored one). A client navigation would keep the app's data
 * in memory, and Next keeps recent pages alive but hidden (Activity, with Cache Components):
 * after signing out and in as someone else, Banking would show the previous business's
 * balances until a refresh. A full load starts every provider and page empty.
 */
export function freshPage(path: string) {
  forgetUserState();
  window.location.replace(path);
}
