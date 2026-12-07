"use client";

import { useState } from "react";
import { BanIcon, BanknoteIcon, LandmarkIcon, LockIcon, MoreHorizontalIcon, PlusIcon, WalletIcon } from "lucide-react";
import { AppDialog } from "@/components/shared/app-dialog";
import { PendingButton } from "@/components/shared/pending-button";
import { notify } from "@/components/shared/toaster";
import { TextField } from "@/components/shared/text-field";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { useViewer } from "@/components/layout/use-viewer";
import { orderBranches } from "@/lib/branch-helpers";
import { focusFirstInvalid } from "@/lib/form-utils";
import { formatMoney } from "@/lib/money";
import { canAccess } from "@/lib/permissions";
import { useTransientDialog } from "@/lib/use-transient-dialog";
import type { AccountType, Currency } from "@/lib/types/financial-accounts";
import { cn } from "@/lib/utils";
import { SelectField } from "./banking-ui";
import { accountDialog, accountMenu, common, deactivateDialog, fill, m, overview } from "./content";
import { patchFinancialAccount, postDeactivate, postFinancialAccount, postReactivate, type AccountDto } from "./banking-service";
import { ACCOUNT_NAME_MAX, acceptsAmountInput, cleanAmountPaste, convert, emptyAccountForm, parseAmount, validateAccountForm, withAccountType, type AccountFormErrors, type AccountFormValues } from "./rules";
import { useBankingEnv, useBankingMutation } from "./use-banking-api";

const ALL = "__business_wide__";

export function AddAccountButton({ variant = "default" }: { variant?: "default" | "outline" } = {}) {
  const viewer = useViewer(null);
  const [open, setOpen] = useTransientDialog(false);
  if (!viewer.ready) return null;
  if (!canAccess(viewer.user, "banking_owner")) {
    return (
      <Button type="button" variant="outline" aria-disabled="true" tabIndex={-1} className="h-10 cursor-default px-4 text-muted-foreground opacity-60 hover:bg-transparent">
        <LockIcon aria-hidden="true" />
        {overview.addAccount}
      </Button>
    );
  }
  return (
    <>
      <Button type="button" variant={variant} className="h-10 px-4" onClick={() => setOpen(true)}>
        <PlusIcon aria-hidden="true" />
        {overview.addAccount}
      </Button>
      <AccountDialog open={open} onOpenChange={setOpen} account={null} />
    </>
  );
}

const TYPE_LABELS = { BANK_ACCOUNT: accountDialog.typeBank, CASH_TILL: accountDialog.typeTill } as const;
const TYPE_ICONS: Record<AccountType, React.ReactNode> = { BANK_ACCOUNT: <LandmarkIcon aria-hidden="true" />, MOBILE_WALLET: <WalletIcon aria-hidden="true" />, CASH_TILL: <BanknoteIcon aria-hidden="true" /> };

export function AccountDialog({ open, onOpenChange, account }: { open: boolean; onOpenChange: (open: boolean) => void; account: AccountDto | null }) {
  const editing = account !== null;
  const mutation = useBankingMutation();
  return (
    <AppDialog
      icon={<LandmarkIcon />}
      open={open}
      onOpenChange={onOpenChange}
      pending={mutation.pending}
      closeLabel={common.close}
      title={editing ? fill(accountDialog.titleEdit, { account: account.account_name }) : accountDialog.titleAdd}
      className="sm:max-w-xl"
      footer={
        <>
          <Button type="button" variant="outline" className="h-10 px-4" disabled={mutation.pending} onClick={() => onOpenChange(false)}>
            {accountDialog.cancel}
          </Button>
          <PendingButton compact form="account-form" pending={mutation.pending}>
            {editing ? accountDialog.saveChanges : accountDialog.add}
          </PendingButton>
        </>
      }
    >
      {open ? <AccountForm key={account?.financial_account_id ?? "new"} account={account} mutation={mutation} onClose={() => onOpenChange(false)} /> : null}
    </AppDialog>
  );
}

function valuesOf(account: AccountDto | null): AccountFormValues {
  if (!account) return emptyAccountForm();
  return { ...emptyAccountForm(), account_type: account.account_type, account_name: account.account_name, branch_id: account.branch_id ?? "" };
}

function AccountForm({ account, mutation, onClose }: { account: AccountDto | null; mutation: ReturnType<typeof useBankingMutation>; onClose: () => void }) {
  const editing = account !== null;
  const viewer = useViewer(null);
  const { env } = useBankingEnv();
  const { pending, call } = mutation;
  const [values, setValues] = useState<AccountFormValues>(() => valuesOf(account));
  const [errors, setErrors] = useState<AccountFormErrors & { server?: Partial<Record<keyof AccountFormValues, string>> }>({});
  const till = values.account_type === "CASH_TILL";
  const branches = orderBranches(viewer.branches.filter((b) => b.is_active || b.branch_id === account?.branch_id));
  const set = <K extends keyof AccountFormValues>(key: K, value: AccountFormValues[K]) => {
    setValues((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined, server: { ...current.server, [key]: undefined } }));
  };
  const error = (field: keyof AccountFormValues) => (errors[field] ? m[errors[field]!] : errors.server?.[field]);

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const found = validateAccountForm(values, editing);
    if (Object.keys(found).length > 0) {
      setErrors(found);
      focusFirstInvalid(event.currentTarget, found);
      return;
    }
    if (!env) return;
    const form = event.currentTarget;
    const handlers = {
      onOk: (result: { body: { message: string } }) => {
        notify({ title: result.body.message });
        onClose();
      },
      onError: (result: { status: number; body: { code: string; message: string; data: unknown } }) => {
        if (result.body.code === "VALIDATION_FAILED" && result.body.data) {
          const next = result.body.data as Record<string, keyof typeof m>;
          setErrors(Object.fromEntries(Object.entries(next)) as AccountFormErrors);
          focusFirstInvalid(form, next);
        } else if (result.body.code === "ACCOUNT_NAME_TAKEN") setErrors({ server: { account_name: result.body.message } });
        else if (result.body.code === "TILL_EXISTS" || result.body.code === "ACCOUNT_MONTH_OPEN") setErrors({ server: { branch_id: result.body.message } });
        else notify({ title: result.body.message, tone: "error" });
      },
    };
    if (editing) call((e) => patchFinancialAccount(e, account.financial_account_id, { account_name: values.account_name, branch_id: values.branch_id }), handlers);
    // The account type is what the totals and the payment methods use: a bank account, a mobile wallet or a cash till
    else call((e) => postFinancialAccount(e, values), handlers);
  }

  const currency = values.currency;
  const rate = env?.rate ?? null;
  const conversion = (text: string, from: Currency) => {
    const amount = parseAmount(text);
    if (Number.isNaN(amount)) return null;
    const other: Currency = from === "USD" ? "KHR" : "USD";
    const converted = convert(amount, from, other, rate);
    return fill(accountDialog.conversionUsd, { amount: converted === null ? common.noFigure : formatMoney(converted, other), rate: rate === null ? common.noFigure : formatMoney(rate, "KHR", { symbol: false }) });
  };
  const usedByOptions = [...(till ? [] : [{ value: ALL, label: common.businessWideAll }]), ...branches.map((b) => ({ value: b.branch_id, label: b.branch_name }))];

  return (
    <form id="account-form" noValidate onSubmit={submit} className="flex flex-col gap-4">
      {!editing ? (
        <fieldset className="flex flex-col gap-1.5">
          <legend className="mb-1.5 text-sm font-medium">{accountDialog.type}</legend>
          <RadioGroup
            value={values.account_type}
            onValueChange={(next) => {
              setValues((current) => withAccountType(current, next as AccountType));
              setErrors({});
            }}
            className="grid grid-cols-1 gap-2 sm:grid-cols-2"
          >
            {(["BANK_ACCOUNT", "CASH_TILL"] as const).map((type) => (
              <label key={type} className={cn("flex min-h-12 cursor-pointer items-center gap-2 rounded-lg border p-3 text-sm [&_svg]:size-4", values.account_type === type ? "border-primary bg-accent text-accent-foreground" : "bg-card")}>
                {TYPE_ICONS[type]}
                <span className="flex-1">{TYPE_LABELS[type]}</span>
                <RadioGroupItem value={type} aria-label={TYPE_LABELS[type]} />
              </label>
            ))}
          </RadioGroup>
        </fieldset>
      ) : null}
      <TextField name="account_name" label={accountDialog.name} compact maxLength={ACCOUNT_NAME_MAX} aria-required="true" value={values.account_name} error={error("account_name")} hint={values.account_name.length >= ACCOUNT_NAME_MAX ? fill(accountDialog.nameLimit, { max: ACCOUNT_NAME_MAX }) : undefined} disabled={pending} placeholder={accountDialog.namePlaceholder} onChange={(e) => set("account_name", e.target.value)} />
      <SelectField field="branch_id" label={accountDialog.usedBy} placeholder={accountDialog.chooseBranch} value={values.branch_id === "" && !till ? ALL : values.branch_id} options={usedByOptions} hint={m.M12} error={error("branch_id")} disabled={pending} required={till} onChange={(v) => set("branch_id", v === ALL ? "" : v)} />
      {!editing ? (
        <>
          {till ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <AmountField name="opening_balance_usd" label={accountDialog.openingBalanceUsd} currency="USD" value={values.opening_balance_usd} error={error("opening_balance_usd")} hint={conversion(values.opening_balance_usd, "USD")} disabled={pending} onChange={(v) => set("opening_balance_usd", v)} />
              <AmountField name="opening_balance_khr" label={accountDialog.openingBalanceKhr} currency="KHR" value={values.opening_balance_khr} error={error("opening_balance_khr")} hint={conversion(values.opening_balance_khr, "KHR")} disabled={pending} onChange={(v) => set("opening_balance_khr", v)} />
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <SelectField field="currency" label={accountDialog.currency} value={values.currency} options={[{ value: "USD", label: accountDialog.currencyUsd }, { value: "KHR", label: accountDialog.currencyKhr }]} disabled={pending} onChange={(v) => set("currency", v as Currency)} />
              <AmountField name="opening_balance" label={accountDialog.openingBalance} currency={currency} value={values.opening_balance} error={error("opening_balance")} hint={conversion(values.opening_balance, currency)} disabled={pending} onChange={(v) => set("opening_balance", v)} />
            </div>
          )}
        </>
      ) : (
        <p className="text-sm text-muted-foreground">{accountDialog.editNote}</p>
      )}
    </form>
  );
}

function AmountField({ name, label, currency, value, error, hint, disabled, onChange }: { name: string; label: string; currency: Currency; value: string; error?: string; hint: string | null; disabled: boolean; onChange: (value: string) => void }) {
  const [pasteRefused, setPasteRefused] = useState(false);
  return (
    <TextField
      name={name}
      label={label}
      compact
      optionalLabel={accountDialog.optional}
      inputMode="decimal"
      autoComplete="off"
      value={value}
      error={error ?? (pasteRefused ? m.M82 : undefined)}
      hint={error || pasteRefused ? undefined : (hint ?? accountDialog.openingHint)}
      disabled={disabled}
      placeholder={currency === "KHR" ? "0" : "0.00"}
      onChange={(e) => {
        if (!acceptsAmountInput(e.target.value, currency)) return;
        setPasteRefused(false);
        onChange(e.target.value);
      }}
      onPaste={(e) => {
        e.preventDefault();
        const input = e.currentTarget;
        const start = input.selectionStart ?? value.length;
        const end = input.selectionEnd ?? start;
        const next = `${value.slice(0, start)}${cleanAmountPaste(e.clipboardData.getData("text"))}${value.slice(end)}`;
        if (acceptsAmountInput(next, currency)) {
          setPasteRefused(false);
          onChange(next);
        } else setPasteRefused(true);
      }}
    />
  );
}

export function AccountMenu({ account, className }: { account: AccountDto; className?: string }) {
  const viewer = useViewer(null);
  const { pending, call } = useBankingMutation();
  const [edit, setEdit] = useTransientDialog(false);
  const [deactivate, setDeactivate] = useTransientDialog(false);
  if (!canAccess(viewer.user, "banking_owner")) return null;
  const id = account.financial_account_id;
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button type="button" variant="ghost" size="icon" aria-label={fill(common.actionsFor, { name: account.account_name })} className={cn("size-10 shrink-0", className)} />}>
          <MoreHorizontalIcon aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-40">
          <DropdownMenuItem className="h-10" onClick={() => setEdit(true)}>
            {accountMenu.edit}
          </DropdownMenuItem>
          {account.is_active ? (
            <DropdownMenuItem className="h-10" onClick={() => setDeactivate(true)}>
              {accountMenu.deactivate}
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem
              className="h-10"
              disabled={pending}
              onClick={() => call((e) => postReactivate(e, id), { onOk: (result) => notify({ title: result.body.message }) })}
            >
              {accountMenu.reactivate}
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      <AccountDialog open={edit} onOpenChange={setEdit} account={account} />
      <AppDialog
        icon={<BanIcon />}
        iconTone="destructive"
        open={deactivate}
        onOpenChange={setDeactivate}
        pending={pending}
        closeLabel={common.close}
        title={deactivateDialog.title}
        description={fill(m.M24, { account: account.account_name })}
        footer={
          <>
            <Button type="button" variant="outline" className="h-10 px-4" disabled={pending} onClick={() => setDeactivate(false)}>
              {common.cancel}
            </Button>
            <PendingButton
              compact
              type="button"
              pending={pending}
              onClick={() =>
                call((e) => postDeactivate(e, id), {
                  onOk: (result) => {
                    notify({ title: result.body.message });
                    setDeactivate(false);
                  },
                })
              }
            >
              {deactivateDialog.confirm}
            </PendingButton>
          </>
        }
      />
    </>
  );
}

