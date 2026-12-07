"use client";

import { useEffect, useRef, useState } from "react";
import { BanknoteIcon, SparklesIcon } from "lucide-react";
import { AppDialog } from "@/components/shared/app-dialog";
import { PendingButton } from "@/components/shared/pending-button";
import { TextField } from "@/components/shared/text-field";
import { notify } from "@/components/shared/toaster";
import { Button } from "@/components/ui/button";
import { formatDay as formatDate, phnomPenhDay } from "@/lib/format";
import { displayedStatus, statusFor } from "@/lib/finance-figures";
import { decimalsOf, convert, formatMoney } from "@/lib/money";
import { useBusinessRows } from "@/components/layout/business-rows-provider";
import type { Bill, BillPayment, PaymentMethod } from "@/lib/types/bills";
import type { Currency } from "@/lib/types/financial-accounts";
import type { AccountResponse } from "@/lib/api/banking";
import type { PaymentCandidate } from "@/lib/api/financial-records";
import { AccountPicker } from "./account-picker";
import { billName } from "./bill-row";
import { ChoiceField } from "./choice-field";
import { billForm, fill, labels, payments as copy, statusLabels } from "./content";
import { paymentAmount } from "./payment-amount";
import { LIMITS, defaultMethod, paymentIssues, parseAmount, type PaymentIssue } from "./rules";
import { useViewer } from "./use-viewer";
import { listPaymentAccountsAction, listPaymentCandidatesAction, ocrPaymentSlipAction, recordBillPaymentAction, updateBillPaymentAction } from "./actions";
import { slipValues } from "./ai-drafts";

const METHODS: PaymentMethod[] = ["CASH", "BANK_TRANSFER", "WALLET", "CHEQUE"];
const CURRENCIES: Currency[] = ["USD", "KHR"];

const plain = (amount: number, currency: Currency) => amount.toFixed(decimalsOf(currency));

export function PaymentDialog({ bill, payment, onClose, onChanged }: { bill: Bill; payment?: BillPayment; onClose: () => void; onChanged?: () => void }) {
  const viewer = useViewer(null);
  const [remoteAccounts, setRemoteAccounts] = useState<AccountResponse[]>([]);
  const [accountsLoading, setAccountsLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const editing = payment !== undefined;
  useEffect(() => {
    let active = true;
    void listPaymentAccountsAction().then((result) => {
      if (!active) return;
      if (result.ok) setRemoteAccounts(result.data);
      else notify({ title: result.message, tone: "error" });
      setAccountsLoading(false);
    }).catch(() => {
      if (!active) return;
      setAccountsLoading(false);
      notify({ title: copy.accountsFailed, tone: "error" });
    });
    return () => { active = false; };
  }, []);
  const accounts = remoteAccounts.filter((account) => account.is_active && (viewer.scope.locked ? account.branch_id === viewer.scope.branch_id || account.is_business_wide : true)).map((account) => ({
    financial_account_id: account.financial_account_id,
    business_id: bill.business_id,
    account_name: account.account_name,
    account_type: account.account_type,
    currency: account.currency,
    current_balance: account.current_balance,
    is_business_wide: account.is_business_wide,
    account_number_last4: null,
    is_active: account.is_active,
    branch_id: account.branch_id ?? null,
  }));
  const ceiling = bill.balance_due + (payment?.status === "ACTIVE" && payment.original_currency === bill.currency ? payment.original_amount : 0);
  const others = bill.total_amount - bill.balance_due > (payment?.status === "ACTIVE" ? payment.original_amount : 0);

  const firstAccount = () => {
    const fitting = accounts.filter((account) => account.is_business_wide || account.branch_id === bill.branch_id);
    return (fitting.find((account) => account.currency === bill.currency) ?? fitting[0])?.financial_account_id ?? "";
  };
  const [date, setDate] = useState(payment?.payment_date ?? phnomPenhDay(new Date()));
  const [amount, setAmount] = useState(plain(editing ? payment.original_amount : ceiling, editing ? payment.original_currency : bill.currency));
  const [currency, setCurrency] = useState<Currency>(payment?.original_currency ?? bill.currency);
  const [accountId, setAccountId] = useState(payment?.financial_account_id ?? firstAccount());
  const selectedAccountId = accountId || firstAccount();
  const account = accounts.find((row) => row.financial_account_id === selectedAccountId) ?? null;
  const [method, setMethod] = useState<PaymentMethod>(payment?.payment_method ?? defaultMethod(account?.account_type ?? "BANK_ACCOUNT"));
  const [reference, setReference] = useState(payment?.reference_number ?? "");
  const [candidates, setCandidates] = useState<PaymentCandidate[]>([]);
  const [linkedId, setLinkedId] = useState("");
  const linked = candidates.find((row) => row.transaction_id === linkedId) ?? null;
  const slipInput = useRef<HTMLInputElement>(null);
  const [scanning, setScanning] = useState(false);
  const { rows: sharedRows } = useBusinessRows();
  const rate = sharedRows.business?.exchange_rate || 0;

  useEffect(() => {
    if (editing || !selectedAccountId) return;
    let active = true;
    void listPaymentCandidatesAction(bill.bill_id, selectedAccountId).then((result) => {
      if (active) setCandidates(result.ok ? result.data : []);
    }).catch(() => {
      if (active) setCandidates([]);
    });
    return () => { active = false; };
  }, [editing, bill.bill_id, selectedAccountId]);

  const onLink = (id: string) => {
    setLinkedId(id);
    const picked = candidates.find((row) => row.transaction_id === id);
    if (!picked) return;
    setAmount(plain(picked.amount, picked.currency as Currency));
    setCurrency(picked.currency as Currency);
    setDate(picked.transaction_date);
  };

  const onSlipSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setScanning(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await ocrPaymentSlipAction(formData);
      if (!res.ok) {
        notify({ title: copy.slipFailed, text: res.message || undefined, tone: "error" });
        return;
      }
      // The AI service returns the read fields under `extracted_data`
      const read = slipValues(res.data?.extracted_data);
      if (read.amount) setAmount(read.amount);
      if (read.currency) setCurrency(read.currency);
      if (read.payment_date) setDate(read.payment_date);
      if (read.reference_number) setReference(read.reference_number);
      if (Object.keys(read).length > 0) notify({ title: copy.slipFilled, text: copy.slipCheck });
      else notify({ title: copy.slipNothing, tone: "warning" });
    } catch {
      notify({ title: copy.slipFailed, tone: "error" });
    } finally {
      setScanning(false);
    }
  };

  const funds = account ? account.current_balance + (payment?.status === "ACTIVE" && payment.financial_account_id === account.financial_account_id ? payment.original_amount : 0) : 0;
  const issues = paymentIssues({ payment_date: date, amount, currency, reference, bill, ceiling, account, funds, today: phnomPenhDay(new Date()), rate }); // today as it is now: a tab left open past midnight still accepts today
  const branchName = (id: string | null | undefined) => viewer.branches.find((branch) => branch.branch_id === id)?.branch_name ?? "";
  const has = (field: PaymentIssue["field"]) => issues.find((issue) => issue.field === field);

  const textOf = (issue: PaymentIssue | undefined): string | undefined => {
    if (!issue) return undefined;
    switch (issue.code) {
      case "FUTURE_DATE":
        return copy.futureDate;
      case "BEFORE_BILL_DATE":
        return fill(copy.beforeBill, { date: bill.bill_date ? formatDate(bill.bill_date) : "" });
      case "TOO_LARGE":
        return billForm.tooLarge;
      case "TOO_LONG":
        return billForm.tooLong;
      case "PAYMENT_TOO_LARGE":
        return others ? fill(copy.tooLargeBalance, { amount: formatMoney(ceiling, bill.currency) }) : fill(copy.tooLargeTotal, { amount: formatMoney(bill.total_amount, bill.currency) });
      case "INSUFFICIENT_FUNDS":
        return fill(copy.insufficient, { amount: formatMoney(funds, account?.currency ?? "USD") });
      case "ACCOUNT_WRONG_BRANCH":
        return fill(copy.wrongBranch, { account_branch: account?.is_business_wide ? labels.businessWide : branchName(account?.branch_id), bill_branch: branchName(bill.branch_id) });
      case "INACTIVE":
        return copy.inactiveAccount;
      case "REQUIRED":
        return issue.field === "financial_account_id" ? copy.chooseAccount : fill(billForm.enter, { field: issue.field === "payment_date" ? "payment date" : "amount" });
      default:
        return fill(billForm.enter, { field: "amount" });
    }
  };

  const value = parseAmount(amount, currency);
  const valid = issues.length === 0 && value !== null && (currency === bill.currency || rate > 0);
  const inBill = value === null ? 0 : convert(value, currency, bill.currency, rate);
  const left = Math.max(0, Math.round((ceiling - inBill) * 100) / 100);
  const after = valid ? statusFor(bill.total_amount, bill.total_amount - left, bill.currency) : null;
  const current = displayedStatus(bill);
  // The bill's status after the payment is the displayed one: a payment on a past-due bill that leaves a balance reads Overdue
  const afterShown = after ? displayedStatus({ ...bill, status: after, balance_due: left }) : null;
  const afterText = afterShown ? statusLabels[afterShown] : "";
  const other: Currency = currency === "USD" ? "KHR" : "USD";
  const pending = saving || accountsLoading;

  const submit = async () => {
    if (!valid || !account || value === null) return;
    if (currency !== account.currency) {
      notify({ title: "Payment amount currency must match the selected account currency.", tone: "error" });
      return;
    }
    setSaving(true);
    try {
      const body = { payment_date: date, amount: value, financial_account_id: account.financial_account_id, payment_method: method, reference_number: reference.trim() || null, ...(linked ? { existing_transaction_id: linked.transaction_id } : {}) };
      const result = payment ? await updateBillPaymentAction(payment.bill_payment_id, body) : await recordBillPaymentAction(bill.bill_id, body);
      if (!result.ok) {
        notify({ title: result.message, tone: "error" });
        return;
      }
          const name = billName(bill);
          const paidText = paymentAmount(value, currency, payment?.exchange_rate ?? rate, [bill.currency, account.currency]).text;
          if (payment) notify({ title: copy.updated.title, text: fill(copy.updated.text, { bill: name, date: formatDate(date), amount: formatMoney(left, bill.currency), status: afterText }) });
          else if (after === "PAID") notify({ title: copy.recordedPaid.title, text: fill(copy.recordedPaid.text, { bill: name, amount: paidText, account: account.account_name }) });
          else notify({ title: copy.recordedPartial.title, text: fill(copy.recordedPartial.text, { bill: name, status: afterText, amount: paidText, account: account.account_name, left: formatMoney(left, bill.currency) }) });
          onClose();
      onChanged?.();
    } catch (error) {
      notify({ title: error instanceof Error ? error.message : "The payment could not be saved.", tone: "error" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppDialog
      icon={<BanknoteIcon />}
      open
      onOpenChange={(next) => !next && onClose()}
      pending={pending}
      closeLabel={labels.close}
      title={editing ? copy.editDialog.title : copy.dialog.title}
      description={editing ? fill(copy.editDialog.subtitle, { bill: billName(bill), supplier: bill.supplier_name, date: formatDate(payment.payment_date) }) : fill(copy.dialog.subtitle, { bill: billName(bill), supplier: bill.supplier_name, balance: formatMoney(ceiling, bill.currency) })}
      className="sm:max-w-lg"
      footer={
        <>
          {issues.length > 0 ? (
            <p role="status" className="mr-auto self-center text-sm text-destructive">
              {fill(editing ? (issues.length === 1 ? copy.fixEditField : copy.fixEditFields) : issues.length === 1 ? copy.fixField : copy.fixFields, { n: issues.length })}
            </p>
          ) : null}
          <Button type="button" variant="outline" className="h-10 px-4" disabled={pending} onClick={onClose}>
            {labels.cancel}
          </Button>
          <PendingButton type="button" compact pending={pending} disabled={!valid} onClick={submit}>
            {editing ? copy.saveEdit : copy.record}
          </PendingButton>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex items-center justify-between sm:col-span-2">
          <input ref={slipInput} type="file" accept="image/*,application/pdf" className="hidden" onChange={onSlipSelected} />
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 gap-1.5 text-xs text-muted-foreground"
            disabled={scanning}
            onClick={() => slipInput.current?.click()}
          >
            <SparklesIcon className="size-3.5 text-primary" />
            {scanning ? "Scanning slip..." : "Auto-fill from payment slip"}
          </Button>
        </div>
        <TextField name="payment_date" label={copy.date} type="date" compact aria-required="true" value={date} error={textOf(has("payment_date"))} onChange={(event) => setDate(event.target.value)} />
        <div className="flex gap-2">
          <TextField
            name="original_amount"
            label={copy.amount}
            compact
            inputMode="decimal"
            aria-required="true"
            className="min-w-0 flex-1"
            value={amount}
            error={textOf(has("original_amount"))}
            hint={account && !has("original_amount") ? fill(copy.available, { amount: formatMoney(funds, account.currency) }) : account && has("original_amount")?.code === "INSUFFICIENT_FUNDS" ? fill(copy.available, { amount: formatMoney(funds, account.currency) }) : undefined}
            onChange={(event) => setAmount(event.target.value)}
          />
          <div className="w-24 shrink-0">
            <ChoiceField field="original_currency" label={copy.currency} placeholder={copy.currency} value={currency} options={CURRENCIES.map((c) => ({ value: c, label: c }))} required={false} onChange={(next) => setCurrency(next as Currency)} />
          </div>
        </div>
        <div className="sm:col-span-2">
          <AccountPicker
            accounts={accounts}
            branches={viewer.branches}
            value={selectedAccountId}
            error={textOf(has("financial_account_id"))}
            onChange={(next) => {
              setAccountId(next);
              setLinkedId("");
              const picked = accounts.find((row) => row.financial_account_id === next);
              if (picked && !editing) setMethod(defaultMethod(picked.account_type));
            }}
          />
        </div>
        {!editing && candidates.length > 0 ? (
          <div className="sm:col-span-2">
            <ChoiceField
              field="existing_transaction_id"
              label={copy.booked.label}
              placeholder={copy.booked.placeholder}
              value={linkedId}
              required={false}
              hint={linked ? copy.booked.linked : copy.booked.help}
              options={[{ value: "", label: copy.booked.none }, ...candidates.map((row) => ({ value: row.transaction_id, label: fill(copy.booked.option, { date: formatDate(row.transaction_date), amount: formatMoney(row.amount, row.currency as Currency), description: row.description ? ` · ${row.description}` : "" }) }))]}
              onChange={onLink}
            />
          </div>
        ) : null}
        <ChoiceField field="payment_method" label={copy.method} placeholder={copy.method} value={method} options={METHODS.map((m) => ({ value: m, label: copy.methods[m] }))} onChange={(next) => setMethod(next as PaymentMethod)} />
        <TextField name="reference_number" label={copy.reference} optionalLabel={labels.optional} compact maxLength={LIMITS.reference} value={reference} error={textOf(has("reference_number"))} onChange={(event) => setReference(event.target.value)} />
      </div>
      {valid && account ? (
        <ul data-slot="payment-preview" className="flex flex-col gap-1 rounded-lg bg-muted/40 p-3 text-sm">
          <li>{fill(copy.approx, { amount: formatMoney(convert(value, currency, other, rate), other), rate: rate.toLocaleString("en-US") })}</li>
          <li>
            {viewer.scope.locked
              ? fill(copy.accountAfterManager, { branch: branchName(account.branch_id ?? viewer.scope.branch_id), amount: formatMoney(linked ? funds : funds - convert(value, currency, account.currency, rate), account.currency) })
              : fill(copy.accountAfter, { amount: formatMoney(linked ? funds : funds - convert(value, currency, account.currency, rate), account.currency) })}
          </li>
          <li>{fill(afterShown === current ? copy.billAfterStays : copy.billAfterBecomes, { amount: formatMoney(left, bill.currency), status: afterText })}</li>
        </ul>
      ) : null}
          {currency !== bill.currency && rate <= 0 ? <p role="status" className="mr-auto self-center text-sm text-destructive">A live exchange rate is unavailable, so this payment cannot be validated.</p> : null}
    </AppDialog>
  );
}

