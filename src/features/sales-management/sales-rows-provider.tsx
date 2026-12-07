"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useSessionUser } from "@/lib/session/session-user";
import { notify } from "@/components/shared/toaster";
import type { Currency } from "@/lib/types/financial-accounts";
import type { Invoice } from "@/lib/types/invoices";
import type { Payment, PaymentStatus } from "@/lib/types/payments";
import type { PaymentMethod } from "@/lib/types/sales";
import type { Customer } from "@/lib/api/customers";
import type { InvoiceListResponse, PageResponse as SalesPageResponse, PaymentRow } from "@/lib/api/sales";
import {
  getInvoiceAction,
  getInvoiceHistoryAction,
  listCustomersAction,
  listInvoicesAction,
  listSalesPaymentsAction,
} from "./actions";
import type { InvoiceItem } from "@/lib/types/invoices";
import type { ChangeLog } from "@/lib/types/audit-log";
import type { LoadState } from "@/components/shared/screen-load";
import type { SalesRows } from "./sales-rows";

type Value = {
  rows: SalesRows;
  /** Applies one of the pure actions of sales-rows.ts */
  update: (change: (rows: SalesRows) => SalesRows) => void;
  reload: () => Promise<void>;
  /** True once the customers, invoices and payments have been read: counts mean nothing before */
  ready: boolean;
  /** The lists' load: screens show their skeleton until "ready", and an error with Try again when it failed */
  load: LoadState;
};

const EMPTY_ROWS: SalesRows = {
  customers: [],
  invoices: [],
  invoice_items: [],
  payments: [],
  change_logs: [],
};

const Context = createContext<Value | null>(null);

/** sales-service answers at most 100 rows a page (Fix List #42), so read every page and hand back one response. */
const SALES_PAGE_SIZE = 100;
const SALES_MAX_PAGES = 1000;

async function allInvoicePages(): Promise<Awaited<ReturnType<typeof listInvoicesAction>>> {
  const first = await listInvoicesAction({ page: 0, size: SALES_PAGE_SIZE });
  if (!first.ok) return first;
  const items = [...first.data.invoices.items];
  for (let page = 1; page < Math.min(first.data.invoices.total_pages, SALES_MAX_PAGES); page += 1) {
    const next = await listInvoicesAction({ page, size: SALES_PAGE_SIZE });
    if (!next.ok) return next;
    items.push(...next.data.invoices.items);
  }
  return { ...first, data: { ...first.data, invoices: { ...first.data.invoices, items } } };
}

async function allPaymentPages(): Promise<Awaited<ReturnType<typeof listSalesPaymentsAction>>> {
  const first = await listSalesPaymentsAction({ page: 0, size: SALES_PAGE_SIZE });
  if (!first.ok) return first;
  const items = [...first.data.items];
  for (let page = 1; page < Math.min(first.data.total_pages, SALES_MAX_PAGES); page += 1) {
    const next = await listSalesPaymentsAction({ page, size: SALES_PAGE_SIZE });
    if (!next.ok) return next;
    items.push(...next.data.items);
  }
  return { ...first, data: { ...first.data, items } };
}

export function SalesRowsProvider({ children }: { children: React.ReactNode }) {
  const session = useSessionUser();
  const [rows, setRows] = useState<SalesRows>(EMPTY_ROWS);
  const [ready, setReady] = useState(false);
  const [load, setLoad] = useState<LoadState>("loading");

  const loadData = useCallback(async () => {
    setLoad((current) => (current === "error" ? "loading" : current));
    try {
      const [customersRes, invoicesRes, paymentsRes] = await Promise.all([
        listCustomersAction(),
        allInvoicePages(),
        allPaymentPages(),
      ]);
      const failed = [customersRes, invoicesRes, paymentsRes].find((result) => !result.ok);
      if (failed && !failed.ok) {
        setRows(EMPTY_ROWS);
        setLoad("error");
        notify({ title: "Sales data could not be loaded", text: failed.message, tone: "error" });
        return;
      }

      const customers = customersRes.data as Customer[];

      const invoicePage = invoicesRes.data as InvoiceListResponse;
      const paymentPage = paymentsRes.data as SalesPageResponse<PaymentRow>;
      const invoices: Invoice[] = invoicePage.invoices.items.map((row) => ({
                invoice_id: row.invoice_id,
                invoice_number: row.invoice_number,
                customer_id: row.customer_id,
                branch_id: row.branch_id,
                invoice_date: row.invoice_date,
                due_date: row.due_date,
                currency: row.currency as Currency,
                total_amount: row.total_amount,
                amount_paid: row.amount_paid,
                balance_due: row.balance_due,
                status: row.status as Invoice["status"],
                source: row.source,
              }));

      const payments: Payment[] = paymentPage.items.map((row) => {
        if (row.status !== "ACTIVE" && row.status !== "REVERSED") throw new Error(`Unexpected payment status: ${row.status}`);
        return {
                payment_id: row.payment_id,
                payment_type: "RECEIVED" as const,
                payment_date: row.payment_date,
                amount: row.amount,
                currency: row.currency as Currency,
                exchange_rate: row.exchange_rate,
                amount_applied: row.amount_applied,
                payment_method: row.payment_method as PaymentMethod,
                reference_number: row.reference_number,
                notes: row.notes,
                status: row.status as PaymentStatus,
                reversed_at: row.reversed_at,
                reversal_reason: row.reversal_reason,
                created_at: row.created_at,
                financial_account_id: row.financial_account_id,
                transaction_id: row.transaction_id,
                invoice_id: row.invoice_id,
                branch_id: row.branch_id,
                customer_id: row.customer_id,
              };
      });

      // Keep what an invoice's page read meanwhile (its lines, history and detail fields): the list has none of them
      setReady(true);
      setLoad("ready");
      setRows((prev) => {
        const listed = new Set(invoices.map((row) => row.invoice_id));
        return {
          ...prev,
          customers: [...customers, ...prev.customers.filter((row) => !customers.some((c) => c.customer_id === row.customer_id))],
          invoices: [
            ...invoices.map((row) => ({ ...prev.invoices.find((old) => old.invoice_id === row.invoice_id), ...row })),
            ...prev.invoices.filter((row) => !listed.has(row.invoice_id)),
          ],
          payments,
        };
      });
    } catch {
      setRows(EMPTY_ROWS);
      setLoad("error");
      notify({ title: "Sales data could not be loaded", text: "The sales service request failed.", tone: "error" });
    }
  }, []);

  useEffect(() => {
    if (!session) return;
    queueMicrotask(() => void loadData());
  }, [session, loadData]);

  const update = useCallback((change: (rows: SalesRows) => SalesRows) => setRows(change), []);
  const value = useMemo(() => ({ rows, update, reload: loadData, ready, load }), [rows, update, loadData, ready, load]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useSalesRows(): Value {
  const value = useContext(Context);
  if (!value) throw new Error("useSalesRows needs the SalesRowsProvider of the (app) layout");
  return value;
}


/**
 * Reads one invoice with its lines and history for its own page and keeps them with the rows (the list holds the
 * invoices without lines, and may still be loading). Answers the load state; "missing" when the service has no such
 * invoice for the user.
 */
export function useInvoiceDetail(invoice_id: string): LoadState | "missing" {
  const { rows, update } = useSalesRows();
  const [state, setState] = useState<LoadState | "missing">("loading");
  // An invoice that can still be paid is read again while its page is open: a payment (by QR, in WeBill365 or at the shop) shows without a refresh
  const status = rows.invoices.find((row) => row.invoice_id === invoice_id)?.status;
  const open = status !== "DRAFT" && status !== "PAID" && status !== "OVERPAID" && status !== "CANCELLED";
  const [watch, setWatch] = useState(open);
  if (open !== watch) setWatch(open);
  useEffect(() => {
    let active = true;
    const read = (first: boolean) =>
      Promise.all([getInvoiceAction(invoice_id), getInvoiceHistoryAction(invoice_id)]).then(
        ([invoiceRes, historyRes]) => {
          if (!active) return;
          if (!invoiceRes.ok) {
            // A later read that fails changes nothing: the page keeps what it shows
            if (first) setState(/NOT_FOUND|FORBIDDEN|ACCESS_DENIED/.test(invoiceRes.code) ? "missing" : "error");
            return;
          }
          const raw = invoiceRes.data as unknown as Record<string, unknown>;
          const customer = (raw.customer ?? null) as (Customer & { customer_id: string }) | null;
          const invoice = {
            ...(raw as unknown as Invoice),
            customer_id: (raw.customer_id as string | undefined) ?? customer?.customer_id ?? "",
          } as Invoice;
          const lines: InvoiceItem[] = ((raw.items ?? []) as Record<string, unknown>[]).map((line, index) => ({
            invoice_item_id: String(line.invoice_item_id ?? `${invoice_id}:${index}`),
            description: String(line.description ?? line.item_name ?? ""),
            quantity: Number(line.quantity),
            unit_price: Number(line.unit_price),
            line_total: Number(line.line_total),
            item_id: (line.item_id as string | null | undefined) ?? null,
            invoice_id,
          }));
          const logs = (historyRes.ok && Array.isArray(historyRes.data) ? historyRes.data : []) as ChangeLog[];
          update((current) => ({
            ...current,
            invoices: current.invoices.some((row) => row.invoice_id === invoice_id)
              ? current.invoices.map((row) => (row.invoice_id === invoice_id ? { ...row, ...invoice } : row))
              : [...current.invoices, invoice],
            invoice_items: [...current.invoice_items.filter((line) => line.invoice_id !== invoice_id), ...lines],
            change_logs: [...current.change_logs.filter((log) => !(log.record_type === "invoices" && log.record_id === invoice_id)), ...logs.map((log) => ({ ...log, record_type: log.record_type ?? "invoices", record_id: log.record_id ?? invoice_id }))],
            customers: customer && !current.customers.some((row) => row.customer_id === customer.customer_id) ? [...current.customers, customer] : current.customers,
          }));
          if (first) setState("ready");
        },
        () => {
          if (first && active) setState("error");
        },
      );
    void read(true);
    const timer = watch
      ? setInterval(() => {
          if (document.visibilityState === "visible") void read(false);
        }, INVOICE_WATCH_MS)
      : undefined;
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [invoice_id, update, watch]);
  return state;
}

/** How often an open invoice's page asks again whether it was paid */
const INVOICE_WATCH_MS = 10_000;
