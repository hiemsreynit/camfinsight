"use client";

import { Field } from "@base-ui/react/field";
import { Form } from "@base-ui/react/form";
import { useEffect, useMemo, useRef, useState } from "react";
import { AppDialog } from "@/components/shared/app-dialog";
import { PendingButton } from "@/components/shared/pending-button";
import { RequiredMark, TextField } from "@/components/shared/text-field";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { Branch } from "@/lib/types/business-and-branches";
import type { BakongConnection } from "@/lib/types/khqr";
import { FOCUS } from "@/lib/use-focus";
import { Notice } from "../webill365-integration/notice";
import { ProviderLogo } from "../shopify-integration/provider-logo";
import { saveBakongAction } from "./actions";
import { connectDialog as copy, labels } from "./content";
import { accountNameError, accountUsernameError, branchError, cityError } from "./rules";

/** `edit` carries the saved connection when the owner changes it */
export type ConnectState = { key: number; opener: HTMLElement | null; edit: BakongConnection | null } | null;

const FORM_ID = "bakong-connect";

type Branches = Pick<Branch, "branch_id" | "branch_name">[];
type Errors = Partial<Record<"account_username" | "account_name" | "merchant_city" | "branch_id", string>>;
const FIELD_ORDER = ["account_username", "account_name", "merchant_city", "branch_id"] as const;

export function ConnectDialog({ state, branches, onClose, onConnected }: { state: ConnectState; branches: Branches; onClose: () => void; onConnected: (next: BakongConnection) => void }) {
  // Stays mounted with what it last showed, so base-ui can return focus as it closes
  const [last, setLast] = useState(state);
  if (state && state !== last) setLast(state);
  const shown = state ?? last;
  if (!shown) return null;
  return <Body key={shown.key} open={state !== null} shown={shown} branches={branches} onClose={onClose} onConnected={onConnected} />;
}

function Body({ open, shown, branches, onClose, onConnected }: { open: boolean; shown: NonNullable<ConnectState>; branches: Branches; onClose: () => void; onConnected: (next: BakongConnection) => void }) {
  const editing = shown.edit;
  const [calling, setCalling] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const [username, setUsername] = useState(editing?.account_username ?? "");
  const [name, setName] = useState(editing?.account_name ?? "");
  const [city, setCity] = useState(editing?.merchant_city ?? "");
  const [branchId, setBranchId] = useState(editing?.branch_id ?? "");
  const [errors, setErrors] = useState<Errors>({});
  const [notice, setNotice] = useState<string | null>(null);
  // Counts the refusals, so each one moves focus to its notice once it is on screen
  const [refusals, setRefusals] = useState(0);
  const options = useMemo(() => branches.map((branch) => ({ value: branch.branch_id, label: branch.branch_name })), [branches]);

  useEffect(() => {
    if (refusals > 0) root.current?.querySelector<HTMLElement>(FOCUS.alert)?.focus();
  }, [refusals]);

  const clear = (key: keyof Errors) => {
    setErrors((current) => ({ ...current, [key]: undefined }));
    setNotice(null);
  };

  function focusField(form: HTMLElement, key: (typeof FIELD_ORDER)[number]) {
    form.querySelector<HTMLElement>(key === "branch_id" ? '[data-field="branch_id"]' : `input[name="${key}"]`)?.focus();
  }

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (calling) return;
    const form = event.currentTarget;
    const next: Errors = {
      account_username: accountUsernameError(username),
      account_name: accountNameError(name),
      merchant_city: cityError(city),
      branch_id: branchError(
        branchId,
        branches.map((branch) => branch.branch_id),
      ),
    };
    setNotice(null);
    setErrors(next);
    const first = FIELD_ORDER.find((key) => next[key]);
    if (first) {
      focusField(form, first);
      return;
    }
    setCalling(true);
    void saveBakongAction({
      account_username: username.trim(),
      account_name: name.trim(),
      merchant_city: city.trim() === "" ? null : city.trim(),
      branch_id: branchId,
    }).then((answer) => {
      setCalling(false);
      if (answer.ok) {
        onConnected(answer.data);
        onClose();
        return;
      }
      if (answer.code === "VALIDATION_FAILED" && answer.fields) {
        const fields = answer.fields as Errors;
        setErrors(fields);
        const failed = FIELD_ORDER.find((key) => fields[key]);
        if (failed) focusField(form, failed);
        return;
      }
      setNotice(answer.message);
      setRefusals((count) => count + 1);
    });
  }

  return (
    <AppDialog
      logo={<ProviderLogo provider="bakong" name={labels.bakong} className="h-9" />}
      closeLabel={labels.close}
      open={open}
      onOpenChange={(next) => !next && onClose()}
      pending={calling}
      className="sm:max-w-lg"
      initialFocus={() => root.current?.querySelector<HTMLElement>('input[name="account_username"]') ?? true}
      finalFocus={() => {
        const opener = shown.opener;
        return opener && opener.isConnected && opener.offsetParent !== null ? opener : true;
      }}
      title={editing ? copy.editTitle : copy.title}
      footer={
        <>
          <Button type="button" variant="outline" className="h-10 px-4" disabled={calling} onClick={onClose}>
            {labels.cancel}
          </Button>
          <PendingButton form={FORM_ID} compact pending={calling}>
            {editing ? copy.save : copy.submit}
          </PendingButton>
        </>
      }
    >
      <div ref={root} className="flex flex-col gap-4">
        {notice ? <Notice>{notice}</Notice> : null}
        <Form id={FORM_ID} onSubmit={submit} className="flex flex-col gap-4">
          <TextField
            name="account_username"
            placeholder={copy.accountUsernamePlaceholder}
            compact
            label={copy.accountUsername}
            hint={copy.accountUsernameHint}
            aria-required="true"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            value={username}
            disabled={calling}
            error={errors.account_username}
            onChange={(event) => {
              setUsername(event.target.value);
              clear("account_username");
            }}
          />
          <TextField
            name="account_name"
            placeholder={copy.accountNamePlaceholder}
            compact
            label={copy.accountName}
            hint={copy.accountNameHint}
            aria-required="true"
            autoComplete="off"
            maxLength={40}
            value={name}
            disabled={calling}
            error={errors.account_name}
            onChange={(event) => {
              setName(event.target.value);
              clear("account_name");
            }}
          />
          <TextField
            name="merchant_city"
            placeholder={copy.cityPlaceholder}
            compact
            label={copy.city}
            optionalLabel={copy.optional}
            hint={copy.cityHint}
            autoComplete="off"
            value={city}
            disabled={calling}
            error={errors.merchant_city}
            onChange={(event) => {
              setCity(event.target.value);
              clear("merchant_city");
            }}
          />
          <Field.Root name="branch_id" disabled={calling} className="flex min-w-0 flex-col items-stretch gap-1.5">
            <div className="flex items-baseline gap-2">
              <Field.Label className="text-sm font-medium">{copy.branch}</Field.Label>
              <RequiredMark />
            </div>
            <Select
              value={branchId === "" ? null : branchId}
              items={options}
              onValueChange={(next) => {
                setBranchId(String(next ?? ""));
                clear("branch_id");
              }}
            >
              <SelectTrigger data-size="field" data-field="branch_id" className="h-10 w-full" aria-invalid={errors.branch_id ? true : undefined} aria-required="true">
                <SelectValue placeholder={copy.branchPlaceholder} />
              </SelectTrigger>
              <SelectContent alignItemWithTrigger={false}>
                {options.map((option) => (
                  <SelectItem key={option.value} value={option.value} className="min-h-10">
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {errors.branch_id ? <p className="text-sm text-destructive">{errors.branch_id}</p> : null}
          </Field.Root>
        </Form>
      </div>
    </AppDialog>
  );
}
