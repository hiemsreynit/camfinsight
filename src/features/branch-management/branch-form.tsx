"use client";

import { Form } from "@base-ui/react/form";
import Link from "next/link";
import { useState } from "react";
import { MapPinIcon, PhoneIcon } from "lucide-react";
import { PendingButton } from "@/components/shared/pending-button";
import { TextField } from "@/components/shared/text-field";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { focusFirstInvalid } from "@/lib/form-utils";
import type { Branch } from "@/lib/types/business-and-branches";
import { usePending } from "@/lib/use-pending";
import { addBranchPage, answers, fill } from "./content";
import { LIMITS, branchNameError, branchNameAnswer } from "./rules";
import type { BranchFields } from "@/lib/business-rows";

export function BranchForm({
  cardTitle,
  initial,
  branches,
  exceptBranchId,
  submitLabel,
  note,
  failedNote,
  cancelLabel,
  cancelHref,
  extraFields,
  sections,
  validateMore,
  after,
  onSave,
}: {
  cardTitle: string;
  initial: BranchFields;
  branches: Branch[];
  exceptBranchId?: string;
  submitLabel: string;
  /** The line under the fields; Edit has none */
  note?: string;
  failedNote?: string;
  cancelLabel: string;
  cancelHref: string;
  /** Fields after the three of a branch, disabled while the action waits (Add's manager) */
  extraFields?: (pending: boolean) => React.ReactNode;
  /** Cards of their own after the details card, disabled while the action waits (Add's Branch Manager card) */
  sections?: (pending: boolean) => React.ReactNode;
  /** Checks the fields of `sections` on submit: their errors by field name (shown by the caller), or none */
  validateMore?: () => Record<string, string | undefined>;
  /** Cards between the fields and the buttons (Edit's Main branch and Deactivate cards) */
  after?: React.ReactNode;
  /** Called after the backend confirms the branch name is available. */
  onSave: (fields: BranchFields) => void | Promise<unknown>;
}) {
  const [values, setValues] = useState(initial);
  const [nameShown, setNameShown] = useState<string | undefined>();
  const [failed, setFailed] = useState(false);
  const { pending, run } = usePending(0);
  const nameInvalid = branchNameError(values.branch_name) !== undefined;

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const error = branchNameError(values.branch_name);
    const more = validateMore?.() ?? {};
    if (error || Object.values(more).some(Boolean)) {
      setNameShown(error);
      setFailed(true);
      focusFirstInvalid(form, error ? { branch_name: error, ...more } : more);
      return;
    }
    run(() => {
      if (!branchNameAnswer(branches, values.branch_name, exceptBranchId).ok) {
        const taken = fill(answers.branchNameTaken, { branch_name: values.branch_name.trim() });
        setNameShown(taken);
        setFailed(true);
        focusFirstInvalid(form, { branch_name: taken });
        return;
      }
      // Returned, so the double-submit guard holds until the save is done
      return onSave(values);
    });
  }

  const set = (field: keyof BranchFields) => (event: React.ChangeEvent<HTMLInputElement>) => {
    setValues((current) => ({ ...current, [field]: event.target.value }));
    if (field === "branch_name") setNameShown(undefined);
  };

  return (
    <Form onSubmit={submit} className="flex flex-col gap-6">
      <section className="flex flex-col gap-5 rounded-xl border bg-card p-5">
        <h2 className="text-base font-semibold">{cardTitle}</h2>
        <div className="grid gap-5 md:grid-cols-2">
          <TextField
            name="branch_name"
            compact
            label={addBranchPage.branchName}
            placeholder={addBranchPage.branchNamePlaceholder}
            hint={addBranchPage.branchNameHint}
            maxLength={LIMITS.branchName}
            aria-required="true"
            autoComplete="off"
            value={values.branch_name}
            disabled={pending}
            error={nameShown}
            onChange={set("branch_name")}
            onBlur={() => setNameShown(branchNameError(values.branch_name))}
            onKeyDown={(event) => {
              // Enter while the button is disabled still checks the form
              if (event.key === "Enter" && nameInvalid) {
                event.preventDefault();
                event.currentTarget.form?.requestSubmit();
              }
            }}
          />
          <TextField
            name="contact_information"
            compact
            icon={PhoneIcon}
            type="tel"
            label={addBranchPage.contact}
            placeholder={addBranchPage.contactPlaceholder}
            autoComplete="off"
            value={values.contact_information}
            disabled={pending}
            onChange={set("contact_information")}
          />
          <TextField
            name="address"
            className="md:col-span-2"
            compact
            icon={MapPinIcon}
            label={addBranchPage.address}
            placeholder={addBranchPage.addressPlaceholder}
            autoComplete="off"
            value={values.address}
            disabled={pending}
            onChange={set("address")}
          />
          {extraFields?.(pending)}
        </div>
      </section>
      {sections?.(pending)}
      {after}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href={cancelHref} className={cn(buttonVariants({ variant: "outline" }), "h-10 px-4")} aria-disabled={pending || undefined} tabIndex={pending ? -1 : undefined}>
          {cancelLabel}
        </Link>
        <div className="flex flex-wrap items-center justify-end gap-3">
          {failed && failedNote ? (
            <p role="status" className="text-sm text-destructive">
              {failedNote}
            </p>
          ) : note ? (
            <p className="text-sm text-muted-foreground">{note}</p>
          ) : null}
          <PendingButton compact pending={pending} disabled={nameInvalid}>
            {submitLabel}
          </PendingButton>
        </div>
      </div>
    </Form>
  );
}
