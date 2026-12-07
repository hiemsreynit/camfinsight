"use client";

import { useState } from "react";
import { AlertCircleIcon } from "lucide-react";
import { useBusinessRows } from "@/components/layout/business-rows-provider";
import { EmptyState } from "@/components/shared/empty-state";
import { NotFoundScreen } from "@/components/shared/not-found-screen";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { businessUserName } from "@/lib/business-rows";
import { useFocusOnArrival } from "@/lib/use-focus";
import { getReceiptAction } from "./actions";
import { answers, labels, receiptDetails, receiptMessages, receiptsPage } from "./content";
import { HistoryCard } from "./history-card";
import { FormSkeleton } from "./list-skeleton";
import { PageHeader } from "./page-header";
import { ReceiptForm } from "./receipt-form";
import { ReceiptReadOnly } from "./receipt-readonly";
import { historyEntries, isOpenStatus, isReceiptId } from "./receipt-state";
import { useRemote } from "./use-remote";
import { useViewer } from "./use-viewer";

/**
 * /financial-records/receipts/[id]: one page for every status. A receipt not posted is the editable form (with the compare
 * panel when it is a possible duplicate); a posted or reversed one is read-only. Every status ends with its history. The page
 * reads the receipt itself: while it reads again after a save it keeps what it shows, and a receipt that isn't there (not in
 * scope, another business's, or discarded meanwhile) is the not-found screen, the same for all of them.
 */
export function ReceiptDetails({ receipt_id }: { receipt_id: string }) {
  const root = useFocusOnArrival();
  const viewer = useViewer(null);
  const { rows } = useBusinessRows();
  // An id that isn't a UUID is no receipt: the API is not asked, and the page is the same not-found screen
  const valid = isReceiptId(receipt_id);
  const remote = useRemote(`receipt:${receipt_id}`, () => getReceiptAction(receipt_id), viewer.ready && valid);
  const [gone, setGone] = useState(false);
  // What the server refused because the receipt changed meanwhile (M09, M10, M12, M26, M30): shown as an alert while the receipt reads again
  const [notice, setNotice] = useState<string | null>(null);
  const changed = (text?: string) => {
    setNotice(text ?? null);
    remote.reload();
  };
  const current = remote.data ?? (remote.stale?.receipt_id === receipt_id ? remote.stale : null);

  if (!valid || gone || remote.error?.status === 404) {
    return <NotFoundScreen title={receiptDetails.notFound} text={receiptMessages.notFound} href="/financial-records/receipts" linkLabel={receiptDetails.backToReceipts} />;
  }
  if (!viewer.ready || (current === null && remote.state === "loading")) {
    return (
      <div ref={root} aria-busy="true" className="flex flex-col gap-6">
        <PageHeader title={receiptsPage.heading} />
        <FormSkeleton />
      </div>
    );
  }
  if (current === null) {
    return (
      <div ref={root} className="flex flex-col gap-6">
        <PageHeader title={receiptsPage.heading} />
        <EmptyState icon={<AlertCircleIcon />} title={receiptDetails.loadFailed} text={remote.error?.message || answers.loadFailedText}>
          <Button type="button" variant="outline" className="h-10 px-4" onClick={remote.reload}>
            {labels.tryAgain}
          </Button>
        </EmptyState>
      </div>
    );
  }

  return (
    <div ref={root} className="flex flex-col gap-6">
      {remote.state === "error" ? (
        <Alert variant="destructive" data-tone="error" className="border-destructive/40 bg-destructive/5">
          <AlertDescription className="flex flex-wrap items-center gap-3">
            <span>{remote.error?.message || receiptDetails.loadFailed}</span>
            <Button type="button" variant="outline" className="h-10 px-4" onClick={remote.reload}>
              {labels.tryAgain}
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}
      {notice ? (
        <Alert variant="destructive" data-tone="error" role="alert" className="border-destructive/40 bg-destructive/5">
          <AlertDescription>{notice}</AlertDescription>
        </Alert>
      ) : null}
      {isOpenStatus(current.status) ? (
        <ReceiptForm key={`${current.updated_at}:${current.status}`} mode="review" detail={current} onChanged={changed} onGone={() => setGone(true)} />
      ) : (
        <ReceiptReadOnly key={`${current.updated_at}:${current.status}`} detail={current} onChanged={changed} onGone={() => setGone(true)} />
      )}
      <HistoryCard title={receiptDetails.history} entries={historyEntries(current.history, (id) => (id ? businessUserName(rows, id) : null))} />
    </div>
  );
}
