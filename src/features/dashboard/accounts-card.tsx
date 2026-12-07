import Link from "next/link";
import { ArrowRightIcon } from "lucide-react";
import { Money } from "@/components/shared/money";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { accounts, fill } from "./content";
import type { AccountSplit, DashboardFigures } from "./figures";
import { links } from "./links";

type Kind = "receivable" | "payable";
type Split = AccountSplit & { amounts: DashboardFigures["receivable"]["amounts"] };

const NOTES: Record<Kind, { all: [one: string, other: string]; branch: [one: string, other: string] }> = {
  receivable: { all: [accounts.invoiceAll, accounts.invoicesAll], branch: [accounts.invoiceBranch, accounts.invoicesBranch] },
  payable: { all: [accounts.billAll, accounts.billsAll], branch: [accounts.billBranch, accounts.billsBranch] },
};

export const ACCOUNT_LABELS: Record<Kind, string> = { receivable: accounts.receivable, payable: accounts.payable };

export function AccountsCard({ kind, figures, allBranches, action, className }: { kind: Kind; figures: DashboardFigures; allBranches: boolean; action?: React.ReactNode; className?: string }) {
  const split: Split = figures[kind];
  const { currency } = figures;
  const [one, other] = NOTES[kind][allBranches ? "all" : "branch"];
  if (!split.available) {
    return (
      <section data-slot="accounts-card" data-kind={kind} aria-labelledby={`accounts-${kind}`} className={cn("flex flex-col gap-3 rounded-xl border bg-card p-5", className)}>
        <div className="flex items-start justify-between gap-3">
          <h2 id={`accounts-${kind}`} className="text-base font-semibold">{ACCOUNT_LABELS[kind]}</h2>
          {action}
        </div>
        <p role="status" className="text-sm text-muted-foreground">This summary can’t be shown for the selected branch right now.</p>
      </section>
    );
  }
  const parts = [
    { key: "not_due", usd: split.not_due, bar: "bg-primary", dot: "bg-primary", label: accounts.notDue, amount: split.amounts.not_due },
    { key: "within_7", usd: split.within_7, bar: "bg-chart-3", dot: "bg-chart-3", label: accounts.within7, amount: split.amounts.within_7 },
    { key: "overdue", usd: split.overdue, bar: "bg-destructive", dot: "bg-destructive", label: accounts.overdue, amount: split.amounts.overdue },
  ] as const;
  return (
    <section data-slot="accounts-card" data-kind={kind} aria-labelledby={`accounts-${kind}`} className={cn("flex flex-col gap-3 rounded-xl border bg-card p-5", className)}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id={`accounts-${kind}`} className="text-base font-semibold">
            {ACCOUNT_LABELS[kind]}
          </h2>
          <p className="text-sm text-muted-foreground">{fill(split.count === 1 ? one : other, { count: split.count })}</p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <Link href={kind === "receivable" ? links.invoices : links.bills} className={cn(buttonVariants({ variant: "ghost" }), "h-10 gap-2 px-2 text-primary")}>
            <span>{kind === "receivable" ? accounts.viewInvoices : accounts.viewBills}</span>
            <ArrowRightIcon aria-hidden="true" className="size-4" />
          </Link>
          {action}
        </div>
      </div>
      <p className="mt-2 flex flex-wrap items-baseline gap-x-1.5 font-numeric text-3xl font-semibold tabular-nums">
        <Money amount={split.amounts.total.shown} currency={currency} />
        <span className="text-xs font-medium text-muted-foreground">{currency === "KHR" ? accounts.khr : accounts.usd}</span>
      </p>
      <div aria-hidden="true" data-slot="accounts-bar" className="flex h-2 gap-1">
        {parts
          .filter((part) => part.usd > 0)
          .map((part) => (
            <span key={part.key} data-part={part.key} className={cn("h-full rounded-full", part.bar)} style={{ flexGrow: part.usd, flexBasis: 0 }} />
          ))}
      </div>
      <ul className="flex flex-col gap-2 text-sm">
        {parts.map((part) => (
          <li key={part.key} data-line={part.key} className="flex items-center gap-2">
            <span aria-hidden="true" className={cn("size-2 shrink-0 rounded-full", part.dot)} />
            <span className="min-w-0 flex-1 text-muted-foreground">{part.label}</span>
            <Money amount={part.amount.shown} currency={currency} className={cn(part.key === "overdue" && part.usd > 0 && "text-destructive")} />
          </li>
        ))}
      </ul>
    </section>
  );
}
