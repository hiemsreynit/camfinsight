"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CircleAlertIcon, DownloadIcon, FileTextIcon, MoreHorizontalIcon, PencilIcon, ReceiptTextIcon, Trash2Icon, WalletIcon } from "lucide-react";
import { useFinanceRows } from "@/components/layout/finance-rows-provider";
import { notify } from "@/components/shared/toaster";
import { useTransientDialog } from "@/lib/use-transient-dialog";
import { Money } from "@/components/shared/money";
import { NotFoundScreen } from "@/components/shared/not-found-screen";
import { ScreenLoad, useScreenLoad } from "@/components/shared/screen-load";
import { StatusBadge } from "@/components/shared/status-badge";
import { WarningNotice } from "@/components/shared/warning-notice";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { daysToDue, displayedStatus, paidOf } from "@/lib/finance-figures";
import { readEventDetail } from "@/lib/finance-rows";
import { formatDay } from "@/lib/format";
import { convert, formatMoney } from "@/lib/money";
import { useFocusOnArrival } from "@/lib/use-focus";
import { useView } from "@/lib/use-view";
import { cn } from "@/lib/utils";
import { billName } from "./bill-row";
import { paymentAmount } from "./payment-amount";
import { useBusinessRows } from "@/components/layout/business-rows-provider";
import { answers, billActionLabels, billDetails, billsPage, fill, labels, payments as paymentCopy, statusLabels } from "./content";
import { CancelBillDialog } from "./cancel-bill-dialog";
import { DeleteBillDialog } from "./delete-bill-dialog";
import { DocumentViewer } from "./document-viewer";
import { printPage } from "./export";
import { HistoryCard, type HistoryEntry } from "./history-card";
import { InfoBanner } from "./info-banner";
import { DetailSkeleton } from "./list-skeleton";
import { PageHeader } from "./page-header";
import { PaymentDialog } from "./payment-dialog";
import { PaymentsCard } from "./payments-card";
import { ReversePaymentDialog } from "./reverse-payment-dialog";
import { billActions, toneOf, type BillAction } from "./rules";
import { useViewer } from "./use-viewer";
import { getBillAction, getBillHistoryAction } from "./actions";
import type { Bill, BillLine, BillPayment } from "@/lib/types/bills";
import type { RecordEvent } from "@/lib/types/record-events";

type LiveBillDetail = { bill: Bill; lines: BillLine[]; payments: BillPayment[]; events: RecordEvent[] };

export function BillDetails({ bill_id }: { bill_id: string }) {
  const viewer = useViewer(null);
  if (!viewer.ready) {
    return (
      <div aria-busy="true" className="flex flex-col gap-6">
        <Skeleton className="h-10 w-72 max-w-full" />
        <DetailSkeleton />
      </div>
    );
  }
  return <BillScreen bill_id={bill_id} />;
}

const ACTION_ICONS: Record<BillAction, typeof DownloadIcon> = { export: DownloadIcon, record_payment: WalletIcon, view_payment: ReceiptTextIcon, edit: PencilIcon, cancel: CircleAlertIcon, delete: Trash2Icon };

function BillScreen({ bill_id }: { bill_id: string }) {
  const root = useFocusOnArrival();
  const view = useView();
  const router = useRouter();
  const viewer = useViewer(null);
  const { rows } = useFinanceRows();
  const { rows: sharedRows } = useBusinessRows();
  const load = useScreenLoad({ ms: 0, failed: false });
  const [detail, setDetail] = useState<LiveBillDetail | null>(null);
  const [fetchingLive, setFetchingLive] = useState(true);
  const [requestFailed, setRequestFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [highlight, setHighlight] = useState(false);
  const [attachment, setAttachment] = useState(false);
  const refreshBill = () => { setFetchingLive(true); setAttempt((value) => value + 1); };

  useEffect(() => {
    let active = true;
    if (viewer.user) {
      Promise.all([
        getBillAction(bill_id),
        getBillHistoryAction(bill_id),
      ]).then(([billRes, historyRes]) => {
        if (!active) return;
        setFetchingLive(false);
        if (billRes.ok && historyRes.ok) {
          setDetail({ ...billRes.data, events: historyRes.data });
          setRequestFailed(false);
        } else {
          setRequestFailed(true);
        }
      }).catch(() => {
        if (active) {
          setFetchingLive(false);
          setRequestFailed(true);
        }
      });
    }
    return () => {
      active = false;
    };
  }, [viewer.user, bill_id, attempt]);
  const [dialog, setDialog] = useTransientDialog<{ kind: "delete" | "pay" | "cancel" } | { kind: "edit" | "reverse"; id: string } | null>(null);
  // A deleted draft is gone: the page shows nothing while it returns to the list
  const [leaving, setLeaving] = useState(false);
  const payments = useRef<HTMLDivElement>(null);

  // The row menu's `?action=`: run it once and drop it (the dialogs arrive with their tasks)
  const action = view.params.get("action");
  const handled = useRef<string | null>(null);
  const found = detail !== null && !fetchingLive && !requestFailed;
  useEffect(() => {
    if (!action || load.state !== "ready" || !found || handled.current === action) return;
    handled.current = action;
    const status = detail?.bill.status;
    if (action === "export") printPage();
    if (action === "view_payment") showPayments();
    if (action === "delete" && status === "DRAFT") setDialog({ kind: "delete" });
    if (action === "cancel" && viewer.canCancelBill && status !== "DRAFT" && status !== "CANCELLED") setDialog({ kind: "cancel" });
    if (action === "pay" && (status === "OPEN" || status === "PARTIALLY_PAID")) setDialog({ kind: "pay" });
    view.set({ action: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [action, load.state, found]);
  useEffect(() => {
    if (!action) handled.current = null;
  }, [action]);

  function showPayments() {
    payments.current?.scrollIntoView({ block: "center", behavior: "smooth" });
    setHighlight(true);
    setTimeout(() => setHighlight(false), 2000);
  }

  if (leaving) return null;
  if (fetchingLive) {
    return <div aria-busy="true" className="flex flex-col gap-6"><Skeleton className="h-10 w-72 max-w-full" /><DetailSkeleton /></div>;
  }
  if (requestFailed) {
    return <ScreenLoad state="error" skeleton={<DetailSkeleton />} errorText={answers.loadFailed} errorHint={answers.loadFailedText} retryLabel={labels.tryAgain} onRetry={() => { setRequestFailed(false); setFetchingLive(true); setAttempt((value) => value + 1); }}>{null}</ScreenLoad>;
  }
  if (!detail) {
    return (
      <NotFoundScreen title={billDetails.notFound} href="/financial-records/bills" linkLabel={billDetails.backToBills} />
    );
  }
  const { bill, lines, payments: billPayments, events } = detail;
  const status = displayedStatus(bill);
  const actorName = (id: string | null | undefined) => {
    if (!id) return null;
    if (id === sharedRows.owner.user_id) return sharedRows.owner.user_name;
    return sharedRows.managers.find((row) => row.user.user_id === id)?.user.user_name ?? id;
  };
  const name = billName(bill);
  const branch = viewer.branches.find((row) => row.branch_id === bill.branch_id)?.branch_name ?? labels.dash;
  const category = rows.categories.find((row) => row.category_id === bill.category_id)?.category_name ?? labels.dash;
  const { header, menu } = billActions(status, viewer.canCancelBill);
  const paid = paidOf(bill, billPayments);
  const other = bill.currency === "USD" ? "KHR" : "USD";
  const days = daysToDue(bill);

  const run = (item: BillAction) => {
    if (item === "export") printPage();
    else if (item === "view_payment") showPayments();
    else if (item === "edit") router.push(`/financial-records/bills/${bill.bill_id}/edit`);
    else if (item === "delete") setDialog({ kind: "delete" });
    else if (item === "record_payment") setDialog({ kind: "pay" });
    else if (item === "cancel") setDialog({ kind: "cancel" });
  };

  const button = (item: { action: BillAction; disabled?: "drafts_only" | "owner_only" }, primary: boolean) => {
    const Icon = ACTION_ICONS[item.action];
    const isPrimary = (item.action === "record_payment" || item.action === "edit") && primary;
    const destructive = item.action === "delete";
    return (
      <Button
        key={item.action}
        type="button"
        variant={isPrimary ? "default" : "outline"}
        className={cn("h-10 gap-2 px-4", destructive && "border-destructive/40 text-destructive")}
        onClick={() => run(item.action)}
      >
        <Icon aria-hidden="true" />
        {billActionLabels[item.action]}
      </Button>
    );
  };

  const historyEntries: HistoryEntry[] = events.map((event) => {
    // A payment entry from the change log is a bare amount: it is in the bill's currency
    const detail = readEventDetail(/^-?[\d.]+$/.test(event.detail ?? "") ? `${event.detail} ${bill.currency}` : event.detail);
    const amount = detail.amount !== null && detail.currency ? paymentAmount(detail.amount, detail.currency, detail.rate ?? sharedRows.business.exchange_rate, [bill.currency]).text : "";
    const copy = billDetails.history_events;
    const title =
      event.event_type === "PAYMENT_RECORDED" || event.event_type === "PAYMENT_EDITED" || event.event_type === "PAYMENT_REVERSED"
        ? fill(copy[event.event_type], { amount })
        : event.event_type === "FIELDS_EXTRACTED"
          ? (event.detail ?? "")
          : (copy[event.event_type as keyof typeof copy] ?? event.event_type);
    return {
      id: event.record_event_id,
      title,
      by: actorName(event.actor_id),
      at: event.created_at,
      detail: event.event_type === "PAYMENT_REVERSED" || event.event_type === "BILL_CANCELLED" ? (detail.note ?? event.detail) : null,
    };
  });

  return (
    <div ref={root} className="flex flex-col gap-6">
      <PageHeader
        crumbs={[{ label: labels.financialRecords }, { label: billsPage.heading, href: "/financial-records/bills" }, { label: name }]}
        title={name}
        badge={<StatusBadge tone={toneOf(status)}>{statusLabels[status]}</StatusBadge>}
        subtitle={`${bill.supplier_name} · ${branch}`}
        actions={
          <>
            {header.map((item) => button(item, true))}
            {menu.length > 0 ? (
              <DropdownMenu>
                <DropdownMenuTrigger render={<Button variant="outline" size="icon" className="size-10" aria-label={billDetails.more} />}>
                  <MoreHorizontalIcon aria-hidden="true" />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="min-w-52">
                  {menu.map((item) =>
                    item.disabled ? (
                      <DropdownMenuItem key={item.action} disabled className="h-10 justify-between gap-3">
                        {billActionLabels[item.action]}
                        <span className="text-xs text-muted-foreground">{billActionLabels[item.disabled]}</span>
                      </DropdownMenuItem>
                    ) : (
                      <DropdownMenuItem key={item.action} className="h-10" onClick={() => run(item.action)}>
                        {billActionLabels[item.action]}
                      </DropdownMenuItem>
                    ),
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            ) : null}
          </>
        }
      />

      <ScreenLoad
        state={load.state}
        skeleton={<DetailSkeleton />}
        errorText={answers.loadFailed}
        errorHint={answers.loadFailedText}
        retryLabel={labels.tryAgain}
        onRetry={() => {
          load.retry();
        }}
      >
        {status === "CANCELLED" ? (
          <InfoBanner title={fill(billDetails.cancelledBanner.title, { name: actorName(bill.cancelled_by) ?? "", date: bill.cancelled_at ? formatDay(bill.cancelled_at.slice(0, 10)) : "" })}>
            {fill(billDetails.cancelledBanner.text, { reason: bill.cancel_reason ?? "" })}
          </InfoBanner>
        ) : null}
        {status === "OVERDUE" && days !== null ? (
          <div role="alert" data-tone="error" className="flex gap-3 rounded-lg border border-destructive/40 bg-destructive/5 p-3">
            <CircleAlertIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-destructive" />
            <div className="flex flex-col gap-0.5 text-sm">
              <p className="font-medium">{-days === 1 ? billDetails.overdue.titleOne : fill(billDetails.overdue.title, { n: -days })}</p>
              <p>{fill(billDetails.overdue.text, { date: formatDay(bill.due_date!) })}</p>
            </div>
          </div>
        ) : null}
        {(status === "OPEN" || status === "PARTIALLY_PAID") && days !== null && days >= 0 && days <= 7 ? (
          <WarningNotice title={days === 0 ? billDetails.dueIn.today : days === 1 ? billDetails.dueIn.tomorrow : fill(billDetails.dueIn.title, { n: days })}>
            <p className="text-sm">{fill(billDetails.dueIn.text, { date: formatDay(bill.due_date!) })}</p>
          </WarningNotice>
        ) : null}

        <section data-slot="bill-strip" className="grid gap-4 rounded-xl border bg-card p-5 sm:grid-cols-2 xl:grid-cols-4">
          <Figure label={billDetails.total}>
            <Money amount={bill.total_amount} currency={bill.currency} className="text-xl font-semibold" />
            <span className="text-xs text-muted-foreground">{fill(billsPage.approx, { amount: formatMoney(convert(bill.total_amount, bill.currency, other, bill.exchange_rate), other) })}</span>
          </Figure>
          <Figure label={billDetails.paid}>
            <Money amount={status === "CANCELLED" ? 0 : paid} currency={bill.currency} className="text-xl font-semibold" />
          </Figure>
          <Figure label={billDetails.balance}>
            <Money amount={bill.balance_due} currency={bill.currency} className={cn("text-xl font-semibold", status === "OVERDUE" && "text-destructive")} />
          </Figure>
          <Figure label={billDetails.dueDate}>
            <span className="flex flex-wrap items-center gap-2 text-xl font-semibold">
              {bill.due_date ? formatDay(bill.due_date) : labels.dash}
              {status === "OVERDUE" && days !== null ? <DueChip tone="danger">{-days === 1 ? billDetails.overdue.chipOne : fill(billDetails.overdue.chip, { n: -days })}</DueChip> : null}
              {(status === "OPEN" || status === "PARTIALLY_PAID") && days !== null && days >= 0 && days <= 7 ? (
                <DueChip tone="warning">{days === 0 ? billDetails.dueIn.chipToday : days === 1 ? billDetails.dueIn.chipTomorrow : fill(billDetails.dueIn.chip, { n: days })}</DueChip>
              ) : null}
            </span>
          </Figure>
        </section>

        <section data-slot="bill-lines" className="rounded-xl border bg-card">
          <h2 className="p-5 pb-2 text-base font-semibold">{billDetails.lines}</h2>
          {lines.length === 0 ? (
            <p className="px-5 pb-5 text-sm text-muted-foreground">{labels.dash}</p>
          ) : (
            <div className="overflow-x-auto">
              <Table className="max-sm:[&_th]:whitespace-normal max-sm:[&_td]:px-2 [&_tr>*:first-child]:pl-5 [&_tr>*:last-child]:pr-5">
                <TableHeader>
                  <TableRow>
                    <TableHead scope="col">{"Description"}</TableHead>
                    <TableHead scope="col" className="text-right">{"Quantity"}</TableHead>
                    <TableHead scope="col" className="text-right">{`Unit price (${bill.currency})`}</TableHead>
                    <TableHead scope="col" className="text-right">{`Amount (${bill.currency})`}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {lines.map((line) => (
                    <TableRow key={line.bill_line_id}>
                      <TableCell className="whitespace-normal wrap-anywhere">{line.description}</TableCell>
                      <TableCell className="text-right font-numeric tabular-nums">{line.quantity}</TableCell>
                      <TableCell className="text-right"><Money amount={line.unit_price} currency={bill.currency} symbol={false} /></TableCell>
                      <TableCell className="text-right"><Money amount={line.amount} currency={bill.currency} symbol={false} /></TableCell>
                    </TableRow>
                  ))}
                  {bill.tax_amount > 0 ? (
                    <TableRow>
                      <TableCell colSpan={3} className="text-right text-muted-foreground">{fill(billDetails.vat, { rate: bill.tax_rate })}</TableCell>
                      <TableCell className="text-right"><Money amount={bill.tax_amount} currency={bill.currency} symbol={false} /></TableCell>
                    </TableRow>
                  ) : null}
                </TableBody>
              </Table>
            </div>
          )}
        </section>

        <div className="grid items-start gap-6 xl:grid-cols-[3fr_2fr]">
          <div ref={payments}>
            <PaymentsCard
              detail={detail}
              highlight={highlight}
              status={status}
              onRecord={() => setDialog({ kind: "pay" })}
              actions={(payment) => (
                <DropdownMenu>
                  <DropdownMenuTrigger render={<Button variant="ghost" size="icon" className="size-10" aria-label={fill(labels.actionsFor, { name: `${formatDay(payment.payment_date)} payment` })} />}>
                    <MoreHorizontalIcon aria-hidden="true" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="min-w-40">
                    <DropdownMenuItem className="h-10" onClick={() => setDialog({ kind: "edit", id: payment.bill_payment_id })}>
                      {paymentCopy.edit}
                    </DropdownMenuItem>
                    <DropdownMenuItem className="h-10" onClick={() => setDialog({ kind: "reverse", id: payment.bill_payment_id })}>
                      {paymentCopy.reverse}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            />
          </div>
          <div className="flex flex-col gap-6">
            <section data-slot="bill-details" className="flex flex-col gap-3 rounded-xl border bg-card p-5">
              <h2 className="text-base font-semibold">{billDetails.details}</h2>
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
                <dt className="text-muted-foreground">{billDetails.supplier}</dt>
                <dd className="wrap-anywhere">{bill.supplier_name}</dd>
                <dt className="text-muted-foreground">{billDetails.billDate}</dt>
                <dd>{bill.bill_date ? formatDay(bill.bill_date) : labels.dash}</dd>
                <dt className="text-muted-foreground">{billDetails.category}</dt>
                <dd>{category}</dd>
                <dt className="text-muted-foreground">{billDetails.branch}</dt>
                <dd>{branch}</dd>
                <dt className="text-muted-foreground">{billDetails.attachment}</dt>
                <dd className="wrap-anywhere">
                  {bill.attachment ? (
                    <button type="button" className="inline-flex items-center gap-1 text-primary underline-offset-4 hover:underline" onClick={() => setAttachment(true)}>
                      <FileTextIcon aria-hidden="true" className="size-3.5" />
                      {bill.attachment.split("/").at(-1)}
                    </button>
                  ) : (
                    billDetails.noAttachment
                  )}
                </dd>
              </dl>
            </section>
            <HistoryCard title={billDetails.history} entries={historyEntries} />
          </div>
        </div>
      </ScreenLoad>

      <DeleteBillDialog
        bill={bill}
        open={dialog?.kind === "delete"}
        onClose={() => setDialog(null)}
        onDeleted={(message) => {
          setLeaving(true);
          setDialog(null);
          notify(message);
          router.push("/financial-records/bills");
        }}
      />

      {dialog?.kind === "cancel" ? <CancelBillDialog bill={bill} payments={billPayments} onClose={() => setDialog(null)} onChanged={refreshBill} onReverse={(id) => setDialog({ kind: "reverse", id })} /> : null}
      {dialog?.kind === "pay" ? <PaymentDialog bill={bill} onClose={() => setDialog(null)} onChanged={refreshBill} /> : null}
      {dialog?.kind === "edit" && billPayments.find((p) => p.bill_payment_id === dialog.id) ? <PaymentDialog bill={bill} payment={billPayments.find((p) => p.bill_payment_id === dialog.id)} onClose={() => setDialog(null)} onChanged={refreshBill} /> : null}
      {dialog?.kind === "reverse" && billPayments.find((p) => p.bill_payment_id === dialog.id) ? <ReversePaymentDialog bill={bill} payment={billPayments.find((p) => p.bill_payment_id === dialog.id)!} payments={billPayments} onClose={() => setDialog(null)} onChanged={refreshBill} /> : null}

      <Dialog open={attachment} onOpenChange={setAttachment}>
        <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto p-5 sm:max-w-lg">
          <DialogTitle className="sr-only">{billDetails.attachment}</DialogTitle>
          {bill.attachment ? (
            <DocumentViewer
              file_name={bill.attachment.split("/").at(-1) || bill.attachment}
              attachmentKey={bill.attachment}
              lines={[]}
              onReplace={() => setAttachment(false)}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Figure({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 wrap-anywhere">
      <span className="text-sm text-muted-foreground">{label}</span>
      {children}
    </div>
  );
}

function DueChip({ tone, children }: { tone: "danger" | "warning"; children: React.ReactNode }) {
  return <span className={cn("inline-flex h-6 items-center rounded-full px-2 text-xs font-medium", tone === "danger" ? "bg-destructive/10 text-danger-ink" : "bg-chart-3/20 text-warning-ink")}>{children}</span>;
}

