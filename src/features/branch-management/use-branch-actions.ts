"use client";

import { useBusinessRows } from "@/components/layout/business-rows-provider";
import { notify } from "@/components/shared/toaster";
import { setBranchActive, setMainBranch } from "@/lib/business-rows";
import { usePending } from "@/lib/use-pending";
import { useTransientDialog } from "@/lib/use-transient-dialog";
import { toasts, fill } from "./content";
import { deactivateBranchAnswer } from "./rules";
import type { BranchAction } from "./branch-row";
import {
  activateBranchAction,
  deactivateBranchAction,
  setMainBranchAction,
} from "./actions";

export type BranchDialogKind = "set_main" | "deactivate" | "protected" | "has_managers" | "reactivate";

export type BranchDialogState = {
  kind: BranchDialogKind;
  branch_id: string;
  opener: HTMLElement | null;
  understood: boolean;
} | null;

export function useBranchActions() {
  const { rows, update } = useBusinessRows();
  const [state, setState] = useTransientDialog<BranchDialogState>(null);
  const { pending, run } = usePending(0);

  const branch = state ? rows.branches.find((b) => b.branch_id === state.branch_id) : undefined;

  function request(action: BranchAction, target: { branch_id: string }, opener: HTMLElement | null) {
    let kind: BranchDialogKind;
    if (action === "set_main") kind = "set_main";
    else if (action === "reactivate") kind = "reactivate";
    else {
      const answer = deactivateBranchAnswer(rows, target.branch_id);
      kind = answer.message === "BRN-M59" ? "protected" : answer.message === "BRN-M60" ? "has_managers" : "deactivate";
    }
    setState({ kind, branch_id: target.branch_id, opener, understood: false });
  }

  function close() {
    if (!pending) setState(null);
  }

  function setUnderstood(understood: boolean) {
    setState((current) => (current ? { ...current, understood } : current));
  }

  function confirm() {
    if (!state || !branch) return;
    const { kind } = state;
    const name = branch.branch_name;
    const branch_id = branch.branch_id;
    run(async () => {
      if (kind === "set_main") {
        const result = await setMainBranchAction(branch_id);
        if (!result.ok) {
          notify({ title: result.message || "Couldn't update the main branch.", tone: "error" });
          return;
        }
        update((r) => setMainBranch(r, branch_id));
        notify({ title: fill(toasts.branchMain.title, { branch_name: name }) });
      } else if (kind === "deactivate") {
        const result = await deactivateBranchAction(branch_id);
        if (!result.ok) {
          notify({ title: result.message || "Couldn't deactivate the branch.", tone: "error" });
          return;
        }
        update((r) => setBranchActive(r, branch_id, false));
        notify({ title: fill(toasts.branchDeactivated.title, { branch_name: name }) });
      } else if (kind === "reactivate") {
        const result = await activateBranchAction(branch_id);
        if (!result.ok) {
          notify({ title: result.message || "Couldn't reactivate the branch.", tone: "error" });
          return;
        }
        update((r) => setBranchActive(r, branch_id, true));
        notify({ title: fill(toasts.branchReactivated.title, { branch_name: name }), text: toasts.branchReactivated.text });
      }
      setState(null);
    });
  }

  return { state, branch, pending, request, close, confirm, setUnderstood };
}

export type BranchActionsController = ReturnType<typeof useBranchActions>;
