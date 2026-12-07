"use client";

import { Field } from "@base-ui/react/field";
import { useMemo } from "react";
import { RequiredMark } from "@/components/shared/text-field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export function ChoiceField({
  field,
  label,
  placeholder,
  value,
  options,
  error,
  disabled,
  onChange,
}: {
  field: string;
  label: string;
  placeholder: string;
  value: string;
  options: { value: string; label: string }[];
  error?: string;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  const items = useMemo(() => options, [options]);
  return (
    <Field.Root name={field} disabled={disabled} className="flex min-w-0 flex-col items-stretch gap-1.5">
      <div className="flex items-baseline gap-2">
        <Field.Label className="text-sm font-medium">{label}</Field.Label>
        <RequiredMark />
      </div>
      <Select value={value === "" ? null : value} items={items} onValueChange={(next) => onChange(String(next ?? ""))}>
        <SelectTrigger data-size="field" data-field={field} className="h-10 w-full" aria-invalid={error ? true : undefined} aria-required="true">
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent alignItemWithTrigger={false}>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value} className="min-h-10">
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
    </Field.Root>
  );
}
