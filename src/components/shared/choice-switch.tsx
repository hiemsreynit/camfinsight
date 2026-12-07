"use client";

import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { cn } from "@/lib/utils";

/** A two-or-more part switch for one choice: each name sits in the middle of its part, whatever the width */
export function ChoiceSwitch<T extends string>({
  labelledBy,
  value,
  onChange,
  disabled,
  options,
  className,
}: {
  labelledBy: string;
  value: T;
  onChange: (next: T) => void;
  disabled?: boolean;
  options: readonly { value: T; label: string }[];
  className?: string;
}) {
  return (
    <RadioGroup
      aria-labelledby={labelledBy}
      value={value}
      disabled={disabled}
      onValueChange={(next) => onChange(next as T)}
      className={cn("grid h-10 gap-1 rounded-lg bg-muted p-1", className)}
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      {options.map((option) => (
        <label
          key={option.value}
          className="relative grid cursor-pointer place-items-center rounded-md px-2 text-sm font-medium text-muted-foreground transition-colors has-[[data-checked]]:bg-background has-[[data-checked]]:text-foreground has-[[data-checked]]:shadow-sm has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50"
        >
          <RadioGroupItem value={option.value} aria-label={option.label} className="absolute inset-0 size-full cursor-pointer opacity-0" />
          <span aria-hidden="true" className="pointer-events-none truncate">{option.label}</span>
        </label>
      ))}
    </RadioGroup>
  );
}
