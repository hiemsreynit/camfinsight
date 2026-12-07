"use client";

import { AlertTriangleIcon, PackageIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { Money } from "@/components/shared/money";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatQuantity } from "@/lib/format";
import type { Currency } from "@/lib/types/financial-accounts";
import { fill, invoiceForm } from "./content";
import { FormSection } from "./form-section";
import { OptionCombobox, type ComboOption } from "./option-combobox";

export type FormLine = { key: string; item_id: string; description: string; quantity: string; price: string };

export type LineErrors = { item?: string; description?: string; quantity?: string; price?: string };

/** A label above its field (the lines are cards, so there is no header row) */
function LineField({ label, className, children }: { label: string; className?: string; children: React.ReactNode }) {
  return (
    <div className={className}>
      <span className="mb-1 block text-xs font-medium text-muted-foreground">{label}</span>
      {children}
    </div>
  );
}

export function InvoiceLines({
  lines,
  errors,
  linesError,
  itemOptions,
  currency,
  branchName,
  amounts,
  stockLeft,
  disabled,
  onPick,
  onChange,
  onAdd,
  onRemove,
}: {
  lines: FormLine[];
  errors: Record<string, LineErrors | undefined>;
  linesError?: string;
  itemOptions: ComboOption[];
  currency: Currency;
  branchName: string;
  /** The amount of each line by key, null when its quantity or price isn't a number */
  amounts: Record<string, number | null>;
  /** The stock left after the invoice of the line's item, null for a free line */
  stockLeft: Record<string, number | null>;
  disabled: boolean;
  onPick: (key: string, item_id: string | null) => void;
  onChange: (key: string, patch: Partial<FormLine>) => void;
  onAdd: () => void;
  onRemove: (key: string) => void;
}) {
  return (
    <FormSection id="invoice-items" step={3} icon={PackageIcon} title={invoiceForm.items} hint={invoiceForm.itemsHint}>
      {lines.length > 0 ? (
        <div className="flex flex-col">
          <ul className="flex flex-col gap-3">
            {lines.map((line, index) => {
              const own = errors[line.key] ?? {};
              const left = stockLeft[line.key];
              const amount = amounts[line.key];
              const n = index + 1;
              return (
                <li key={line.key} data-line={line.key} className="flex flex-col gap-3 rounded-xl border bg-muted/20 p-3.5">
                  <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-start gap-x-3 gap-y-3 @xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_5rem_minmax(0,7rem)_2.5rem]">
                    <LineField label={invoiceForm.item} className="col-span-2 min-w-0 @xl:col-span-1">
                      <OptionCombobox
                        options={itemOptions}
                        value={line.item_id === "" ? null : line.item_id}
                        onChange={(item_id) => onPick(line.key, item_id)}
                        placeholder={invoiceForm.itemPlaceholder}
                        label={`${invoiceForm.item} ${n}`}
                        noMatch={invoiceForm.noItemMatch}
                        field={`item_${line.key}`}
                        invalid={Boolean(own.item)}
                        disabled={disabled}
                      />
                    </LineField>
                    <LineField label={invoiceForm.description} className="col-span-2 @xl:col-span-1">
                      <Input
                        name={`description_${line.key}`}
                        aria-label={`${invoiceForm.description} ${n}`}
                        placeholder={invoiceForm.descriptionPlaceholder}
                        autoComplete="off"
                        value={line.description}
                        disabled={disabled}
                        aria-invalid={own.description ? true : undefined}
                        onChange={(event) => onChange(line.key, { description: event.target.value })}
                        className="h-10 px-3 text-sm"
                      />
                    </LineField>
                    <LineField label={invoiceForm.quantity}>
                      <Input
                        name={`quantity_${line.key}`}
                        aria-label={`${invoiceForm.quantity} ${n}`}
                        inputMode="decimal"
                        autoComplete="off"
                        value={line.quantity}
                        disabled={disabled}
                        aria-invalid={own.quantity ? true : undefined}
                        onChange={(event) => onChange(line.key, { quantity: event.target.value })}
                        className="h-10 text-right font-numeric tabular-nums"
                      />
                    </LineField>
                    <LineField label={fill(invoiceForm.price, { currency })}>
                      <Input
                        name={`price_${line.key}`}
                        aria-label={`${fill(invoiceForm.price, { currency })} ${n}`}
                        inputMode="decimal"
                        autoComplete="off"
                        value={line.price}
                        disabled={disabled}
                        aria-invalid={own.price ? true : undefined}
                        onChange={(event) => onChange(line.key, { price: event.target.value })}
                        className="h-10 text-right font-numeric tabular-nums"
                      />
                    </LineField>
                    <LineField label={fill(invoiceForm.amount, { currency })} className="hidden">
                      <span className="block min-w-0 truncate text-right text-sm" data-amount={line.key} title={amount === null ? undefined : String(amount)}>
                        {amount === null ? "—" : <Money amount={amount} currency={currency} />}
                      </span>
                    </LineField>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="col-span-2 size-10 justify-self-end self-end @xl:col-span-1"
                      aria-label={fill(invoiceForm.removeLineN, { n })}
                      disabled={disabled}
                      onClick={() => onRemove(line.key)}
                    >
                      <Trash2Icon aria-hidden="true" />
                    </Button>
                  </div>
                  {left !== null ? (
                    <p className={left < 0 ? "flex items-center gap-1.5 text-sm text-destructive" : "text-xs text-muted-foreground"} data-stock={line.key}>
                      {left < 0 ? <AlertTriangleIcon aria-hidden="true" className="size-4 shrink-0" /> : null}
                      <span>
                        {fill(invoiceForm.stockLeft, { branch_name: branchName })} <span className="font-numeric tabular-nums" data-stock-left={line.key}>{formatQuantity(left)}</span>
                        {left < 0 ? ` · ${invoiceForm.overStock}` : ""}
                      </span>
                    </p>
                  ) : null}
                  {Object.values(own).some(Boolean) ? (
                    <p className="text-sm text-destructive" data-line-error={line.key}>
                      {[own.item, own.description, own.quantity, own.price].filter(Boolean).join(" ")}
                    </p>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
      {linesError ? <p className="text-sm text-destructive">{linesError}</p> : null}
      <div>
        <Button type="button" variant="outline" data-slot="add-line" className="h-11 w-full border-dashed text-primary hover:bg-primary/5" disabled={disabled} onClick={onAdd}>
          <PlusIcon aria-hidden="true" />
          {invoiceForm.addLine}
        </Button>
      </div>
    </FormSection>
  );
}
