"use client";

import { ChevronDownIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export type FilterOption = { value: string; label: string };

/** An option that doesn't narrow the list: "All categories", "All branches", … */
const ALL = /^all\s/i;

export function FilterMenu({
  triggerLabel,
  value,
  options,
  onChange,
  icon,
  triggerClassName,
  defaultValue,
  children,
}: {
  triggerLabel: string;
  value: string;
  options: FilterOption[];
  onChange: (value: string) => void;
  /** Shown before the label, e.g. the branch switcher's building */
  icon?: React.ReactNode;
  triggerClassName?: string;
  /** A starting value that isn't "All …" (e.g. this year): not shown as a narrowed filter */
  defaultValue?: string;
  children?: React.ReactNode;
}) {
  // The button always reads "Category: All categories" / "Category: Beverages": the filter's name and its current choice
  const hasAll = options.some((option) => ALL.test(option.label));
  const selected = options.find((option) => option.value === value);
  const unfiltered = selected !== undefined && ALL.test(selected.label);
  // Tinted only when moved off its starting value: the given default, else the first option ("All …", this year, Active)
  const narrowed = hasAll && selected !== undefined && !unfiltered && value !== (defaultValue ?? options[0]?.value);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={triggerLabel}
        data-filtered={narrowed ? "" : undefined}
        render={<Button variant="outline" className={cn("h-10 gap-2 px-3", narrowed && "border-primary/40 bg-accent/60 text-accent-foreground hover:bg-accent", triggerClassName)} />}
      >
        {icon}
        <span className="truncate">{triggerLabel}</span>
        <ChevronDownIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-48">
        <DropdownMenuRadioGroup value={value} onValueChange={(next) => onChange(String(next))}>
          {options.map((option) => (
            <DropdownMenuRadioItem key={option.value} value={option.value} closeOnClick className="h-10">
              {option.label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
