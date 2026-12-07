"use client";

import { StatusBadge, type StatusTone } from "@/components/shared/status-badge";
import { shortBankDescription } from "@/lib/bank-description";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDate } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import type { TransactionCategory } from "@/lib/types/banking";
import { CategoryPicker } from "./category-picker";
import { LineError, type FailedSave } from "./import/shared";
import { Truncated } from "./banking-ui";
import { details, fill, transactionsTab } from "./content";
import type { TransactionDto } from "./banking-service";

const STATUS: Record<TransactionDto["reconciliation_status"], { tone: StatusTone; text: string }> = {
  MATCHED: { tone: "success", text: details.txMatched },
  NEEDS_REVIEW: { tone: "warning", text: details.txNeedsReview },
  UNMATCHED: { tone: "neutral", text: details.txUnmatched },
};

const day = (date: string) => formatDate(`${date}T12:00:00+07:00`);

type Props = {
  rows: TransactionDto[];
  till: boolean;
  /** The picker's options; without them the category is text */
  categories?: TransactionCategory[];
  onCategory?: (transaction: TransactionDto, category_id: string) => void;
  pendingId?: string | null;
  failed?: Record<string, FailedSave>;
  onRetry?: (transaction_id: string) => void;
};

/** A table from tablet width up; on a phone one card per transaction, so the amounts are never behind a sideways scroll */
export function TransactionsTable(props: Props) {
  return (
    <>
      <TransactionCards {...props} />
      <div className="hidden md:block">
        <TransactionsGrid {...props} />
      </div>
    </>
  );
}

function TransactionCards({ rows, till, categories, onCategory, pendingId, failed = {}, onRetry }: Props) {
  return (
    <ul data-slot="transaction-cards" className="divide-y md:hidden">
      {rows.map((t) => {
        const status = STATUS[t.reconciliation_status];
        const lost = failed[t.transaction_id];
        const out = t.amount < 0;
        return (
          <li key={t.transaction_id} data-card={t.transaction_id} className="flex flex-col gap-2 p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 flex-col">
                <Truncated text={shortBankDescription(t.description).text} full={t.description} className="font-medium" />
                <span className="truncate text-xs text-muted-foreground">{t.reference_number ? `${day(t.transaction_date)} · ${t.reference_number}` : day(t.transaction_date)}</span>
              </div>
              <div className="flex shrink-0 flex-col items-end">
                <span className={`font-numeric text-sm font-semibold whitespace-nowrap tabular-nums ${out ? "" : "text-success"}`}>{out ? `−${formatMoney(-t.amount, t.currency)}` : `+${formatMoney(t.amount, t.currency)}`}</span>
                <span className="font-numeric text-xs whitespace-nowrap tabular-nums text-muted-foreground">
                  {details.colBalance} {formatMoney(t.running_balance, t.currency)}
                </span>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                {categories && onCategory ? (
                  <CategoryPicker
                    categories={categories}
                    value={lost?.transaction_category_id ?? t.transaction_category_id}
                    label={fill(transactionsTab.categoryFor, { description: t.description })}
                    readOnly={t.is_locked}
                    emptyText={details.uncategorisedRow}
                    disabled={pendingId === t.transaction_id}
                    placeholder={details.uncategorisedRow}
                    onChange={(id) => onCategory(t, id)}
                  />
                ) : (
                  <span className="text-sm text-muted-foreground">{t.category_name ?? details.uncategorisedRow}</span>
                )}
              </div>
              {till ? null : <StatusBadge tone={status.tone}>{status.text}</StatusBadge>}
            </div>
            {lost && onRetry ? <LineError disabled={pendingId === t.transaction_id} onRetry={() => onRetry(t.transaction_id)} /> : null}
          </li>
        );
      })}
    </ul>
  );
}

function TransactionsGrid({ rows, till, categories, onCategory, pendingId, failed = {}, onRetry }: Props) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead className="px-4">{details.colDate}</TableHead>
          <TableHead>{details.colDescription}</TableHead>
          <TableHead>{details.colCategory}</TableHead>
          {till ? <TableHead>{details.colCurrency}</TableHead> : null}
          <TableHead className="text-right">{details.colDebit}</TableHead>
          <TableHead className="text-right">{details.colCredit}</TableHead>
          <TableHead className="text-right">{details.colBalance}</TableHead>
          {till ? null : <TableHead>{details.colReconciliation}</TableHead>}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((t) => {
          const status = STATUS[t.reconciliation_status];
          const lost = failed[t.transaction_id];
          return (
            <TableRow key={t.transaction_id} data-row={t.transaction_id}>
              <TableCell className="px-4 whitespace-nowrap text-muted-foreground">{day(t.transaction_date)}</TableCell>
              <TableCell className="max-w-64">
                <Truncated text={shortBankDescription(t.description).text} full={t.description} className="font-medium" />
                {t.reference_number ? <span className="block truncate text-xs text-muted-foreground">{t.reference_number}</span> : null}
              </TableCell>
              <TableCell>
                {categories && onCategory ? (
                  <CategoryPicker
                    categories={categories}
                    value={lost?.transaction_category_id ?? t.transaction_category_id}
                    label={fill(transactionsTab.categoryFor, { description: t.description })}
                    readOnly={t.is_locked}
                    emptyText={details.uncategorisedRow}
                    disabled={pendingId === t.transaction_id}
                    placeholder={details.uncategorisedRow}
                    onChange={(id) => onCategory(t, id)}
                  />
                ) : (
                  <span className="text-sm">{t.category_name ?? details.uncategorisedRow}</span>
                )}
                {lost && onRetry ? <LineError disabled={pendingId === t.transaction_id} onRetry={() => onRetry(t.transaction_id)} /> : null}
              </TableCell>
              {till ? <TableCell className="whitespace-nowrap text-muted-foreground">{t.currency}</TableCell> : null}
              <TableCell className="text-right font-numeric whitespace-nowrap tabular-nums">{t.amount < 0 ? formatMoney(-t.amount, t.currency) : ""}</TableCell>
              <TableCell className="text-right font-numeric whitespace-nowrap tabular-nums">{t.amount > 0 ? formatMoney(t.amount, t.currency) : ""}</TableCell>
              <TableCell className="text-right font-numeric whitespace-nowrap tabular-nums text-muted-foreground">{formatMoney(t.running_balance, t.currency)}</TableCell>
              {till ? null : (
                <TableCell>
                  <StatusBadge tone={status.tone}>{status.text}</StatusBadge>
                </TableCell>
              )}
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
