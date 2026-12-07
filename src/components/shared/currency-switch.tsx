"use client";

import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import type { Currency } from "@/lib/types/financial-accounts";
import { cn } from "@/lib/utils";

/** USD | KHR as one two-part switch: each name sits in the middle of its half, whatever the width */
export function CurrencySwitch({
  labelledBy,
  value,
  onChange,
  disabled,
  names,
  className,
}: {
  labelledBy: string;
  value: Currency;
  onChange: (next: Currency) => void;
  disabled?: boolean;
  names: { USD: string; KHR: string };
  className?: string;
}) {
  return (
    <RadioGroup aria-labelledby={labelledBy} value={value} disabled={disabled} onValueChange={(next) => onChange(next as Currency)} className={cn("grid h-10 grid-cols-2 gap-1 rounded-lg bg-muted p-1", className)}>
      {(["USD", "KHR"] as const).map((code) => (
        <label
          key={code}
          className="relative grid cursor-pointer place-items-center rounded-md text-sm font-medium text-muted-foreground transition-colors has-[[data-checked]]:bg-background has-[[data-checked]]:text-foreground has-[[data-checked]]:shadow-sm has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50"
        >
          <RadioGroupItem value={code} aria-label={names[code]} className="absolute inset-0 size-full cursor-pointer opacity-0" />
          <span aria-hidden="true" className="pointer-events-none">{names[code]}</span>
        </label>
      ))}
    </RadioGroup>
  );
}
