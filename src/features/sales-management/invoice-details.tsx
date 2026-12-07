"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { DownloadIcon, HandCoinsIcon, InfoIcon, MailIcon, MoreHorizontalIcon, PencilIcon, QrCodeIcon, SendIcon, WalletIcon } from "lucide-react";
import { useBusinessRows } from "@/components/layout/business-rows-provider";
import { NotFoundScreen } from "@/components/shared/not-found-screen";
import { ScreenLoad, useScreenLoad } from "@/components/shared/screen-load";
import { StatusBadge } from "@/components/shared/status-badge";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { notify } from "@/components/shared/toaster";
import { Button, buttonVariants } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { PayDialog, type PayState } from "@/features/bakong-khqr/pay-dialog";
import { pay as khqrCopy } from "@/features/bakong-khqr/content";
import { PaymentPanel } from "@/features/webill365-integration/payment-panel";
import { useFocusOnArrival } from "@/lib/use-focus";
import { cn } from "@/lib/utils";
import { fill, invoiceDetails, invoiceForm, labels, messages, notFoundText, refundDialog, tryAgain } from "./content";
import { HistoryList } from "./history-list";
import { downloadInvoicePdfAction, resendInvoiceAction } from "./actions";
import { InvoiceActionDialogs } from "./invoice-action-dialogs";
import { RecordPaymentDialog, usePaymentDialog } from "./record-payment-dialog";
import { RefundOverpaymentDialog } from "./refund-overpayment-dialog";
import { useInvoiceActions } from "./use-invoice-actions";
import { InvoiceAlerts } from "./invoice-alerts";
import { InvoicePreview } from "./invoice-preview";
import { CardsSkeleton, DetailSkeleton, RowsSkeleton } from "./list-skeleton";
import { PaymentStatus, paidOnDate } from "./payment-status";
import { customerDisplayName } from "./queries";
import { dayOf, shownStatus } from "./rules";
import { useInvoiceDetail, useSalesRows } from "./sales-rows-provider";
import { invoicesIn } from "./figures";
import { actionsFor, statusLabel, statusTone } from "./status-labels";
import { useViewer } from "./use-viewer";
import type { Invoice, InvoiceItem } from "@/lib/types/invoices";
import type { WebillInvoicePayment } from "@/lib/types/integrations";

export function InvoiceDetails({ invoice_id }: { invoice_id: string }) {
  const root = useFocusOnArrival();
  const viewer = useViewer(null);
  const { rows } = useSalesRows();
  const { rows: people } = useBusinessRows();
  const invoiceLoad = useScreenLoad({ ms: 0, failed: false });
  const historyLoad = useScreenLoad({ ms: 0, failed: false });
  const [gone, setGone] = useState(false);
  const [payment, setPayment] = useState<WebillInvoicePayment | null>(null);
  const retry = (load: typeof invoiceLoad) => () => {
    load.retry();
  };

  const detail = useInvoiceDetail(invoice_id);
  const found = rows.invoices.find((invoice) => invoice.invoice_id === invoice_id);
  const invoice = found && (!viewer.scope.locked || found.branch_id === viewer.scope.branch_id) ? found : undefined;

  // Until the invoice is read, the skeleton (the list may not have it yet, a new invoice in particular)
  if (!viewer.ready || (!found && detail === "loading")) {
    return (
      <div ref={root}>
        <DetailSkeleton />
      </div>
    );
  }
  if (!found && detail === "error") {
    return (
      <div ref={root}>
        <ScreenLoad state="error" skeleton={null} errorText={messages.loadFailed} retryLabel={tryAgain} onRetry={() => window.location.reload()}>
          {null}
        </ScreenLoad>
      </div>
    );
  }
  if (!invoice || gone) {
    const text = notFoundText("invoice");
    return <NotFoundScreen title={text.title} text={text.text} href="/sales/invoices" linkLabel={invoiceDetails.backToInvoices} />;
  }

  const lines = rows.invoice_items.filter((line) => line.invoice_id === invoice.invoice_id);
  const customer = rows.customers.find((row) => row.customer_id === invoice.customer_id);
  const branchName = people.branches.find((branch) => branch.branch_id === invoice.branch_id)?.branch_name ?? invoice.branch_id;
  const shown = shownStatus(invoice);
  const actions = actionsFor(invoice);
  const logs = rows.change_logs.filter((log) => log.record_type === "invoices" && log.record_id === invoice.invoice_id);
  const paidOn = paidOnDate(rows.payments, invoice.invoice_id);

  return (
    <div ref={root} className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <Breadcrumb aria-label={labels.breadcrumb}>
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbLink render={<Link href="/sales" className="inline-flex h-10 items-center" />}>{labels.sales}</BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbLink render={<Link href="/sales/invoices" className="inline-flex h-10 items-center" />}>{invoiceForm.backToInvoices}</BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem className="min-w-0">
              <BreadcrumbPage className="block max-w-[40ch] truncate" title={invoice.invoice_number}>
                {invoice.invoice_number}
              </BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex min-w-0 flex-col gap-1">
            <div className="flex flex-wrap items-center gap-3">
              <h1 tabIndex={-1} className="min-w-0 text-2xl font-semibold wrap-anywhere outline-none">
                {invoice.invoice_number}
              </h1>
              <StatusBadge tone={statusTone[shown]}>{statusLabel[shown]}</StatusBadge>
            </div>
            <p className="text-sm text-muted-foreground wrap-anywhere" data-slot="invoice-subtitle">
              {customer ? (
                <Link href={`/sales/customers/${customer.customer_id}`} className="rounded-sm text-foreground underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50">
                  {customerDisplayName(customer)}
                </Link>
              ) : null}
              {" · "}
              {fill("{branch} · issued {date}", { branch: branchName, date: dayOf(invoice.invoice_date) })}
            </p>
          </div>
          <ActionBar invoice={invoice} lines={lines} branchName={branchName} user_id={viewer.user?.user_id ?? ""} onGone={() => setGone(true)} />
        </div>
      </div>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_28rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <ScreenLoad state={invoiceLoad.state} skeleton={<DetailSkeleton cards={0} />} errorText={messages.loadFailed} retryLabel={tryAgain} onRetry={retry(invoiceLoad)}>
            <InvoiceAlerts invoice={invoice} lines={lines} customer={customer} scoped={invoicesIn(rows, viewer.scope.locked ? viewer.scope.branch_id : null)} branchName={branchName} />
            <InvoicePreview invoice={invoice} lines={lines} customer={customer} branchName={branchName} business={people.business} rate={viewer.rate} pay={payment?.state === "KHQR" && payment.khqr_svg ? { khqrSvg: payment.khqr_svg, billNo: payment.bill_no } : undefined} />
          </ScreenLoad>
        </div>
        <div className="flex min-w-0 flex-col gap-6">
          {invoice.status === "CANCELLED" ? null : (
            <ScreenLoad state={invoiceLoad.state} skeleton={<CardsSkeleton count={1} />} errorText={messages.loadFailed} retryLabel={tryAgain} onRetry={retry(invoiceLoad)}>
              <PaymentStatus invoice={invoice} paidOn={paidOn} />
            </ScreenLoad>
          )}
          <PaymentPanel key={invoice.invoice_id} invoice_id={invoice.invoice_id} onPayment={setPayment} />
          <section className="flex min-w-0 flex-col gap-4 rounded-xl border bg-card p-5" aria-labelledby="invoice-history">
            <h2 id="invoice-history" className="text-base font-semibold">
              {invoiceDetails.history}
            </h2>
            <ScreenLoad state={historyLoad.state} skeleton={<RowsSkeleton rows={3} />} errorText={messages.loadFailed} retryLabel={tryAgain} onRetry={retry(historyLoad)}>
              <HistoryList logs={logs} invoice={invoice} />
            </ScreenLoad>
          </section>
          {actions.lockedNote ? (
            <div data-slot="locked-note" className="flex gap-3 rounded-xl border bg-muted/40 p-4">
              <InfoIcon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
              <div className="flex flex-col gap-0.5">
                <p className="text-sm font-medium">{invoiceDetails.whyCantEdit}</p>
                <p className="text-sm text-muted-foreground">{messages.invoiceLocked}</p>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function ActionBar({
  invoice,
  lines,
  branchName,
  user_id,
  onGone,
}: {
  invoice: Invoice;
  lines: InvoiceItem[];
  branchName: string;
  user_id: string;
  onGone: () => void;
}) {
  const controller = useInvoiceActions({ invoice, onGone });
  const payment = usePaymentDialog();
  const recordButton = useRef<HTMLButtonElement>(null);
  const actions = actionsFor(invoice);
  const moreButton = useRef<HTMLButtonElement>(null);
  const [resending, setResending] = useState(false);
  const [refunding, setRefunding] = useState(false);
  const viewer = useViewer(null);
  const canResend = invoice.status !== "DRAFT" && invoice.status !== "CANCELLED";

  const [exporting, setExporting] = useState(false);
  const { reload } = useSalesRows();
  const [paying, setPaying] = useState<PayState>(null);
  const payButton = useRef<HTMLButtonElement>(null);
  const canPayByKhqr = actions.recordPayment && invoice.balance_due > 0 && viewer.ready;

  /** The same PDF the customer gets by email, saved as <invoice number>.pdf */
  const exportPdf = async () => {
    setExporting(true);
    const result = await downloadInvoicePdfAction(invoice.invoice_id);
    setExporting(false);
    if (!result.ok) {
      notify({ title: result.message, tone: "error" });
      return;
    }
    const bytes = Uint8Array.from(atob(result.data), (char) => char.charCodeAt(0));
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
    link.download = `${invoice.invoice_number}.pdf`;
    document.body.append(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(link.href);
  };

  const resend = async () => {
    setResending(true);
    const result = await resendInvoiceAction(invoice.invoice_id);
    setResending(false);
    notify(result.ok ? { title: invoiceDetails.resent } : { title: result.message, tone: "error" });
  };
  return (
    <div className="flex flex-wrap items-center gap-2" data-slot="invoice-actions">
      {actions.edit ? (
        <Link href={`/sales/invoices/${invoice.invoice_id}/edit`} className={cn(buttonVariants({ variant: "outline" }), "h-10 px-4")}>
          <PencilIcon aria-hidden="true" />
          {invoiceDetails.edit}
        </Link>
      ) : null}
      {actions.reviewAndSend ? (
        <Link href={`/sales/invoices/${invoice.invoice_id}/review`} className={cn(buttonVariants(), "h-10 px-4")}>
          <SendIcon aria-hidden="true" />
          {invoiceDetails.reviewAndSend}
        </Link>
      ) : null}
      {actions.recordPayment ? (
        <Button ref={recordButton} type="button" className="h-10 px-4" onClick={() => payment.open(invoice.invoice_id, recordButton.current)}>
          <WalletIcon aria-hidden="true" />
          {invoiceDetails.recordPayment}
        </Button>
      ) : null}
      {canPayByKhqr ? (
        <Button ref={payButton} type="button" variant="outline" className="h-10 px-4" onClick={() => setPaying({ key: Date.now(), opener: payButton.current })}>
          <QrCodeIcon aria-hidden="true" />
          {khqrCopy.button}
        </Button>
      ) : null}
      {invoice.status === "OVERPAID" && !viewer.scope.locked ? (
        <Button type="button" className="h-10 px-4" onClick={() => setRefunding(true)}>
          <HandCoinsIcon aria-hidden="true" />
          {refundDialog.button}
        </Button>
      ) : null}
      <DropdownMenu>
          <DropdownMenuTrigger ref={moreButton} render={<Button variant="outline" size="icon" className="size-10" aria-label={invoiceDetails.moreActions} />}>
            <MoreHorizontalIcon aria-hidden="true" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-48">
            <DropdownMenuItem className="h-10" disabled={exporting} onClick={exportPdf}>
              <DownloadIcon aria-hidden="true" />
              {exporting ? invoiceDetails.exporting : invoiceDetails.exportPdf}
            </DropdownMenuItem>
            {canResend ? (
              <DropdownMenuItem className="h-10" disabled={resending} onClick={resend}>
                <MailIcon aria-hidden="true" />
                {resending ? invoiceDetails.resending : invoiceDetails.resend}
              </DropdownMenuItem>
            ) : null}
            {actions.deleteDraft ? (
              <DropdownMenuItem className="h-10" onClick={() => controller.open("delete", moreButton.current)}>
                {invoiceDetails.deleteDraft}
              </DropdownMenuItem>
            ) : null}
            {actions.cancel ? (
              <DropdownMenuItem className="h-10" onClick={() => controller.open("cancel", moreButton.current)}>
                {invoiceDetails.cancelInvoice}
              </DropdownMenuItem>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>
      <PayDialog invoice_id={invoice.invoice_id} state={paying} isOwner={viewer.user?.role_name === "BUSINESS_OWNER"} onClose={() => setPaying(null)} onPaid={() => void reload()} />
      <RecordPaymentDialog controller={payment} />
      <RefundOverpaymentDialog invoice={invoice} open={refunding} onClose={() => setRefunding(false)} />
      <InvoiceActionDialogs controller={controller} invoice={invoice} lines={lines} branchName={branchName} user_id={user_id} />
    </div>
  );
}
