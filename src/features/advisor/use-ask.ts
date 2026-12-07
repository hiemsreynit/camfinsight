"use client";

import { useRouter } from "next/navigation";
import { useBusinessRows } from "@/components/layout/business-rows-provider";
import { NEW_DRAFT, useAdvisorRows } from "./advisor-rows-provider";
import { canSendPrompt } from "./rules";
import { useSessions } from "./use-sessions";

export function useAsk(session_id: string | null) {
  const { viewer } = useSessions();
  const { rows } = useBusinessRows();
  const advisor = useAdvisorRows();
  const router = useRouter();
  const key = session_id ?? NEW_DRAFT;
  const busy = advisor.working !== null;
  const draft = advisor.drafts[key] ?? "";

  function ask(text: string): boolean {
    if (viewer.user === null || busy || !canSendPrompt(text)) return false;
    advisor.clearRateLimited();
    const id = advisor.ask({
      session_id,
      prompt: text,
      viewer: {
        user_id: viewer.user.user_id,
        role_name: viewer.user.role_name,
        branch_id: viewer.user.branch_id,
        language: viewer.user.language === "Khmer" ? "km" : "en",
      },
      rows: { business: rows.business, branches: rows.branches },
      onSessionResolved: (realId) => {
        if (session_id === null) {
          // Only the address bar changes, without telling the router: a router navigation (even
          // history.replaceState, which Next syncs) remounts the conversation, which flashes the whole
          // chat and rebuilds a chart from its skeleton just as the answer arrives
          History.prototype.replaceState.call(window.history, window.history.state, "", `/advisor/${realId}`);
        }
      },
    });
    if (id !== null && session_id === null) router.push(`/advisor/${id}`);
    return id !== null;
  }

  function retry(message_id: string): boolean {
    if (viewer.user === null || busy) return false;
    return advisor.retry({
      message_id,
      viewer: {
        user_id: viewer.user.user_id,
        role_name: viewer.user.role_name,
        branch_id: viewer.user.branch_id,
        language: viewer.user.language === "Khmer" ? "km" : "en",
      },
      rows: { business: rows.business, branches: rows.branches },
    });
  }

  function edit(message_id: string, prompt: string): boolean {
    if (viewer.user === null || busy || !canSendPrompt(prompt)) return false;
    return advisor.edit({
      message_id,
      prompt,
      viewer: {
        user_id: viewer.user.user_id,
        role_name: viewer.user.role_name,
        branch_id: viewer.user.branch_id,
        language: viewer.user.language === "Khmer" ? "km" : "en",
      },
      rows: { business: rows.business, branches: rows.branches },
    });
  }

  return {
    ask,
    retry,
    edit,
    busy,
    limited: advisor.rateLimited,
    draft,
    setDraft: (text: string) => advisor.setDraft(key, text),
  };
}

export type Asker = ReturnType<typeof useAsk>;
