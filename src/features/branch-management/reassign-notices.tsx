"use client";

import { InfoIcon } from "lucide-react";
import type { ManagerRow, BusinessRows } from "@/lib/business-rows";
import { deriveManagerStatus } from "@/lib/branch-helpers";
import { fill, reassignDialog } from "./content";
import { WarningNotice } from "@/components/shared/warning-notice";

export function ReassignNotices({ manager, rows }: { manager: ManagerRow; rows: BusinessRows }) {
  const current = rows.branches.find((branch) => branch.branch_id === manager.user.branch_id);
  if (!current) return null;
  return (
    <>
      {manager.user.is_active ? (
        <WarningNotice>
          <p className="text-sm">{fill(reassignDialog.noManagerWarning, { branch_name: current.branch_name })}</p>
        </WarningNotice>
      ) : null}
      {(deriveManagerStatus(manager) === "PENDING_ACTIVATION" || deriveManagerStatus(manager) === "INVITATION_EXPIRED") ? (
        <div className="app-rise flex gap-3 rounded-lg border border-primary/20 bg-accent p-3 text-accent-foreground">
          <InfoIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <p className="text-sm">{fill(reassignDialog.emailNote, { branch_name: current.branch_name })}</p>
        </div>
      ) : null}
    </>
  );
}
