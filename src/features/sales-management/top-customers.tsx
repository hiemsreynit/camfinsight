"use client";

import Link from "next/link";
import { Money } from "@/components/shared/money";
import { initialsOf } from "@/lib/initials";
import { fill, overviewPage } from "./content";
import type { OverviewFigures } from "./figures";
import { monthName } from "./rules";

export function TopCustomers({ rows, month }: { rows: OverviewFigures["top_customers"]; month: string }) {
  const largest = rows[0]?.invoiced_amount ?? 0;
  return (
    <section data-slot="top-customers" aria-labelledby="sales-top-customers" className="flex min-w-0 flex-col gap-4 rounded-xl border bg-card p-4 sm:p-5">
      <div>
        <h2 id="sales-top-customers" className="text-base font-semibold">
          {overviewPage.topCustomers}
        </h2>
        <p className="text-sm text-muted-foreground">{fill(overviewPage.invoicedIn, { month: monthName(month) })}</p>
      </div>
      {rows.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground" data-slot="top-empty">
          {fill(overviewPage.noTopCustomers, { month: monthName(month) })}
        </p>
      ) : (
        <ol className="flex flex-col gap-3">
          {rows.map((row) => (
            <li key={row.customer_id} data-row={row.customer_id}>
              <Link
                href={`/sales/customers/${row.customer_id}`}
                className="flex items-center gap-3 rounded-lg p-1 outline-none hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-medium text-accent-foreground">
                  {initialsOf(row.customer_name)}
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="truncate text-sm font-medium" title={row.customer_name}>
                      {row.customer_name}
                    </span>
                    <span className="max-w-32 shrink-0 truncate text-sm" data-cell="invoiced">
                      <Money amount={row.invoiced_amount} />
                    </span>
                  </span>
                  <span aria-hidden="true" className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                    <span className="block h-full rounded-full bg-primary" style={{ width: `${largest > 0 ? Math.max(2, Math.round((row.invoiced_amount / largest) * 100)) : 0}%` }} data-bar={row.customer_id} />
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
