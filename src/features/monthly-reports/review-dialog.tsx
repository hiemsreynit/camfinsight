"use client";

import { ClipboardCheckIcon } from "lucide-react";
import { AppDialog } from "@/components/shared/app-dialog";
import { Button } from "@/components/ui/button";
import type { Check } from "./checks";
import { dialog, fill, review as t } from "./content";
import { monthName } from "./figures";
import { ALL_SCOPE, type ReportMonth, type ScopeKey } from "./types";
import type { Reports } from "./use-reports";

export type ReviewTarget = { month: ReportMonth; scope: ScopeKey; check: Check };

export function ReviewDialog({ reports, target, onClose }: { reports: Reports; target: ReviewTarget | null; onClose: () => void }) {
  const open = target !== null;
  const all = target?.scope === ALL_SCOPE;
  const account = target?.check.account ?? "";
  const month = target ? monthName(target.month) : "";
  return (
    <AppDialog
      icon={<ClipboardCheckIcon />}
      open={open}
      onOpenChange={(next) => (next ? undefined : onClose())}
      closeLabel={dialog.close}
      title={fill(all ? t.titleAll : t.titleBranch, { account, month })}
      footer={
        <>
          <Button type="button" variant="outline" className="h-10 px-4" onClick={onClose}>
            {t.cancel}
          </Button>
          <Button
            type="button"
            className="h-10 px-4"
            onClick={() => {
              if (target) reports.flipCheck(target.month, target.scope, target.check.id);
              onClose();
            }}
          >
            {all ? t.signOff : t.submit}
          </Button>
        </>
      }
    />
  );
}
