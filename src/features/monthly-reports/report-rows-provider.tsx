"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { notify } from "@/components/shared/toaster";
import { announceReportReady } from "@/lib/report-ready";
import {
  generateAiMonthlyReportAction,
  generateMonthlyReportAction,
  getAiMonthlyReportStatusAction,
  getMonthlyReportAction,
  listMonthlyReportsAction,
  refreshAiMonthlyReportInsightsAction,
  regenerateMonthlyReportAction,
} from "./actions";
import { syncLiveAiInsights, syncLiveReportText } from "./ai-text";
import { fill, ready } from "./content";
import { monthName, monthYear } from "./figures";
import {
  appendGeneratedVersion,
  latestVersion,
  nowIso,
  emptyReportRows,
  stampOf,
  upsertBackendVersion,
  type ReportRows,
  type Version,
} from "./report-rows";
import {
  normalizeReportMonth,
  syncLiveReportDetail,
  syncLiveReportRow,
} from "./report-data";
import { ALL_SCOPE, type CheckId, type ReportMonth, type ScopeKey } from "./types";

export type GenerationRun = {
  month: ReportMonth;
  scope: ScopeKey;
  generated_by: string;
  started: string;
  step: 1 | 2 | 3;
};

type ReportRowsValue = {
  rows: ReportRows;
  loadState: "loading" | "ready" | "error";
  run: GenerationRun | null;
  flipCheck: (month: ReportMonth, scope: ScopeKey, check_id: CheckId) => void;
  startRun: (month: ReportMonth, scope: ScopeKey, generated_by: string) => void;
  cancelRun: () => void;
  resetReports: () => void;
  ensureReportLoaded: (month: ReportMonth, scope: ScopeKey) => Promise<void>;
  reload: () => void;
};

const ReportRowsContext = createContext<ReportRowsValue | null>(null);

export function ReportRowsProvider({ children }: { children: React.ReactNode }) {
  const [rows, setRows] = useState<ReportRows>(() => emptyReportRows());
  const [run, setRun] = useState<GenerationRun | null>(null);
  const cancelledRef = useRef(false);
  const rowsRef = useRef(rows);
  const [loadState, setLoadState] = useState<"loading" | "ready" | "error">("loading");
  useEffect(() => {
    rowsRef.current = rows;
  }, [rows]);

  const loadReports = useCallback(async () => {
    setLoadState("loading");
    try {
      const items = [] as NonNullable<Awaited<ReturnType<typeof listMonthlyReportsAction>>>["items"];
      for (let pageNumber = 0; pageNumber < 100; pageNumber++) {
        const page = await listMonthlyReportsAction({ page: pageNumber, size: 100 });
        if (!page || !Array.isArray(page.items)) throw new Error("The monthly reports API returned an invalid page.");
        items.push(...page.items);
        if (pageNumber + 1 >= page.total_pages) break;
        if (pageNumber === 99) throw new Error("The monthly reports API exceeded the supported pagination limit.");
      }
      let nextRows = emptyReportRows();
      for (const item of items) {
        const month = normalizeReportMonth(item.report_month);
        if (!month || !item.generated_at) throw new Error("The monthly reports API returned an invalid report row.");
        syncLiveReportRow(item);
        const scope: ScopeKey = item.branch_id ?? ALL_SCOPE;
        const status = item.is_complete ? ("COMPLETE" as const) : ("INCOMPLETE" as const);
        const version: Version = {
          report_id: item.monthly_report_id,
          version: 1,
          month,
          scope,
          status,
          missing: item.is_complete ? 0 : null,
          generated_at: item.generated_at,
          checks_passed: null,
          checks_total: null,
          missing_items: null,
          details_loaded: false,
          included: [],
          variant: false,
          backend_id: item.monthly_report_id,
        };
        nextRows = upsertBackendVersion(nextRows, version);
      }
      rowsRef.current = nextRows;
      setRows(nextRows);
      setLoadState("ready");
    } catch {
      setLoadState("error");
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(loadReports);
  }, [loadReports]);

  const ensureReportLoaded = useCallback(async (month: ReportMonth, scope: ScopeKey) => {
    const current = latestVersion(rowsRef.current, month, scope);
    if (current?.backend_id) {
      const detail = await getMonthlyReportAction(current.backend_id);
      if (detail) {
        syncLiveReportDetail(detail);
        syncLiveReportText(detail);
        const missingCount = detail.is_complete ? 0 : detail.missing_items.length > 0 ? detail.missing_items.length : null;
        const updated: Version = {
          ...current,
          status: detail.is_complete ? "COMPLETE" : "INCOMPLETE",
          missing: missingCount,
          generated_at: detail.generated_at,
          checks_passed: null,
          checks_total: null,
          missing_items: detail.missing_items,
          details_loaded: true,
        };
        const nextRows = upsertBackendVersion(rowsRef.current, updated);
        rowsRef.current = nextRows;
        setRows(nextRows);
      } else notify({ title: "Monthly report details could not be loaded", text: "Some details are missing. Please reopen the report to try again.", tone: "error" });
    }

    if (current?.ai_report_id) {
      const status = await getAiMonthlyReportStatusAction(current.ai_report_id);
      if (status && !status.report_available) {
        const refreshed = await refreshAiMonthlyReportInsightsAction(current.ai_report_id);
        if (refreshed) {
          syncLiveAiInsights(scope, month, refreshed);
        }
      }
    }
  }, []);

  const flipCheck = useCallback((month: ReportMonth, scope: ScopeKey, check_id: CheckId) => {
    void month;
    void scope;
    void check_id;
    notify({ title: "Review status is unavailable", text: "These review checks can't be changed yet.", tone: "error" });
  }, []);

  const cancelRun = useCallback(() => {
    cancelledRef.current = true;
    setRun(null);
    }, []);

  const startRun = useCallback(
    (month: ReportMonth, scope: ScopeKey, generated_by: string) => {
      if (run !== null) return;
      cancelledRef.current = false;
      const started = stampOf(nowIso()).time;
      setRun({ month, scope, generated_by, started, step: 1 });

      void (async () => {
        try {
          const existing = latestVersion(rowsRef.current, month, scope);
          const detail = existing?.backend_id
            ? await regenerateMonthlyReportAction(existing.backend_id)
            : await generateMonthlyReportAction({ report_month: month, branch_id: scope === ALL_SCOPE ? null : scope });
          if (cancelledRef.current) return;
          if (!detail) {
            notify({ title: "Monthly report could not be generated", text: "Nothing was saved. Please try again.", tone: "error" });
            return;
          }

          syncLiveReportDetail(detail);
          syncLiveReportText(detail);
          const chart = detail.chart_data;
          const topSellingItems = Array.isArray(chart.top_selling_items)
            ? chart.top_selling_items.flatMap((value) => {
                if (!value || typeof value !== "object") return [];
                const item = value as Record<string, unknown>;
                if (typeof item.item_name !== "string" || typeof item.total_sales !== "number") return [];
                return [{ item_name: item.item_name, total_sales: item.total_sales, ...(typeof item.quantity_sold === "number" ? { quantity_sold: item.quantity_sold } : {}) }];
              })
            : undefined;
          const expenseCategories = Array.isArray(chart.expenses_by_category)
            ? chart.expenses_by_category.flatMap((value) => {
                if (!value || typeof value !== "object") return [];
                const item = value as Record<string, unknown>;
                if (typeof item.category_name !== "string" || typeof item.amount !== "number") return [];
                return [{ category_name: item.category_name, amount: item.amount, ...(typeof item.percentage_of_total === "number" ? { percentage_of_total: item.percentage_of_total } : {}) }];
              })
            : undefined;
          const aiReport = await generateAiMonthlyReportAction({
            period: month,
            language: "en",
            currency: "USD",
            status: detail.is_complete ? "COMPLETE" : "INCOMPLETE",
            missing_items: detail.missing_items,
            kpis: {
              monthly_revenue: detail.total_revenue,
              monthly_expenses: detail.total_expenses,
              net_profit: detail.net_profit,
              profit_margin_pct: detail.profit_margin,
            },
            cash_position: {
              opening_cash: detail.opening_cash,
              cash_inflows: detail.cash_inflows,
              cash_outflows: detail.cash_outflows,
              closing_cash: detail.closing_cash,
              net_cash_change: detail.closing_cash - detail.opening_cash,
            },
            receivables_payables: {
              total_receivables: detail.receivables_outstanding,
              overdue_invoices_amount: detail.receivables_overdue,
              total_payables: detail.payables_outstanding,
              overdue_bills_amount: detail.payables_overdue,
            },
            ...(topSellingItems ? { top_selling_items: topSellingItems } : {}),
            ...(expenseCategories ? { expenses_by_category: expenseCategories } : {}),
          });
          if (cancelledRef.current) return;
          if (aiReport) syncLiveAiInsights(scope, month, aiReport);

          const missingOverride = detail.is_complete ? 0 : detail.missing_items.length > 0 ? detail.missing_items.length : undefined;
          const statusOverride = detail.is_complete ? "COMPLETE" : "INCOMPLETE";
          const { rows: next, version } = appendGeneratedVersion(rowsRef.current, {
            month,
            scope,
            generated_by,
            generated_at: detail.generated_at,
            backend_id: detail.monthly_report_id,
            ai_report_id: aiReport?.report_id,
            markdown: aiReport?.full_narrative_markdown,
            statusOverride,
            missingOverride,
            missing_items: detail.missing_items,
          });
          rowsRef.current = next;
          setRows(next);
          notify({
            title: fill(ready.text, { month: monthName(month), year: monthYear(month) }) + (version.status === "INCOMPLETE" ? ready.missing : ""),
            ...(aiReport ? {} : { text: "The financial report was generated, but the AI narrative service did not return a narrative.", tone: "warning" as const }),
          });
          announceReportReady({
            user_id: generated_by,
            branch_id: scope === ALL_SCOPE ? null : scope,
            report_month: month,
            is_complete: version.status === "COMPLETE",
          });
        } catch {
          notify({ title: "Monthly report could not be generated", text: "The report service failed. No report was saved in this view.", tone: "error" });
        } finally {
          setRun(null);
        }
      })();
    },
    [run],
  );
  const resetReports = useCallback(() => {
    cancelledRef.current = true;
    setRun(null);
    const fresh = emptyReportRows();
    rowsRef.current = fresh;
    setRows(fresh);
    void loadReports();
  }, [loadReports]);

  const value = useMemo<ReportRowsValue>(
    () => ({ rows, loadState, run, flipCheck, startRun, cancelRun, resetReports, ensureReportLoaded, reload: () => void loadReports() }),
    [rows, loadState, run, flipCheck, startRun, cancelRun, resetReports, ensureReportLoaded, loadReports],
  );

  return <ReportRowsContext value={value}>{children}</ReportRowsContext>;
}

export function useReportRows(): ReportRowsValue {
  const value = useContext(ReportRowsContext);
  if (!value) throw new Error("useReportRows must be used inside <ReportRowsProvider>");
  return value;
}
