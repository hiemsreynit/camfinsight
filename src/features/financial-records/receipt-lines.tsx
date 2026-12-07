"use client";

import { PlusIcon, Trash2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { fill, receiptForm } from "./content";
import { emptyLine, type LineValues } from "./receipt-values";
import { RECEIPT_LIMITS } from "./rules";

const COLUMNS = "md:grid-cols-[minmax(0,3fr)_6rem_8rem_8rem_2.5rem]";

/**
 * The line items of a receipt: description, quantity, unit price and amount, all typed as printed. Nothing is added up
 * or checked against the total. At most 100 lines: the button stops there and says so.
 */
export function ReceiptLines({ lines, errors, disabled = false, onChange }: { lines: LineValues[]; errors: Record<string, string>; disabled?: boolean; onChange: (lines: LineValues[]) => void }) {
  const set = (index: number, patch: Partial<LineValues>) => onChange(lines.map((line, i) => (i === index ? { ...line, ...patch } : line)));
  const full = lines.length >= RECEIPT_LIMITS.maxLines;
  const input = (index: number, key: keyof LineValues, label: string, extra?: string) => {
    const error = errors[`line.${index}.${key}`];
    return (
      <Input
        aria-label={`${label} ${index + 1}`}
        aria-invalid={error ? true : undefined}
        title={error}
        inputMode={key === "description" ? undefined : "decimal"}
        value={lines[index][key]}
        maxLength={key === "description" ? RECEIPT_LIMITS.description : undefined}
        disabled={disabled}
        onChange={(event) => set(index, { [key]: event.target.value })}
        className={cn("h-10 text-sm md:text-sm", key !== "description" && "font-numeric tabular-nums", extra)}
      />
    );
  };
  const lineErrors = lines.flatMap((_, index) => (["description", "quantity", "unit_price", "amount"] as const).flatMap((key) => (errors[`line.${index}.${key}`] ? [`${index + 1}: ${errors[`line.${index}.${key}`]}`] : [])));
  return (
    <section data-slot="line-items" className="flex flex-col gap-4 rounded-xl border bg-card p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-base font-semibold">{receiptForm.lineItems}</h2>
        <span className="font-numeric text-xs tabular-nums text-muted-foreground">{fill(receiptForm.lineCount, { n: lines.length })}</span>
      </div>
      {lines.length > 0 ? (
        <>
          <div className={cn("hidden grid-cols-1 gap-3 text-xs font-medium text-muted-foreground md:grid", COLUMNS)}>
            <span>{receiptForm.lineDescription}</span>
            <span>{receiptForm.lineQuantity}</span>
            <span>{receiptForm.lineUnitPrice}</span>
            <span>{receiptForm.lineAmount}</span>
            <span />
          </div>
          <ul className="flex flex-col gap-3">
            {lines.map((_, index) => (
              <li key={index} data-line={index + 1} className={cn("grid grid-cols-2 items-center gap-3", COLUMNS)}>
                <div className="col-span-2 md:col-span-1">{input(index, "description", receiptForm.lineDescription)}</div>
                {input(index, "quantity", receiptForm.lineQuantity)}
                {input(index, "unit_price", receiptForm.lineUnitPrice)}
                {input(index, "amount", receiptForm.lineAmount)}
                <Button type="button" variant="ghost" size="icon" className="size-10 justify-self-end" aria-label={fill(receiptForm.removeLine, { n: index + 1 })} disabled={disabled} onClick={() => onChange(lines.filter((__, i) => i !== index))}>
                  <Trash2Icon aria-hidden="true" />
                </Button>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {errors.lines ? <p className="text-sm text-destructive">{errors.lines}</p> : null}
      {lineErrors.length > 0 ? (
        <ul className="list-disc pl-5 text-sm text-destructive">
          {lineErrors.map((message) => (
            <li key={message}>{message}</li>
          ))}
        </ul>
      ) : null}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" variant="outline" className="h-10 gap-2 px-3" disabled={disabled || full} onClick={() => onChange([...lines, emptyLine()])}>
          <PlusIcon aria-hidden="true" />
          {receiptForm.addLine}
        </Button>
        <p className="text-sm text-muted-foreground">{full ? receiptForm.maxLines : receiptForm.linesHint}</p>
      </div>
    </section>
  );
}
