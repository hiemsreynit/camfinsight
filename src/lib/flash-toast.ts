import type { ToastTone } from "@/components/shared/toaster";

/**
 * A toast that must outlive a full page load (`freshPage`): the sender stores it here just before leaving, the
 * signed-in app shows it once on arrival. It lives in this tab's session storage and is removed as it is read, so a
 * reload never shows it twice.
 */
const KEY = "camfinsight:flash-toast";

export type FlashToast = { title: string; text?: string; tone?: ToastTone };

export function setFlashToast(toast: FlashToast) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(toast));
  } catch {
    // Storage blocked: the page just opens without the toast
  }
}

export function takeFlashToast(): FlashToast | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (raw === null) return null;
    sessionStorage.removeItem(KEY);
    const toast = JSON.parse(raw) as FlashToast;
    return typeof toast?.title === "string" ? toast : null;
  } catch {
    return null;
  }
}
