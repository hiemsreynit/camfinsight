"use client";

import { MessageSquareTextIcon } from "lucide-react";
import { useState } from "react";
import { AppDialog } from "@/components/shared/app-dialog";
import { PendingButton } from "@/components/shared/pending-button";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { labels, workspace } from "./content";
import { LIMITS } from "./rules";
import type { Answer } from "./financial-service";
import { useFinanceCall } from "./use-finance-call";

export function DecisionNoteDialog({
  title,
  description,
  intro,
  label,
  helper,
  empty,
  confirm,
  field,
  call: send,
  onDone,
  onClose,
  destructive = false,
}: {
  title: string;
  description?: string;
  intro?: string;
  label: string;
  helper: string;
  empty: string;
  confirm: string;
  field: string;
  call: (rows: Parameters<Parameters<ReturnType<typeof useFinanceCall>["run"]>[1]>[0], caller: Parameters<Parameters<ReturnType<typeof useFinanceCall>["run"]>[1]>[1], note: string) => Answer<unknown>;
  onDone: (note: string) => void;
  onClose: () => void;
  destructive?: boolean;
}) {
  const call = useFinanceCall();
  const [note, setNote] = useState("");
  const [touched, setTouched] = useState(false);
  const trimmed = note.trim();
  const tooLong = trimmed.length > LIMITS.note;
  const pending = call.isPending(field);
  const error = touched && trimmed === "" ? empty : tooLong ? workspace.tooLong : undefined;
  const submit = () => call.run(field, (rows, caller) => send(rows, caller, note), { onOk: () => (onDone(note), onClose()) });

  return (
    <AppDialog
      icon={<MessageSquareTextIcon />}
      open
      onOpenChange={(next) => !next && onClose()}
      pending={pending}
      closeLabel={labels.close}
      title={title}
      description={description}
      footer={
        <>
          <Button type="button" variant="outline" className="h-10 px-4" disabled={pending} onClick={onClose}>
            {labels.cancel}
          </Button>
          <PendingButton type="button" compact variant={destructive ? "destructive" : "default"} pending={pending} disabled={trimmed === "" || tooLong} onClick={submit}>
            {confirm}
          </PendingButton>
        </>
      }
    >
      {intro ? <p className="text-sm text-muted-foreground">{intro}</p> : null}
      <div className="flex flex-col gap-1.5">
        <label htmlFor={field} className="text-sm font-medium">
          {label}
          <span aria-hidden="true" className="ml-1 text-destructive">*</span>
        </label>
        <Textarea id={field} name={field} value={note} aria-invalid={error ? true : undefined} onChange={(event) => (setNote(event.target.value), setTouched(true))} onBlur={() => setTouched(true)} />
        <p className={error ? "text-sm text-destructive" : "text-sm text-muted-foreground"}>{error ?? helper}</p>
      </div>
    </AppDialog>
  );
}
