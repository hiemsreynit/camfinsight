"use client";

import { useState } from "react";
import { BanIcon, BellIcon, CircleDollarSignIcon, FilePlus2Icon, PencilIcon, SendIcon, type LucideIcon } from "lucide-react";
import { useBusinessRows } from "@/components/layout/business-rows-provider";
import { findUser } from "@/lib/business-rows";
import { formatDateTime } from "@/lib/format";
import type { ChangeLog } from "@/lib/types/audit-log";
import type { Invoice } from "@/lib/types/invoices";
import { Pager } from "@/components/shared/pager";
import { fill, invoiceDetails, labels, sourceNames } from "./content";

/** Entries shown at a time: an invoice paid in many small payments has one entry for each */
const HISTORY_PAGE = 8;

const icons: Record<string, LucideIcon> = {
  CREATE: FilePlus2Icon,
  UPDATE: PencilIcon,
  SENT: SendIcon,
  REMINDER: BellIcon,
  PAYMENT_RECORDED: CircleDollarSignIcon,
  CANCELLED: BanIcon,
};

export function HistoryList({ logs, invoice }: { logs: ChangeLog[]; invoice: Invoice }) {
  const { rows: people } = useBusinessRows();
  const [requested, setPage] = useState(1);
  const newest = [...logs].reverse().sort((a, b) => Date.parse(b.change_at) - Date.parse(a.change_at));
  const label = (log: ChangeLog) => {
    switch (log.action) {
      // sales-service writes CREATED / UPDATED; CREATE / UPDATE are the early names
      case "CREATE":
      case "CREATED":
        return invoice.source === "MANUAL" ? invoiceDetails.draftCreated : fill(invoiceDetails.createdFrom, { source: sourceNames[invoice.source] });
      case "UPDATE":
      case "UPDATED":
        return invoiceDetails.edited;
      case "SENT":
        return invoiceDetails.sent;
      case "REMINDER":
        return invoiceDetails.reminder;
      case "PAYMENT_RECORDED":
        return invoiceDetails.paymentRecorded;
      case "CANCELLED":
        return invoiceDetails.cancelled;
      case "PAID_IN_SHOPIFY":
        return invoiceDetails.paidInShopify;
      case "PAYMENT_REVERSED":
        return invoiceDetails.paymentReversed;
      case "RECEIPT_REQUESTED":
        return invoiceDetails.receiptRequested;
      default:
        return log.action;
    }
  };
  if (newest.length === 0) return <p className="text-sm text-muted-foreground">{invoiceDetails.historyNone}</p>;
  const pageCount = Math.ceil(newest.length / HISTORY_PAGE);
  const page = Math.min(requested, pageCount);
  const shown = newest.slice((page - 1) * HISTORY_PAGE, page * HISTORY_PAGE);
  return (
    <div className="flex flex-col gap-4">
      <ol className="flex flex-col gap-4" data-slot="history">
        {shown.map((log) => {
          const Icon = icons[log.action] ?? PencilIcon;
          const who = log.user_id ? (findUser(people, log.user_id)?.user_name ?? "") : invoiceDetails.automatic;
          return (
            <li key={log.change_log_id} data-history={log.action} className="flex gap-3">
              <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground [&_svg]:size-4">
                <Icon />
              </span>
              <div className="flex min-w-0 flex-col gap-0.5">
                <span className="text-sm font-medium wrap-anywhere">{label(log)}</span>
                <span className="text-xs text-muted-foreground wrap-anywhere">
                  {who} · {formatDateTime(log.change_at)}
                </span>
                {log.action === "CANCELLED" && invoice.cancel_reason ? (
                  <span className="text-sm wrap-anywhere" data-slot="cancel-reason">
                    {fill(invoiceDetails.cancelReason, { reason: invoice.cancel_reason })}
                  </span>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>
      {pageCount > 1 ? (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3" data-slot="history-pager">
          <p className="text-xs text-muted-foreground">
            {fill(invoiceDetails.historyShowing, { from: (page - 1) * HISTORY_PAGE + 1, to: Math.min(page * HISTORY_PAGE, newest.length), total: newest.length })}
          </p>
          <Pager page={page} pageCount={pageCount} onPageChange={setPage} labels={{ pagination: labels.pagination, previous: labels.previousPage, next: labels.nextPage }} />
        </div>
      ) : null}
    </div>
  );
}
