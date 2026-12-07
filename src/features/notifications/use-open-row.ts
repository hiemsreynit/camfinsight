"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { setSelectedBranch } from "@/lib/branch-selection";
import type { Notification } from "@/lib/types/notifications";
import { toasts } from "./content";
import { useNotificationRows } from "./notification-rows-provider";
import { routeFor } from "./rules";

export function useOpenRow(row: Notification, { fails, onOpen }: { fails: boolean; onOpen?: () => void }) {
  const router = useRouter();
  const { run, isWaiting } = useNotificationRows();
  const [expanded, setExpanded] = useState(false);
  const href = routeFor(row);
  const waiting = isWaiting(row.notification_id);

  const selectBranch = () => {
    if (row.alert_type === "MONTHLY_REPORT") setSelectedBranch(row.branch_id ?? null);
  };

  const markRead = (handlers: { onAnswered?: () => void; onFailed?: () => void }) =>
    run({ ids: [row.notification_id], is_read: true, fails, failure_text: toasts.rowFailed, ...handlers });

  function onLinkClick(event: React.MouseEvent<HTMLAnchorElement>) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (waiting) {
      event.preventDefault();
      return;
    }
    onOpen?.();
    selectBranch();
    // A row that is read opens at once
    if (row.is_read || href === null) return;
    event.preventDefault();
    markRead({ onAnswered: () => router.push(href) });
  }

  function onButtonClick() {
    if (waiting) return;
    if (expanded) {
      setExpanded(false);
      return;
    }
    setExpanded(true);
    if (!row.is_read) markRead({ onFailed: () => setExpanded(false) });
  }

  return { href, expanded, waiting, onLinkClick, onButtonClick };
}
