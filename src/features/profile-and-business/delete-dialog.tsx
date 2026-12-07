"use client";

import { Trash2Icon } from "lucide-react";
import { Form } from "@base-ui/react/form";
import { useState } from "react";
import { AppDialog } from "@/components/shared/app-dialog";
import { PasswordField } from "@/components/shared/password-field";
import { PendingButton } from "@/components/shared/pending-button";
import { TextField } from "@/components/shared/text-field";
import { notify } from "@/components/shared/toaster";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import type { ManagerSummary, PendingOwnershipTransfer } from "@/lib/api/business";
import { writeCarry } from "@/lib/carry";
import { fill } from "@/lib/fill";
import { formatDate } from "@/lib/format";
import { focusFirstInvalid } from "@/lib/form-utils";
import { closesOn } from "@/lib/restore-day";
import { deleteBusinessAction } from "@/lib/session/actions";
import { FOCUS, useFocusAfterRender } from "@/lib/use-focus";
import { authMessages, deleteChoice, deleteForm, labels, passwordTexts, toasts, transfer } from "./content";
import { FormNotice } from "./form-notice";
import { businessNameError, requiredPasswordError } from "./rules";
import { TRANSFER_FORM_ID, TransferForm } from "./transfer-form";
import { freshPage } from "@/lib/session/fresh-page";

type Stage = "choice" | "transfer" | "remove_all" | "delete";
export type DeleteDialogState = { opener: HTMLElement | null } | null;

export function DeleteDialog({
  state,
  businessName,
  ownerEmail,
  managers,
  onClose,
  onTransferStarted,
}: {
  state: DeleteDialogState;
  businessName: string;
  ownerEmail: string;
  managers: ManagerSummary[];
  onClose: () => void;
  onTransferStarted: (transferData: PendingOwnershipTransfer) => void;
}) {
  const [pending, setPending] = useState(false);
  const [stage, setStage] = useState<Stage>(() => (managers.length > 0 ? "choice" : "delete"));
  const [picked, setPicked] = useState<"transfer" | "remove_all" | "">("");
  const [chosen, setChosen] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [ticked, setTicked] = useState(false);
  const [errors, setErrors] = useState<{ business_name?: string; password?: string }>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const { root, focusNext } = useFocusAfterRender();
  const [last, setLast] = useState(state);
  if (state && state !== last) setLast(state);
  const opener = (state ?? last)?.opener;

  const people = [...managers].sort((a, b) => a.user_name.localeCompare(b.user_name));

  async function submitDelete(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || (stage === "remove_all" && !ticked)) return;
    const found: { business_name?: string; password?: string } = {
      business_name: businessNameError(name),
      password: requiredPasswordError(password),
    };
    if (!found.business_name && name.trim() !== businessName) {
      found.business_name = deleteForm.nameMismatch;
    }
    setServerError(null);
    setErrors(found);
    if (found.business_name || found.password) {
      focusFirstInvalid(event.currentTarget, found);
      return;
    }

    const form = event.currentTarget;
    setPending(true);
    try {
      const result = await deleteBusinessAction(name.trim(), password, stage === "remove_all");
      if (!result.ok) {
        if (result.code === "BUSINESS_NAME_MISMATCH") {
          const refused = { business_name: deleteForm.nameMismatch };
          setErrors(refused);
          focusFirstInvalid(form, refused);
          return;
        }
        if (result.code === "CURRENT_PASSWORD_INCORRECT" || result.code === "PASSWORD_CHANGE_LOCKED") {
          const refused = {
            password: result.code === "PASSWORD_CHANGE_LOCKED" ? authMessages.PASSWORD_CHANGE_LOCKED : authMessages.CURRENT_PASSWORD_INCORRECT,
          };
          setErrors(refused);
          focusFirstInvalid(form, refused);
          return;
        }
        if (result.fields) {
          setErrors(result.fields);
          focusFirstInvalid(form, result.fields);
          return;
        }
        setServerError(authMessages.INTERNAL_ERROR);
        focusNext(FOCUS.alert);
        return;
      }

      writeCarry({ email: ownerEmail, notice: "BUSINESS_DELETION_SCHEDULED" });
      freshPage("/sign-in");
    } finally {
      setPending(false);
    }
  }

  const cancel = (
    <Button type="button" variant="outline" className="h-10 px-4" disabled={pending} onClick={onClose}>
      {stage === "choice" ? deleteChoice.cancel : stage === "transfer" ? transfer.cancel : deleteForm.keep}
    </Button>
  );

  const restorableUntil = formatDate(closesOn(new Date().toISOString()));

  const title =
    stage === "choice" ? deleteChoice.title : stage === "transfer" ? transfer.title : fill(deleteForm.title, { business_name: businessName });
  const description =
    stage === "choice"
      ? deleteChoice.text
      : stage === "transfer"
        ? undefined
        : fill(deleteForm.text, { restorable_until: restorableUntil });

  let footer: React.ReactNode;
  if (stage === "choice") {
    footer = (
      <>
        {cancel}
        <Button type="button" className="h-10 px-4" disabled={picked === ""} onClick={() => picked && setStage(picked)}>
          {deleteChoice.continue}
        </Button>
      </>
    );
  } else if (stage === "transfer") {
    footer = (
      <>
        {cancel}
        <PendingButton compact form={TRANSFER_FORM_ID} pending={pending} disabled={chosen === ""}>
          {transfer.start}
        </PendingButton>
      </>
    );
  } else {
    footer = (
      <>
        {cancel}
        <PendingButton compact variant="destructive" form="delete-form" pending={pending} disabled={stage === "remove_all" && !ticked}>
          {deleteForm.confirm}
        </PendingButton>
      </>
    );
  }

  return (
    <AppDialog
      icon={<Trash2Icon />}
      iconTone="destructive"
      open={state !== null}
      onOpenChange={(open) => !open && !pending && onClose()}
      pending={pending}
      closeLabel={labels.close}
      finalFocus={() => (opener && opener.isConnected ? opener : true)}
      title={title}
      description={description}
      className="sm:max-w-lg"
      footer={footer}
    >
      <div ref={root} className="flex flex-col gap-4">
        {serverError ? <FormNotice tone="error">{serverError}</FormNotice> : null}

        {stage === "choice" ? (
          <RadioGroup value={picked} onValueChange={(value) => setPicked(value as "transfer" | "remove_all")} aria-label={deleteChoice.text}>
            {(
              [
                ["transfer", deleteChoice.transfer],
                ["remove_all", deleteChoice.removeAll],
              ] as const
            ).map(([value, label]) => (
              <label key={value} className="flex items-center gap-3 rounded-lg border p-3 has-data-checked:border-primary has-data-checked:bg-accent">
                <RadioGroupItem value={value} />
                <span className="text-sm font-medium">{label}</span>
              </label>
            ))}
          </RadioGroup>
        ) : null}

        {stage === "transfer" ? (
          <TransferForm
            managers={people}
            pending={pending}
            onPendingChange={setPending}
            chosen={chosen}
            onChoose={setChosen}
            onStarted={(transferData) => {
              onClose();
              notify({ title: toasts.transferStarted });
              onTransferStarted(transferData);
            }}
          />
        ) : null}

        {stage === "remove_all" || stage === "delete" ? (
          <Form id="delete-form" onSubmit={submitDelete} className="flex flex-col gap-4">
            {stage === "remove_all" ? (
              <>
                <div className="flex flex-col gap-2">
                  <p className="text-sm font-medium">{deleteForm.loseAccess}</p>
                  <ul className="flex flex-col gap-1.5">
                    {people.map((row) => (
                      <li key={row.user_id} data-person={row.user_id} className="flex flex-col rounded-lg border bg-muted/40 px-3 py-2 text-sm">
                        <span className="font-medium">{row.user_name}</span>
                        <span className="text-xs text-muted-foreground">{row.branch?.branch_name ?? deleteForm.noBranch}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <label className="flex items-start gap-3 text-sm">
                  <Checkbox checked={ticked} onCheckedChange={(checked) => setTicked(checked === true)} disabled={pending} className="mt-0.5" />
                  <span>{people.length === 1 ? deleteForm.removeOne : fill(deleteForm.removeMany, { count: people.length })}</span>
                </label>
              </>
            ) : null}
            <TextField
              name="business_name"
              compact
              label={fill(deleteForm.name, { business_name: businessName })}
              autoComplete="off"
              aria-required="true"
              value={name}
              disabled={pending}
              error={errors.business_name}
              onChange={(event) => {
                setName(event.target.value);
                setErrors((current) => ({ ...current, business_name: undefined }));
              }}
            />
            <PasswordField
              name="password"
              compact
              texts={passwordTexts}
              label={deleteForm.password}
              autoComplete="current-password"
              aria-required="true"
              value={password}
              disabled={pending}
              error={errors.password}
              onChange={(event) => {
                setPassword(event.target.value);
                setErrors((current) => ({ ...current, password: undefined }));
              }}
            />
          </Form>
        ) : null}
      </div>
    </AppDialog>
  );
}
