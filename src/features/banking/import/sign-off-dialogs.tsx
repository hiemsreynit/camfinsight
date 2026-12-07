"use client";

import { BadgeCheckIcon, Undo2Icon } from "lucide-react";
import { useState } from "react";
import { AppDialog } from "@/components/shared/app-dialog";
import { PendingButton } from "@/components/shared/pending-button";
import { notify } from "@/components/shared/toaster";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { common, fill, importFlow, m, signOff } from "../content";
import { postReturn, postSignOff, type ReconciliationDto } from "../banking-service";
import { characterCount, cutToCharacters, MAX_RETURN_REASON, monthLabel } from "../rules";
import { useBankingMutation } from "../use-banking-api";

export function SignOffDialog({ recon, open, onClose }: { recon: ReconciliationDto; open: boolean; onClose: () => void }) {
  const { pending, call } = useBankingMutation();
  const [error, setError] = useState<string | null>(null);
  const month = monthLabel(recon.period_month);
  return (
    <AppDialog
      icon={<BadgeCheckIcon />}
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          setError(null);
          onClose();
        }
      }}
      pending={pending}
      closeLabel={common.close}
      title={fill(signOff.signOffTitle, { month })}
      description={fill(m.M33, { month, account: recon.account_name })}
      footer={
        <>
          <Button type="button" variant="outline" className="h-10 px-4" disabled={pending} onClick={onClose}>
            {common.cancel}
          </Button>
          <PendingButton
            compact
            type="button"
            pending={pending}
            onClick={() =>
              call((env) => postSignOff(env, recon.reconciliation_id), {
                onOk: (result) => {
                  notify({ title: result.body.message });
                  setError(null);
                  onClose();
                },
                onError: (result) => setError(result.body.message),
              })
            }
          >
            {signOff.signOffConfirm}
          </PendingButton>
        </>
      }
    >
      {error ? (
        <p role="alert" data-tone="error" className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm">
          {error}
        </p>
      ) : null}
    </AppDialog>
  );
}

export function ReturnDialog({ recon, open, onClose }: { recon: ReconciliationDto; open: boolean; onClose: () => void }) {
  const { pending, call } = useBankingMutation();
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const month = monthLabel(recon.period_month);
  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (reason.trim() === "") {
      setError(m.M27);
      return;
    }
    call((env) => postReturn(env, recon.reconciliation_id, { return_reason: reason }), {
      onOk: (result) => {
        notify({ title: result.body.message });
        setReason("");
        onClose();
      },
      onError: (result) => setError(result.body.message),
    });
  }
  return (
    <AppDialog
      icon={<Undo2Icon />}
      iconTone="warning"
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          setError(null);
          onClose();
        }
      }}
      pending={pending}
      closeLabel={common.close}
      title={fill(importFlow.returnTitle, { month, account: recon.account_name })}
      footer={
        <>
          <Button type="button" variant="outline" className="h-10 px-4" disabled={pending} onClick={onClose}>
            {common.cancel}
          </Button>
          <PendingButton compact form="return-form" pending={pending}>
            {signOff.returnConfirm}
          </PendingButton>
        </>
      }
    >
      <form id="return-form" noValidate onSubmit={submit} className="flex min-w-0 flex-col gap-1.5">
        <label htmlFor="return_reason" className="text-sm font-medium">
          {signOff.returnReasonLabel}
        </label>
        <Textarea
          id="return_reason"
          name="return_reason"
          rows={4}
          className="min-w-0 wrap-anywhere"
          value={reason}
          aria-invalid={error ? true : undefined}
          disabled={pending}
          placeholder={signOff.returnReasonPlaceholder}
          onChange={(event) => {
            setReason(cutToCharacters(event.target.value, MAX_RETURN_REASON));
            setError(null);
          }}
        />
        <p className="text-xs text-muted-foreground">{fill(common.counter, { count: characterCount(reason), limit: MAX_RETURN_REASON })}</p>
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
      </form>
    </AppDialog>
  );
}
