"use client";

import { CircleCheckIcon, CupSodaIcon, FileTextIcon, ShoppingBagIcon } from "lucide-react";
import Image from "next/image";
import { StatusBadge } from "@/components/shared/status-badge";
import { LogoTile, readCachedLogo } from "@/features/profile-and-business/business-view";
import { formatMoney } from "@/lib/money";
import { svgSource } from "@/lib/svg-source";
import type { Business } from "@/lib/types/business-and-branches";
import type { Customer } from "@/lib/types/customers";
import type { Currency } from "@/lib/types/financial-accounts";
import { cn } from "@/lib/utils";
import { fill, invoiceDetails, invoiceForm, invoicePay, labels, statusLabels } from "./content";
import type { InvoiceTemplate } from "./invoice-template";
import { customerDisplayName } from "./queries";
import { dayOf } from "./rules";

export type PreviewLine = { key: string; description: string; sku: string | null; quantity: number | null; price: number | null; amount: number | null };

/** What the invoice says, as typed so far or as saved */
export type InvoiceDocumentProps = {
  business: Business;
  number: string;
  customer: Customer | undefined;
  issued: string;
  due: string;
  branchName: string;
  currency: Currency;
  lines: PreviewLine[];
  subtotal: number;
  discount: number | null;
  tax: number | null;
  total: number;
  other: { amount: number; currency: Currency };
  rate: number;
  notes: string;
  template: InvoiceTemplate;
  /** A status to show in place of Draft, with its tone */
  status?: React.ReactNode;
  /** What has been paid so far: the totals then end with the balance still due */
  amountPaid?: number;
  /** The KHQR to pay the invoice (drawn by finance-service), once it has a bill: printed on the invoice */
  pay?: { khqrSvg: string; billNo: string | null };
};

/** The business's logo, or its initials where it has none */
export const logoOf = (business: Business) => readCachedLogo(business.logo) ?? business.logo ?? null;

/** Text shown while a field is still empty, so the page reads as a form to fill in, not as an error */
function Blank({ children }: { children: React.ReactNode }) {
  return <span className="text-muted-foreground/60 italic">{children}</span>;
}

const amount = (value: number | null, currency: Currency) => (value === null ? "—" : formatMoney(value, currency, { symbol: false }));

export function InvoiceDocument({ business, number, customer, issued, due, branchName, currency, lines, subtotal, discount, tax, total, other, rate, notes, template, status, amountPaid, pay }: InvoiceDocumentProps) {
  const modern = template === "modern";
  const contact = [customer?.phone_number, customer?.email].filter((value): value is string => Boolean(value && value.trim() !== ""));
  const businessContact = [business.phone_number, business.email].filter((value): value is string => Boolean(value && value.trim() !== ""));
  const badge = status ?? <StatusBadge tone="neutral" className="w-fit">{statusLabels.DRAFT}</StatusBadge>;
  const logo = <LogoTile name={business.business_name} logo={logoOf(business)} className={modern ? "size-14 rounded-xl bg-white text-lg text-primary shadow-sm ring-2 ring-white/40" : "size-14 rounded-xl text-lg"} />;

  const businessBlock = (
    <div className="flex min-w-0 items-center gap-3.5">
      {logo}
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className={cn("text-lg leading-6 font-semibold wrap-anywhere", modern && "text-primary-foreground")} data-preview="business-name">{business.business_name}</span>
        {business.address ? <p className={cn("text-xs wrap-anywhere", modern ? "text-primary-foreground/75" : "text-muted-foreground")}>{business.address}</p> : null}
        {businessContact.length > 0 ? <p className={cn("text-xs wrap-anywhere", modern ? "text-primary-foreground/75" : "text-muted-foreground")}>{businessContact.join(" · ")}</p> : null}
      </div>
    </div>
  );
  const numberBlock = (
    <div className={cn("flex min-w-0 flex-col gap-1", modern ? "sm:items-end sm:text-right" : "sm:items-end sm:text-right")}>
      <span className={cn("text-xs font-semibold tracking-[0.2em]", modern ? "text-primary-foreground/80" : "text-primary")}>{invoiceDetails.invoice}</span>
      <span className={cn("text-base font-semibold whitespace-nowrap", modern && "text-xl text-primary-foreground")} data-preview="number">{number.trim() === "" ? <Blank>{invoiceForm.previewNumber}</Blank> : number}</span>
      {badge}
    </div>
  );

  const billTo = (
    <div className={cn("flex min-w-0 flex-col gap-1", modern && "rounded-xl bg-muted/50 p-4")}>
      <span className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">{invoiceDetails.billTo}</span>
      <span className="font-medium wrap-anywhere" data-preview="customer">{customer ? customerDisplayName(customer) : <Blank>{invoiceForm.previewCustomer}</Blank>}</span>
      {customer?.address && customer.address.trim() !== "" ? <span className="text-xs text-muted-foreground wrap-anywhere">{customer.address}</span> : null}
      {contact.length > 0 ? <span className="text-xs text-muted-foreground wrap-anywhere">{contact.join(" · ")}</span> : null}
    </div>
  );
  const dates = (
    <dl className={cn("grid grid-cols-[auto_1fr] content-start gap-x-6 gap-y-1.5 text-sm", modern ? "rounded-xl bg-muted/50 p-4" : "sm:justify-self-end")}>
      <dt className="text-muted-foreground">{invoiceDetails.issueDate}</dt>
      <dd className="text-right" data-preview="issue-date">{issued === "" ? <Blank>—</Blank> : dayOf(issued)}</dd>
      <dt className="text-muted-foreground">{invoiceDetails.dueDate}</dt>
      <dd className="text-right" data-preview="due-date">{due === "" ? <Blank>—</Blank> : dayOf(due)}</dd>
      <dt className="text-muted-foreground">{invoiceDetails.branch}</dt>
      <dd className="text-right" data-preview="branch">{branchName === "" ? <Blank>—</Blank> : branchName}</dd>
    </dl>
  );

  const table = (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className={cn("text-left text-xs font-semibold tracking-wider uppercase", modern ? "bg-primary/8 text-primary" : "border-b-2 text-muted-foreground")}>
            <th scope="col" className={cn("py-2 pr-3", modern && "rounded-l-lg pl-3")}>{invoiceDetails.item}</th>
            <th scope="col" className="px-3 py-2 text-right">{invoiceDetails.quantity}</th>
            <th scope="col" className="px-3 py-2 text-right">{invoiceDetails.unitPrice}</th>
            <th scope="col" className={cn("py-2 pl-3 text-right", modern && "rounded-r-lg pr-3")}>{invoiceForm.previewAmount}</th>
          </tr>
        </thead>
        <tbody>
          {lines.length === 0 ? (
            <tr>
              <td colSpan={4} className="py-8 text-center">
                <span className="mx-auto flex w-fit flex-col items-center gap-2 text-muted-foreground/70">
                  <FileTextIcon aria-hidden="true" className="size-6" />
                  <span className="text-sm">{invoiceForm.previewNoLines}</span>
                </span>
              </td>
            </tr>
          ) : (
            lines.map((line) => (
              <tr key={line.key} data-line={line.key} className={cn(modern ? "even:bg-muted/40" : "border-b last:border-b-0")}>
                <td className={cn("py-3 pr-3 align-top", modern && "rounded-l-lg pl-3")}>
                  <span className="block font-medium wrap-anywhere">{line.description.trim() === "" ? <Blank>{invoiceForm.previewItem}</Blank> : line.description}</span>
                  {line.sku ? <span className="block text-xs text-muted-foreground">{line.sku}</span> : null}
                </td>
                <td className="px-3 py-3 text-right align-top font-numeric tabular-nums">{line.quantity ?? "—"}</td>
                <td className="px-3 py-3 text-right align-top font-numeric tabular-nums">{amount(line.price, currency)}</td>
                <td className={cn("py-3 pl-3 text-right align-top font-numeric tabular-nums", modern && "rounded-r-lg pr-3")}>{amount(line.amount, currency)}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );

  const paid = amountPaid ?? 0;
  const totals = (
    <dl className="ml-auto grid w-full max-w-xs grid-cols-[auto_1fr] gap-x-6 gap-y-1.5 text-sm">
      <dt className="text-muted-foreground">{invoiceDetails.subtotal}</dt>
      <dd className="text-right font-numeric tabular-nums" data-preview="subtotal">{formatMoney(subtotal, currency)}</dd>
      <dt className="text-muted-foreground">{invoiceDetails.discount}</dt>
      <dd className={cn("text-right font-numeric tabular-nums", (discount ?? 0) > 0 && "text-success")} data-preview="discount">{(discount ?? 0) > 0 ? "−" : ""}{formatMoney(discount ?? 0, currency)}</dd>
      <dt className="text-muted-foreground">{invoiceDetails.tax}</dt>
      <dd className="text-right font-numeric tabular-nums" data-preview="tax">{formatMoney(tax ?? 0, currency)}</dd>
      {paid > 0 ? (
        <>
          <div className="col-span-2 mt-1 border-t" />
          <dt className="font-semibold">{invoiceDetails.total}</dt>
          <dd className="text-right font-numeric font-semibold tabular-nums" data-preview="total">{formatMoney(total, currency)}</dd>
          <dt className="text-muted-foreground">{invoiceDetails.paid}</dt>
          <dd className="text-right font-numeric tabular-nums text-success" data-preview="paid">−{formatMoney(paid, currency)}</dd>
        </>
      ) : null}
      <div className={cn("col-span-2 mt-2 flex items-baseline justify-between gap-4 rounded-lg px-3 py-2", modern ? "bg-primary text-primary-foreground" : "bg-primary/5")}>
        <dt className="font-semibold">{paid > 0 ? invoiceDetails.balanceDue : invoiceDetails.totalDue}</dt>
        <dd className="min-w-0 text-right font-numeric text-lg font-semibold tabular-nums wrap-anywhere" data-preview={paid > 0 ? "balance" : "total"}>
          {formatMoney(paid > 0 ? Math.max(total - paid, 0) : total, currency)} <span className={cn("text-xs font-medium", modern ? "text-primary-foreground/80" : "text-muted-foreground")}>{currency}</span>
        </dd>
      </div>
      <dd className="col-span-2 text-right text-xs text-muted-foreground" data-preview="other">
        {fill(labels.otherCurrency, { amount: formatMoney(other.amount, other.currency), rate: String(rate).replace(/\B(?=(\d{3})+(?!\d))/g, ",") })}
      </dd>
    </dl>
  );

  const notesBlock =
    notes.trim() !== "" ? (
      <div className="flex flex-col gap-1 border-t pt-4">
        <span className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">{invoiceDetails.notes}</span>
        <p className="text-sm wrap-anywhere whitespace-pre-line" data-preview="notes">{notes}</p>
      </div>
    ) : null;

  // The KHQR card: what a customer knows from their bank app. The merchant is the branch that sells; the currency mark sits on the code
  const payBlock = pay ? (
    <div data-slot="invoice-pay" className="flex">
      <div className="flex w-full flex-col overflow-hidden rounded-2xl border bg-muted/40 print:break-inside-avoid">
        <div className="p-2 pb-2.5">
          <div className="overflow-hidden rounded-xl border bg-white shadow-xs">
            <div className="flex h-8 items-center justify-center bg-[#e21b1b] text-white">
              <span data-slot="khqr-mark" className="text-base leading-none font-extrabold tracking-[0.12em]">KHQR</span>
            </div>
            <div className="flex flex-col gap-1 p-2 pt-1.5">
              <span className="truncate text-xs font-medium text-neutral-900" data-slot="khqr-merchant">{branchName || business.business_name}</span>
              <span className="relative block">
                <Image src={svgSource(pay.khqrSvg)} alt={invoicePay.qrAlt} width={224} height={224} unoptimized className="block aspect-square w-full" />
                <span aria-hidden="true" className="absolute top-1/2 left-1/2 flex size-[17%] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-black text-sm leading-none font-semibold text-white ring-2 ring-white">
                  {currency === "USD" ? "$" : "៛"}
                </span>
              </span>
            </div>
          </div>
        </div>
        <p className="px-3 pb-2 text-[0.7rem] leading-snug wrap-anywhere" data-slot="khqr-remark">
          <span className="font-semibold">{invoicePay.remark}</span> {fill(invoicePay.remarkText, { number })}
        </p>
        <div className="flex items-center justify-between gap-2 border-t bg-card px-3 py-2">
          <p className="flex flex-wrap items-center gap-x-0.5 text-[0.65rem] leading-tight" data-slot="khqr-footer">
            {invoicePay.scanBefore} <CircleCheckIcon aria-hidden="true" className="size-3 text-success" /> {invoicePay.scanAfter}
          </p>
          <span aria-hidden="true" className="flex shrink-0 items-end gap-0.5 text-neutral-400">
            <ShoppingBagIcon className="size-6" />
            <CupSodaIcon className="size-4" />
          </span>
        </div>
      </div>
    </div>
  ) : null;

  // The KHQR card sits at the left of the totals, where the page is empty, so the invoice stays short
  const payAndTotals = payBlock ? <div className="grid items-start gap-5 sm:grid-cols-[13.5rem_minmax(0,1fr)]">{payBlock}{totals}</div> : totals;

  if (modern) {
    return (
      <article data-template="modern" aria-label={invoiceForm.livePreview} className="flex flex-col overflow-hidden rounded-xl border bg-card shadow-md">
        <header className="flex flex-col gap-4 bg-gradient-to-br from-primary to-primary/80 p-5 text-primary-foreground sm:flex-row sm:items-start sm:justify-between sm:p-7">
          {businessBlock}
          {numberBlock}
        </header>
        <div className="flex flex-col gap-6 p-5 sm:p-7">
          <div className="grid gap-3 sm:grid-cols-2">
            {billTo}
            {dates}
          </div>
          {table}
          {payAndTotals}
          {notesBlock}
        </div>
      </article>
    );
  }
  return (
    <article data-template="classic" aria-label={invoiceForm.livePreview} className="relative flex flex-col gap-7 overflow-hidden rounded-xl border bg-card p-5 shadow-md sm:p-8">
      <span aria-hidden="true" className="absolute inset-x-0 top-0 h-1.5 bg-primary" />
      <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        {businessBlock}
        {numberBlock}
      </header>
      <div className="grid gap-5 sm:grid-cols-2">
        {billTo}
        {dates}
      </div>
      {table}
      {payAndTotals}
      {notesBlock}
    </article>
  );
}

/** The invoice beside its form: it changes as the form does */
export function LiveInvoicePreview(props: InvoiceDocumentProps) {
  return (
    <div data-slot="invoice-live-preview" className="flex flex-col gap-3">
      <p className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
        <span aria-hidden="true" className="relative flex size-2">
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-success/60 motion-reduce:animate-none" />
          <span className="relative inline-flex size-2 rounded-full bg-success" />
        </span>
        {invoiceForm.livePreview}
      </p>
      <div className="rounded-2xl bg-gradient-to-b from-muted/70 to-muted/30 p-3 sm:p-5">
        <InvoiceDocument {...props} />
      </div>
    </div>
  );
}
