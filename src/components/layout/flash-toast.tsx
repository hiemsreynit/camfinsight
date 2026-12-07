"use client";

import { useEffect } from "react";
import { notify } from "@/components/shared/toaster";
import { takeFlashToast } from "@/lib/flash-toast";

/**
 * Shows the toast a previous page left for this one (see `lib/flash-toast.ts`), once. It waits a tick: an effect of
 * this component runs before the toast provider above it has started listening, and a toast added before that is lost.
 */
export function FlashToast() {
  useEffect(() => {
    const timer = setTimeout(() => {
      const toast = takeFlashToast();
      if (toast) notify(toast);
    }, 0);
    return () => clearTimeout(timer);
  }, []);
  return null;
}
