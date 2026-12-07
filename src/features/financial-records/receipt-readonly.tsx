"use client";

import { useState } from "react";
import { FileTextIcon, UndoIcon } from "lucide-react";
import { StatusBadge, type StatusTone } from "@/components/shared/status-badge";
import { Money } from "@/components/shared/money";
import { Button } from "@/components/ui/button";
import { formatDay, formatQuantity } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import type { ReceiptDetail, ReconciliationState } from "@/lib/types/receipts";
import { getReceiptDocumentUrlAction } from "./actions";
import { fill, labels, receiptDetails, receiptsPage, statusLabels } from "./content";
import { DocumentViewer } from "./document-viewer";
import { InfoBanner } from "./info-banner";
import { PageHeader } from "./page-header";
import { ReceiptTotal } from "./receipt-row";
import { ReverseExpenseDialog } from "./reverse-expense-dialog";
import { toneOf } from "./rules";

const RECONCILIATION_TONES: Record<ReconciliationState, StatusTone> = { NOTHING_TO_RECONCILE: "neutral", WAITING: "warning", MATCHED: "success" };

const usd = (value: number | null) => (value === null ? labels.dash : formatMoney(value, "USD"));

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 border-b pb-3 last:border-b-0 last:pb-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-sm font-medium wrap-anywhere">{children}</dd>
    </div>
  );
}

/**
 * A posted or reversed receipt: read-only (to fix a posted one it is reversed and a new one entered). A posted receipt
 * shows its transaction reference, whether it is matched to a bank statement line, and a Reverse button; a reversed one
 * shows the reason. The file opens in the viewer, or the page says there is none.
 */
export function ReceiptReadOnly({ detail, onChanged, onGone }: { detail: ReceiptDetail; onChanged: (notice?: string) => void; onGone: () => void }) {
  const [reversing, setReversing] = useState(false);
  const posted = detail.status === "POSTED";
  const loadDocumentUrl = async () => {
    const result = await getReceiptDocumentUrlAction(detail.receipt_id);
    return result.ok ? result.data.url : null;
  };
  const state = detail.reconciliation_state;
  const currency = detail.original_currency;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        crumbs={[{ label: labels.financialRecords }, { label: receiptsPage.heading, href: "/financial-records/receipts" }, { label: detail.receipt_code }]}
        title={detail.receipt_code}
        badge={<StatusBadge tone={toneOf(detail.status)}>{statusLabels[detail.status]}</StatusBadge>}
        subtitle={receiptDetails.readOnlyNote}
        actions={
          posted ? (
            <Button type="button" variant="outline" className="h-10 gap-2 border-destructive/40 px-4 text-destructive" onClick={() => setReversing(true)}>
              <UndoIcon aria-hidden="true" />
              {receiptDetails.reverseExpense}
            </Button>
          ) : undefined
        }
      />
      {!posted ? (
        <InfoBanner title={receiptDetails.reversedBanner}>{detail.reversal_reason ? fill(receiptDetails.reversedReason, { reason: detail.reversal_reason }) : null}</InfoBanner>
      ) : null}

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        {detail.document ? (
          <DocumentViewer file_name={detail.document.file_name} loadUrl={loadDocumentUrl} lines={[detail.document.file_name]} />
        ) : (
          <section className="flex items-center gap-3 rounded-xl border bg-card p-5 text-sm text-muted-foreground">
            <FileTextIcon aria-hidden="true" className="size-5 shrink-0" />
            {receiptDetails.noDocument}
          </section>
        )}
        <div className="flex flex-col gap-6">
          <section className="flex flex-col gap-4 rounded-xl border bg-card p-5">
            <h2 className="text-base font-semibold">{receiptDetails.details}</h2>
            <dl className="grid gap-3 sm:grid-cols-2">
              <Row label={receiptDetails.vendor}>{detail.vendor_name ?? labels.dash}</Row>
              <Row label={receiptDetails.number}>{detail.receipt_number ?? labels.dash}</Row>
              <Row label={receiptDetails.date}>{detail.receipt_date ? formatDay(detail.receipt_date) : labels.dash}</Row>
              <Row label={receiptDetails.category}>{detail.category_name ?? labels.dash}</Row>
              <Row label={receiptDetails.paidFrom}>{detail.account_name ?? labels.dash}</Row>
              <Row label={receiptDetails.branch}>{detail.branch_name ?? labels.dash}</Row>
              <Row label={receiptDetails.total}>
                <ReceiptTotal receipt={detail} align="left" />
              </Row>
              <Row label={receiptDetails.usd}>{usd(detail.usd_equivalent)}</Row>
              <Row label={receiptDetails.subtotal}>{detail.subtotal === null ? labels.dash : currency ? formatMoney(detail.subtotal, currency) : detail.subtotal}</Row>
              <Row label={receiptDetails.taxAmount}>{detail.tax_amount === null ? labels.dash : currency ? formatMoney(detail.tax_amount, currency) : detail.tax_amount}</Row>
              <Row label={receiptDetails.taxRate}>{detail.tax_rate === null ? labels.dash : `${detail.tax_rate}%`}</Row>
              {detail.exchange_rate !== null ? <Row label={receiptDetails.rate}>{formatMoney(detail.exchange_rate, "USD", { symbol: false })}</Row> : null}
              {detail.transaction_reference ? <Row label={receiptDetails.transaction}>{detail.transaction_reference}</Row> : null}
            </dl>
          </section>

          {posted && state ? (
            <section data-slot="reconciliation" className="flex flex-col gap-2 rounded-xl border bg-card p-5">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-semibold">{receiptDetails.reconciliation}</h2>
                <StatusBadge tone={RECONCILIATION_TONES[state]}>{receiptDetails.reconciliationStates[state].title}</StatusBadge>
              </div>
              <p className="text-sm text-muted-foreground">{receiptDetails.reconciliationStates[state].text}</p>
            </section>
          ) : null}

          <section className="flex flex-col gap-3 rounded-xl border bg-card p-5">
            <h2 className="text-base font-semibold">{receiptDetails.lines}</h2>
            {detail.lines.length === 0 ? (
              <p className="text-sm text-muted-foreground">{receiptDetails.noLines}</p>
            ) : (
              <ul className="divide-y">
                {detail.lines.map((line) => (
                  <li key={line.receipt_line_id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2 text-sm">
                    <span className="min-w-0 wrap-anywhere">
                      {line.description ?? labels.dash}
                      {line.quantity !== null ? <span className="text-muted-foreground">{` × ${formatQuantity(line.quantity)}`}</span> : null}
                      {line.unit_price !== null ? <span className="text-muted-foreground">{` @ ${currency ? formatMoney(line.unit_price, currency) : line.unit_price}`}</span> : null}
                    </span>
                    {line.amount !== null ? (currency ? <Money amount={line.amount} currency={currency} /> : <span className="font-numeric tabular-nums">{line.amount}</span>) : <span>{labels.dash}</span>}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>

      {reversing && posted ? (
        <ReverseExpenseDialog
          receipt={detail}
          onClose={() => setReversing(false)}
          onReversed={() => {
            setReversing(false);
            onChanged();
          }}
          onGone={onGone}
          onStale={(notice) => {
            setReversing(false);
            onChanged(notice);
          }}
        />
      ) : null}
    </div>
  );
}
