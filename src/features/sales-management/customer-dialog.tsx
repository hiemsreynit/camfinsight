"use client";

import { Field } from "@base-ui/react/field";
import { Form } from "@base-ui/react/form";
import Link from "next/link";
import { useState } from "react";
import { MailIcon, OctagonAlertIcon, PhoneIcon, UserRoundIcon } from "lucide-react";
import { AppDialog } from "@/components/shared/app-dialog";
import { PendingButton } from "@/components/shared/pending-button";
import { TextField } from "@/components/shared/text-field";
import { notify } from "@/components/shared/toaster";
import { WarningNotice } from "@/components/shared/warning-notice";
import { Button, buttonVariants } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { usePending } from "@/lib/use-pending";
import { cn } from "@/lib/utils";
import { customerDialog, fill, labels, messages } from "./content";
import { customerNameError, emailError, phoneError, type CustomerMatch } from "./rules";
import { useSalesRows } from "./sales-rows-provider";
import type { CustomerDialogController, CustomerDialogState } from "./use-customer-dialog";
import { checkCustomerDuplicateAction, createCustomerAction, updateCustomerAction } from "./actions";

const FORM_ID = "customer-form";


/** Every text value trimmed before it is sent: "  Bob  " is saved as "Bob", and a value of only spaces as empty */
const trimmed = <T extends object>(values: T): T =>
  Object.fromEntries(Object.entries(values).map(([key, value]) => [key, typeof value === "string" ? value.trim() : value])) as T;

export function CustomerDialog({ controller }: { controller: CustomerDialogController }) {
  const [last, setLast] = useState<CustomerDialogState>(controller.state);
  if (controller.state && controller.state !== last) setLast(controller.state);
  const shown = controller.state ?? last;
  const { pending, run } = usePending(0);
  // What the last save answered, tied to the opening that got it, so a new opening starts with no notice
  const [answer, setAnswer] = useState<Answer | null>(null);
  if (!shown) return null;
  const notice = answer && answer.owner === shown ? answer : null;
  const duplicate = notice?.duplicate ?? null;
  const editing = shown.customer_id !== null;
  const opener = shown.opener;
  const open = controller.state !== null;
  const close = () => !pending && controller.close();

  return (
    <AppDialog
      icon={<UserRoundIcon />}
      closeLabel={labels.close}
      open={open}
      onOpenChange={(next) => !next && close()}
      pending={pending}
      finalFocus={() => (opener && opener.isConnected && opener.offsetParent !== null ? opener : true)}
      title={editing ? customerDialog.editTitle : customerDialog.addTitle}
      footer={
        duplicate ? (
          <>
            <Button type="button" variant="outline" className="h-10 px-4" disabled={pending} onClick={close}>
              {customerDialog.cancel}
            </Button>
            <Link
              href={`/sales/customers/${duplicate.match.customer.customer_id}`}
              className={cn(buttonVariants({ variant: "outline" }), "h-10 px-4")}
              aria-disabled={pending || undefined}
              tabIndex={pending ? -1 : undefined}
            >
              {customerDialog.openExisting}
            </Link>
            <PendingButton compact form={FORM_ID} pending={pending} data-force="true">
              {customerDialog.saveAnyway}
            </PendingButton>
          </>
        ) : (
          <>
            <Button type="button" variant="outline" className="h-10 px-4" disabled={pending} onClick={close}>
              {customerDialog.cancel}
            </Button>
            <PendingButton compact form={FORM_ID} pending={pending}>
              {customerDialog.save}
            </PendingButton>
          </>
        )
      }
    >
      <CustomerForm
        key={`${shown.customer_id ?? "new"}-${open ? "open" : "closed"}`}
        customer_id={shown.customer_id}
        pending={pending}
        run={run}
        notice={notice}
        answer={(next) => setAnswer(next === null ? null : { ...next, owner: shown })}
        onDone={controller.close}
      />
    </AppDialog>
  );
}

type Errors = { customer_name?: string; phone_number?: string; email?: string };

type Answer = { owner: object; duplicate?: { match: CustomerMatch; value: string }; formError?: string };

function CustomerForm({
  customer_id,
  pending,
  run,
  notice,
  answer,
  onDone,
}: {
  customer_id: string | null;
  pending: boolean;
  run: (action: () => void) => void;
  notice: Answer | null;
  answer: (next: Omit<Answer, "owner"> | null) => void;
  onDone: () => void;
}) {
  const { rows, reload } = useSalesRows();
  const current = customer_id === null ? undefined : rows.customers.find((customer) => customer.customer_id === customer_id);
  const [values, setValues] = useState({
    customer_name: current?.customer_name ?? "",
    phone_number: current?.phone_number ?? "",
    email: current?.email ?? "",
    address: current?.address ?? "",
  });
  const [errors, setErrors] = useState<Errors>({});
  const duplicate = notice?.duplicate ?? null;
  const formError = notice?.formError ?? null;

  const change = (field: keyof typeof values) => (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setValues((previous) => ({ ...previous, [field]: event.target.value }));
    setErrors((previous) => ({ ...previous, [field]: undefined }));
    answer(null);
  };

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const force = duplicate !== null;
    const next: Errors = {
      customer_name: customerNameError(values.customer_name),
      phone_number: phoneError(values.phone_number),
      email: emailError(values.email),
    };
    if (next.customer_name || next.phone_number || next.email) {
      setErrors(next);
      const first = next.customer_name ? "customer_name" : next.phone_number ? "phone_number" : "email";
      form.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
      return;
    }
    setErrors({});
    if (!force) answer(null);
    run(async () => {
      if (customer_id !== null && current?.anonymized_at) {
        answer({ formError: messages.customerAnonymized });
        return;
      }
      if (!force) {
        const dupRes = await checkCustomerDuplicateAction({
          phone_number: values.phone_number || undefined,
          email: values.email || undefined,
          exclude_customer_id: customer_id ?? undefined,
        });
        if (!dupRes.ok) {
          answer({ formError: dupRes.message || messages.saveFailed });
          return;
        }
        if (dupRes.data.is_duplicate && dupRes.data.existing_customer) {
          const existing = dupRes.data.existing_customer;
          const matchedOn = dupRes.data.matched_field === "email" ? "email" : "phone";
          const val = matchedOn === "phone" ? values.phone_number.trim() : values.email.trim();
          answer({ duplicate: { match: { matched_on: matchedOn, customer: existing }, value: val } });
          return;
        }
      }
      if (customer_id === null) {
        const res = await createCustomerAction(trimmed(values), force);
        if (!res.ok) {
          if (res.code === "DUPLICATE_CUSTOMER" || res.code === "CONFLICT") {
            answer({ formError: res.message || messages.saveFailed });
            return;
          }
          answer({ formError: res.message || messages.saveFailed });
          return;
        }
        await reload();
        notify({ title: messages.customerAdded });
      } else {
        const res = await updateCustomerAction(customer_id, trimmed(values));
        if (!res.ok) {
          answer({ formError: res.message || messages.saveFailed });
          return;
        }
        await reload();
        notify({ title: messages.customerUpdated });
      }
      onDone();
    });
  }

  return (
    <Form id={FORM_ID} onSubmit={submit} className="flex flex-col gap-4">
      {customer_id !== null ? <p className="text-sm text-muted-foreground">{messages.sentInvoicesKeep}</p> : null}
      {formError ? (
        <p role="alert" data-tone="error" className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm">
          <OctagonAlertIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-destructive" />
          {formError}
        </p>
      ) : null}
      {duplicate ? (
        <WarningNotice>
          <p className="text-sm" data-slot="duplicate">
            {fill(messages.duplicateCustomer, { value: duplicate.value, customer_name: duplicate.match.customer.customer_name })}
          </p>
        </WarningNotice>
      ) : null}
      <TextField
        name="customer_name"
        icon={UserRoundIcon}
        compact
        label={customerDialog.name}
        placeholder={customerDialog.namePlaceholder}
        aria-required="true"
        autoComplete="off"
        value={values.customer_name}
        disabled={pending}
        error={errors.customer_name}
        onChange={change("customer_name")}
      />
      <TextField
        name="phone_number"
        icon={PhoneIcon}
        compact
        label={customerDialog.phone}
        placeholder={customerDialog.phonePlaceholder}
        inputMode="tel"
        autoComplete="off"
        value={values.phone_number}
        disabled={pending}
        error={errors.phone_number}
        onChange={change("phone_number")}
      />
      <TextField
        name="email"
        icon={MailIcon}
        compact
        label={customerDialog.email}
        placeholder={customerDialog.emailPlaceholder}
        inputMode="email"
        autoComplete="off"
        value={values.email}
        disabled={pending}
        error={errors.email}
        onChange={change("email")}
      />
      <Field.Root name="address" disabled={pending} className="flex flex-col items-stretch gap-1.5">
        <Field.Label className="text-sm font-medium text-foreground">{customerDialog.address}</Field.Label>
        <Field.Control render={<Textarea name="address" autoComplete="off" rows={3} placeholder={customerDialog.addressPlaceholder} className="min-h-20" />} value={values.address} disabled={pending} onChange={change("address")} />
      </Field.Root>
    </Form>
  );
}
