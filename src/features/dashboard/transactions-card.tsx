import Link from "next/link";
import { ArrowRightIcon, ChartColumnIcon } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { shortBankDescription } from "@/lib/bank-description";
import { formatDayMonth } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import { fill, transactions, welcome } from "./content";
import type { DashboardFigures, TransactionRow } from "./figures";
import { links } from "./links";

const signed = (row: TransactionRow) => `${row.amount < 0 ? "−" : "+"}${formatMoney(Math.abs(row.amount), row.currency)}`;

function Amount({ row }: { row: TransactionRow }) {
  return (
    <div className="flex flex-col items-end text-right">
      <span data-slot="tx-amount" className={cn("font-numeric text-sm font-medium tabular-nums whitespace-nowrap", row.amount > 0 ? "text-success" : row.amount < 0 ? "text-destructive" : "text-foreground")}>
        {signed(row)}
      </span>
      <span data-slot="tx-currency" className="font-numeric text-xs tabular-nums text-muted-foreground">
        {row.approx === null ? fill(transactions.currencyOnly, { currency: row.currency }) : fill(transactions.approx, { currency: row.currency, amount: row.approx })}
      </span>
    </div>
  );
}

function CategoryChip({ children }: { children: React.ReactNode }) {
  return <span className="inline-flex min-h-6 max-w-full items-center rounded-full bg-success/10 px-2.5 py-0.5 text-xs font-medium text-success-ink">{children}</span>;
}

/** A bank record's who and where (the full text on hover), and under it the account with the bank */
function Described({ row }: { row: TransactionRow }) {
  const short = shortBankDescription(row.description);
  return (
    <>
      <div title={row.description} className="line-clamp-2 text-sm font-medium wrap-anywhere">
        {short.text}
      </div>
      <div className="text-xs text-muted-foreground wrap-anywhere">{short.bank ? `${row.line} · ${short.bank}` : row.line}</div>
    </>
  );
}

export function TransactionsCard({ figures, action, className }: { figures: DashboardFigures; action?: React.ReactNode; className?: string }) {
  const rows = figures.transactions;
  return (
    <section data-slot="transactions-card" aria-labelledby="transactions-title" className={cn("overflow-hidden rounded-xl border bg-card", className)}>
      <div className="flex items-center justify-between gap-3 p-5">
        <h2 id="transactions-title" className="text-base font-semibold">
          {transactions.title}
        </h2>
        <div className="flex shrink-0 items-center gap-1">
          <Link href={links.transactions} className={cn(buttonVariants({ variant: "ghost" }), "h-10 gap-2 px-2 text-primary")}>
            <span>{transactions.viewAll}</span>
            <ArrowRightIcon aria-hidden="true" className="size-4" />
          </Link>
          {action}
        </div>
      </div>
      {rows.length === 0 ? (
        <div className="px-5 pb-5">
          <EmptyState icon={<ChartColumnIcon />} title={welcome.chartEmptyTitle} text={welcome.chartEmptyText} />
        </div>
      ) : (
        <>
          {/* About five rows tall: the rest scrolls inside the card, so the page itself stays short */}
          <div data-slot="transactions-scroll" className="hidden max-h-[22rem] overflow-y-auto md:block">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/40 hover:bg-muted/40">
                  <TableHead className="w-24 px-5">{transactions.date}</TableHead>
                  <TableHead>{transactions.description}</TableHead>
                  <TableHead>{transactions.category}</TableHead>
                  <TableHead className="px-5 text-right">{transactions.amount}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.key} data-row={row.key}>
                    <TableCell className="px-5 align-top text-muted-foreground">{formatDayMonth(row.date)}</TableCell>
                    <TableCell className="max-w-0 min-w-48 align-top whitespace-normal wrap-anywhere">
                      <Described row={row} />
                    </TableCell>
                    <TableCell className="align-top">
                      <CategoryChip>{row.category}</CategoryChip>
                    </TableCell>
                    <TableCell className="px-5 align-top">
                      <Amount row={row} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <ul data-slot="transactions-scroll" className="flex max-h-[26rem] flex-col overflow-y-auto border-t md:hidden">
            {rows.map((row) => (
              <li key={row.key} data-row={row.key} className="flex flex-col gap-2 border-b p-4 last:border-0">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <Described row={row} />
                  </div>
                  <Amount row={row} />
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <span>{formatDayMonth(row.date)}</span>
                  <CategoryChip>{row.category}</CategoryChip>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
