"use client";

import { useState } from "react";
import { useBusinessRows } from "@/components/layout/business-rows-provider";
import { notify } from "@/components/shared/toaster";
import { usePending } from "@/lib/use-pending";
import { useTransientDialog } from "@/lib/use-transient-dialog";
import { fill, toasts } from "./content";
import type { ManagerAction } from "./manager-actions";
import {
  activateBranchManagerAction,
  deactivateBranchManagerAction,
  deleteBranchManagerAction,
  listBranchManagersAction,
  resendManagerInvitationAction,
} from "./actions";

export type ManagerDialogKind = "deactivate" | "remove" | "cancel_invite";
export type ManagerDialogState = { kind: ManagerDialogKind; user_id: string; opener: HTMLElement | null } | null;

type ManagerSummary = Extract<Awaited<ReturnType<typeof listBranchManagersAction>>, { ok: true }>["data"][number];

export function useManagerActions() {
  const { rows, update } = useBusinessRows();
  const [state, setState] = useTransientDialog<ManagerDialogState>(null);
  const { pending, run } = usePending(0);
  const [working, setWorking] = useState<{ user_id: string; action: ManagerAction } | null>(null);
  const target = state ? rows.managers.find((row) => row.user.user_id === state.user_id) : undefined;

  function applyManagers(managers: ManagerSummary[]) {
    update((current) => ({
      ...current,
      managers: managers.map((manager) => {
        const old = current.managers.find((row) => row.user.user_id === manager.user_id);
        const branchId = manager.branch?.branch_id ?? null;
        const isExpired = manager.status === "INVITATION_EXPIRED";
        const invitedAt = manager.invited_at ?? old?.invitation.sent_at ?? null;
        return {
          user: {
            ...old?.user,
            user_id: manager.user_id,
            user_name: manager.user_name,
            email: manager.email,
            role_name: "BRANCH_MANAGER" as const,
            branch_id: branchId,
            business_id: current.business.business_id,
            is_email_verified: null,
            requires_password_change: manager.status === "AWAITING_PASSWORD_CHANGE",
            is_active: manager.status !== "DEACTIVATED",
            profile_picture: old?.user.profile_picture ?? null,
            language: old?.user.language ?? "English" as const,
          },
          invitation: {
            status: isExpired ? "EXPIRED" as const : "INVITED" as const,
            sent_at: invitedAt,
            expires_at: old?.invitation.expires_at ?? null,
            accepted_at: manager.activated_at ?? old?.invitation.accepted_at ?? null,
            branch_id: branchId,
          },
          last_sent_ms: old?.last_sent_ms ?? null,
          invited_this_session: old?.invited_this_session ?? false,
          api_status: manager.status,
        };
      }),
    }));
  }

  async function reloadManagers() {
    const result = await listBranchManagersAction();
    if (result.ok) applyManagers(result.data);
    return result;
  }

  function reportFailure(message?: string) {
    notify({ title: message || "The manager change could not be saved.", tone: "error" });
  }

  function request(kind: ManagerDialogKind, user_id: string, opener: HTMLElement | null) {
    setState({ kind, user_id, opener });
  }

  function close() {
    if (!pending) setState(null);
  }

  function confirm() {
    if (!state || !target) return;
    const { kind, user_id } = state;
    const user_name = target.user.user_name;
    run(async () => {
      const result = kind === "deactivate"
        ? await deactivateBranchManagerAction(user_id)
        : await deleteBranchManagerAction(user_id);
      if (!result.ok) {
        reportFailure(result.message);
        return;
      }
      const refreshed = await reloadManagers();
      if (!refreshed.ok) {
        reportFailure(refreshed.message);
        return;
      }
      notify({ title: kind === "deactivate"
        ? fill(toasts.managerDeactivated.title, { user_name })
        : fill(kind === "remove" ? toasts.managerRemoved.title : toasts.invitationCancelled.title, { user_name }) });
      setState(null);
    });
  }

  function reactivate(user_id: string) {
    if (pending) return;
    setWorking({ user_id, action: "reactivate" });
    run(async () => {
      const result = await activateBranchManagerAction(user_id);
      setWorking(null);
      if (!result.ok) {
        reportFailure(result.message);
        return;
      }
      const refreshed = await reloadManagers();
      if (!refreshed.ok) reportFailure(refreshed.message);
      else notify({ title: fill(toasts.managerReactivated.title, { user_name: result.data.user_name }) });
    });
  }

  function resend(user_id: string) {
    if (pending) return;
    setWorking({ user_id, action: "resend" });
    run(async () => {
      const result = await resendManagerInvitationAction(user_id);
      setWorking(null);
      if (!result.ok) {
        reportFailure(result.message);
        return;
      }
      const refreshed = await reloadManagers();
      if (!refreshed.ok) {
        reportFailure(refreshed.message);
        return;
      }
      const user_name = rows.managers.find((row) => row.user.user_id === user_id)?.user.user_name ?? "";
      if (result.data?.sent) {
        notify({ title: result.data.expires_at
          ? fill(toasts.invitationSentAgain.text, { user_name, expires_at: new Date(result.data.expires_at).toLocaleDateString() })
          : fill(toasts.invitationSentAgain.title, { user_name }) });
      } else {
        notify({ title: toasts.invitationResentNoEmail.title, tone: "warning" });
      }
    });
  }

  const busyOf = (user_id: string): ManagerAction | null => (pending && working?.user_id === user_id ? working.action : null);
  return { state, target, pending, busyOf, request, close, confirm, reactivate, resend };
}

export type ManagerActionsController = ReturnType<typeof useManagerActions>;
