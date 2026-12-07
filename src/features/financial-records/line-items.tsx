"use client";

import { PlusIcon, Trash2Icon } from "lucide-react";
import { Money } from "@/components/shared/money";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { lineAmount, totalsOf } from "@/lib/finance-figures";
import type { Currency } from "@/lib/types/financial-accounts";
import { cn } from "@/lib/utils";
import { billForm, fill } from "./content";
import { LIMITS } from "./rules";

export type LineValues = { description: string; quantity: string; unit_price: string };

export const emptyLine = (): LineValues => ({ description: "", quantity: "1", unit_price: "" });

const numberOf = (text: string) => {
  const value = Number(text.trim());
  return text.trim() !== "" && Number.isFinite(value) && value >= 0 ? value : 0;
};

/** The totals of the typed lines at a VAT rate */
export function totalsOfValues(lines: LineValues[], tax_rate: string, currency: Currency) {
  return totalsOf(lines.map((line) => ({ quantity: numberOf(line.quantity), unit_price: numberOf(line.unit_price) })), numberOf(tax_rate), currency);
}

export function LineItems({
  lines,
  currency,
  tax_rate,
  error,
  disabled = false,
  readOnlyDescriptions = false,
  pill,
  note,
  onChange,
}: {
  lines: LineValues[];
  currency: Currency;
  tax_rate: string;
  error?: string;
  disabled?: boolean;
  readOnlyDescriptions?: boolean;
  /** A pill beside the title ("Read from document") */
  pill?: string;
  note?: React.ReactNode;
  onChange: (lines: LineValues[]) => void;
}) {
  const totals = totalsOfValues(lines, tax_rate, currency);
  const set = (index: number, patch: Partial<LineValues>) => onChange(lines.map((line, i) => (i === index ? { ...line, ...patch } : line)));
  return (
    <section data-slot="line-items" className="flex flex-col gap-4 rounded-xl border bg-card p-5">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-base font-semibold">{billForm.lineItems}</h2>
        {pill ? <span className="rounded-full bg-accent px-2 py-0.5 text-xs font-medium text-accent-foreground">{pill}</span> : null}
      </div>
      <div className="hidden grid-cols-[minmax(0,3fr)_6rem_8rem_8rem_2.5rem] gap-3 text-xs font-medium text-muted-foreground md:grid">
        <span>{billForm.description}</span>
        <span>{billForm.quantity}</span>
        <span>{billForm.unitPrice}</span>
        <span className="text-right">{`${billForm.amount} (${currency})`}</span>
        <span />
      </div>
      <ul className="flex flex-col gap-3">
        {lines.map((line, index) => (
          <li key={index} data-line={index + 1} className="grid grid-cols-2 items-center gap-3 md:grid-cols-[minmax(0,3fr)_6rem_8rem_8rem_2.5rem]">
            <div className="col-span-2 md:col-span-1">
              {readOnlyDescriptions ? (
                <p className="text-sm wrap-anywhere">{line.description}</p>
              ) : (
                <Input
                  aria-label={`${billForm.description} ${index + 1}`}
                  value={line.description}
                  maxLength={LIMITS.description}
                  disabled={disabled}
                  onChange={(event) => set(index, { description: event.target.value })}
                  className="h-10 text-sm md:text-sm"
                />
              )}
            </div>
            <Input
              aria-label={`${billForm.quantity} ${index + 1}`}
              inputMode="decimal"
              value={line.quantity}
              disabled={disabled}
              onChange={(event) => set(index, { quantity: event.target.value })}
              className="h-10 font-numeric text-sm tabular-nums md:text-sm"
            />
            <Input
              aria-label={`${billForm.unitPrice} ${index + 1}`}
              inputMode="decimal"
              value={line.unit_price}
              disabled={disabled}
              onChange={(event) => set(index, { unit_price: event.target.value })}
              className="h-10 font-numeric text-sm tabular-nums md:text-sm"
            />
            <span className="flex justify-end text-sm" data-slot="line-amount">
              <Money amount={lineAmount(numberOf(line.quantity), numberOf(line.unit_price), currency)} currency={currency} symbol={false} />
            </span>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-10 justify-self-end"
              aria-label={fill(billForm.removeLine, { n: index + 1 })}
              disabled={disabled || lines.length === 1}
              onClick={() => onChange(lines.filter((_, i) => i !== index))}
            >
              <Trash2Icon aria-hidden="true" />
            </Button>
          </li>
        ))}
      </ul>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {readOnlyDescriptions ? null : (
        <div>
          <Button type="button" variant="outline" className="h-10 gap-2 px-3" disabled={disabled} onClick={() => onChange([...lines, emptyLine()])}>
            <PlusIcon aria-hidden="true" />
            {billForm.addLine}
          </Button>
        </div>
      )}
      <dl className={cn("ml-auto flex w-full flex-col gap-1.5 text-sm md:max-w-xs")} data-slot="totals">
        <div className="flex justify-between gap-3">
          <dt className="text-muted-foreground">{billForm.subtotal}</dt>
          <dd>
            <Money amount={totals.subtotal} currency={currency} />
          </dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-muted-foreground">{`${billForm.vat} ${numberOf(tax_rate)}%`}</dt>
          <dd>
            <Money amount={totals.tax_amount} currency={currency} />
          </dd>
        </div>
        <div className="flex justify-between gap-3 border-t pt-1.5 text-base font-semibold">
          <dt>{billForm.total}</dt>
          <dd className="flex items-baseline gap-1.5">
            <Money amount={totals.total_amount} currency={currency} />
            <span className="text-xs font-medium text-muted-foreground">{currency}</span>
          </dd>
        </div>
      </dl>
      {note}
    </section>
  );
}
