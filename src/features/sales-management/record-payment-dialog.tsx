"use client";

import { Field } from "@base-ui/react/field";
import { Form } from "@base-ui/react/form";
import { useRef, useState } from "react";
import { ArrowLeftRightIcon, BanknoteIcon, CreditCardIcon, LandmarkIcon, OctagonAlertIcon, QrCodeIcon, SmartphoneIcon, type LucideIcon } from "lucide-react";
import { AppDialog } from "@/components/shared/app-dialog";
import { PendingButton } from "@/components/shared/pending-button";
import { RequiredMark, TextField } from "@/components/shared/text-field";
import { notify } from "@/components/shared/toaster";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CurrencySwitch } from "@/components/shared/currency-switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useFinanceRows } from "@/components/layout/finance-rows-provider";
import { accountsFor } from "@/features/item-management/rules";
import { formatMoney } from "@/lib/money";
import type { Currency } from "@/lib/types/financial-accounts";
import type { PaymentMethod } from "@/lib/types/sales";
import { usePending } from "@/lib/use-pending";
import { useTransientDialog } from "@/lib/use-transient-dialog";
import { fill, labels, messages, paymentDialog, statusLabels } from "./content";
import { customerDisplayName } from "./queries";
import { LIMITS, TODAY, convertAmount, otherCurrencyTotal, parseMoney, round2, usdEquivalent } from "./rules";
import { useSalesRows } from "./sales-rows-provider";
import { recordInvoicePaymentAction } from "./actions";
import { useViewer } from "./use-viewer";

/** `n` tells one opening from the next, so each starts with an empty form */
export type PaymentDialogState = { invoice_id: string; opener: HTMLElement | null; n: number } | null;

export function usePaymentDialog() {
  const [state, setState] = useTransientDialog<PaymentDialogState>(null);
  const openings = useRef(0);
  return {
    state,
    open: (invoice_id: string, opener: HTMLElement | null) => {
      openings.current += 1;
      setState({ invoice_id, opener, n: openings.current });
    },
    close: () => setState(null),
  };
}

export type PaymentDialogController = ReturnType<typeof usePaymentDialog>;

const methodIcons: Record<PaymentMethod, LucideIcon> = { CASH: BanknoteIcon, KHQR: QrCodeIcon, ABA: LandmarkIcon, WING: SmartphoneIcon, CARD: CreditCardIcon, OTHER: ArrowLeftRightIcon };
const methodLabel: Record<PaymentMethod, string> = {
  CASH: paymentDialog.cash,
  KHQR: paymentDialog.khqr,
  ABA: paymentDialog.aba,
  WING: paymentDialog.wing,
  CARD: paymentDialog.card,
  OTHER: paymentDialog.other,
};
// The ways a customer pays here (ABA is shown as Bank transfer); a payment already recorded as Wing still shows its own name
const METHODS: PaymentMethod[] = ["KHQR", "CASH", "ABA", "CARD", "OTHER"];

export function appliedAmount(amount: number, from: Currency, to: Currency, rate: number): number {
  if (from === to) return amount;
  return from === "USD" ? otherCurrencyTotal(amount, "USD", rate).amount : usdEquivalent(amount, "KHR", rate);
}

/**
 * The whole balance, written in the currency the customer pays with, so the cashier needs no calculator. Dollars to riel is the
 * invoice's own conversion, which turns back into exactly the same dollars. Riel to dollars is the most dollars that don't
 * overpay (a cent is about ៛41, so a few riel can be left).
 */
export function fullBalanceIn(balance: number, invoiceCurrency: Currency, currency: Currency, rate: number): number {
  if (currency === invoiceCurrency) return balance;
  if (currency === "KHR") return convertAmount(balance, "USD", rate);
  let usd = Math.floor((balance / rate) * 100) / 100;
  while (usd > 0 && appliedAmount(usd, "USD", "KHR", rate) > balance) usd = round2(usd - 0.01);
  return usd;
}

export function RecordPaymentDialog({ controller }: { controller: PaymentDialogController }) {
  const [last, setLast] = useState<PaymentDialogState>(controller.state);
  if (controller.state && controller.state !== last) setLast(controller.state);
  const shown = controller.state ?? last;
  const { rows } = useSalesRows();
  const invoice = shown ? rows.invoices.find((row) => row.invoice_id === shown.invoice_id) : undefined;
  if (!shown || !invoice) return null;
  const opener = shown.opener;
  const open = controller.state !== null;
  return (
    <PaymentShell
      key={shown.n}
      invoice_id={shown.invoice_id}
      open={open}
      onClose={controller.close}
      finalFocus={() => (opener && opener.isConnected && opener.offsetParent !== null ? opener : true)}
    />
  );
}

type Errors = { payment_date?: string; amount?: string; account?: string; method?: string };

function PaymentShell({ invoice_id, open, onClose, finalFocus }: { invoice_id: string; open: boolean; onClose: () => void; finalFocus: () => HTMLElement | boolean }) {
  const { rows, reload } = useSalesRows();
  const { rows: finance } = useFinanceRows();
  const viewer = useViewer(null);
  const { pending, run } = usePending(0);
  const invoice = rows.invoices.find((row) => row.invoice_id === invoice_id)!;
  const customer = rows.customers.find((row) => row.customer_id === invoice.customer_id);
  const rate = viewer.rate;
  // The balance this dialog was opened with: what the invoice owes in its own currency
  const [balance] = useState(invoice.balance_due);
  const decimals = (c: Currency) => (c === "USD" ? 2 : 0);
  const asText = (value: number, c: Currency) => (c === "USD" ? value.toFixed(2) : String(value));

  const [date, setDate] = useState(TODAY);
  const [currency, setCurrency] = useState<Currency>(invoice.currency);
  const [amount, setAmount] = useState(asText(balance, invoice.currency));
  // Until the cashier types an amount, the field follows the currency they pick: the full balance in it
  const [typed, setTyped] = useState(false);
  const [accountPick, setAccountPick] = useState("");
  const [method, setMethod] = useState<PaymentMethod | "">("");
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [answer, setAnswer] = useState<string | null>(null);

  const accounts = accountsFor(finance.accounts, invoice.branch_id, currency);
  const account = accounts.some((row) => row.financial_account_id === accountPick) ? accountPick : "";
  const amountValue = parseMoney(amount, decimals(currency));
  const applied = amountValue !== null && amountValue > 0 ? appliedAmount(amountValue, currency, invoice.currency, rate) : null;
  const over = applied !== null && applied > balance;
  const after = applied !== null && !over ? round2(balance - applied) : null;
  const balanceText = formatMoney(balance, invoice.currency);
  const overText = over ? fill(messages.paymentExceeds, { balance_due: balanceText }) : undefined;
  const fullHere = fullBalanceIn(balance, invoice.currency, currency, rate);
  const fullText = formatMoney(fullHere, currency);
  const showEstimate = currency !== invoice.currency && balance > 0 && rate > 0;
  function chooseCurrency(next: Currency) {
    setCurrency(next);
    if (!typed) setAmount(asText(fullBalanceIn(balance, invoice.currency, next, rate), next));
  }

  function submit(form: HTMLElement) {
    if (pending || over) return;
    const next: Errors = {};
    if (date === "") next.payment_date = fill(messages.fieldRequired, { field: paymentDialog.fieldDate });
    else if (date > TODAY) next.payment_date = messages.paymentInFuture;
    if (amountValue === null || !(amountValue > 0)) next.amount = fill(messages.fieldRequired, { field: paymentDialog.fieldAmount });
    if (account === "") next.account = fill(messages.fieldRequired, { field: paymentDialog.fieldAccount });
    if (method === "") next.method = fill(messages.fieldRequired, { field: paymentDialog.fieldMethod });
    if (next.payment_date || next.amount || next.account || next.method) {
      setErrors(next);
      const first = next.payment_date ? '[name="payment_date"]' : next.amount ? '[name="amount"]' : next.account ? '[data-field="financial_account_id"]' : '[data-field="payment_method"]';
      form.querySelector<HTMLElement>(first)?.focus();
      return;
    }
    setErrors({});
    setAnswer(null);
    run(async () => {
      const result = await recordInvoicePaymentAction(invoice.invoice_id, {
        payment_date: date,
        amount: amountValue!,
        currency,
        payment_method: method as PaymentMethod,
        financial_account_id: account,
        reference: reference.trim() || undefined,
        notes: notes.trim() || undefined,
      });
      if (!result.ok) {
        setAnswer(result.message);
        return;
      }
      await reload();
      const became = statusLabels[result.data.invoice.status];
      notify({ title: fill(messages.paymentRecorded, { invoice_number: invoice.invoice_number, status: became }) });
      onClose();
    });
  }

  return (
    <AppDialog
      icon={<BanknoteIcon />}
      closeLabel={labels.close}
      open={open}
      onOpenChange={(next) => !next && !pending && onClose()}
      pending={pending}
      finalFocus={finalFocus}
      className="sm:max-w-lg"
      title={paymentDialog.title}
      description={fill(paymentDialog.detail, { invoice_number: invoice.invoice_number, customer_name: customer ? customerDisplayName(customer) : "", balance: balanceText })}
      footer={
        <>
          <Button type="button" variant="outline" className="h-10 px-4" disabled={pending} onClick={onClose}>
            {paymentDialog.cancel}
          </Button>
          <PendingButton type="button" compact pending={pending} disabled={over} onClick={() => submit(document.getElementById("payment-form")!)}>
            {paymentDialog.record}
          </PendingButton>
        </>
      }
    >
      <Form
        id="payment-form"
        onSubmit={(event) => {
          event.preventDefault();
          submit(event.currentTarget);
        }}
        className="flex flex-col gap-4"
      >
        {answer ? (
          <p role="alert" data-tone="error" data-slot="payment-answer" className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm">
            <OctagonAlertIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-destructive" />
            {answer}
          </p>
        ) : null}
        <div className="flex flex-col gap-1.5">
          <div className="flex items-baseline gap-2">
            <label htmlFor="payment-date" className="text-sm font-medium">
              {paymentDialog.paymentDate}
            </label>
            <RequiredMark />
          </div>
          <Input
            id="payment-date"
            name="payment_date"
            type="date"
            max={TODAY}
            aria-required="true"
            aria-invalid={errors.payment_date ? true : undefined}
            value={date}
            disabled={pending}
            onChange={(event) => {
              setDate(event.target.value);
              setErrors((previous) => ({ ...previous, payment_date: undefined }));
            }}
            className="h-10 px-3 text-sm md:text-sm"
          />
          {errors.payment_date ? <p className="text-sm text-destructive">{errors.payment_date}</p> : null}
        </div>
        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto]">
          <TextField
            name="amount"
            compact
            label={paymentDialog.amount}
            aria-required="true"
            inputMode="decimal"
            autoComplete="off"
            value={amount}
            disabled={pending}
            error={errors.amount ?? overText}
            onChange={(event) => {
              setAmount(event.target.value);
              setTyped(true);
              setErrors((previous) => ({ ...previous, amount: undefined }));
            }}
          />
          <Field.Root name="currency" disabled={pending} className="flex flex-col items-stretch gap-1.5">
            <Field.Label className="text-sm font-medium" nativeLabel={false} render={<span id="payment-currency-label" />}>
              {paymentDialog.currency}
            </Field.Label>
            <CurrencySwitch labelledBy="payment-currency-label" value={currency} disabled={pending} onChange={chooseCurrency} names={{ USD: labels.usd, KHR: labels.khr }} className="w-40" />
          </Field.Root>
        </div>
        {showEstimate ? (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground" data-slot="payment-estimate">
            <span>{fill(paymentDialog.estimate, { balance: balanceText, amount: fullText, rate: formatMoney(rate, "KHR") })}</span>
            <button
              type="button"
              disabled={pending || fullHere <= 0}
              onClick={() => {
                setAmount(asText(fullHere, currency));
                setTyped(true);
                setErrors((previous) => ({ ...previous, amount: undefined }));
              }}
              className="rounded-md px-2 py-1 font-medium text-primary underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50"
            >
              {fill(paymentDialog.useFull, { amount: fullText })}
            </button>
          </div>
        ) : null}
        {after !== null ? (
          <p className="text-sm text-muted-foreground" data-slot="balance-after">
            {fill(after === 0 ? messages.balanceAfter.paid : messages.balanceAfter.plain, { amount: formatMoney(after, invoice.currency) })}
          </p>
        ) : null}
        <Field.Root name="financial_account_id" disabled={pending} className="flex flex-col items-stretch gap-1.5">
          <div className="flex items-baseline gap-2">
            <Field.Label className="text-sm font-medium">{paymentDialog.paidInto}</Field.Label>
            <RequiredMark />
          </div>
          <Select
            value={account === "" ? null : account}
            items={accounts.map((row) => ({ value: row.financial_account_id, label: row.account_name }))}
            onValueChange={(next) => {
              if (next === null || next === "") return;
              setAccountPick(String(next));
              setErrors((previous) => ({ ...previous, account: undefined }));
            }}
          >
            <SelectTrigger data-size="field" data-field="financial_account_id" className="h-10 w-full" aria-invalid={errors.account ? true : undefined} aria-required="true">
              <SelectValue placeholder={paymentDialog.choosePaidInto} />
            </SelectTrigger>
            <SelectContent alignItemWithTrigger={false}>
              {accounts.map((row) => (
                <SelectItem key={row.financial_account_id} value={row.financial_account_id} className="min-h-10">
                  {row.account_name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {errors.account ? <p className="text-sm text-destructive">{errors.account}</p> : null}
        </Field.Root>
        <Field.Root name="payment_method" disabled={pending} className="flex flex-col gap-1.5">
          <div className="flex items-baseline gap-2">
            <Field.Label className="text-sm font-medium" nativeLabel={false} render={<span id="payment-method-label" />}>
              {paymentDialog.method}
            </Field.Label>
            <RequiredMark />
          </div>
          <Select
            value={method === "" ? null : method}
            items={METHODS.map((value) => ({ value, label: methodLabel[value] }))}
            onValueChange={(next) => {
              if (next === null) return;
              setMethod(next as PaymentMethod);
              setErrors((previous) => ({ ...previous, method: undefined }));
            }}
          >
            <SelectTrigger data-size="field" data-field="payment_method" aria-labelledby="payment-method-label" className="h-10 w-full" aria-invalid={errors.method ? true : undefined} aria-required="true" disabled={pending}>
              <SelectValue placeholder={paymentDialog.chooseMethod} />
            </SelectTrigger>
            <SelectContent alignItemWithTrigger={false}>
              {METHODS.map((value) => {
                const Icon = methodIcons[value];
                return (
                  <SelectItem key={value} value={value} className="min-h-10">
                    <Icon aria-hidden="true" className="size-4 text-muted-foreground" />
                    {methodLabel[value]}
                  </SelectItem>
                );
              })}
            </SelectContent>
          </Select>
          {errors.method ? <p className="text-sm text-destructive">{errors.method}</p> : null}
        </Field.Root>
        <TextField
          name="reference_number"
          compact
          label={paymentDialog.reference}
          optionalLabel={paymentDialog.optional}
          maxLength={LIMITS.referenceNumber}
          autoComplete="off"
          value={reference}
          disabled={pending}
          onChange={(event) => setReference(event.target.value)}
        />
        <Field.Root name="notes" disabled={pending} className="flex flex-col items-stretch gap-1.5">
          <div className="flex items-baseline gap-2">
            <Field.Label className="text-sm font-medium">{paymentDialog.notes}</Field.Label>
            <Field.Description className="text-sm text-muted-foreground">{paymentDialog.optional}</Field.Description>
          </div>
          <Field.Control render={<Textarea name="notes" autoComplete="off" rows={2} className="min-h-16" value={notes} disabled={pending} onChange={(event) => setNotes(event.target.value)} />} />
        </Field.Root>
      </Form>
    </AppDialog>
  );
}
