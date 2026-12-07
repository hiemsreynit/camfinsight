"use client";

import { Field } from "@base-ui/react/field";
import { CheckCircle2Icon, CircleAlertIcon, type LucideIcon } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export type TextFieldProps = Omit<React.ComponentProps<"input">, "name" | "className"> & {
  name: string;
  label: string;
  optionalLabel?: string;
  /** The 40 px input of the app screens, instead of the 48 px one of the authentication screens */
  compact?: boolean;
  icon?: LucideIcon;
  error?: React.ReactNode;
  invalid?: boolean;
  /** A hint under the input */
  hint?: string;
  success?: string;
  /** Buttons inside the input at the right, before the error icon (the password toggle) */
  trailing?: React.ReactNode;
  className?: string;
  /** Rendered under the input and its message, still inside the field (the password checklist) */
  children?: React.ReactNode;
  labelAddon?: React.ReactNode;
  tone?: "warning";
};

/** The `*` of a required field, beside its label and outside it: a screen reader hears `aria-required` instead */
export function RequiredMark() {
  return (
    <span data-slot="required-mark" aria-hidden="true" className="-ml-1 text-sm font-medium text-destructive">
      *
    </span>
  );
}

export function TextField({
  name,
  label,
  optionalLabel,
  compact = false,
  icon: Icon,
  error,
  invalid,
  hint,
  success,
  trailing,
  className,
  children,
  disabled,
  labelAddon,
  tone,
  ...inputProps
}: TextFieldProps) {
  const isInvalid = invalid ?? !!error;
  // Date and time inputs keep the browser's picker button at the right: no state icon squeezed in beside it
  // (the red border and the message below still show the error)
  const picker = ["date", "time", "datetime-local", "month", "week"].includes(String(inputProps.type ?? ""));
  const stateIcon = !picker && (isInvalid || !!success);
  const right = trailing ? (stateIcon ? "pr-20" : "pr-12") : stateIcon ? "pr-10" : undefined;
  return (
    <Field.Root name={name} disabled={disabled} className={cn("flex flex-col items-stretch gap-1.5", className)}>
      <div className="flex items-baseline gap-2">
        <Field.Label className="text-sm font-medium text-foreground">{label}</Field.Label>
        {String(inputProps["aria-required"]) === "true" ? <RequiredMark /> : null}
        {optionalLabel ? <Field.Description className="text-sm text-muted-foreground">{optionalLabel}</Field.Description> : null}
        {labelAddon}
      </div>
      <div className="relative">
        {Icon ? <Icon aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" /> : null}
        <Input
          {...inputProps}
          aria-invalid={isInvalid || undefined}
          className={cn(compact ? "h-10 px-3 text-sm md:text-sm" : "h-12 px-3.5 text-base md:text-base", Icon && "pl-10", right, success && "border-success", tone === "warning" && "border-chart-3 bg-chart-3/10")}
        />
        <div className="absolute inset-y-0 right-2 flex items-center gap-1">
          {trailing}
          {!stateIcon ? null : isInvalid ? (
            <CircleAlertIcon aria-hidden="true" className="mr-1 size-4 text-destructive" />
          ) : success ? (
            <CheckCircle2Icon aria-hidden="true" className="mr-1 size-4 text-success" />
          ) : null}
        </div>
      </div>
      {hint ? <p className="text-sm text-muted-foreground">{hint}</p> : null}
      {success ? <p className="text-sm text-success">{success}</p> : null}
      <Field.Error match={!!error} className="text-sm text-destructive">
        {error}
      </Field.Error>
      {children}
    </Field.Root>
  );
}
