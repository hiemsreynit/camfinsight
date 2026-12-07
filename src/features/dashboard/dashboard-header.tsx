"use client";

import { MonthPicker as MonthPickerDialog } from "@/components/shared/month-picker";
import { formatMonth, phnomPenhMonth } from "@/lib/format";
import { useView } from "@/lib/use-view";

/** The earliest month the picker offers: any month since then can be chosen, with or without figures */
const FIRST_MONTH = "2020-01";

/** The dashboard's month from the URL (`?month=YYYY-MM`), or null for the current month or anything invalid or in the future */
export function monthParam(value: string | null, current = phnomPenhMonth(new Date())): string | null {
  if (value === ALL_TIME) return ALL_TIME;
  return value && /^\d{4}-(0[1-9]|1[0-2])$/.test(value) && value <= current ? value : null;
}

/** The month menu's "everything so far" choice, kept in the URL as `?month=all` */
export const ALL_TIME = "all";

/** Picks the month the KPI cards show; kept in the URL so a reload or a shared link keeps it */
export function MonthPicker({ resolved }: { resolved?: string | null }) {
  const view = useView();
  const current = phnomPenhMonth(new Date());
  // With no month in the URL the dashboard opens on this month, or on the latest month with data: `resolved` says which
  const chosen = monthParam(view.params.get("month"), current) ?? resolved ?? current;
  return (
    <MonthPickerDialog
      triggerLabel={chosen === ALL_TIME ? "All time" : formatMonth(chosen)}
      value={chosen}
      onChange={(next) => view.set({ month: next })}
      min={FIRST_MONTH}
      max={current}
      extra={{ value: ALL_TIME, label: "All time" }}
      triggerClassName="h-11 gap-2.5 rounded-lg px-4 text-sm font-medium"
    />
  );
}

export function DashboardHeader({ title, subtitle, children }: { title: string; subtitle: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0">
        <h1 tabIndex={-1} className="text-2xl font-semibold outline-none">
          {title}
        </h1>
        {subtitle ? <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p> : null}
      </div>
      {children ? <div className="flex flex-wrap items-center gap-2 sm:justify-end">{children}</div> : null}
    </div>
  );
}
