"use client";

import { useCallback, useEffect, useState } from "react";
import type { LoadState } from "@/components/shared/screen-load";
import type { Branch } from "@/lib/types/business-and-branches";
import type { WebillConnection, WebillInvoicePayment, WebillPaymentUpdate } from "@/lib/types/integrations";
import { loadInvoicePaymentAction, loadPaymentUpdatesAction, loadWebillAction } from "./actions";
import { loadError } from "./content";

/** The page's load: the connection and the branches it names */
export function useWebillLoad() {
  const [connection, setConnection] = useState<WebillConnection | null>(null);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [needsAttention, setNeedsAttention] = useState(0);
  const [state, setState] = useState<LoadState>("loading");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    void loadWebillAction().then((answer) => {
      if (!current) return;
      if (answer.ok) {
        setConnection(answer.data.overview.connection);
        setNeedsAttention(answer.data.overview.needs_attention_count);
        setBranches(answer.data.branches);
      }
      setState(answer.ok ? "ready" : "error");
    });
    return () => {
      current = false;
    };
  }, [attempt]);

  const retry = useCallback(() => {
    setState("loading");
    setAttempt((count) => count + 1);
  }, []);

  return { state, connection, setConnection, branches, needsAttention, retry };
}

export function useAttentionLoad({ count }: { count: number }) {
  const [rows, setRows] = useState<WebillPaymentUpdate[]>([]);
  const [state, setState] = useState<LoadState>(count === 0 ? "ready" : "loading");
  const [attempt, setAttempt] = useState(0);
  const skip = count === 0;

  useEffect(() => {
    if (count === 0) return;
    let current = true;
    void loadPaymentUpdatesAction().then((answer) => {
      if (!current) return;
      if (answer.ok) setRows(answer.data);
      setState(answer.ok ? "ready" : "error");
    });
    return () => {
      current = false;
    };
  }, [count, attempt]);

  const reload = useCallback(() => {
    setState("loading");
    setAttempt((value) => value + 1);
  }, []);

  const retry = useCallback(() => {
    reload();
  }, [reload]);

  return {
    state: skip ? ("ready" as const) : state,
    rows: skip ? [] : rows,
    setRows,
    expected: count > 0,
    reload,
    retry,
  };
}

export function usePaymentLoad({ invoice_id }: { invoice_id?: string }) {
  const [payment, setPayment] = useState<WebillInvoicePayment | null>(null);
  const [state, setState] = useState<LoadState>("loading");
  const [message, setMessage] = useState<string>(loadError.text);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!invoice_id) return;
    let current = true;
    void loadInvoicePaymentAction(invoice_id).then((answer) => {
      if (!current) return;
      if (answer.ok) setPayment(answer.data);
      else setMessage(answer.message);
      setState(answer.ok ? "ready" : "error");
    });
    return () => {
      current = false;
    };
  }, [invoice_id, attempt]);

  const retry = useCallback(() => {
    setState("loading");
    setAttempt((count) => count + 1);
  }, []);

  const reread = useCallback(async () => {
    if (!invoice_id) return null;
    const answer = await loadInvoicePaymentAction(invoice_id);
    if (!answer.ok) {
      setMessage(answer.message);
      setState("error");
      throw new Error(answer.message);
    }
    setPayment(answer.data);
    return answer.data;
  }, [invoice_id]);

  return { state: invoice_id ? state : ("ready" as const), payment, setPayment, message, retry, reread };
}
