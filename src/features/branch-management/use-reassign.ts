"use client";

import { useBusinessRows } from "@/components/layout/business-rows-provider";
import { notify } from "@/components/shared/toaster";
import { freeBranches } from "@/lib/branch-helpers";
import { reassignManager } from "@/lib/business-rows";
import { usePending } from "@/lib/use-pending";
import { useTransientDialog } from "@/lib/use-transient-dialog";
import { fill, toasts } from "./content";
import { reassignBranchManagerAction } from "./actions";

export type ReassignState = { user_id: string; opener: HTMLElement | null; branch_id: string | null } | null;

export function useReassign() {
  const { rows, update } = useBusinessRows();
  const [state, setState] = useTransientDialog<ReassignState>(null);
  const { pending, run } = usePending(0);

  function request(user_id: string, opener: HTMLElement | null) {
    const manager = rows.managers.find((row) => row.user.user_id === user_id);
    if (!manager) return;
    const others = freeBranches(rows).filter((branch) => branch.branch_id !== manager.user.branch_id);
    setState({ user_id, opener, branch_id: others.find((branch) => branch.is_main_branch)?.branch_id ?? null });
  }

  function close() {
    if (!pending) setState(null);
  }

  function choose(branch_id: string) {
    setState((current) => (current ? { ...current, branch_id } : current));
  }

  function confirm() {
    if (!state?.branch_id) return;
    const { user_id, branch_id } = state;
    const manager = rows.managers.find((row) => row.user.user_id === user_id);
    const branch = rows.branches.find((b) => b.branch_id === branch_id);
    if (!manager || !branch) return;
    run(async () => {
      const result = await reassignBranchManagerAction(user_id, branch_id);
      if (!result.ok) {
        notify({ title: result.message || "Couldn't reassign the manager.", tone: "error" });
        return;
      }
      update((r) => reassignManager(r, user_id, branch_id));
      const values = { user_name: manager.user.user_name, branch_name: branch.branch_name };
      if (manager.user.is_active) notify({ title: toasts.managerReassigned.title, text: fill(toasts.managerReassigned.text, values) });
      else notify({ title: fill(toasts.managerMoved.title, values), text: toasts.managerMoved.text });
      setState(null);
    });
  }

  return { state, pending, request, close, choose, confirm };
}

export type ReassignController = ReturnType<typeof useReassign>;
