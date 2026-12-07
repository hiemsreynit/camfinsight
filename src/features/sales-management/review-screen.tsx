"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AlertTriangleIcon, CircleCheckIcon, CircleXIcon, InfoIcon, SendIcon } from "lucide-react";
import { useBusinessRows } from "@/components/layout/business-rows-provider";
import { NotFoundScreen } from "@/components/shared/not-found-screen";
import { ScreenLoad, useScreenLoad } from "@/components/shared/screen-load";
import { StatusBadge } from "@/components/shared/status-badge";
import { notify } from "@/components/shared/toaster";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { Button, buttonVariants } from "@/components/ui/button";
import { useItemRows } from "@/features/item-management/item-rows-provider";
import { formatQuantity } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { useFocusOnArrival } from "@/lib/use-focus";
import { usePending } from "@/lib/use-pending";
import { cn } from "@/lib/utils";
import { fill, invoiceDetails, invoiceForm, labels, messages, notFoundText, reviewPage, statusLabels, tryAgain } from "./content";
import { SendDialog } from "./send-dialog";
import { InvoicePreview } from "./invoice-preview";
import { CardsSkeleton, DetailSkeleton } from "./list-skeleton";
import { customerDisplayName } from "./queries";
import { daysOverdue, sendCheck } from "./rules";
import { useInvoiceDetail, useSalesRows } from "./sales-rows-provider";
import { useViewer } from "./use-viewer";
import { sendInvoiceAction } from "./actions";

export function ReviewScreen({ invoice_id }: { invoice_id: string }) {
  const root = useFocusOnArrival();
  const router = useRouter();
  const viewer = useViewer(null);
  const { rows, reload } = useSalesRows();
  const { rows: items, reload: reloadItems } = useItemRows();
  const { rows: people } = useBusinessRows();
  const invoiceLoad = useScreenLoad({ ms: 0, failed: false });
  const checkLoad = useScreenLoad({ ms: 0, failed: false });
  const { pending, run } = usePending(0);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [refusal, setRefusal] = useState<string | null>(null);
  const retry = (load: typeof invoiceLoad) => () => {
    load.retry();
  };

  // Read the invoice and its lines here too: a new invoice may not be in the list yet, and the list has no lines
  const detail = useInvoiceDetail(invoice_id);
  const found = rows.invoices.find((row) => row.invoice_id === invoice_id);
  const invoice = found && (!viewer.scope.locked || found.branch_id === viewer.scope.branch_id) ? found : undefined;
  const locked = invoice !== undefined && invoice.status !== "DRAFT";
  useEffect(() => {
    if (locked) router.replace(`/sales/invoices/${invoice_id}`);
  }, [locked, invoice_id, router]);

  if (!viewer.ready || locked || (!found && detail === "loading")) {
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
  if (!invoice) {
    const text = notFoundText("invoice");
    return <NotFoundScreen title={text.title} text={text.text} href="/sales/invoices" linkLabel={invoiceDetails.backToInvoices} />;
  }

  const lines = rows.invoice_items.filter((line) => line.invoice_id === invoice.invoice_id);
  const customer = rows.customers.find((row) => row.customer_id === invoice.customer_id);
  const branchName = people.branches.find((branch) => branch.branch_id === invoice.branch_id)?.branch_name ?? invoice.branch_id;
  const check = sendCheck(rows, items, invoice.invoice_id, viewer.scope.locked ? viewer.scope.branch_id : null);
  const name = customer ? customerDisplayName(customer) : "";

  function confirm() {
    if (!invoice || !check) return;
    setDialogError(null);
    run(async () => {
      // The send-check over the rows, at the moment of the answer
      const now = sendCheck(rows, items, invoice.invoice_id);
      if (now && !now.customerActive) {
        setDialogOpen(false);
        setRefusal(messages.customerInactive);
        return;
      }
      if (now && now.short.length > 0) {
        setDialogOpen(false);
        setRefusal(fill(messages.notEnoughStock, { branch_name: branchName, item_name: now.short[0].item_name, available: formatQuantity(now.short[0].available) }));
        return;
      }
      const sent = await sendInvoiceAction(invoice.invoice_id, { channels: ["EMAIL"] });
      if (!sent.ok) {
        setDialogError(sent.message);
        return;
      }
      await Promise.all([reload(), reloadItems()]);
      notify({ title: messages.invoiceSent });
      setDialogOpen(false);
      router.push(`/sales/invoices/${invoice.invoice_id}`);
    });
  }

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
              <BreadcrumbLink render={<Link href={`/sales/invoices/${invoice.invoice_id}`} className="inline-flex h-10 max-w-[24ch] items-center" title={invoice.invoice_number} />}>
                <span className="truncate">{invoice.invoice_number}</span>
              </BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbPage>{reviewPage.title}</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 tabIndex={-1} className="text-2xl font-semibold outline-none">
              {reviewPage.title}
            </h1>
            <StatusBadge tone="neutral">{statusLabels.DRAFT}</StatusBadge>
          </div>
          <p className="mt-1 text-sm text-muted-foreground wrap-anywhere">{fill(reviewPage.subtitle, { customer_name: name })}</p>
        </div>
      </div>

      {refusal ? (
        <p role="alert" data-slot="send-refusal" data-tone="error" className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm">
          <CircleXIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-destructive" />
          {refusal}
        </p>
      ) : null}

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <ScreenLoad state={invoiceLoad.state} skeleton={<DetailSkeleton cards={0} />} errorText={messages.loadFailed} retryLabel={tryAgain} onRetry={retry(invoiceLoad)}>
          <div className="min-w-0">
            <InvoicePreview invoice={invoice} lines={lines} customer={customer} branchName={branchName} business={people.business} rate={viewer.rate} />
          </div>
        </ScreenLoad>
        <div className="flex min-w-0 flex-col gap-6">
          <ScreenLoad state={checkLoad.state} skeleton={<CardsSkeleton count={1} />} errorText={messages.loadFailed} retryLabel={tryAgain} onRetry={retry(checkLoad)}>
            <section data-slot="send-checks" className="flex flex-col gap-4 rounded-xl border bg-card p-5" aria-labelledby="review-before-send">
              <h2 id="review-before-send" className="text-base font-semibold">
                {reviewPage.beforeYouSend}
              </h2>
              {check ? (
                <ul className="flex flex-col gap-3">
                  <Check kind="NUMBER_UNIQUE" ok={check.numberUnique}>
                    {check.numberUnique ? fill(reviewPage.numberUnique, { number: invoice.invoice_number }) : messages.checkNumberTaken}
                  </Check>
                  <Check kind="STOCK_AVAILABLE" ok={check.short.length === 0}>
                    {check.short.length === 0 ? (
                      fill(reviewPage.stockAvailable, { branch_name: branchName })
                    ) : (
                      <span className="flex flex-col gap-1">
                        {check.short.map((line) => (
                          <span key={line.item_id}>{fill(messages.notEnoughStock, { branch_name: branchName, item_name: line.item_name, available: formatQuantity(line.available) })}</span>
                        ))}
                      </span>
                    )}
                  </Check>
                  <Check kind="CUSTOMER_CONTACT" ok={check.hasEmail}>
                    {check.hasEmail ? reviewPage.hasEmail : messages.noEmail}
                  </Check>
                  {check.customerActive ? null : (
                    <Check kind="CUSTOMER_INACTIVE" ok={false}>
                      {messages.customerInactive}
                    </Check>
                  )}
                  {check.otherOverdue ? (
                    <Check kind="NO_OTHER_OVERDUE" ok={false} warning>
                      <span className="flex flex-wrap items-baseline gap-x-2">
                        {fill(daysOverdue(check.otherOverdue) === 1 ? messages.customerOverdue.one : messages.customerOverdue.other, {
                          invoice_number: check.otherOverdue.invoice_number,
                          balance: formatMoney(check.otherOverdue.balance_due, check.otherOverdue.currency),
                          n: daysOverdue(check.otherOverdue),
                        })}
                        <Link href={`/sales/invoices/${check.otherOverdue.invoice_id}`} className="rounded-sm font-medium text-primary outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50">
                          {invoiceForm.view}
                        </Link>
                      </span>
                    </Check>
                  ) : null}
                </ul>
              ) : null}
              <div className="flex gap-3 rounded-lg bg-muted/50 p-3" data-slot="send-what-happens">
                <InfoIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                <div className="flex flex-col gap-0.5">
                  <p className="text-sm font-medium">{reviewPage.whatHappens}</p>
                  <p className="text-sm text-muted-foreground">{fill(messages.sendingLocks, { branch_name: branchName })}</p>
                </div>
              </div>
              <div className="flex flex-col gap-2">
                <Button
                  type="button"
                  className="h-10 w-full px-4"
                  disabled={!check?.ready || pending}
                  onClick={() => {
                    setRefusal(null);
                    setDialogError(null);
                    setDialogOpen(true);
                  }}
                >
                  <SendIcon aria-hidden="true" />
                  {reviewPage.send}
                </Button>
                <Link href={`/sales/invoices/${invoice.invoice_id}/edit`} className={cn(buttonVariants({ variant: "ghost" }), "h-10 px-4 text-primary")}>
                  {reviewPage.backToEdit}
                </Link>
              </div>
            </section>
          </ScreenLoad>
        </div>
      </div>
      <SendDialog
        open={dialogOpen}
        pending={pending}
        email={customer?.email ?? ""}
        branchName={branchName}
        error={dialogError}
        onClose={() => setDialogOpen(false)}
        onConfirm={confirm}
      />
    </div>
  );
}

function Check({ kind, ok, warning = false, children }: { kind: string; ok: boolean; warning?: boolean; children: React.ReactNode }) {
  const status = ok ? "pass" : warning ? "warning" : "fail";
  const Icon = ok ? CircleCheckIcon : warning ? AlertTriangleIcon : CircleXIcon;
  return (
    <li data-check={kind} data-status={status} className="flex items-start gap-2 text-sm">
      <Icon aria-hidden="true" className={cn("mt-0.5 size-4 shrink-0", ok ? "text-success" : warning ? "text-chart-3" : "text-destructive")} />
      <span className="min-w-0 wrap-anywhere">{children}</span>
    </li>
  );
}
