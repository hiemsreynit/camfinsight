"use client";

import { Field } from "@base-ui/react/field";
import { Form } from "@base-ui/react/form";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { AlertTriangleIcon, ArrowLeftRightIcon, BanknoteIcon, CreditCardIcon, LandmarkIcon, QrCodeIcon, SmartphoneIcon, Trash2Icon, type LucideIcon } from "lucide-react";
import { useFinanceRows } from "@/components/layout/finance-rows-provider";
import { useBusinessRows } from "@/components/layout/business-rows-provider";
import { recordSaleAction } from "@/features/sales-management/actions";
import { Fresh } from "@/components/shared/fresh";
import { Money } from "@/components/shared/money";
import { PendingButton } from "@/components/shared/pending-button";
import { RequiredMark, TextField } from "@/components/shared/text-field";
import { notify } from "@/components/shared/toaster";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { Button, buttonVariants } from "@/components/ui/button";
import { Combobox, ComboboxContent, ComboboxEmpty, ComboboxInput, ComboboxItem, ComboboxList } from "@/components/ui/combobox";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { orderBranches } from "@/lib/branch-helpers";
import { formatQuantity } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import type { Currency } from "@/lib/types/financial-accounts";
import type { PaymentMethod } from "@/lib/types/sales";
import { useFocusOnArrival } from "@/lib/use-focus";
import { usePending } from "@/lib/use-pending";
import { cn } from "@/lib/utils";
import { fieldErrors, fill, itemCount, labels, saleForm, salesPage, toasts } from "./content";
import { CurrencySwitch } from "@/components/shared/currency-switch";
import { useItemRows } from "./item-rows-provider";
import { byText } from "./queries";
import {
  accountsFor,
  hasFraction,
  khrUnitPrice,
  lineTotal,
  otherCurrencyTotal,
  parseMoney,
  parseQuantity,
  round2,
  stockQuantity,
  suggestAccount,
} from "./rules";
import { useViewer } from "./use-viewer";

const methodIcons: Record<PaymentMethod, LucideIcon> = {
  CASH: BanknoteIcon,
  KHQR: QrCodeIcon,
  ABA: LandmarkIcon,
  WING: SmartphoneIcon,
  CARD: CreditCardIcon,
  OTHER: ArrowLeftRightIcon,
};

const methodLabel: Record<PaymentMethod, string> = {
  CASH: saleForm.methodCash,
  KHQR: saleForm.methodKhqr,
  ABA: saleForm.methodAba,
  WING: saleForm.methodWing,
  CARD: saleForm.methodCard,
  OTHER: saleForm.methodOther,
};
const METHODS: PaymentMethod[] = ["KHQR", "CASH", "ABA", "CARD", "OTHER"];

/** The sale time is Phnom Penh time (UTC+7, no daylight saving), the business's clock, whatever the device's */
const PHNOM_PENH_OFFSET_MS = 7 * 60 * 60 * 1000;
/** Now in Phnom Penh as a datetime-local value ("2026-11-16T00:13"); read when used, not when the page loaded */
const phnomPenhNow = () => new Date(Date.now() + PHNOM_PENH_OFFSET_MS).toISOString().slice(0, 16);
const toIso = (local: string) => `${local}:00+07:00`;
/** A minute of slack, so a sale entered "now" is not refused as in the future */
const FUTURE_SLACK_MS = 60 * 1000;
/** True when the datetime-local value is later than now, checked when the form is sent */
const isFuture = (local: string) => Date.parse(toIso(local)) > Date.now() + FUTURE_SLACK_MS;

type Line = { item_id: string; quantity: string; price: string };
type LineErrors = Record<string, string | undefined>;
type Errors = {
  lines?: string;
  branch_id?: string;
  discount_amount?: string;
  tax_amount?: string;
  sale_date?: string;
  account?: string;
  sale_reference?: string;
  quantity: LineErrors;
  price: LineErrors;
};
const NO_ERRORS: Errors = { quantity: {}, price: {} };

export function RecordSale() {
  return (
    <Fresh>
      <SaleScreen />
    </Fresh>
  );
}

function SaleScreen() {
  const root = useFocusOnArrival();
  const router = useRouter();
  const viewer = useViewer(null);
  const { rows } = useItemRows();
  const { rows: people } = useBusinessRows();
  const { rows: finance } = useFinanceRows();
  const { pending, run } = usePending(0);
  const rate = people.business.exchange_rate;

  const branches = useMemo(() => orderBranches(people.branches.filter((branch) => branch.is_active)), [people.branches]);
  const offered = useMemo(() => rows.items.filter((item) => item.is_active).sort((a, b) => byText(a.item_name, b.item_name)), [rows.items]);

  const options = useMemo(() => offered.map((item) => ({ value: item.item_id, label: item.item_name, sku: item.sku ?? "" })), [offered]);

  const [lines, setLines] = useState<Line[]>([]);
  const [choice, setChoice] = useState("");
  const [saleDate, setSaleDate] = useState(phnomPenhNow);
  const [latestDate, setLatestDate] = useState(phnomPenhNow);
  const [currency, setCurrency] = useState<Currency>("USD");
  const [discount, setDiscount] = useState("0");
  const [tax, setTax] = useState("0");
  const [method, setMethod] = useState<PaymentMethod>("CASH");
  const [account, setAccount] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [errors, setErrors] = useState<Errors>(NO_ERRORS);

  const branch_id = viewer.scope.locked ? (viewer.scope.branch_id ?? "") : branches.some((branch) => branch.branch_id === choice) ? choice : "";
  const branch = people.branches.find((b) => b.branch_id === branch_id);
  const accounts = branch_id ? accountsFor(finance.accounts, branch_id, currency) : [];
  const noAccounts = branch_id !== "" && accounts.length === 0;
  const chosenAccount = accounts.find((a) => a.financial_account_id === (account ?? suggestAccount(accounts, method)))?.financial_account_id ?? "";

  const decimals = currency === "USD" ? 2 : 0;
  const priceOf = (item_id: string, as: Currency) => {
    const item = rows.items.find((row) => row.item_id === item_id);
    if (!item) return "0";
    return as === "USD" ? item.selling_price.toFixed(2) : String(khrUnitPrice(item.selling_price, rate));
  };

  const read = lines.map((line) => {
    const quantity = parseQuantity(line.quantity);
    const price = parseMoney(line.price, decimals);
    return { line, item: rows.items.find((row) => row.item_id === line.item_id), quantity, price, amount: quantity !== null && price !== null ? lineTotal(quantity, price) : null };
  });
  const subtotal = round2(read.reduce((sum, entry) => sum + (entry.amount ?? 0), 0));
  const discountValue = parseMoney(discount, decimals);
  const taxValue = parseMoney(tax, decimals);
  const total = round2(subtotal - (discountValue ?? 0) + (taxValue ?? 0));
  const other = otherCurrencyTotal(total, currency, rate);

  const clear = (field: keyof Errors) => setErrors((previous) => ({ ...previous, [field]: undefined }));

  function addLine(item_id: string) {
    setLines((current) => {
      const found = current.find((line) => line.item_id === item_id);
      if (found) return current.map((line) => (line === found ? { ...line, quantity: String((parseQuantity(line.quantity) ?? 0) + 1) } : line));
      return [...current, { item_id, quantity: "1", price: priceOf(item_id, currency) }];
    });
    setErrors((previous) => ({ ...previous, lines: undefined }));
  }

  function changeCurrency(next: Currency) {
    if (next === currency) return;
    setCurrency(next);
    setLines((current) => current.map((line) => ({ ...line, price: priceOf(line.item_id, next) })));
    setDiscount("0");
    setTax("0");
    setAccount(null);
    setErrors((previous) => ({ ...previous, discount_amount: undefined, tax_amount: undefined, account: undefined, price: {} }));
  }

  function focusFirst(form: HTMLFormElement, next: Errors) {
    const order: string[] = [];
    if (next.lines) order.push('[data-field="search"]');
    if (next.branch_id) order.push('[data-field="branch_id"]');
    for (const id of Object.keys(next.quantity)) if (next.quantity[id]) order.push(`[name="quantity_${id}"]`);
    for (const id of Object.keys(next.price)) if (next.price[id]) order.push(`[name="price_${id}"]`);
    if (next.sale_reference) order.push('[name="sale_reference"]');
    if (next.sale_date) order.push('[name="sale_date"]');
    if (next.discount_amount) order.push('[name="discount_amount"]');
    if (next.tax_amount) order.push('[name="tax_amount"]');
    if (next.account) order.push('[data-field="financial_account_id"]');
    for (const selector of order) {
      const target = form.querySelector<HTMLElement>(selector);
      if (target) {
        target.focus();
        return;
      }
    }
  }

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const next: Errors = { quantity: {}, price: {} };
    if (lines.length === 0) next.lines = fieldErrors.noLines;
    if (!branch_id) next.branch_id = fieldErrors.branchRequired;
    for (const entry of read) {
      const id = entry.line.item_id;
      if (entry.quantity === null || !(entry.quantity > 0)) next.quantity[id] = fieldErrors.quantityAboveZero;
      else if (!entry.item?.allows_decimals && hasFraction(entry.quantity)) next.quantity[id] = fieldErrors.wholeNumber;
      if (entry.price === null) next.price[id] = currency === "KHR" ? fieldErrors.priceInvalidKhr : fieldErrors.priceInvalid;
    }
    if (discountValue === null) next.discount_amount = fieldErrors.numberInvalid;
    else if (discountValue > subtotal) next.discount_amount = fieldErrors.discountTooBig;
    if (taxValue === null) next.tax_amount = fieldErrors.numberInvalid;
    if (saleDate === "") next.sale_date = fieldErrors.saleDateRequired;
    else if (isFuture(saleDate)) next.sale_date = fieldErrors.futureDate;
    if (noAccounts) next.account = fieldErrors.noAccountInCurrency;
    else if (branch_id && chosenAccount === "") next.account = fieldErrors.accountRequired;
    const failed = Boolean(next.lines || next.branch_id || next.discount_amount || next.tax_amount || next.sale_date || next.account) || Object.values(next.quantity).some(Boolean) || Object.values(next.price).some(Boolean);
    if (failed) {
      setErrors(next);
      focusFirst(form, next);
      return;
    }
    setErrors(NO_ERRORS);
    run(() => {
      // Returned, so the double-submit guard holds until the save is done
      return (async () => {
        const result = await recordSaleAction({
          branch_id,
          sale_date: toIso(saleDate),
          source: "WALK_IN",
          currency,
          items: read.map((entry) => ({ item_id: entry.line.item_id, quantity: entry.quantity!, unit_price: entry.price! })),
          discount_amount: discountValue ?? 0,
          tax_amount: taxValue ?? 0,
          payment_method: method,
          financial_account_id: chosenAccount,
        });
        if (!result.ok) {
          notify({ title: "Sale could not be recorded", text: result.message, tone: "error" });
          return;
        }
        const sale = result.data;
      const items = fill(read.length === 1 ? itemCount.one : itemCount.other, { count: read.length });
      const totalText = formatMoney(sale.total_amount, sale.currency);
      notify({
        title: toasts.saleRecorded.title,
        text: fill(toasts.saleRecorded.text, { sale_reference: sale.sale_reference, items, total: totalText }),
      });
      router.push(`/items/sales/${sale.sale_id}`);
      })();
    });
  }

  const stockAt = (item_id: string) => (branch_id ? formatQuantity(stockQuantity(rows.item_stocks, item_id, branch_id)) : null);
  const accountOptions = accounts.map((a) => ({ value: a.financial_account_id, label: a.account_name }));

  return (
    <div ref={root} className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <Breadcrumb aria-label={labels.breadcrumb}>
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbLink render={<Link href="/items" className="inline-flex h-10 items-center" />}>{labels.backToItems}</BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbLink render={<Link href="/items/sales" className="inline-flex h-10 items-center" />}>{salesPage.title}</BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbPage>{saleForm.title}</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
        <div>
          <h1 tabIndex={-1} className="text-2xl font-semibold outline-none">
            {saleForm.title}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">{saleForm.subtitle}</p>
        </div>
      </div>

      <Form id="sale-form" onSubmit={submit} className="app-rise grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <section className="flex min-w-0 flex-col gap-4 rounded-xl border bg-card p-5">
          <h2 className="text-base font-semibold">{saleForm.itemsCard}</h2>
          <Combobox
            items={options}
            value={null}
            limit={100}
            inputValue={search}
            disabled={pending}
            filter={(option: { label: string; sku: string }, query: string) => `${option.label} ${option.sku}`.toLowerCase().includes(query.trim().toLowerCase())}
            onInputValueChange={(text: string) => setSearch(text)}
            onValueChange={(option: { value: string } | null) => {
              if (!option) return;
              addLine(option.value);
              queueMicrotask(() => setSearch(""));
            }}
          >
            <ComboboxInput showTrigger={false} placeholder={saleForm.addItem} aria-label={saleForm.addItem} data-field="search" className="h-10 w-full" disabled={pending} />
            <ComboboxContent>
              <ComboboxEmpty>{options.length === 0 ? "No data" : saleForm.noMatch}</ComboboxEmpty>
              <ComboboxList>
                {(option: { value: string; label: string; sku: string }) => (
                  <ComboboxItem key={option.value} value={option} className="min-h-10">
                    <span className="flex min-w-0 flex-1 items-center justify-between gap-3">
                      <span className="flex min-w-0 flex-col">
                        <span className="truncate font-medium">{option.label}</span>
                        <span className="truncate text-xs text-muted-foreground">{option.sku}</span>
                      </span>
                      {stockAt(option.value) !== null ? <span className="shrink-0 text-xs text-muted-foreground">{fill(saleForm.inStock, { stock: stockAt(option.value)! })}</span> : null}
                    </span>
                  </ComboboxItem>
                )}
              </ComboboxList>
            </ComboboxContent>
          </Combobox>
          {errors.lines ? <p className="text-sm text-destructive">{errors.lines}</p> : null}

          {lines.length > 0 ? (
            <div className="flex flex-col">
              <div className="hidden grid-cols-[minmax(0,1fr)_7rem_8rem_8rem_2.5rem] gap-3 border-b px-1 pb-2 text-xs font-medium text-muted-foreground md:grid">
                <span>{saleForm.columnItem}</span>
                <span>{saleForm.columnQuantity}</span>
                <span className="text-right">{fill(saleForm.columnPrice, { currency })}</span>
                <span className="text-right">{fill(saleForm.columnAmount, { currency })}</span>
                <span />
              </div>
              <ul className="flex flex-col divide-y">
                {read.map((entry) => {
                  const id = entry.line.item_id;
                  const name = entry.item?.item_name ?? "";
                  const stock = stockAt(id);
                  return (
                    <li key={id} data-line={id} className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 gap-y-2 py-3 md:grid-cols-[minmax(0,1fr)_7rem_8rem_8rem_2.5rem]">
                      <div className="flex min-w-0 flex-col md:self-center">
                        <span className="truncate text-sm font-medium" title={name}>
                          {name}
                        </span>
                        <span className="truncate text-xs text-muted-foreground">
                          {[entry.item?.sku, stock !== null ? fill(saleForm.inStock, { stock }) : null].filter(Boolean).join(" · ")}
                        </span>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-10 md:order-last"
                        aria-label={fill(saleForm.remove, { item_name: name })}
                        disabled={pending}
                        onClick={() => setLines((current) => current.filter((line) => line.item_id !== id))}
                      >
                        <Trash2Icon aria-hidden="true" />
                      </Button>
                      <div className="col-span-2 grid grid-cols-3 items-center gap-3 md:contents">
                        <Input
                          name={`quantity_${id}`}
                          aria-label={fill(saleForm.quantityOf, { item_name: name })}
                          inputMode="decimal"
                          autoComplete="off"
                          value={entry.line.quantity}
                          disabled={pending}
                          aria-invalid={errors.quantity[id] ? true : undefined}
                          onChange={(event) => {
                            setLines((current) => current.map((line) => (line.item_id === id ? { ...line, quantity: event.target.value } : line)));
                            setErrors((previous) => ({ ...previous, quantity: { ...previous.quantity, [id]: undefined } }));
                          }}
                          className="h-10 text-right font-numeric tabular-nums md:text-sm"
                        />
                        <Input
                          name={`price_${id}`}
                          aria-label={fill(saleForm.priceOf, { item_name: name })}
                          inputMode="decimal"
                          autoComplete="off"
                          value={entry.line.price}
                          disabled={pending}
                          aria-invalid={errors.price[id] ? true : undefined}
                          onChange={(event) => {
                            setLines((current) => current.map((line) => (line.item_id === id ? { ...line, price: event.target.value } : line)));
                            setErrors((previous) => ({ ...previous, price: { ...previous.price, [id]: undefined } }));
                          }}
                          className="h-10 text-right font-numeric tabular-nums md:text-sm"
                        />
                        <span className="min-w-0 self-center truncate text-right text-sm" data-amount={id}>
                          {entry.amount === null ? "—" : <Money amount={entry.amount} currency={currency} />}
                        </span>
                      </div>
                      {errors.quantity[id] || errors.price[id] ? (
                        <p className="col-span-full text-sm text-destructive" data-line-error={id}>
                          {errors.quantity[id] ?? errors.price[id]}
                        </p>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
              <p className="pt-3 text-xs text-muted-foreground">{fill(lines.length === 1 ? saleForm.lineCount.one : saleForm.lineCount.other, { count: lines.length })}</p>
            </div>
          ) : null}
        </section>

        <section className="flex min-w-0 flex-col gap-4 rounded-xl border bg-card p-5">
          <h2 className="text-base font-semibold">{saleForm.paymentCard}</h2>

          {viewer.scope.locked ? (
            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-medium">{saleForm.branch}</span>
              <p data-slot="fixed-branch" className="flex h-10 items-center rounded-lg border bg-muted/40 px-3 text-sm">
                {branch?.branch_name}
              </p>
            </div>
          ) : (
            <Field.Root name="branch_id" disabled={pending} className="flex flex-col items-stretch gap-1.5">
              <div className="flex items-baseline gap-2">
                <Field.Label className="text-sm font-medium">{saleForm.branch}</Field.Label>
                <RequiredMark />
              </div>
              <Select
                value={branch_id === "" ? null : branch_id}
                items={branches.map((b) => ({ value: b.branch_id, label: b.branch_name }))}
                onValueChange={(next) => {
                  setChoice(String(next ?? ""));
                  setAccount(null);
                  clear("branch_id");
                  clear("account");
                }}
              >
                <SelectTrigger data-size="field" data-field="branch_id" className="h-10 w-full" aria-invalid={errors.branch_id ? true : undefined} aria-required="true">
                  <SelectValue placeholder={saleForm.chooseBranch} />
                </SelectTrigger>
                <SelectContent alignItemWithTrigger={false}>
                  {branches.map((b) => (
                    <SelectItem key={b.branch_id} value={b.branch_id} className="h-10">
                      {b.branch_name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.branch_id ? <p className="text-sm text-destructive">{errors.branch_id}</p> : null}
            </Field.Root>
          )}

          {/* No receipt/order number field: inventory numbers every sale itself (WS-yyyy-nnnn) and refuses one sent */}
          <div className="flex flex-col gap-1.5">
            <div className="flex items-baseline gap-2">
              <label htmlFor="sale-date" className="text-sm font-medium">
                {saleForm.saleDate}
              </label>
              <RequiredMark />
            </div>
            <Input
              id="sale-date"
              name="sale_date"
              type="datetime-local"
              aria-required="true"
              aria-invalid={errors.sale_date ? true : undefined}
              max={latestDate}
              onFocus={() => setLatestDate(phnomPenhNow())}
              value={saleDate}
              disabled={pending}
              onChange={(event) => {
                setSaleDate(event.target.value);
                clear("sale_date");
              }}
              className="h-10 px-3 text-sm md:text-sm"
            />
            {errors.sale_date ? <p className="text-sm text-destructive">{errors.sale_date}</p> : null}
          </div>

          <Field.Root name="currency" disabled={pending} className="flex items-center justify-between gap-3">
            <Field.Label className="text-sm font-medium" nativeLabel={false} render={<span id="charge-in-label" />}>
              {saleForm.chargeIn}
            </Field.Label>
            <CurrencySwitch labelledBy="charge-in-label" value={currency} disabled={pending} onChange={changeCurrency} names={{ USD: saleForm.usd, KHR: saleForm.khr }} className="w-44" />
          </Field.Root>

          <dl className="flex flex-col gap-2 text-sm">
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted-foreground">{saleForm.subtotal}</dt>
              <dd data-figure="subtotal">
                <Money amount={subtotal} currency={currency} />
              </dd>
            </div>
          </dl>
          <div className="grid grid-cols-2 gap-3">
            <TextField
              name="discount_amount"
              compact
              label={saleForm.discount}
              inputMode="decimal"
              autoComplete="off"
              value={discount}
              disabled={pending}
              error={errors.discount_amount}
              onChange={(event) => {
                setDiscount(event.target.value);
                clear("discount_amount");
              }}
            />
            <TextField
              name="tax_amount"
              compact
              label={saleForm.tax}
              inputMode="decimal"
              autoComplete="off"
              value={tax}
              disabled={pending}
              error={errors.tax_amount}
              onChange={(event) => {
                setTax(event.target.value);
                clear("tax_amount");
              }}
            />
          </div>
          <div className="flex flex-col gap-1 border-t pt-3">
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-base font-semibold">{saleForm.total}</span>
              <span className="flex min-w-0 items-baseline gap-1.5 font-numeric text-2xl font-semibold tabular-nums" data-figure="total" title={formatMoney(total, currency)}>
                <span className="min-w-0 truncate">{formatMoney(total, currency)}</span>
                <span className="text-xs font-medium text-muted-foreground">{currency}</span>
              </span>
            </div>
            <p className="text-right text-xs text-muted-foreground" data-figure="other">
              {fill(saleForm.otherCurrency, { amount: formatMoney(other.amount, other.currency) })}
            </p>
          </div>

          <Field.Root name="payment_method" disabled={pending} className="flex flex-col gap-1.5">
            <Field.Label className="text-sm font-medium" nativeLabel={false} render={<span id="payment-method-label" />}>
              {saleForm.paymentMethod}
            </Field.Label>
            <Select
              value={method}
              items={METHODS.map((value) => ({ value, label: methodLabel[value] }))}
              onValueChange={(next) => {
                if (next === null) return;
                setMethod(next as PaymentMethod);
                setAccount(null);
              }}
            >
              <SelectTrigger data-size="field" data-field="payment_method" aria-labelledby="payment-method-label" className="h-10 w-full" disabled={pending}>
                <SelectValue />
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
          </Field.Root>

          <Field.Root name="financial_account_id" disabled={pending} className="flex flex-col items-stretch gap-1.5">
            <div className="flex items-baseline gap-2">
              <Field.Label className="text-sm font-medium">{saleForm.paidInto}</Field.Label>
              <RequiredMark />
            </div>
            <Select value={chosenAccount === "" ? null : chosenAccount} items={accountOptions} onValueChange={(next) => {
                // The list changing under the choice (a new currency) reads as no value: the suggestion stands
                if (next === null || next === "") return;
                setAccount(String(next));
                clear("account");
              }}>
              <SelectTrigger data-size="field" data-field="financial_account_id" className="h-10 w-full" aria-invalid={errors.account || noAccounts ? true : undefined} aria-required="true">
                <SelectValue placeholder={saleForm.choosePaidInto} />
              </SelectTrigger>
              <SelectContent alignItemWithTrigger={false}>
                {accounts.map((a) => (
                  <SelectItem key={a.financial_account_id} value={a.financial_account_id} className="min-h-10">
                    {a.account_name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {noAccounts ? (
              <p role="alert" data-slot="no-account" className="flex items-start gap-2 text-sm text-destructive">
                <AlertTriangleIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                {fieldErrors.noAccountInCurrency}
              </p>
            ) : errors.account ? (
              <p className="text-sm text-destructive">{errors.account}</p>
            ) : null}
          </Field.Root>

          <div className="flex flex-col gap-2 pt-1">
            <PendingButton compact pending={pending} className="w-full">
              {fill(saleForm.submit, { total: formatMoney(total, currency) })}
            </PendingButton>
            <Link href="/items/sales" className={cn(buttonVariants({ variant: "ghost" }), "h-10 px-4 text-primary")} aria-disabled={pending || undefined} tabIndex={pending ? -1 : undefined}>
              {saleForm.cancel}
            </Link>
          </div>
        </section>
      </Form>
    </div>
  );
}
