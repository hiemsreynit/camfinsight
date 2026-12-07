"use client";

import { useState } from "react";
import { CalendarIcon, ChevronDownIcon, ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { formatMonth } from "@/lib/format";
import { cn } from "@/lib/utils";

const SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

export type MonthPickerLabels = { previousYear: string; nextYear: string; latest: string };
const DEFAULT_LABELS: MonthPickerLabels = { previousYear: "Previous year", nextYear: "Next year", latest: "This month" };

/**
 * Picks one month in a small dialog: the year with its arrows, then the twelve months. It scales to any number of months where a
 * list of months does not, and months outside `min` and `max` (or turned off by `disabled`) cannot be chosen.
 */
export function MonthPicker({
  value,
  onChange,
  triggerLabel,
  min,
  max,
  disabled,
  extra,
  labels = DEFAULT_LABELS,
  icon = <CalendarIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />,
  triggerClassName,
}: {
  /** The chosen month (`YYYY-MM`), or the `extra` value when that is what is chosen */
  value: string;
  onChange: (value: string) => void;
  triggerLabel: string;
  /** The earliest and the latest month that can be chosen (`YYYY-MM`) */
  min: string;
  max: string;
  /** Months that cannot be chosen although they are between `min` and `max` */
  disabled?: (month: string) => boolean;
  /** A choice that is not a month, such as "All time" */
  extra?: { value: string; label: string };
  labels?: MonthPickerLabels;
  icon?: React.ReactNode;
  triggerClassName?: string;
}) {
  const [open, setOpen] = useState(false);
  const chosen = MONTH.test(value) ? value : null;
  const startYear = () => Number((chosen ?? max).slice(0, 4));
  const [year, setYear] = useState(startYear);
  const minYear = Number(min.slice(0, 4));
  const maxYear = Number(max.slice(0, 4));
  const off = (month: string) => month < min || month > max || (disabled?.(month) ?? false);
  const pick = (next: string) => {
    onChange(next);
    setOpen(false);
  };
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        // Opening starts on the year of the chosen month
        if (next) setYear(startYear());
        setOpen(next);
      }}
    >
      <PopoverTrigger aria-label={triggerLabel} render={<Button variant="outline" className={cn("h-10 gap-2 px-3", triggerClassName)} />}>
        {icon}
        <span className="flex-1 truncate text-left">{triggerLabel}</span>
        <ChevronDownIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
      </PopoverTrigger>
      <PopoverContent align="start" className="flex w-72 flex-col gap-0 p-0" data-slot="month-picker">
        <div className="flex items-center justify-between gap-2 border-b py-1 pr-1 pl-4">
          <span role="status" className="font-numeric text-lg font-semibold tabular-nums">
            {year}
          </span>
          <div className="flex">
            <Button type="button" variant="ghost" size="icon" className="size-10 text-muted-foreground" aria-label={labels.previousYear} disabled={year <= minYear} onClick={() => setYear((current) => current - 1)}>
              <ChevronLeftIcon aria-hidden="true" className="size-4" />
            </Button>
            <Button type="button" variant="ghost" size="icon" className="size-10 text-muted-foreground" aria-label={labels.nextYear} disabled={year >= maxYear} onClick={() => setYear((current) => current + 1)}>
              <ChevronRightIcon aria-hidden="true" className="size-4" />
            </Button>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-y-1 p-2">
          {SHORT.map((name, index) => {
            const month = `${year}-${String(index + 1).padStart(2, "0")}`;
            const selected = chosen === month;
            const latest = month === max;
            return (
              <button
                key={month}
                type="button"
                aria-label={formatMonth(month)}
                aria-pressed={selected}
                disabled={off(month)}
                onClick={() => pick(month)}
                className={cn(
                  "relative flex h-11 items-center justify-center rounded-md text-sm transition-colors focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:text-muted-foreground/40",
                  selected ? "bg-primary font-semibold text-primary-foreground" : "font-medium hover:bg-muted disabled:hover:bg-transparent",
                )}
              >
                {name}
                {latest && !selected ? <span aria-hidden="true" className="absolute bottom-1.5 size-1 rounded-full bg-primary" /> : null}
              </button>
            );
          })}
        </div>
        <div className="flex items-center justify-between gap-2 border-t px-2 py-1">
          <Button type="button" variant="ghost" className="h-10 px-2 text-accent-foreground" disabled={off(max)} onClick={() => pick(max)}>
            {labels.latest}
          </Button>
          {extra ? (
            <Button type="button" variant="ghost" aria-pressed={value === extra.value} className={cn("h-10 px-2", value === extra.value ? "font-semibold text-primary underline underline-offset-4" : "text-accent-foreground")} onClick={() => pick(extra.value)}>
              {extra.label}
            </Button>
          ) : null}
        </div>
      </PopoverContent>
    </Popover>
  );
}
