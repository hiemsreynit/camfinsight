"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRightIcon, FlagIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatMoney } from "@/lib/money";
import { listTargetBudgetsAction, type TargetBudgetRow } from "./actions";
import { budgets, fill, loadError } from "./content";
import { dayText } from "./overview-tab";
import { Panel } from "./parts";

/** The What-if tab's saved target budgets, each opening its comparison with what is recorded */
export function BudgetsPanel() {
  const [state, setState] = useState<{ status: "loading" } | { status: "ready"; rows: TargetBudgetRow[] } | { status: "error"; message: string }>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    void listTargetBudgetsAction().then((res) => {
      // The list's own words: a backend message ("The page or item you asked for was not found") says nothing here
      if (active) setState(res.ok ? { status: "ready", rows: res.rows } : { status: "error", message: budgets.loadFailed });
    });
    return () => {
      active = false;
    };
  }, [attempt]);

  return (
    <Panel title={budgets.listTitle} text={budgets.listText} className="lg:col-span-3">
      {state.status === "loading" ? (
        <div aria-busy="true" className="grid gap-3 sm:grid-cols-2">
          <Skeleton className="h-20 rounded-lg" />
          <Skeleton className="h-20 rounded-lg" />
        </div>
      ) : state.status === "error" ? (
        <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
          {state.message}
          <Button
            type="button"
            variant="outline"
            className="h-10 px-4"
            onClick={() => {
              setState({ status: "loading" });
              setAttempt((n) => n + 1);
            }}
          >
            {loadError.tryAgain}
          </Button>
        </div>
      ) : state.rows.length === 0 ? (
        <p className="flex items-center gap-3 rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
          <FlagIcon aria-hidden="true" className="size-4 shrink-0" />
          {budgets.empty}
        </p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {state.rows.map((row) => (
            <li key={row.id}>
              <Link
                href={`/forecasting/budgets/${row.id}`}
                aria-label={fill(budgets.open, { name: row.name })}
                className="flex h-full items-center gap-3 rounded-lg border p-4 hover:bg-accent/50 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
              >
                <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground [&_svg]:size-5">
                  <FlagIcon />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{row.name}</span>
                  <span className="block text-sm text-muted-foreground">
                    {fill(budgets.periodLine, { from: dayText(row.period_start), to: dayText(row.period_end), branch: row.branch_name ?? budgets.allBranches })}
                  </span>
                  <span className="block font-numeric text-xs text-muted-foreground tabular-nums">{fill(budgets.expectedRevenue, { amount: formatMoney(row.revenue) })}</span>
                </span>
                <ArrowRightIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
