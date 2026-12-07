"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { customRange, fill, header } from "./content";
import { HORIZONS, MAX_HORIZON, MIN_HORIZON, addDays, horizonTo } from "./forecast-math";

/** The range as the URL keeps it: one of 30/60/90 days, or a custom end date */
export type Range = { kind: "preset"; days: number } | { kind: "custom"; to: string; days: number };

const segment = "h-9 rounded-md px-3 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground data-[active=true]:bg-background data-[active=true]:text-foreground data-[active=true]:shadow-sm";

export function RangeControl({ range, today, onChange }: { range: Range; today: string; onChange: (next: Range) => void }) {
  const [open, setOpen] = useState(false);
  const [to, setTo] = useState(range.kind === "custom" ? range.to : addDays(today, 91));
  const days = horizonTo(today, to);

  return (
    <div role="group" aria-label={header.ranges} className="flex h-11 items-center gap-1 rounded-lg bg-muted p-1">
      {HORIZONS.map((n) => (
        <button key={n} type="button" data-active={range.kind === "preset" && range.days === n} aria-pressed={range.kind === "preset" && range.days === n} className={segment} onClick={() => onChange({ kind: "preset", days: n })}>
          {fill(header.days, { n })}
        </button>
      ))}
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          render={
            <button type="button" data-active={range.kind === "custom"} aria-pressed={range.kind === "custom"} className={segment}>
              {range.kind === "custom" ? fill(header.customDays, { n: range.days }) : header.custom}
            </button>
          }
        />
        <PopoverContent align="end" className="w-80 gap-3 p-4">
          <p className="text-sm font-semibold">{customRange.title}</p>
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1.5 text-sm font-medium">
              {customRange.from}
              <Input value={customRange.today} readOnly disabled className="h-10" />
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-medium">
              {customRange.to}
              <Input
                type="date"
                value={to}
                min={addDays(today, MIN_HORIZON - 1)}
                max={addDays(today, MAX_HORIZON - 1)}
                onChange={(e) => setTo(e.target.value)}
                aria-invalid={days === null}
                className="h-10"
              />
            </label>
          </div>
          <p role="status" className={cn("rounded-md bg-muted px-3 py-2 text-xs", days === null ? "text-destructive" : "text-muted-foreground")}>
            {days === null ? customRange.outOfRange : fill(customRange.days, { n: days })}
          </p>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" className="h-10 px-4" onClick={() => setOpen(false)}>
              {customRange.cancel}
            </Button>
            <Button
              type="button"
              className="h-10 px-4"
              disabled={days === null}
              onClick={() => {
                if (days === null) return;
                onChange({ kind: "custom", to, days });
                setOpen(false);
              }}
            >
              {customRange.apply}
            </Button>
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}
