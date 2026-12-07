"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { KhqrPayment } from "@/lib/types/khqr";
import { cancelKhqrPaymentAction, createKhqrPaymentAction, readKhqrPaymentAction, switchToWebillAction, type ActionResult } from "./actions";

const POLL_MS = 2500;

export type Failure = { code: string; status: number; message: string };

/** `creating`: asking for the QR; `ready`: a payment, in any status; `error`: nothing could be made */
export type PaymentView = { kind: "creating" } | { kind: "ready"; payment: KhqrPayment } | { kind: "error"; failure: Failure };

export const isOpen = (payment: KhqrPayment) => payment.status === "PENDING" || payment.status === "UNCONFIRMED";

/**
 * One QR payment of an invoice while its dialog is open: makes it, reads it every few seconds until it is paid, expired or cancelled (not
 * while the tab is hidden), and offers cancel, switch to WeBill365 and a new code. `onPaid` runs once, when the payment arrives.
 */
export function useKhqrPayment({ invoice_id, onPaid }: { invoice_id: string; onPaid: () => void }) {
  const [view, setView] = useState<PaymentView>({ kind: "creating" });
  const [busy, setBusy] = useState<"cancel" | "switch" | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  // The call in flight, so the effect running twice (development) asks for one payment, not two
  const creating = useRef<Promise<ActionResult<KhqrPayment>> | null>(null);
  const paidReported = useRef(false);
  const payment = view.kind === "ready" ? view.payment : null;

  const apply = useCallback((answer: ActionResult<KhqrPayment>) => {
    if (answer.ok) setView({ kind: "ready", payment: answer.data });
    else setView({ kind: "error", failure: { code: answer.code, status: answer.status, message: answer.message } });
  }, []);

  useEffect(() => {
    let live = true;
    creating.current ??= createKhqrPaymentAction(invoice_id);
    void creating.current.then((answer) => {
      if (live) apply(answer);
    });
    return () => {
      live = false;
    };
  }, [invoice_id, apply]);

  const id = payment?.khqr_payment_id;
  const open = payment ? isOpen(payment) : false;
  const refresh = useCallback(async () => {
    if (!id) return;
    const answer = await readKhqrPaymentAction(id);
    if (answer.ok) setView((current) => (current.kind === "ready" && current.payment.khqr_payment_id === id ? { kind: "ready", payment: answer.data } : current));
  }, [id]);

  useEffect(() => {
    if (!open) return;
    let live = true;
    let reading = false;
    const tick = async () => {
      if (reading || document.hidden) return;
      reading = true;
      await refresh();
      reading = false;
    };
    const timer = setInterval(() => void tick(), POLL_MS);
    // Back on the tab: read at once instead of waiting for the next beat
    const visible = () => {
      if (live && !document.hidden) void tick();
    };
    document.addEventListener("visibilitychange", visible);
    return () => {
      live = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [open, refresh]);

  const paid = payment?.status === "PAID";
  useEffect(() => {
    if (paid && !paidReported.current) {
      paidReported.current = true;
      onPaid();
    }
  }, [paid, onPaid]);

  function run(kind: "cancel" | "switch", call: (id: string) => Promise<ActionResult<KhqrPayment>>) {
    if (!id || busy) return;
    setBusy(kind);
    setProblem(null);
    void call(id).then((answer) => {
      setBusy(null);
      if (answer.ok) setView({ kind: "ready", payment: answer.data });
      else setProblem(answer.message);
    });
  }

  /** A new code after the old one expired or was cancelled */
  function regenerate() {
    paidReported.current = false;
    setProblem(null);
    setView({ kind: "creating" });
    creating.current = createKhqrPaymentAction(invoice_id);
    void creating.current.then(apply);
  }

  return {
    view,
    payment,
    busy,
    problem,
    refresh,
    regenerate,
    cancel: () => run("cancel", cancelKhqrPaymentAction),
    switchToWebill: () => run("switch", switchToWebillAction),
  };
}
