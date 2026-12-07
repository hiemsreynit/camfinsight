"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRightIcon, ChartColumnIcon } from "lucide-react";
import { useCurrentUser } from "@/components/layout/use-current-user";
import { EmptyState } from "@/components/shared/empty-state";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { DashboardAlertGroup, DashboardAlertsData } from "@/lib/api/dashboard";
import { useSelection } from "@/lib/branch-selection";
import { branchScope } from "@/lib/permissions";
import { loadAttentionAction } from "./actions";
import { attention, fill } from "./content";
import { amountOf, type DashboardFigures } from "./figures";
import { links } from "./links";
import { AttentionItem } from "./needs-attention";

type Row = DashboardFigures["attention"][number];
type Group = { key: string; title: string; count: number; rows: Row[]; more: { href: string; label: string } | null };

/** The three kinds the dashboard card mixes, each with its rows and a link to its full list when the API sent fewer */
function groupsOf(alerts: DashboardAlertsData, rate: number): Group[] {
  const amount = (usd: number) => amountOf(usd, "USD", rate);
  const more = (group: DashboardAlertGroup, href: string, label: string) => (group.count > group.rows.length ? { href, label: fill(label, { count: group.count }) } : null);
  return [
    {
      key: "overdue_invoices",
      title: attention.groupOverdueInvoices,
      count: alerts.overdue_invoices.count,
      rows: alerts.overdue_invoices.rows.map((r) => ({ kind: "overdue_invoice" as const, number: r.number, party: r.counterparty, usd: r.balance_due, amount: amount(r.balance_due) })),
      more: more(alerts.overdue_invoices, `${links.invoices}?status=overdue`, attention.openAllInvoices),
    },
    {
      key: "overdue_bills",
      title: attention.groupOverdueBills,
      count: alerts.overdue_bills.count,
      rows: alerts.overdue_bills.rows.map((r) => ({ kind: "overdue_bill" as const, number: r.number, party: r.counterparty, usd: r.balance_due, amount: amount(r.balance_due) })),
      more: more(alerts.overdue_bills, `${links.bills}?status=overdue`, attention.openAllBills),
    },
    {
      key: "upcoming_invoices",
      title: attention.groupUpcoming,
      count: alerts.upcoming_invoices.count,
      rows: alerts.upcoming_invoices.rows.map((r) => ({ kind: "upcoming_invoice" as const, number: r.number, party: r.counterparty, usd: r.balance_due, days: r.days, amount: amount(r.balance_due) })),
      more: more(alerts.upcoming_invoices, links.invoices, attention.openAllInvoices),
    },
  ].filter((group) => group.count > 0);
}

/** The dashboard card's "View all": everything that needs attention, by kind, in the dashboard's branch scope */
export function AttentionScreen() {
  const user = useCurrentUser();
  const selection = useSelection();
  const branchId = branchScope(user, selection.branch_id).branch_id ?? null;
  const [state, setState] = useState<{ status: "loading" } | { status: "error"; message: string } | { status: "ready"; groups: Group[] }>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!user) return;
    let active = true;
    void loadAttentionAction(branchId).then((res) => {
      if (!active) return;
      setState(res.ok ? { status: "ready", groups: groupsOf(res.data.alerts, res.data.rate) } : { status: "error", message: res.message });
    });
    return () => {
      active = false;
    };
  }, [user, branchId, attempt]);

  const total = state.status === "ready" ? state.groups.reduce((sum, group) => sum + group.count, 0) : 0;
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <Breadcrumb aria-label={attention.breadcrumbs}>
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbLink render={<Link href="/dashboard" className="inline-flex min-h-10 items-center" />}>{attention.dashboard}</BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbPage>{attention.title}</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
        <div>
          <div className="flex items-center gap-2">
            <h1 tabIndex={-1} className="text-2xl font-semibold outline-none">
              {attention.title}
            </h1>
            {total > 0 ? (
              <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-destructive/10 px-2 font-numeric text-xs font-semibold tabular-nums text-danger-ink">{total}</span>
            ) : null}
          </div>
          <p className="mt-1 text-sm text-muted-foreground">{attention.pageText}</p>
        </div>
      </div>

      {state.status === "loading" ? (
        <div aria-busy="true" className="flex flex-col gap-3 rounded-xl border bg-card p-5">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-12" />
          ))}
        </div>
      ) : state.status === "error" ? (
        <div className="flex flex-col items-start gap-3 rounded-xl border bg-card p-5">
          <p className="text-sm text-muted-foreground">{attention.loadFailed}</p>
          <Button type="button" variant="outline" className="h-10 px-4" onClick={() => {
            setState({ status: "loading" });
            setAttempt((n) => n + 1);
          }}>
            {attention.tryAgain}
          </Button>
        </div>
      ) : state.groups.length === 0 ? (
        <div className="rounded-xl border bg-card p-5">
          <EmptyState icon={<ChartColumnIcon />} title={attention.emptyTitle} />
        </div>
      ) : (
        state.groups.map((group) => (
          <section key={group.key} aria-labelledby={`attention-${group.key}`} data-slot={`attention-${group.key}`} className="flex flex-col gap-2 rounded-xl border bg-card p-5">
            <div className="flex items-center gap-2">
              <h2 id={`attention-${group.key}`} className="text-base font-semibold">
                {group.title}
              </h2>
              <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-muted px-1.5 font-numeric text-xs font-semibold tabular-nums">{group.count}</span>
            </div>
            <ul>
              {group.rows.map((row, index) => (
                <AttentionItem key={`${row.kind}-${index}`} row={row} currency="USD" />
              ))}
            </ul>
            {group.more ? (
              <Link href={group.more.href} className="inline-flex min-h-10 items-center gap-1 self-start rounded-md px-1 text-sm font-medium text-primary outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50">
                {group.more.label}
                <ArrowRightIcon aria-hidden="true" className="size-4" />
              </Link>
            ) : null}
          </section>
        ))
      )}
    </div>
  );
}
