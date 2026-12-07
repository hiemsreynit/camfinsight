"use client";

import { useMemo } from "react";
import { useViewer } from "@/components/layout/use-viewer";
import { useAdvisorRows } from "./advisor-rows-provider";
import { visibleSessions } from "./queries";

export function useSessions() {
  const viewer = useViewer(null);
  const { rows } = useAdvisorRows();
  const user_id = viewer.user?.user_id ?? null;
  const sessions = useMemo(
    () => visibleSessions(rows.chat_sessions, user_id),
    [rows.chat_sessions, user_id],
  );
  return { viewer, sessions };
}
