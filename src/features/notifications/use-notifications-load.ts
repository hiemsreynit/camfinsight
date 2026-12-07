"use client";

import { useNotificationRows } from "./notification-rows-provider";

export function useNotificationsLoad() {
  const { load: state, reload, markRetried, failLoad } = useNotificationRows();
  return {
    state,
    fails: state === "error",
    fail: failLoad,
    retry: () => {
      markRetried();
      void reload();
    },
  };
}
