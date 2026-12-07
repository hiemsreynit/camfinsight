"use client";

import { Field } from "@base-ui/react/field";
import { Form } from "@base-ui/react/form";
import { useEffect, useMemo, useRef, useState } from "react";
import { AppDialog } from "@/components/shared/app-dialog";
import { PendingButton } from "@/components/shared/pending-button";
import { RequiredMark, TextField } from "@/components/shared/text-field";
import { CurrencySwitch } from "@/components/shared/currency-switch";
import { Button } from "@/components/ui/button";
import type { Currency } from "@/lib/types/financial-accounts";
import { FOCUS } from "@/lib/use-focus";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { Branch } from "@/lib/types/business-and-branches";
import type { WebillConnection } from "@/lib/types/integrations";
import { saveCredentialsAction } from "./actions";
import { connectDialog as copy, connectErrors, labels } from "./content";
import { Notice } from "./notice";
import { ProviderLogo } from "./provider-logo";
import { accountIdError, bankAccountError, branchError, secretKeyError } from "./rules";

export type ConnectState = { key: number; opener: HTMLElement | null } | null;

const FORM_ID = "webill-connect";

type Branches = Pick<Branch, "branch_id" | "branch_name">[];
type Errors = Partial<Record<"client_id" | "client_secret" | "branch_id" | "account_no", string>>;
const FIELD_ORDER = ["client_id", "client_secret", "branch_id", "account_no"] as const;

/** What the service says about an account number is about the field of the chosen currency: it is the one field here */
const fromService = (fields: Record<string, string>): Errors => ({
  ...fields,
  account_no: fields.parent_account_no_usd ?? fields.parent_account_no_khr ?? fields.account_no,
});

export function ConnectDialog({ state, branches, onClose, onConnected }: { state: ConnectState; branches: Branches; onClose: () => void; onConnected: (next: WebillConnection) => void }) {
  // Stays mounted with what it last showed, so base-ui can return focus as it closes
  const [last, setLast] = useState(state);
  if (state && state !== last) setLast(state);
  const shown = state ?? last;
  if (!shown) return null;
  return <Body key={shown.key} open={state !== null} shown={shown} branches={branches} onClose={onClose} onConnected={onConnected} />;
}

function Body({ open, shown, branches, onClose, onConnected }: { open: boolean; shown: NonNullable<ConnectState>; branches: Branches; onClose: () => void; onConnected: (next: WebillConnection) => void }) {
  const [calling, setCalling] = useState(false);
  const pending = calling;
  const root = useRef<HTMLDivElement>(null);
  const landed = useRef(false);
  const [accountId, setAccountId] = useState("");
  const [secret, setSecret] = useState("");
  const [branchId, setBranchId] = useState("");
  const [currency, setCurrency] = useState<Currency>("USD");
  const [accountNo, setAccountNo] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [notice, setNotice] = useState<string | null>(null);
  // Counts the refusals, so each one moves focus to its notice once it is on screen
  const [refusals, setRefusals] = useState(0);
  const options = useMemo(() => branches.map((branch) => ({ value: branch.branch_id, label: branch.branch_name })), [branches]);

  useEffect(() => {
    if (refusals > 0) root.current?.querySelector<HTMLElement>(FOCUS.alert)?.focus();
  }, [refusals]);

  function focusField(form: HTMLElement, key: (typeof FIELD_ORDER)[number]) {
    form.querySelector<HTMLElement>(key === "branch_id" ? '[data-field="branch_id"]' : `input[name="${key}"]`)?.focus();
  }

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const next: Errors = {
      client_id: accountIdError(accountId),
      client_secret: secretKeyError(secret),
      branch_id: branchError(
        branchId,
        branches.map((branch) => branch.branch_id),
      ),
      account_no: bankAccountError(accountNo),
    };
    setNotice(null);
    setErrors(next);
    const first = FIELD_ORDER.find((key) => next[key]);
    if (first) {
      focusField(form, first);
      return;
    }
    const id = accountId.trim();
    setCalling(true);
    void saveCredentialsAction({
      client_id: id,
      client_secret: secret.trim(),
      branch_id: branchId,
      parent_account_no_usd: currency === "USD" ? accountNo.trim() : null,
      parent_account_no_khr: currency === "KHR" ? accountNo.trim() : null,
    }).then((answer) => {
      setCalling(false);
      if (answer.ok) {
        landed.current = true;
        onConnected(answer.data);
        onClose();
        return;
      }
      if (answer.code === "VALIDATION_FAILED" && answer.data) {
        const fields = fromService(answer.data as Record<string, string>);
        setErrors(fields);
        const failed = FIELD_ORDER.find((key) => fields[key]);
        if (failed) focusField(form, failed);
        return;
      }
      if (answer.code === "CLIENT_ID_TAKEN") {
        setErrors({ client_id: connectErrors.clientIdTaken });
        focusField(form, "client_id");
        return;
      }
      setNotice(answer.code === "WEBILL_ALREADY_CONNECTED" ? connectErrors.alreadyConnected : answer.message);
      setRefusals((count) => count + 1);
    });
  }

  return (
    <AppDialog
      logo={<ProviderLogo provider="webill365" name={labels.webill365} className="h-7" />}
      closeLabel={labels.close}
      open={open}
      onOpenChange={(next) => !next && onClose()}
      pending={pending}
      className="sm:max-w-lg"
      initialFocus={() => root.current?.querySelector<HTMLElement>('input[name="client_id"]') ?? true}
      finalFocus={() => {
        if (landed.current) {
          const heading = Array.from(document.querySelectorAll<HTMLElement>('[data-slot="webill-card"] h3')).find((candidate) => candidate.offsetParent !== null);
          if (heading) return heading;
        }
        const opener = shown.opener;
        return opener && opener.isConnected && opener.offsetParent !== null ? opener : true;
      }}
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
        <Form id={FORM_ID} onSubmit={submit} className="flex flex-col gap-4">
          <TextField
            name="client_id"
            placeholder={copy.accountIdPlaceholder}
            compact
            label={copy.accountId}
            aria-required="true"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            value={accountId}
            disabled={pending}
            error={errors.client_id}
            onChange={(event) => {
              setAccountId(event.target.value);
              setErrors((current) => ({ ...current, client_id: undefined }));
              setNotice(null);
            }}
          />
          <TextField
            name="client_secret"
            placeholder={copy.secretKeyPlaceholder}
            compact
            type="password"
            label={copy.secretKey}
            aria-required="true"
            autoComplete="new-password"
            value={secret}
            disabled={pending}
            error={errors.client_secret}
            onChange={(event) => {
              setSecret(event.target.value);
              setErrors((current) => ({ ...current, client_secret: undefined }));
              setNotice(null);
            }}
          />
          <Field.Root name="branch_id" disabled={pending} className="flex min-w-0 flex-col items-stretch gap-1.5">
            <div className="flex items-baseline gap-2">
              <Field.Label className="text-sm font-medium">{copy.branch}</Field.Label>
              <RequiredMark />
            </div>
            <Select
              value={branchId === "" ? null : branchId}
              items={options}
              onValueChange={(next) => {
                setBranchId(String(next ?? ""));
                setErrors((current) => ({ ...current, branch_id: undefined }));
                setNotice(null);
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
          <Field.Root name="currency" disabled={pending} className="flex min-w-0 flex-col items-stretch gap-1.5">
            <div className="flex items-baseline gap-2">
              <Field.Label className="text-sm font-medium" nativeLabel={false} render={<span id="webill-currency-label" />}>
                {copy.currency}
              </Field.Label>
              <RequiredMark />
            </div>
            <CurrencySwitch labelledBy="webill-currency-label" value={currency} disabled={pending} onChange={setCurrency} names={{ USD: copy.usdName, KHR: copy.khrName }} />
          </Field.Root>
          <TextField
            name="account_no"
            placeholder={copy.accountNumberPlaceholder}
            compact
            label={copy.accountNumber}
            aria-required="true"
            autoComplete="off"
            inputMode="numeric"
            value={accountNo}
            disabled={pending}
            error={errors.account_no}
            onChange={(event) => {
              setAccountNo(event.target.value);
              setErrors((current) => ({ ...current, account_no: undefined }));
            }}
          />
        </Form>
        <p data-slot="connect-help" className="text-sm text-muted-foreground wrap-anywhere">
          {copy.help}
        </p>
      </div>
    </AppDialog>
  );
}
