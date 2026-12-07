"use client";

import type { Version } from "./report-rows";
import { monthName, monthYear } from "./figures";
import { pl as t } from "./content";
import type { Reports } from "./use-reports";

export function CashTable({ version }: { reports: Reports; version: Version }) {
  return (
    <section data-slot="cash-table" aria-label={t.cash} className="flex flex-col gap-2 rounded-xl border bg-card p-5">
      <h2 className="text-base font-semibold">{t.cash}</h2>
      <p role="status" className="text-sm text-muted-foreground">
        The report API provides a cash position total for {monthName(version.month)} {monthYear(version.month)}, but does not provide per-account balances or reconciliation status for this table.
      </p>
    </section>
  );
}
