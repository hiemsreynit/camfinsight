"use client";

import { CopyIcon, FileClockIcon, ReceiptTextIcon, ScaleIcon } from "lucide-react";
import { KpiCard, KpiRowSkeleton } from "@/components/shared/kpi-card";
import { Money } from "@/components/shared/money";
import { ScreenLoad } from "@/components/shared/screen-load";
import { formatMonth, phnomPenhMonth } from "@/lib/format";
import type { ReceiptSummary } from "@/lib/types/receipts";
import { cn } from "@/lib/utils";
import { getReceiptSummaryAction } from "./actions";
import { answers, fill, labels, receiptsPage } from "./content";
import { useRemote } from "./use-remote";

const noun = (n: number, many: string, one: string) => (n === 1 ? one : fill(many, { n }));

function Cards({ summary }: { summary: ReceiptSummary }) {
  const month = formatMonth(phnomPenhMonth(new Date())).split(" ")[0];
  const { posted_this_month: posted, possible_duplicate: duplicate, needs_review: review, waiting_to_reconcile: waiting } = summary;
  return (
    <div data-slot="receipt-cards" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <KpiCard keepFigure label={fill(receiptsPage.cardPosted, { month })} value={<Money amount={posted.usd_total} />} unit="USD" icon={<ReceiptTextIcon />}>
        <span>{posted.count === 0 ? receiptsPage.nonePosted : noun(posted.count, receiptsPage.postedSub, receiptsPage.postedSubOne)}</span>
      </KpiCard>
      <KpiCard keepFigure label={receiptsPage.cardDuplicate} value={duplicate.usd_total === null ? <span aria-label={receiptsPage.totalUnavailable}>{labels.dash}</span> : <Money amount={duplicate.usd_total} className={cn(duplicate.count > 0 && "text-destructive")} />} unit={duplicate.usd_total === null ? undefined : "USD"} icon={<CopyIcon />} className={cn(duplicate.count > 0 && "border-destructive/30 bg-destructive/5")}>
        <span>{duplicate.count === 0 ? receiptsPage.noneToResolve : noun(duplicate.count, receiptsPage.duplicateSub, receiptsPage.duplicateSubOne)}</span>
      </KpiCard>
      {/* Counts carry their unit the way amounts carry USD, so all four cards read alike */}
      <KpiCard keepFigure label={receiptsPage.cardReview} value={review.count} unit={review.count === 1 ? receiptsPage.receiptUnit : receiptsPage.receiptsUnit} icon={<FileClockIcon />} className={cn(review.count > 0 && "border-chart-3/40 bg-chart-3/10")}>
        <span>{review.count > 0 ? receiptsPage.reviewHint : receiptsPage.noneToCheck}</span>
      </KpiCard>
      <KpiCard keepFigure label={receiptsPage.cardWaiting} value={waiting.count} unit={waiting.count === 1 ? receiptsPage.receiptUnit : receiptsPage.receiptsUnit} icon={<ScaleIcon />}>
        <span>{waiting.count > 0 ? receiptsPage.waitingHint : receiptsPage.noneWaiting}</span>
      </KpiCard>
    </div>
  );
}

/**
 * The four cards, read on their own from `GET /receipts/summary`: they load, fail and retry apart from the table below.
 * `branchId` is the Owner's branch filter; a Manager passes null and the server uses their branch.
 */
export function ReceiptCardsRow({ branchId, enabled }: { branchId: string | null; enabled: boolean }) {
  const summary = useRemote(`summary:${branchId ?? ""}`, () => getReceiptSummaryAction({ branchId }), enabled);
  return (
    <ScreenLoad
      state={summary.state}
      skeleton={
        <KpiRowSkeleton />
      }
      errorText={receiptsPage.cardsFailed}
      errorHint={summary.error?.message || answers.loadFailedText}
      retryLabel={labels.tryAgain}
      onRetry={summary.reload}
    >
      {summary.data ? <Cards summary={summary.data} /> : null}
    </ScreenLoad>
  );
}
