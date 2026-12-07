"use client";

import { DownloadIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Version } from "./report-rows";
import { monthName, monthYear } from "./figures";
import { monthFigures } from "./report-data";
import { pl as t } from "./content";
import { CashTable } from "./cash-table";
import type { Reports } from "./use-reports";

export function PlTab({ reports, version, onExport }: { reports: Reports; version: Version; onExport?: () => void }) {
  const figures = monthFigures[version.scope][version.month];
  return (
    <div data-slot="pl-tab" className="flex flex-col gap-6">
      <section className="flex flex-col gap-4 rounded-xl border bg-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold">{t.heading}</h2>
            <p className="text-sm text-muted-foreground">{monthName(version.month)} {monthYear(version.month)}</p>
          </div>
          <Button type="button" variant="outline" className="h-10 px-4" onClick={onExport}>
            <DownloadIcon aria-hidden="true" />
            {t.export}
          </Button>
        </div>
        {figures ? (
          <dl className="grid gap-3 sm:grid-cols-3">
            <div><dt className="text-sm text-muted-foreground">{t.totalRevenue}</dt><dd className="font-numeric text-lg tabular-nums">{reports.money(figures.revenue)}</dd></div>
            <div><dt className="text-sm text-muted-foreground">{t.totalExpenses}</dt><dd className="font-numeric text-lg tabular-nums">{reports.money(figures.expenses)}</dd></div>
            <div><dt className="text-sm text-muted-foreground">{t.netProfit}</dt><dd className="font-numeric text-lg tabular-nums">{reports.money(figures.net_profit)}</dd></div>
          </dl>
        ) : null}
        <p role="status" className="text-sm text-muted-foreground">The monthly report API returns aggregate totals, but does not provide the revenue and expense account breakdown needed for this profit and loss table.</p>
      </section>
      <CashTable reports={reports} version={version} />
    </div>
  );
}
