"use client";

import { Field } from "@base-ui/react/field";
import { useMemo } from "react";
import { RequiredMark } from "@/components/shared/text-field";
import { Select, SelectContent, SelectItem, SelectSeparator, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

export type ChoiceOption = { value: string; label: string; detail?: string; disabled?: boolean };

export function ChoiceField({
  field,
  label,
  placeholder,
  value,
  options,
  actions = [],
  error,
  hint,
  badge,
  required = true,
  disabled = false,
  tone,
  onChange,
  onAction,
}: {
  field: string;
  label: string;
  placeholder: string;
  value: string;
  options: ChoiceOption[];
  actions?: { value: string; label: string }[];
  error?: string;
  hint?: React.ReactNode;
  badge?: React.ReactNode;
  required?: boolean;
  disabled?: boolean;
  tone?: "warning";
  onChange: (value: string) => void;
  onAction?: (value: string) => void;
}) {
  const items = useMemo(() => [...options, ...actions], [options, actions]);
  return (
    <Field.Root name={field} disabled={disabled} className="flex min-w-0 flex-col items-stretch gap-1.5">
      <div className="flex flex-wrap items-baseline gap-2">
        <Field.Label className="text-sm font-medium">{label}</Field.Label>
        {required ? <RequiredMark /> : null}
        {badge}
      </div>
      <Select
        value={value === "" ? null : value}
        items={items}
        onValueChange={(next) => {
          const chosen = String(next ?? "");
          if (actions.some((action) => action.value === chosen)) onAction?.(chosen);
          else onChange(chosen);
        }}
      >
        <SelectTrigger
          data-size="field"
          data-field={field}
          className={cn("h-10 w-full", tone === "warning" && "border-chart-3 bg-chart-3/10")}
          aria-invalid={error ? true : undefined}
          aria-required={required ? "true" : undefined}
        >
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent alignItemWithTrigger={false}>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value} disabled={option.disabled} className="min-h-10">
              <span className="flex w-full items-center justify-between gap-3">
                <span>{option.label}</span>
                {option.detail ? <span className="text-xs text-muted-foreground">{option.detail}</span> : null}
              </span>
            </SelectItem>
          ))}
          {actions.length > 0 ? <SelectSeparator /> : null}
          {actions.map((action) => (
            <SelectItem key={action.value} value={action.value} className="min-h-10 text-primary">
              {action.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {hint ? <p className="text-sm text-muted-foreground">{hint}</p> : null}
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
    </Field.Root>
  );
}
