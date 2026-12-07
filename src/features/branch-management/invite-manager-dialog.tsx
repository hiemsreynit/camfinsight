"use client";

import { Field } from "@base-ui/react/field";
import { Form } from "@base-ui/react/form";
import Link from "next/link";
import { Building2Icon, CheckIcon, MailIcon, SendIcon, UserIcon, UserPlusIcon, XIcon } from "lucide-react";
import { useMemo, useState } from "react";
import { useBusinessRows } from "@/components/layout/business-rows-provider";
import { PendingButton } from "@/components/shared/pending-button";
import { RequiredMark, TextField } from "@/components/shared/text-field";
import { notify } from "@/components/shared/toaster";
import { Button, buttonVariants } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { freeBranches } from "@/lib/branch-helpers";
import { focusFirstInvalid } from "@/lib/form-utils";
import { usePending } from "@/lib/use-pending";
import { cn } from "@/lib/utils";
import { AppDialog } from "@/components/shared/app-dialog";
import { inviteDialog, labels } from "./content";
import { LIMITS, branchChoiceError, emailError, fullNameError } from "./rules";
import { WarningNotice } from "@/components/shared/warning-notice";
import { inviteBranchManagerAction } from "./actions";

type Errors = { user_name?: string; email?: string; branch_id?: string };
const FORM_ID = "invite-manager";

export type InviteState = { opener: HTMLElement | null; branch_id?: string } | null;

export function InviteManagerDialog({ state, onClose }: { state: InviteState; onClose: () => void }) {
  const { rows } = useBusinessRows();
  const { pending, run } = usePending(0);
  const [last, setLast] = useState(state);
  const [noFree, setNoFree] = useState(false);
  if (state && state !== last) {
    setLast(state);
    setNoFree(freeBranches(rows).length === 0);
  }
  const opener = (state ?? last)?.opener;
  const branch_id = (state ?? last)?.branch_id;
  return (
    <AppDialog
      closeLabel={labels.close}
      open={state !== null}
      onOpenChange={(open) => !open && !pending && onClose()}
      pending={pending}
      finalFocus={() => (opener && opener.isConnected ? opener : true)}
      title={inviteDialog.title}
      description={inviteDialog.text}
      icon={<UserPlusIcon />}
      className="sm:max-w-lg"
      footer={
        <>
          <Button type="button" variant="outline" className="h-10 px-4" disabled={pending} onClick={onClose}>
            {inviteDialog.cancel}
          </Button>
          {noFree ? null : (
            <PendingButton compact form={FORM_ID} pending={pending}>
              {pending ? null : <SendIcon aria-hidden="true" />}
              {inviteDialog.submit}
            </PendingButton>
          )}
        </>
      }
    >
      <InviteForm preselected={branch_id} noFree={noFree} pending={pending} run={run} onDone={onClose} />
    </AppDialog>
  );
}

function InviteForm({ preselected, noFree, pending, run, onDone }: { preselected?: string; noFree: boolean; pending: boolean; run: (answer: () => void) => void; onDone: () => void }) {
  const { rows } = useBusinessRows();
  const [free] = useState(() => freeBranches(rows));
  // Memoised: a new `items` array on every render would make the Select update its own state again
  const items = useMemo(() => free.map((branch) => ({ value: branch.branch_id, label: branch.branch_name })), [free]);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [branchId, setBranchId] = useState((free.find((branch) => branch.branch_id === preselected) ?? free.find((branch) => branch.is_main_branch))?.branch_id ?? "");
  const [errors, setErrors] = useState<Errors>({});

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const next: Errors = { user_name: fullNameError(name), email: emailError(email), branch_id: branchChoiceError(branchId) };
    if (next.user_name || next.email || next.branch_id) {
      setErrors(next);
      // The Branch select has no text box to focus: its trigger takes focus when it is the first field to fix
      if (!next.user_name && !next.email) form.querySelector<HTMLElement>('[data-slot="select-trigger"]')?.focus();
      else focusFirstInvalid(form, next);
      return;
    }
    setErrors({});
    run(async () => {
      const res = await inviteBranchManagerAction({
        user_name: name.trim(),
        email: email.trim(),
        branch_id: branchId,
      });
      if (!res.ok) {
        notify({ title: res.message || "The invitation could not be created.", tone: "error" });
        return;
      }
      onDone();
      window.location.reload();
    });
  }

  const clear = (field: keyof Errors) => setErrors((current) => ({ ...current, [field]: undefined }));

  const access = (
    <div className="rounded-lg border bg-muted/40 p-3">
      <p className="text-sm font-medium">{inviteDialog.accessTitle}</p>
      <ul className="mt-1.5 flex flex-col gap-1.5 text-sm text-muted-foreground">
        {inviteDialog.accessItems.map((item, index) => {
          const included = index < 2;
          const Mark = included ? CheckIcon : XIcon;
          return (
            <li key={item} className="flex items-start gap-2">
              <Mark aria-hidden="true" className={cn("mt-0.5 size-4 shrink-0", included ? "text-success" : "text-destructive")} />
              <span className="sr-only">{included ? inviteDialog.included : inviteDialog.notIncluded}</span>
              <span>{item}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );

  if (noFree) {
    return (
      <div className="flex flex-col gap-4">
        <WarningNotice title={inviteDialog.noFreeBranch.title}>
          <p className="text-sm">{inviteDialog.noFreeBranch.text}</p>
          <Link href="/branches/new" className={cn(buttonVariants({ variant: "outline" }), "h-10 self-start px-4")} onClick={onDone}>
            {inviteDialog.noFreeBranch.link}
          </Link>
        </WarningNotice>
        {access}
      </div>
    );
  }

  return (
    <Form id={FORM_ID} onSubmit={submit} className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
      <TextField
        name="user_name"
        compact
        icon={UserIcon}
        label={inviteDialog.fullName}
        autoComplete="off"
        maxLength={LIMITS.userName}
        aria-required="true"
        value={name}
        disabled={pending}
        error={errors.user_name}
        onChange={(event) => {
          setName(event.target.value);
          clear("user_name");
        }}
      />
      <TextField
        name="email"
        compact
        icon={MailIcon}
        label={inviteDialog.email}
        type="text"
        inputMode="email"
        autoComplete="off"
        maxLength={LIMITS.email}
        aria-required="true"
        value={email}
        disabled={pending}
        error={errors.email}
        onChange={(event) => {
          setEmail(event.target.value);
          clear("email");
        }}
      />
      </div>
      <Field.Root name="branch_id" disabled={pending} className="flex flex-col items-stretch gap-1.5">
        <div className="flex items-baseline gap-2">
          <Field.Label className="text-sm font-medium">{inviteDialog.branch}</Field.Label>
          <RequiredMark />
        </div>
        <Select
          value={branchId}
          items={items}
          onValueChange={(value) => {
            setBranchId(String(value));
            clear("branch_id");
          }}
        >
          <SelectTrigger data-size="field" className="h-10 w-full" aria-invalid={errors.branch_id ? true : undefined} aria-required="true">
            <Building2Icon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
            <SelectValue className="flex-1 text-left" />
          </SelectTrigger>
          <SelectContent alignItemWithTrigger={false}>
            {free.map((branch) => (
              <SelectItem key={branch.branch_id} value={branch.branch_id} className="h-10">
                {branch.branch_name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {errors.branch_id ? <p className="text-sm text-destructive">{errors.branch_id}</p> : null}
      </Field.Root>

      {access}
    </Form>
  );
}
