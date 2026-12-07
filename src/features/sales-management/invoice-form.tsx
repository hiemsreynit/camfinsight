"use client";

import { Field } from "@base-ui/react/field";
import { Form } from "@base-ui/react/form";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { CalendarDaysIcon, NotebookPenIcon, OctagonAlertIcon, UserRoundIcon } from "lucide-react";
import { useBusinessRows } from "@/components/layout/business-rows-provider";
import { useItemRows } from "@/features/item-management/item-rows-provider";
import { byText } from "@/features/item-management/queries";
import { Fresh } from "@/components/shared/fresh";
import { NotFoundScreen } from "@/components/shared/not-found-screen";
import { StatusBadge } from "@/components/shared/status-badge";
import { ChoiceSwitch } from "@/components/shared/choice-switch";
import { CurrencySwitch } from "@/components/shared/currency-switch";
import { RequiredMark, TextField } from "@/components/shared/text-field";
import { notify } from "@/components/shared/toaster";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { orderBranches } from "@/lib/branch-helpers";
import { formatMoney } from "@/lib/money";
import type { Currency } from "@/lib/types/financial-accounts";
import type { InvoicePaymentType } from "@/lib/types/invoices";
import { useFocusOnArrival } from "@/lib/use-focus";
import { usePending } from "@/lib/use-pending";
import { fill, invoiceForm, labels, counts, messages, notFoundText, statusLabels } from "./content";
import { invoicesIn } from "./figures";
import { FormSection } from "./form-section";
import { InvoiceLines, type FormLine, type LineErrors } from "./invoice-lines";
import { useInvoiceTemplate } from "./invoice-template";
import { LiveInvoicePreview, type PreviewLine } from "./invoice-live-preview";
import { InvoiceSummary, OverdueWarning } from "./invoice-summary";
import { DetailSkeleton } from "./list-skeleton";
import { OptionCombobox, type ComboOption } from "./option-combobox";
import { pickableCustomers } from "./queries";
import { LIMITS, TODAY, convertAmount, khrUnitPrice, lineTotal, otherCurrencyTotal, parseMoney, parseQuantity, round2, stockLeftAfter, isNumberTaken, overdueInvoiceOf } from "./rules";
import { useSalesRows } from "./sales-rows-provider";
import { useViewer } from "./use-viewer";
import { createInvoiceAction, getNextInvoiceNumberAction, updateInvoiceAction } from "./actions";
import { bestMatch } from "./voice-fill";
import { takeVoiceDraft } from "./voice-handoff";
import type { VoiceInvoiceDraft } from "@/lib/api/voice";

export function InvoiceForm({ invoice_id = null }: { invoice_id?: string | null }) {
  return (
    <Fresh>
      <FormScreen invoice_id={invoice_id} />
    </Fresh>
  );
}

type Errors = {
  customer?: string;
  invoice_number?: string;
  invoice_date?: string;
  due_date?: string;
  branch?: string;
  lines?: string;
  discount?: string;
  tax?: string;
  line: Record<string, LineErrors | undefined>;
};
const NO_ERRORS: Errors = { line: {} };

/** An amount as a form holds it: 2 decimals for USD, a whole number for riel */
const money = (value: number, currency: Currency) => (currency === "USD" ? value.toFixed(2) : String(value));

function countErrors(errors: Errors): number {
  const own = [errors.customer, errors.invoice_number, errors.invoice_date, errors.due_date, errors.branch, errors.lines, errors.discount, errors.tax].filter(Boolean).length;
  return own + Object.values(errors.line).filter((line) => line && Object.values(line).some(Boolean)).length;
}

function FormScreen({ invoice_id }: { invoice_id: string | null }) {
  const root = useFocusOnArrival();
  const viewer = useViewer(null);
  const { rows } = useSalesRows();
  const editing = invoice_id !== null;
  const found = editing ? rows.invoices.find((invoice) => invoice.invoice_id === invoice_id) : undefined;
  const visible = found && (!viewer.scope.locked || found.branch_id === viewer.scope.branch_id) ? found : undefined;

  const router = useRouter();
  const locked = visible !== undefined && visible.status !== "DRAFT";
  useEffect(() => {
    if (locked) router.replace(`/sales/invoices/${invoice_id}`);
  }, [locked, invoice_id, router]);

  if (!viewer.ready || locked) {
    return (
      <div ref={root}>
        <DetailSkeleton />
      </div>
    );
  }
  if (editing && !visible) {
    const text = notFoundText("invoice");
    return <NotFoundScreen title={text.title} text={text.text} href="/sales/invoices" linkLabel={invoiceForm.backToInvoicesLink} />;
  }
  return <FormBody invoice_id={invoice_id} />;
}

function FormBody({ invoice_id }: { invoice_id: string | null }) {
  const root = useFocusOnArrival();
  const router = useRouter();
  const params = useSearchParams();
  const viewer = useViewer(null);
  const { rows } = useSalesRows();
  const { rows: items } = useItemRows();
  const { rows: people } = useBusinessRows();
  const { pending, run } = usePending(0);
  const [pendingKind, setPendingKind] = useState<"review" | "draft" | null>(null);
  const rate = viewer.rate;
  const [template] = useInvoiceTemplate(people.business.business_id);
  const existing = invoice_id === null ? undefined : rows.invoices.find((invoice) => invoice.invoice_id === invoice_id);
  const existingLines = useMemo(() => (invoice_id === null ? [] : rows.invoice_items.filter((line) => line.invoice_id === invoice_id)), [invoice_id, rows.invoice_items]);

  // ---- The branches and the customers on offer ---------------------------------------------------------
  const activeBranches = useMemo(() => orderBranches(people.branches.filter((branch) => branch.is_active)), [people.branches]);
  const branchOptions = useMemo(() => {
    const own = existing ? people.branches.find((branch) => branch.branch_id === existing.branch_id) : undefined;
    return own && !own.is_active ? [...activeBranches, own] : activeBranches;
  }, [activeBranches, existing, people.branches]);

  const [initial] = useState(() => {
    if (existing) {
      return {
        customer: existing.customer_id,
        number: existing.invoice_number,
        issued: existing.invoice_date,
        due: existing.due_date,
        branch: existing.branch_id,
        currency: existing.currency,
        paymentType: existing.payment_type ?? ("ANY_AMOUNT" as InvoicePaymentType),
        discount: money(existing.discount_amount ?? 0, existing.currency),
        tax: money(existing.tax_amount ?? 0, existing.currency),
        notes: existing.notes ?? "",
        lines: existingLines.map((line, index): FormLine => ({
          key: `l${index + 1}`,
          item_id: line.item_id ?? "",
          description: line.description,
          quantity: String(line.quantity),
          price: money(line.unit_price, existing.currency),
        })),
      };
    }
    const wantedCustomer = params.get("customer");
    const picked = wantedCustomer ? rows.customers.find((customer) => customer.customer_id === wantedCustomer) : undefined;
    const wantedBranch = params.get("branch");
    const owner = activeBranches.find((branch) => branch.branch_id === wantedBranch) ?? activeBranches.find((branch) => branch.is_main_branch) ?? activeBranches[0];
    return {
      customer: picked && picked.is_active && !picked.anonymized_at ? picked.customer_id : "",
      number: "",
      issued: TODAY,
      due: "",
      branch: viewer.scope.locked ? (viewer.scope.branch_id ?? "") : (owner?.branch_id ?? ""),
      currency: "USD" as Currency,
      paymentType: "ANY_AMOUNT" as InvoicePaymentType,
      discount: "0",
      tax: "0",
      notes: "",
      lines: [] as FormLine[],
    };
  });

  const [customer, setCustomer] = useState(initial.customer);
  const [number, setNumber] = useState(initial.number);
  const [issued, setIssued] = useState(initial.issued);
  const [due, setDue] = useState(initial.due);
  const [branch, setBranch] = useState(initial.branch);
  const [currency, setCurrency] = useState<Currency>(initial.currency);
  const [paymentType, setPaymentType] = useState<InvoicePaymentType>(initial.paymentType);
  const [lines, setLines] = useState<FormLine[]>(initial.lines);
  const [discount, setDiscount] = useState(initial.discount);
  const [tax, setTax] = useState(initial.tax);
  const [notes, setNotes] = useState(initial.notes);
  const [errors, setErrors] = useState<Errors>(NO_ERRORS);
  const [banner, setBanner] = useState<{ kind: "fix"; count: number } | { kind: "save" } | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const keyCounter = useRef(initial.lines.length);

  // A new invoice gets the service's next number (the field's hint says so); the user may still change it
  const [autoNumber, setAutoNumber] = useState<string | null>(null);
  useEffect(() => {
    if (invoice_id !== null) return;
    let active = true;
    void getNextInvoiceNumberAction().then((result) => {
      const next = result.ok ? result.data.invoice_number : undefined;
      if (!active || !next) return;
      setAutoNumber(next);
      setNumber((current) => (current === "" ? next : current));
    }, () => undefined);
    return () => {
      active = false;
    };
  }, [invoice_id]);

  // A suggestion already used (typed in by hand on an earlier invoice) moves on to the next free number, as
  // sales-service will when it numbers the invoice
  useEffect(() => {
    if (autoNumber === null || number !== autoNumber || !isNumberTaken(rows.invoices, autoNumber)) return;
    let free = autoNumber;
    for (let i = 0; i < 1000 && isNumberTaken(rows.invoices, free); i += 1) {
      const match = /^(.*?)(\d+)$/.exec(free);
      if (!match) return;
      free = `${match[1]}${String(Number(match[2]) + 1).padStart(match[2].length, "0")}`;
    }
    queueMicrotask(() => {
      setAutoNumber(free);
      setNumber(free);
    });
  }, [autoNumber, number, rows.invoices]);

  const snapshot = (values: unknown) => JSON.stringify(values);
  const [initialSnapshot] = useState(() => snapshot([initial.customer, initial.number, initial.issued, initial.due, initial.branch, initial.currency, initial.paymentType, initial.discount, initial.tax, initial.notes, initial.lines]));
  const dirty = !saved && snapshot([customer, number === autoNumber ? initial.number : number, issued, due, branch, currency, paymentType, discount, tax, notes, lines]) !== initialSnapshot;
  useEffect(() => {
    if (!dirty) return;
    const ask = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", ask);
    return () => window.removeEventListener("beforeunload", ask);
  }, [dirty]);

  // ---- Figures ------------------------------------------------------------------------------------------------------------
  const decimals = currency === "USD" ? 2 : 0;
  const roundMoney = (value: number) => (currency === "USD" ? round2(value) : Math.round(value));
  const read = lines.map((line) => {
    const quantity = parseQuantity(line.quantity);
    const price = parseMoney(line.price, decimals);
    return { line, quantity, price, amount: quantity !== null && price !== null ? lineTotal(quantity, price) : null };
  });
  const subtotal = roundMoney(read.reduce((sum, entry) => sum + (entry.amount ?? 0), 0));
  const discountValue = parseMoney(discount, decimals);
  const taxValue = parseMoney(tax, decimals);
  const total = roundMoney(subtotal - (discountValue ?? 0) + (taxValue ?? 0));
  const other = otherCurrencyTotal(total, currency, rate);
  const discountLive = lines.length > 0 && discountValue !== null && discountValue > subtotal ? messages.discountTooBig : undefined;
  const amounts = Object.fromEntries(read.map((entry) => [entry.line.key, entry.amount]));
  const branchRow = people.branches.find((row) => row.branch_id === branch);
  const previewLines: PreviewLine[] = read.map((entry) => {
    const item = items.items.find((row) => row.item_id === entry.line.item_id);
    return { key: entry.line.key, description: entry.line.description || item?.item_name || "", sku: item?.sku ?? null, quantity: entry.quantity, price: entry.price, amount: entry.amount };
  });

  const stockLeft: Record<string, number | null> = {};
  for (const entry of read) {
    stockLeft[entry.line.key] = entry.line.item_id !== "" && branch !== "" ? stockLeftAfter(items, branch, read.map((e) => ({ item_id: e.line.item_id, quantity: e.quantity ?? 0 })), entry.line.item_id) : null;
  }

  const itemOptions: ComboOption[] = useMemo(
    () =>
      items.items
        .filter((item) => item.is_active || lines.some((line) => line.item_id === item.item_id))
        .sort((a, b) => byText(a.item_name, b.item_name))
        .map((item) => {
          const stock = items.item_stocks.find((row) => row.item_id === item.item_id && row.branch_id === branch)?.quantity;
          return { value: item.item_id, label: item.item_name, hint: [item.sku, stock !== undefined ? fill(invoiceForm.inStock, { stock }) : null].filter(Boolean).join(" · "), disabled: !item.is_active };
        }),
    [items.items, items.item_stocks, branch, lines],
  );
  const customerOptions: ComboOption[] = useMemo(
    () =>
      pickableCustomers(rows, viewer.scope.locked ? viewer.scope.branch_id : null, rate).map(({ customer: row, open_balance }) => ({
        value: row.customer_id,
        label: row.customer_name,
        hint: row.is_active ? fill(invoiceForm.openBalance, { amount: formatMoney(open_balance, "USD") }) : messages.customerInactiveHint,
        disabled: !row.is_active,
      })),
    [rows, rate, viewer.scope.locked, viewer.scope.branch_id],
  );
  const pickedCustomer = rows.customers.find((row) => row.customer_id === customer);
  const overdue = customer === "" ? null : overdueInvoiceOf(invoicesIn(rows, viewer.scope.locked ? viewer.scope.branch_id : null), customer, invoice_id);

  const priceOf = (item_id: string, as: Currency) => {
    const item = items.items.find((row) => row.item_id === item_id);
    if (!item) return "0";
    return as === "USD" ? item.selling_price.toFixed(2) : String(khrUnitPrice(item.selling_price, rate));
  };

  // ---- Changes ----------------------------------------------------------------------------------------------------------------
  function clear(patch: Partial<Errors>) {
    setErrors((previous) => ({ ...previous, ...patch }));
    setBanner(null);
  }
  const clearLine = (key: string) => setErrors((previous) => ({ ...previous, lines: undefined, line: { ...previous.line, [key]: undefined } }));

  // ---- From Voice to invoice: the draft arrives through the tab's session storage (/sales/invoices/new?from=voice) ----
  const [fromVoice, setFromVoice] = useState(false);
  const { ready: customersReady } = useSalesRows();
  const { load: itemsLoad } = useItemRows();
  const handedOver = useRef(false);
  function applyVoiceDraft(draft: VoiceInvoiceDraft) {
    setFromVoice(true);
    const spoken = draft.review?.spoken_customer_name ?? null;
    const named = bestMatch(spoken, rows.customers.filter((row) => row.is_active && !row.anonymized_at), (row) => row.customer_name);
    if (named) setCustomer(named.customer_id);
    const as: Currency = draft.invoice.currency === "KHR" ? "KHR" : currency;
    if (as !== currency) setCurrency(as);
    if (draft.invoice.due_date) setDue(draft.invoice.due_date);
    const sellable = items.items.filter((row) => row.is_active);
    const listPrice = (item: (typeof sellable)[number]) => (as === "USD" ? item.selling_price.toFixed(2) : String(khrUnitPrice(item.selling_price, rate)));
    const heard: FormLine[] = draft.invoice_items.map((line) => {
      keyCounter.current += 1;
      const item = (line.item_id ? sellable.find((row) => row.item_id === line.item_id) : undefined) ?? bestMatch(line.description, sellable, (row) => row.item_name);
      const spokenPrice = Number(line.unit_price);
      return {
        key: `l${keyCounter.current}`,
        item_id: item?.item_id ?? "",
        description: item?.item_name ?? (line.description ?? "").trim(),
        quantity: String(Number(line.quantity) > 0 ? Number(line.quantity) : 1),
        price: Number.isFinite(spokenPrice) && spokenPrice > 0 ? money(spokenPrice, as) : item ? listPrice(item) : "",
      };
    });
    if (heard.length > 0) setLines((current) => [...current.filter((line) => line.item_id !== "" || line.description.trim() !== ""), ...heard]);
    clear({ customer: undefined, lines: undefined, due_date: undefined });
    notify({
      title: invoiceForm.voiceFilled,
      text: spoken && !named ? fill(invoiceForm.voiceNoCustomer, { name: spoken }) : undefined,
    });
  }
  // Applied once the customers and items are read, so the spoken names can be matched
  useEffect(() => {
    if (invoice_id !== null || handedOver.current || params.get("from") !== "voice" || !customersReady || itemsLoad !== "ready") return;
    handedOver.current = true;
    const handoff = takeVoiceDraft();
    if (handoff) queueMicrotask(() => applyVoiceDraft(handoff.draft));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [invoice_id, params, customersReady, itemsLoad]);

  function addLine() {
    keyCounter.current += 1;
    setLines((current) => [...current, { key: `l${keyCounter.current}`, item_id: "", description: "", quantity: "1", price: "" }]);
    clear({ lines: undefined });
  }

  function pickItem(key: string, item_id: string | null) {
    setLines((current) =>
      current.map((line) => {
        if (line.key !== key) return line;
        if (item_id === null) return { ...line, item_id: "" };
        const item = items.items.find((row) => row.item_id === item_id);
        return { ...line, item_id, description: item?.item_name ?? line.description, price: priceOf(item_id, currency) };
      }),
    );
    clearLine(key);
  }

  function changeCurrency(next: Currency) {
    if (next === currency) return;
    const convert = (text: string) => {
      const value = parseMoney(text, currency === "USD" ? 2 : 0);
      if (value === null) return text;
      const converted = convertAmount(value, currency, rate);
      return next === "USD" ? converted.toFixed(2) : String(converted);
    };
    setCurrency(next);
    setLines((current) => current.map((line) => (line.item_id !== "" ? { ...line, price: priceOf(line.item_id, next) } : { ...line, price: line.price.trim() === "" ? line.price : convert(line.price) })));
    setDiscount(convert(discount));
    setTax(convert(tax));
    setErrors((previous) => ({ ...previous, discount: undefined, tax: undefined, line: Object.fromEntries(Object.entries(previous.line).map(([key, value]) => [key, value ? { ...value, price: undefined } : value])) }));
  }

  // ---- Saving -------------------------------------------------------------------------------------------------------------------
  function focusFirst(form: HTMLElement, next: Errors) {
    const order: string[] = [];
    if (next.customer) order.push('[data-field="customer"]');
    if (next.invoice_number) order.push('[name="invoice_number"]');
    if (next.invoice_date) order.push('[name="invoice_date"]');
    if (next.due_date) order.push('[name="due_date"]');
    if (next.branch) order.push('[data-field="branch"]');
    if (next.lines) order.push('[data-slot="add-line"]');
    for (const entry of read) {
      const own = next.line[entry.line.key];
      if (own?.item) order.push(`[data-field="item_${entry.line.key}"]`);
      if (own?.description) order.push(`[name="description_${entry.line.key}"]`);
      if (own?.quantity) order.push(`[name="quantity_${entry.line.key}"]`);
      if (own?.price) order.push(`[name="price_${entry.line.key}"]`);
    }
    if (next.discount) order.push('[name="discount_amount"]');
    if (next.tax) order.push('[name="tax_amount"]');
    for (const selector of order) {
      const target = form.querySelector<HTMLElement>(selector);
      if (target) {
        target.focus();
        return;
      }
    }
  }

  function check(): Errors {
    const next: Errors = { line: {} };
    if (customer === "") next.customer = messages.customerRequired;
    if (number.trim() === "") next.invoice_number = fill(messages.fieldRequired, { field: invoiceForm.numberField });
    if (issued === "") next.invoice_date = fill(messages.fieldRequired, { field: invoiceForm.issueDateField });
    if (due === "") next.due_date = messages.dueDateRequired;
    else if (issued !== "" && due < issued) next.due_date = messages.dueBeforeIssue;
    if (branch === "") next.branch = messages.branchRequired;
    if (lines.length === 0) next.lines = messages.linesRequired;
    // "Enter the X" only when it is empty; a value that is there but wrong says what is wrong with it
    const empty = (text: string) => text.trim() === "";
    const riel = decimals === 0;
    for (const entry of read) {
      const own: LineErrors = {};
      if (entry.line.item_id === "" && entry.line.description.trim() === "") own.description = messages.lineNeedsItem;
      if (entry.quantity === null || !(entry.quantity > 0)) own.quantity = empty(entry.line.quantity) ? fill(messages.fieldRequired, { field: invoiceForm.quantityField }) : messages.quantityAboveZero;
      else if (entry.line.item_id !== "" && items.items.find((row) => row.item_id === entry.line.item_id)?.allows_decimals === false && !Number.isInteger(Math.round(entry.quantity * 1000) / 1000)) own.quantity = messages.wholeQuantity;
      if (entry.price === null) own.price = empty(entry.line.price) ? fill(messages.fieldRequired, { field: invoiceForm.priceField }) : riel ? messages.priceInvalidKhr : messages.priceInvalid;
      if (Object.keys(own).length > 0) next.line[entry.line.key] = own;
    }
    if (discountValue === null) next.discount = empty(discount) ? fill(messages.fieldRequired, { field: invoiceForm.discountField }) : riel ? messages.amountInvalidKhr : messages.amountInvalid;
    else if (discountValue > subtotal) next.discount = messages.discountTooBig;
    if (taxValue === null) next.tax = empty(tax) ? fill(messages.fieldRequired, { field: invoiceForm.taxField }) : riel ? messages.amountInvalidKhr : messages.amountInvalid;
    return next;
  }

  function submit(kind: "review" | "draft", form: HTMLElement) {
    if (pending) return;
    const next = check();
    const count = countErrors(next);
    if (count > 0) {
      setErrors(next);
      setBanner({ kind: "fix", count });
      focusFirst(form, next);
      return;
    }
    setErrors(NO_ERRORS);
    setBanner(null);
    setPendingKind(kind);
    run(async () => {
      setPendingKind(null);
      const answered: Errors = { line: {} };
      if (number !== autoNumber && isNumberTaken(rows.invoices, number, invoice_id ?? undefined)) {
        answered.invoice_number = messages.numberTaken;
      }
      if (branchRow && !branchRow.is_active) {
        answered.branch = fill(messages.branchInactive, { branch_name: branchRow.branch_name });
      }
      if (pickedCustomer && !pickedCustomer.is_active) answered.customer = messages.customerInactive;
      for (const entry of read) {
        const item = items.items.find((row) => row.item_id === entry.line.item_id);
        if (item && !item.is_active) answered.line[entry.line.key] = { item: fill(messages.itemInactive, { item_name: item.item_name }) };
      }
      const refused = countErrors(answered);
      if (refused > 0) {
        setErrors(answered);
        focusFirst(form, answered);
        return;
      }
      let id = invoice_id;
      try {
        const body = {
          customer_id: customer,
          branch_id: branch,
          invoice_date: issued,
          due_date: due,
          currency,
          payment_type: paymentType,
          items: read.map((entry) => ({
            item_id: entry.line.item_id === "" ? null : entry.line.item_id,
            description: entry.line.description,
            quantity: entry.quantity!,
            unit_price: entry.price!,
          })),
          discount_amount: discountValue ?? 0,
          tax_amount: taxValue ?? 0,
          notes: notes || undefined,
          // The untouched suggestion is left to sales-service, which then numbers it and moves its sequence on (a sent
          // number is used as typed and the sequence stays, so the next suggestion would be the same taken number)
          invoice_number: invoice_id === null && number === autoNumber ? undefined : number.trim(),
          // A new invoice filled from a voice note says so in its history
          ...(invoice_id === null && fromVoice ? { source: "VOICE" as const } : {}),
        };
        const result = invoice_id
          ? await updateInvoiceAction(invoice_id, body)
          : await createInvoiceAction(body);
        if (!result.ok) {
          setSaveError(result.message || messages.saveFailed);
          setBanner({ kind: "save" });
          return;
        }
        if (invoice_id) {
          id = invoice_id;
        } else {
          id = result.data.invoice_id;
        }
      } catch {
        setSaveError(messages.saveFailed);
        setBanner({ kind: "save" });
        return;
      }
      if (!id) {
        setSaveError(messages.saveFailed);
        setBanner({ kind: "save" });
        return;
      }
      setSaved(true);
      if (kind === "draft") {
        notify({ title: messages.draftSaved });
        router.push(`/sales/invoices/${id}`);
      } else {
        router.push(`/sales/invoices/${id}/review`);
      }
    });
  }

  const editing = invoice_id !== null;
  const title = editing ? invoiceForm.editTitle : invoiceForm.createTitle;

  return (
    <div ref={root} className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <Breadcrumb aria-label={labels.breadcrumb}>
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbLink render={<Link href="/sales" className="inline-flex h-10 items-center" />}>{labels.sales}</BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbLink render={<Link href="/sales/invoices" className="inline-flex h-10 items-center" />}>{invoiceForm.backToInvoices}</BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem className="min-w-0">
              <BreadcrumbPage>{title}</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 tabIndex={-1} className="text-2xl font-semibold outline-none">
              {title}
            </h1>
            <StatusBadge tone="neutral">{statusLabels.DRAFT}</StatusBadge>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">{invoiceForm.subtitle}</p>
        </div>
      </div>

      {banner ? (
        <p role="alert" data-slot="form-banner" data-tone="error" className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm">
          <OctagonAlertIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-destructive" />
          {banner.kind === "fix" ? fill(banner.count === 1 ? counts.fieldsToFix.one : counts.fieldsToFix.other, { count: banner.count }) : saveError ?? messages.saveFailed}
        </p>
      ) : null}

      <Form
        id="invoice-form"
        onSubmit={(event) => {
          event.preventDefault();
          submit("draft", event.currentTarget);
        }}
        className="app-rise grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]"
      >
        <div className="order-2 min-w-0 xl:sticky xl:top-24 xl:order-1">
          <LiveInvoicePreview
            business={people.business}
            number={number}
            customer={pickedCustomer}
            issued={issued}
            due={due}
            branchName={branchRow?.branch_name ?? ""}
            currency={currency}
            lines={previewLines}
            subtotal={subtotal}
            discount={discountValue}
            tax={taxValue}
            total={total}
            other={other}
            rate={rate}
            notes={notes}
            template={template}
          />
        </div>

        <div className="order-1 flex min-w-0 flex-col gap-5 xl:order-2">
          <FormSection id="invoice-customer" step={1} icon={UserRoundIcon} title={invoiceForm.customer} hint={invoiceForm.customerHint}>
            <div className="grid gap-4 @lg:grid-cols-[minmax(0,1fr)_minmax(0,13rem)]">
              <div className="flex min-w-0 flex-col gap-1.5">
                <div className="flex items-baseline gap-2">
                  <span id="invoice-customer-label" className="text-sm font-medium">
                    {invoiceForm.customer}
                  </span>
                  <RequiredMark />
                </div>
                <OptionCombobox
                  options={customerOptions}
                  value={customer === "" ? null : customer}
                  onChange={(next) => {
                    setCustomer(next ?? "");
                    clear({ customer: undefined });
                  }}
                  placeholder={invoiceForm.chooseCustomer}
                  label={invoiceForm.customer}
                  noMatch={invoiceForm.noCustomerMatch}
                  field="customer"
                  invalid={Boolean(errors.customer)}
                  disabled={pending}
                />
                {errors.customer ? <p className="text-sm text-destructive">{errors.customer}</p> : null}
              </div>
              <TextField
                name="invoice_number"
                compact
                label={invoiceForm.invoiceNumber}
                aria-required="true"
                maxLength={LIMITS.invoiceNumber}
                autoComplete="off"
                value={number}
                disabled={pending}
                error={errors.invoice_number}
                hint={invoiceForm.numberHint}
                onChange={(event) => {
                  setNumber(event.target.value);
                  clear({ invoice_number: undefined });
                }}
              />
            </div>
            {overdue ? <OverdueWarning invoice={overdue} /> : null}
          </FormSection>

          <FormSection id="invoice-dates" step={2} icon={CalendarDaysIcon} title={invoiceForm.datesTitle} hint={invoiceForm.datesHint}>
            <div className="grid gap-4 @lg:grid-cols-2">
              <TextField
                name="invoice_date"
                type="date"
                compact
                label={invoiceForm.issueDate}
                aria-required="true"
                value={issued}
                disabled={pending}
                error={errors.invoice_date}
                onChange={(event) => {
                  setIssued(event.target.value);
                  clear({ invoice_date: undefined, due_date: undefined });
                }}
              />
              <TextField
                name="due_date"
                type="date"
                compact
                label={invoiceForm.dueDate}
                aria-required="true"
                value={due}
                disabled={pending}
                error={errors.due_date}
                hint={errors.due_date ? undefined : invoiceForm.dueHint}
                onChange={(event) => {
                  setDue(event.target.value);
                  clear({ due_date: undefined });
                }}
              />
              {viewer.scope.locked ? (
                <div className="flex flex-col gap-1.5">
                  <span className="text-sm font-medium">{invoiceForm.branch}</span>
                  <p data-slot="fixed-branch" className="flex h-10 items-center rounded-lg border bg-muted/40 px-3 text-sm">
                    {branchRow?.branch_name}
                  </p>
                </div>
              ) : (
                <Field.Root name="branch" disabled={pending} className="flex min-w-0 flex-col items-stretch gap-1.5">
                  <div className="flex items-baseline gap-2">
                    <Field.Label className="text-sm font-medium">{invoiceForm.branch}</Field.Label>
                    <RequiredMark />
                  </div>
                  <Select
                    value={branch === "" ? null : branch}
                    items={branchOptions.map((row) => ({ value: row.branch_id, label: row.branch_name }))}
                    onValueChange={(next) => {
                      setBranch(String(next ?? ""));
                      clear({ branch: undefined });
                    }}
                  >
                    <SelectTrigger data-size="field" data-field="branch" className="h-10 w-full" aria-invalid={errors.branch ? true : undefined} aria-required="true">
                      <SelectValue placeholder={invoiceForm.chooseBranch} />
                    </SelectTrigger>
                    <SelectContent alignItemWithTrigger={false}>
                      {branchOptions.map((row) => (
                        <SelectItem key={row.branch_id} value={row.branch_id} className="h-10">
                          {row.branch_name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {errors.branch ? <p className="text-sm text-destructive">{errors.branch}</p> : null}
                </Field.Root>
              )}
              <Field.Root name="currency" disabled={pending} className="flex flex-col items-stretch gap-1.5">
                <Field.Label className="text-sm font-medium" nativeLabel={false} render={<span id="invoice-currency-label" />}>
                  {invoiceForm.currency}
                </Field.Label>
                <CurrencySwitch labelledBy="invoice-currency-label" value={currency} disabled={pending} onChange={changeCurrency} names={{ USD: labels.usd, KHR: labels.khr }} />
              </Field.Root>
              <div className="flex flex-col items-stretch gap-1.5 @lg:col-span-2">
                <span id="invoice-payment-type-label" className="text-sm font-medium">
                  {invoiceForm.paymentType}
                </span>
                <ChoiceSwitch
                  labelledBy="invoice-payment-type-label"
                  value={paymentType}
                  disabled={pending}
                  onChange={setPaymentType}
                  options={[
                    { value: "ANY_AMOUNT", label: invoiceForm.paymentAny },
                    { value: "FIXED_AMOUNT", label: invoiceForm.paymentFixed },
                  ]}
                />
                <p className="text-sm text-muted-foreground" data-slot="payment-type-hint">
                  {paymentType === "ANY_AMOUNT" ? invoiceForm.paymentAnyHint : invoiceForm.paymentFixedHint}
                </p>
              </div>
            </div>
          </FormSection>

          <InvoiceLines
            lines={lines}
            errors={errors.line}
            linesError={errors.lines}
            itemOptions={itemOptions}
            currency={currency}
            branchName={branchRow?.branch_name ?? ""}
            amounts={amounts}
            stockLeft={stockLeft}
            disabled={pending}
            onPick={pickItem}
            onChange={(key, patch) => {
              setLines((current) => current.map((line) => (line.key === key ? { ...line, ...patch } : line)));
              clearLine(key);
            }}
            onAdd={addLine}
            onRemove={(key) => setLines((current) => current.filter((line) => line.key !== key))}
          />

          <FormSection id="invoice-notes-section" step={4} icon={NotebookPenIcon} title={invoiceForm.notes} hint={invoiceForm.notesHint}>
            <Field.Root name="notes" disabled={pending} className="flex flex-col items-stretch gap-1.5">
              <Field.Label className="sr-only" id="invoice-notes">
                {invoiceForm.notes}
              </Field.Label>
              <Field.Control render={<Textarea name="notes" autoComplete="off" rows={3} className="min-h-24" value={notes} disabled={pending} onChange={(event) => setNotes(event.target.value)} />} />
            </Field.Root>
          </FormSection>

          <InvoiceSummary
            currency={currency}
            subtotal={subtotal}
            total={total}
            other={other}
            rate={rate}
            discount={discount}
            tax={tax}
            errors={{ discount: errors.discount ?? discountLive, tax: errors.tax }}
            pending={pendingKind}
            disabled={pending}
            onDiscount={(value) => {
              setDiscount(value);
              clear({ discount: undefined });
            }}
            onTax={(value) => {
              setTax(value);
              clear({ tax: undefined });
            }}
            onReview={() => submit("review", document.getElementById("invoice-form")!)}
            onSaveDraft={() => submit("draft", document.getElementById("invoice-form")!)}
          />
        </div>
      </Form>
    </div>
  );
}
