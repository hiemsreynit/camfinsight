import Link from "next/link";
import { StatusBadge, type StatusTone } from "@/components/shared/status-badge";
import { ArrowRightIcon, ChartColumnIcon, ChevronRightIcon } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { Money } from "@/components/shared/money";
import { cn } from "@/lib/utils";
import { attention, fill, header } from "./content";
import type { AttentionRow, DashboardFigures } from "./figures";
import { attentionHref } from "./links";

type Row = DashboardFigures["attention"][number];

/** Rows the card shows, as on the Banking card; everything is on the "View all" page */
const CARD_ROWS = 5;
export const ATTENTION_PAGE = "/dashboard/attention";

/** A row's name (left), the line under it, and its status (right, under the amount) */
function rowTexts(row: AttentionRow): { title: string; detail: string; status: string; tone: StatusTone; overdue: boolean } {
  switch (row.kind) {
    case "overdue_invoices":
      return { title: fill(attention.overdueInvoices, { count: row.count }), detail: row.oldest_days === 1 ? attention.oldestOne : fill(attention.oldest, { days: row.oldest_days }), status: attention.overdue, tone: "danger", overdue: true };
    case "overdue_invoice":
    case "overdue_bill":
      return { title: row.number, detail: row.party, status: attention.overdue, tone: "danger", overdue: true };
    case "upcoming_invoice":
      return {
        title: row.number,
        detail: row.party,
        status: row.days <= 0 ? attention.today : row.days === 1 ? attention.tomorrow : fill(attention.inDays, { days: row.days }),
        tone: "warning",
        overdue: false,
      };
  }
}

export function AttentionItem({ row, currency }: { row: Row; currency: DashboardFigures["currency"] }) {
  const { title, detail, status, tone, overdue } = rowTexts(row);
  return (
    <li className="border-b last:border-0">
      <Link href={attentionHref(row)} data-row={row.kind} className="-mx-2 flex w-[calc(100%+1rem)] items-center gap-3 rounded-lg px-2 py-2.5 text-left text-sm text-foreground outline-none hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50">
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate font-medium">{title}</span>
          <span className="truncate text-xs text-muted-foreground">{detail}</span>
        </span>
        <span className="flex shrink-0 flex-col items-end gap-1">
          <Money amount={row.amount.shown} currency={currency} className={cn("text-sm font-semibold", overdue ? "text-destructive" : "text-foreground")} />
          <StatusBadge tone={tone} className="min-h-5 px-1.5 py-0 text-[11px]">
            {status}
          </StatusBadge>
        </span>
        <ChevronRightIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
      </Link>
    </li>
  );
}

export function NeedsAttention({ figures, scopeName, action, className }: { figures: DashboardFigures; scopeName: string | null; action?: React.ReactNode; className?: string }) {
  const rows = figures.attention;
  return (
    <section data-slot="needs-attention" aria-labelledby="attention-title" className={cn("flex flex-col gap-3 rounded-xl border bg-card p-5", className)}>
      <div className="flex items-center gap-2">
        <h2 id="attention-title" className="text-base font-semibold">
          {attention.title}
        </h2>
        {rows.length > 0 ? (
          <span data-slot="attention-count" className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-destructive/10 px-1.5 font-numeric text-xs font-semibold tabular-nums text-danger-ink">
            {rows.length}
          </span>
        ) : null}
        <div className="ml-auto flex shrink-0 items-center gap-1">
          {action}
          {rows.length > 0 ? (
            <Link
              href={ATTENTION_PAGE}
              aria-label={attention.viewAllLabel}
              className="-my-2 inline-flex min-h-10 items-center gap-1 rounded-md px-1 text-sm font-medium text-primary outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              {attention.viewAll}
              <ArrowRightIcon aria-hidden="true" className="size-4" />
            </Link>
          ) : null}
        </div>
      </div>
      {rows.length === 0 ? (
        <EmptyState
          icon={<ChartColumnIcon />}
          title={attention.emptyTitle}
          text={fill(attention.emptyText, { scope: scopeName === null ? header.scopeAll : fill(header.scopeBranch, { branch: scopeName }) })}
        />
      ) : (
        <ul>
          {rows.slice(0, CARD_ROWS).map((row, index) => (
            <AttentionItem key={`${row.kind}-${index}`} row={row} currency={figures.currency} />
          ))}
        </ul>
      )}

    </section>
  );
}
