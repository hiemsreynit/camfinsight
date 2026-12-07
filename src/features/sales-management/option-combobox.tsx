"use client";

import { XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Combobox, ComboboxContent, ComboboxEmpty, ComboboxInput, ComboboxItem, ComboboxList } from "@/components/ui/combobox";

export type ComboOption = { value: string; label: string; hint?: string; disabled?: boolean };

export function OptionCombobox({
  options,
  value,
  onChange,
  placeholder,
  label,
  noMatch,
  clearLabel,
  field,
  invalid,
  disabled,
  clearable = false,
}: {
  options: ComboOption[];
  value: string | null;
  onChange: (value: string | null) => void;
  placeholder: string;
  /** The input's accessible name */
  label: string;
  noMatch: string;
  /** The clear button's name, when `clearable` */
  clearLabel?: string;
  field?: string;
  invalid?: boolean;
  disabled?: boolean;
  clearable?: boolean;
}) {
  const selected = options.find((option) => option.value === value) ?? null;
  return (
    <div className="flex items-center gap-1">
      <Combobox
        items={options}
        value={selected}
        // At most 100 rows drawn at once: a business can have thousands of items; typing narrows the list
        limit={100}
        disabled={disabled}
        isItemEqualToValue={(a: ComboOption, b: ComboOption) => a.value === b.value}
        filter={(option: ComboOption, query: string) => `${option.label} ${option.hint ?? ""}`.toLowerCase().includes(query.trim().toLowerCase())}
        onValueChange={(option: ComboOption | null) => onChange(option ? option.value : null)}
      >
        <ComboboxInput
          placeholder={placeholder}
          aria-label={label}
          aria-invalid={invalid ? true : undefined}
          data-field={field}
          disabled={disabled}
          className="h-10 min-w-0 flex-1"
        />
        <ComboboxContent>
          <ComboboxEmpty>{options.length === 0 ? "No data" : noMatch}</ComboboxEmpty>
          <ComboboxList>
            {(option: ComboOption) => (
              <ComboboxItem key={option.value} value={option} disabled={option.disabled} className="min-h-10">
                <span className="flex min-w-0 flex-col">
                  <span className="truncate font-medium" title={option.label}>
                    {option.label}
                  </span>
                  {option.hint ? <span className="truncate text-xs text-muted-foreground">{option.hint}</span> : null}
                </span>
              </ComboboxItem>
            )}
          </ComboboxList>
        </ComboboxContent>
      </Combobox>
      {clearable && selected !== null ? (
        <Button type="button" variant="ghost" size="icon" className="size-10 shrink-0" aria-label={clearLabel} onClick={() => onChange(null)}>
          <XIcon aria-hidden="true" />
        </Button>
      ) : null}
    </div>
  );
}
