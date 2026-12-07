"use client";

import { PencilIcon } from "lucide-react";
import { Form } from "@base-ui/react/form";
import { useState } from "react";
import { AppDialog } from "@/components/shared/app-dialog";
import { PendingButton } from "@/components/shared/pending-button";
import { TextField } from "@/components/shared/text-field";
import { Button } from "@/components/ui/button";
import type { ChatSession } from "@/lib/types/ai-chat";
import { rename } from "./content";
import { useAdvisorRows } from "./advisor-rows-provider";
import { checkTitle, cutAt, TITLE_MAX } from "./rules";

export type RenameState = { session: ChatSession; opener: HTMLElement | null } | null;

const FORM_ID = "rename-session-form";

export function RenameDialog({ state, onClose }: { state: RenameState; onClose: () => void }) {
  const [last, setLast] = useState(state);
  if (state && state !== last) setLast(state);
  const shown = state ?? last;
  if (!shown) return null;
  const opener = shown.opener;
  return (
    <AppDialog
      icon={<PencilIcon />}
      closeLabel={rename.close}
      open={state !== null}
      onOpenChange={(open) => !open && onClose()}
      finalFocus={() => (opener && opener.isConnected && opener.offsetParent !== null ? opener : (document.querySelector<HTMLElement>("h1") ?? true))}
      title={rename.title}
      footer={
        <>
          <Button type="button" variant="outline" className="h-10 px-4" onClick={onClose}>
            {rename.cancel}
          </Button>
          <PendingButton compact form={FORM_ID}>
            {rename.save}
          </PendingButton>
        </>
      }
    >
      <RenameForm key={`${shown.session.session_id}-${state === null ? "closed" : "open"}`} session={shown.session} onDone={onClose} />
    </AppDialog>
  );
}

function RenameForm({ session, onDone }: { session: ChatSession; onDone: () => void }) {
  const { rename: save } = useAdvisorRows();
  const [title, setTitle] = useState(session.title ?? "");
  const [error, setError] = useState<string | undefined>();

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const problem = checkTitle(title);
    if (problem) {
      setError(problem === "blank" ? rename.blank : rename.tooLong);
      event.currentTarget.querySelector<HTMLElement>("input")?.focus();
      return;
    }
    save(session.session_id, title.trim());
    onDone();
  }

  return (
    <Form id={FORM_ID} onSubmit={submit} className="flex flex-col gap-4">
      <TextField
        name="title"
        compact
        label={rename.field}
        aria-required="true"
        autoComplete="off"
        value={title}
        error={error}
        onChange={(event) => {
          setTitle(cutAt(event.target.value, TITLE_MAX));
          setError(undefined);
        }}
      >
        <p aria-hidden="true" className="text-right text-xs text-muted-foreground tabular-nums">
          {Array.from(title).length}/{TITLE_MAX}
        </p>
      </TextField>
    </Form>
  );
}
