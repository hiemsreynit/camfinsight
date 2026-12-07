"use client";

import { AlertCircleIcon } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { EmptyState } from "@/components/shared/empty-state";
import { PendingButton } from "@/components/shared/pending-button";
import { notify } from "@/components/shared/toaster";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { WebillInvoicePayment } from "@/lib/types/integrations";
import { FOCUS, useFocusAfterRender } from "@/lib/use-focus";
import { cn } from "@/lib/utils";
import { retryBillAction } from "./actions";
import { loadError, panel as copy } from "./content";
import { Notice } from "./notice";
import { usePaymentLoad } from "./use-webill-load";

const RACE_CODES = new Set(["INVOICE_HAS_BILL", "INVOICE_NOT_BILLABLE", "WEBILL_NOT_CONNECTED"]);

export function PaymentPanel({ invoice_id, className, onPayment }: { invoice_id?: string; className?: string; onPayment?: (payment: WebillInvoicePayment | null) => void }) {
  const { root, focusNext } = useFocusAfterRender();
  const load = usePaymentLoad({ invoice_id });
  const { payment, setPayment } = load;
  // The invoice prints the KHQR itself, so the page above is told what the bill is
  useEffect(() => {
    onPayment?.(payment);
  }, [payment, onPayment]);
  const [calling, setCalling] = useState(false);
  const pending = calling;
  const [notice, setNotice] = useState<string | null>(null);
  const [preparing, setPreparing] = useState(false);
  const autoTried = useRef<string | null>(null);
  const titleId = useId();

  // An invoice with no QR yet (its bill is made a moment after it is sent) gets it made here, on opening: nobody has to press Retry bill.
  // When another creation is already running, the panel reads again a few times until the QR is there.
  const waitingForQr = !!invoice_id && payment?.state === "NO_KHQR" && payment.can_retry;
  useEffect(() => {
    if (!waitingForQr || !invoice_id || autoTried.current === invoice_id) return;
    autoTried.current = invoice_id;
    let active = true;
    setPreparing(true);
    void (async () => {
      const answer = await retryBillAction(invoice_id);
      if (!active) return;
      if (answer.ok) {
        setPayment(answer.data);
      } else if (RACE_CODES.has(answer.code)) {
        for (let attempt = 0; attempt < 6 && active; attempt += 1) {
          await new Promise((resolve) => setTimeout(resolve, 2000));
          try {
            const next = await load.reread();
            if (next?.state !== "NO_KHQR") break;
          } catch {
            break;
          }
        }
      } else {
        setNotice(answer.message);
      }
      setPreparing(false);
    })();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waitingForQr, invoice_id]);

  const refused = (text: string) => {
    setNotice(text);
    focusNext(FOCUS.alert);
  };
  const created = (next: WebillInvoicePayment) => {
    setNotice(null);
    setPayment(next);
    if (next.state === "KHQR" || next.state === "PAID") notify({ title: copy.billCreated });
    else setNotice("WebBill365 completed the request but did not return a payable KHQR bill.");
    focusNext("h3");
  };

  function retryBill() {
    setNotice(null);
    if (!invoice_id) return;
    setCalling(true);
    void retryBillAction(invoice_id).then(async (answer) => {
      if (answer.ok) {
        setCalling(false);
        created(answer.data);
        return;
      }
      if (RACE_CODES.has(answer.code)) {
        refused(answer.message);
        let reread: WebillInvoicePayment | null = null;
        try {
          reread = await load.reread();
        } catch (error) {
          refused(error instanceof Error ? error.message : loadError.text);
        }
        setCalling(false);
        if (reread?.state === "NONE") {
          // The panel is gone, so the message goes to a toast
          setNotice(null);
          notify({ title: answer.message, tone: "warning" });
        }
        return;
      }
      setCalling(false);
      refused(answer.message);
    });
  }

  if (load.state === "loading") {
    return (
      <div aria-busy="true" className={cn("flex flex-col gap-4 rounded-xl border bg-card p-5", className)}>
        <Skeleton className="h-6 w-32" />
        <Skeleton className="size-48 sm:size-56" />
        <Skeleton className="h-10 w-40" />
      </div>
    );
  }
  if (load.state === "error") {
    return (
      <div className={cn("rounded-xl border bg-card", className)}>
        <EmptyState icon={<AlertCircleIcon />} title={load.message || loadError.text}>
          <Button type="button" variant="outline" className="h-10 px-4" onClick={load.retry}>
            {loadError.tryAgain}
          </Button>
        </EmptyState>
      </div>
    );
  }
  if (!payment || payment.state === "NONE") return null;

  // The QR is printed on the invoice itself, so once it exists there is no card for it
  if (payment.state === "KHQR") return null;

  if (payment.state === "PAID") {
    return (
      <div ref={root} className={className}>
        <section data-slot="payment-panel" data-state="paid" className="rounded-xl border bg-card p-5 wrap-anywhere">
          <p data-field="paid" className="text-sm">
            {copy.paid}
          </p>
        </section>
      </div>
    );
  }

  return (
    <div ref={root} className={className}>
      <section
        data-slot="payment-panel"
        data-state="no_khqr"
        aria-labelledby={titleId}
        className="flex flex-col gap-4 rounded-xl border bg-card p-5 wrap-anywhere"
      >
        <h3 id={titleId} tabIndex={-1} className="text-base font-semibold outline-none">
          {copy.title}
        </h3>
        {notice ? <Notice>{notice}</Notice> : null}
        {preparing ? (
          <p data-field="preparing" role="status" className="text-sm text-muted-foreground">
            {copy.preparing}
          </p>
        ) : (
          <>
            <p data-field="no_khqr" className="text-sm text-muted-foreground">
              {copy.noKhqr}
            </p>
            {payment.can_retry ? (
              <div className="flex">
                <PendingButton type="button" compact variant="outline" pending={pending} onClick={retryBill}>
                  {copy.retry}
                </PendingButton>
              </div>
            ) : null}
          </>
        )}
      </section>
    </div>
  );
}
