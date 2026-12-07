"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ArrowDownLeftIcon,
  ArrowRightIcon,
  BanknoteIcon,
  CircleHelpIcon,
  ClockIcon,
  ReceiptTextIcon,
  RotateCwIcon,
  ShoppingBagIcon,
  TriangleAlertIcon,
  type LucideIcon,
} from "lucide-react";
import { Money } from "@/components/shared/money";
import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { DashboardRecentTransaction } from "@/lib/api/dashboard";
import type { Currency } from "@/lib/types/financial-accounts";
import { formatDay } from "@/lib/format";
import { cn } from "@/lib/utils";
import { getBranchRecentTransactionsAction } from "./actions";
import { details } from "./content";

type Kind = "payment" | "sale" | "income" | "expense" | "uncategorised";

/** The kind of entry, from what the app writes: "Payment of invoice …", "Walk-in sale …" */
function kindOf(row: DashboardRecentTransaction): Kind {
  if (row.is_uncategorized) return "uncategorised";
  if (row.transaction_type === "EXPENSE") return "expense";
  const text = (row.description ?? "").toLowerCase();
  if (text.startsWith("payment of invoice") || text.startsWith("payment")) return "payment";
  if (text.startsWith("walk-in sale") || text.includes("sale")) return "sale";
  return "income";
}

const KIND_ICON: Record<Kind, LucideIcon> = {
  payment: BanknoteIcon,
  sale: ShoppingBagIcon,
  income: ArrowDownLeftIcon,
  expense: ReceiptTextIcon,
  uncategorised: CircleHelpIcon,
};
const KIND_TONE: Record<Kind, string> = {
  payment: "bg-success/10 text-success-ink",
  sale: "bg-accent text-accent-foreground",
  income: "bg-success/10 text-success-ink",
  expense: "bg-destructive/10 text-danger-ink",
  uncategorised: "bg-chart-3/20 text-warning-ink",
};
const KIND_LABEL: Record<Kind, string> = {
  payment: details.activityPayment,
  sale: details.activitySale,
  income: details.activityIncome,
  expense: details.activityExpense,
  uncategorised: details.activityUncategorised,
};

export function RecentActivity({ branch_id }: { branch_id: string }) {
  const [result, setResult] = useState<{ branch_id: string; attempt: number; state: "ready" | "error"; rows: DashboardRecentTransaction[]; message: string | null } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const current = result?.branch_id === branch_id && result.attempt === attempt ? result : null;

  useEffect(() => {
    let current = true;
    void getBranchRecentTransactionsAction(branch_id).then((result) => {
      if (!current) return;
      if (result.ok) {
        setResult({ branch_id, attempt, state: "ready", rows: result.data, message: null });
      } else {
        // A branch created a moment ago is refused for up to 10 minutes (finance-service's branch cache): not an error to alarm about
        setResult({ branch_id, attempt, state: "error", rows: [], message: result.code === "BRANCH_ACCESS_DENIED" ? details.activityNew : details.activityFailed });
      }
    }).catch(() => {
      if (!current) return;
      setResult({ branch_id, attempt, state: "error", rows: [], message: details.activityFailed });
    });
    return () => { current = false; };
  }, [branch_id, attempt]);

  return (
    <section className="flex flex-col gap-4 rounded-xl border bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold">{details.recentActivity}</h2>
          <p className="text-sm text-muted-foreground">{details.recentActivityNote}</p>
        </div>
        <Link href={`/financial-records/transactions?branch=${encodeURIComponent(branch_id)}`} className={cn(buttonVariants({ variant: "ghost" }), "h-10 gap-1 px-2 text-primary")}>
          {details.viewTransactions}
          <ArrowRightIcon aria-hidden="true" className="size-4" />
        </Link>
      </div>
      {!current ? (
        <div aria-busy="true" className="flex flex-col gap-3 py-2"><Skeleton className="h-12 w-full" /><Skeleton className="h-12 w-full" /><Skeleton className="h-12 w-full" /></div>
      ) : current.state === "error" ? (
        <div role="status" className="flex flex-wrap items-center gap-3 rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
          {current.message === details.activityNew ? <ClockIcon aria-hidden="true" className="size-4 shrink-0" /> : <TriangleAlertIcon aria-hidden="true" className="size-4 shrink-0" />}
          <span className="min-w-0 flex-1">{current.message}</span>
          <Button type="button" variant="outline" className="h-10 px-4" onClick={() => setAttempt((value) => value + 1)}>
            <RotateCwIcon aria-hidden="true" />
            {current.message === details.activityNew ? details.chartCheckAgain : details.chartRetry}
          </Button>
        </div>
      ) : current.rows.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">{details.activityEmpty}</p>
      ) : (
        // A timeline: one icon per kind of entry, joined by a line, newest first
        <ol className="flex flex-col">
          {current.rows.slice(0, 5).map((row, index, shown) => {
            const currency = row.original_currency as Currency;
            const amount = row.transaction_type === "EXPENSE" ? -Math.abs(row.original_amount) : Math.abs(row.original_amount);
            const kind = kindOf(row);
            const Icon = KIND_ICON[kind];
            return (
              <li key={row.transaction_id} className="relative flex gap-3 pb-5 last:pb-0">
                {index < shown.length - 1 ? <span aria-hidden="true" className="absolute top-9 bottom-0 left-4 w-px bg-border" /> : null}
                <span aria-hidden="true" className={cn("relative flex size-8 shrink-0 items-center justify-center rounded-full", KIND_TONE[kind])}>
                  <Icon className="size-4" />
                </span>
                <div className="flex min-w-0 flex-1 flex-wrap items-start justify-between gap-x-4 gap-y-0.5 pt-1">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{row.description || row.counterparty_name || details.activityNoDescription}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      <span className="sr-only">{KIND_LABEL[kind]} · </span>
                      {[formatDay(row.transaction_date), row.account_name, row.is_uncategorized ? details.activityUncategorised : row.category_name].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                  <Money amount={amount} currency={currency} className={cn("text-sm font-semibold", amount < 0 ? "text-destructive" : "text-success")} />
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
