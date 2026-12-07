"use client";

import { KeyRoundIcon } from "lucide-react";
import { Form } from "@base-ui/react/form";
import { useEffect, useRef, useState } from "react";
import { AppDialog } from "@/components/shared/app-dialog";
import { PendingButton } from "@/components/shared/pending-button";
import { TextField } from "@/components/shared/text-field";
import { Button } from "@/components/ui/button";
import { FOCUS } from "@/lib/use-focus";
import type { WebillConnection } from "@/lib/types/integrations";
import { saveCredentialsAction } from "./actions";
import { labels, replaceDialog as copy } from "./content";
import { Notice } from "./notice";
import { secretKeyError } from "./rules";

export type ReplaceState = { key: number; opener: HTMLElement | null } | null;

const FORM_ID = "webill-replace";

export function ReplaceSecretDialog({ state, connection, onClose, onReplaced }: { state: ReplaceState; connection: WebillConnection | null; onClose: () => void; onReplaced: (next: WebillConnection) => void }) {
  const [last, setLast] = useState(state);
  if (state && state !== last) setLast(state);
  const shown = state ?? last;
  if (!shown || !connection) return null;
  return <Body key={shown.key} open={state !== null} shown={shown} connection={connection} onClose={onClose} onReplaced={onReplaced} />;
}

function Body({ open, shown, connection, onClose, onReplaced }: { open: boolean; shown: NonNullable<ReplaceState>; connection: WebillConnection; onClose: () => void; onReplaced: (next: WebillConnection) => void }) {
  const [calling, setCalling] = useState(false);
  const pending = calling;
  const root = useRef<HTMLDivElement>(null);
  const [secret, setSecret] = useState("");
  const [error, setError] = useState<string | undefined>();
  const [notice, setNotice] = useState<string | null>(null);
  const [refusals, setRefusals] = useState(0);

  useEffect(() => {
    if (refusals > 0) root.current?.querySelector<HTMLElement>(FOCUS.alert)?.focus();
  }, [refusals]);

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const problem = secretKeyError(secret);
    setError(problem);
    setNotice(null);
    if (problem) {
      form.querySelector<HTMLElement>('input[name="client_secret"]')?.focus();
      return;
    }
    setCalling(true);
    void saveCredentialsAction({
      client_id: connection.client_id,
      client_secret: secret.trim(),
      branch_id: connection.branch_id,
      parent_account_no_usd: connection.parent_account_no_usd ?? null,
      parent_account_no_khr: connection.parent_account_no_khr ?? null,
    }).then((answer) => {
      setCalling(false);
      if (answer.ok) {
        onReplaced(answer.data);
        onClose();
        return;
      }
      const fields = answer.code === "VALIDATION_FAILED" ? (answer.data as { client_secret?: string } | undefined) : undefined;
      if (fields?.client_secret) {
        setError(fields.client_secret);
        form.querySelector<HTMLElement>('input[name="client_secret"]')?.focus();
        return;
      }
      setNotice(answer.message);
      setRefusals((count) => count + 1);
    });
  }

  return (
    <AppDialog
      icon={<KeyRoundIcon />}
      closeLabel={labels.close}
      open={open}
      onOpenChange={(next) => !next && onClose()}
      pending={pending}
      initialFocus={() => root.current?.querySelector<HTMLElement>('input[name="client_secret"]') ?? true}
      finalFocus={() => (shown.opener && shown.opener.isConnected && shown.opener.offsetParent !== null ? shown.opener : true)}
      title={copy.title}
      footer={
        <>
          <Button type="button" variant="outline" className="h-10 px-4" disabled={pending} onClick={onClose}>
            {labels.cancel}
          </Button>
          <PendingButton form={FORM_ID} compact pending={pending}>
            {copy.submit}
          </PendingButton>
        </>
      }
    >
      <div ref={root} className="flex flex-col gap-4">
        {notice ? <Notice>{notice}</Notice> : null}
        <Form id={FORM_ID} onSubmit={submit}>
          <TextField
            name="client_secret"
            compact
            type="password"
            label={copy.secretKey}
            aria-required="true"
            autoComplete="new-password"
            value={secret}
            disabled={pending}
            error={error}
            onChange={(event) => {
              setSecret(event.target.value);
              setError(undefined);
              setNotice(null);
            }}
          />
        </Form>
      </div>
    </AppDialog>
  );
}
