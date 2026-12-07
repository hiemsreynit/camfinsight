import "server-only";

import { api, apiBinary } from "./client";

export type ReportAudience = "BUSINESS_OWNER" | "BRANCH_MANAGER";

export type ReportRowItem = {
  monthly_report_id: string;
  report_month: string;
  audience: ReportAudience;
  branch_id: string | null;
  total_revenue: number;
  total_expenses: number;
  net_profit: number;
  is_complete: boolean;
  generated_at: string;
};

export type PageResponseReportRow = {
  items: ReportRowItem[];
  page: number;
  size: number;
  total_elements: number;
  total_pages: number;
};

export type ListMonthlyReportsParams = {
  month?: string;
  branchId?: string | null;
  page?: number;
  size?: number;
  sort?: string[];
};

export type GenerateMonthlyReportPayload = {
  report_month?: string;
  branch_id?: string | null;
};

export type ReportResponse = {
  monthly_report_id: string;
  report_month: string;
  exchange_rate_to_khr: number;
  audience: ReportAudience;
  branch_id: string | null;
  total_revenue: number;
  total_expenses: number;
  net_profit: number;
  profit_margin: number;
  opening_cash: number;
  cash_inflows: number;
  cash_outflows: number;
  closing_cash: number;
  receivables_outstanding: number;
  receivables_overdue: number;
  payables_outstanding: number;
  payables_overdue: number;
  chart_data: Record<string, unknown>;
  ai_insights: Record<string, unknown>[];
  summary_what_changed: string;
  summary_why: string;
  summary_next_steps: string;
  is_complete: boolean;
  missing_items: string[];
  generated_at: string;
};

export type ReportKpis = {
  monthly_revenue: number;
  monthly_expenses: number;
  net_profit: number;
  profit_margin_pct: number;
  revenue_growth_pct?: number | null;
  expenses_growth_pct?: number | null;
  net_profit_growth_pct?: number | null;
};

export type AiCashPosition = {
  opening_cash: number;
  cash_inflows: number;
  cash_outflows: number;
  closing_cash: number;
  net_cash_change?: number | null;
};

export type ReceivablesPayables = {
  total_receivables: number;
  overdue_invoices_count?: number;
  overdue_invoices_amount?: number;
  total_payables: number;
  overdue_bills_count?: number;
  overdue_bills_amount?: number;
};

export type TopSellingItem = {
  item_name: string;
  quantity_sold?: number;
  total_sales: number;
};

export type TopBranch = {
  branch_id?: string | null;
  branch_name: string;
  total_sales: number;
};

export type ExpenseCategory = {
  category_name: string;
  amount: number;
  percentage_of_total?: number | null;
};

export type ForecastReference = {
  expected_next_month_revenue: number;
  trend_direction?: "up" | "down" | "flat" | string;
};

export type MonthlyReportRequest = {
  period: string;
  language?: "en" | "km";
  currency?: "USD" | "KHR";
  status?: "COMPLETE" | "INCOMPLETE";
  missing_items?: string[] | null;
  kpis: ReportKpis;
  cash_position: AiCashPosition;
  receivables_payables: ReceivablesPayables;
  top_selling_items?: TopSellingItem[];
  top_branches?: TopBranch[] | null;
  expenses_by_category?: ExpenseCategory[];
  forecast_reference?: ForecastReference | null;
};

export type MonthlyReportResponse = {
  report_id: string;
  period: string;
  generated_at: string;
  language: "en" | "km";
  currency: "USD" | "KHR";
  executive_summary: string;
  key_highlights: string[];
  concerns_and_anomalies: string[];
  actionable_recommendations: string[];
  full_narrative_markdown: string;
};

export type MonthlyReportInsights = {
  report_id: string | null;
  period: string;
  generated_at: string;
  language: "en" | "km";
  executive_summary: string;
  key_highlights: string[];
  concerns_and_anomalies: string[];
  actionable_recommendations: string[];
};

export type ComponentStatus = {
  name: string;
  status: string;
  detail?: string | null;
};

export type ReportStatusResponse = {
  report_id: string;
  report_available: boolean;
  report_expires_in_seconds?: number | null;
  pipeline_ready: boolean;
  components: ComponentStatus[];
};

export type ReportPdfRequest = {
  full_narrative_markdown: string;
  report_id?: string | null;
  period?: string | null;
};

function buildReportQuery(params: ListMonthlyReportsParams = {}): string {
  const search = new URLSearchParams();
  if (params.month) search.set("month", params.month);
  if (params.branchId) search.set("branchId", params.branchId);
  if (params.page !== undefined) search.set("page", String(params.page));
  if (params.size !== undefined) search.set("size", String(params.size));
  if (params.sort) {
    for (const item of params.sort) {
      search.append("sort", item);
    }
  }
  const qs = search.toString();
  return qs ? `?${qs}` : "";
}

export async function listMonthlyReports(
  params: ListMonthlyReportsParams = {},
): Promise<PageResponseReportRow> {
  return api<PageResponseReportRow>(`/reports/monthly${buildReportQuery(params)}`);
}

export async function generateMonthlyReport(
  payload: GenerateMonthlyReportPayload,
): Promise<ReportResponse> {
  return api<ReportResponse>("/reports/monthly", {
    method: "POST",
    body: payload,
  });
}

export async function getMonthlyReport(reportId: string): Promise<ReportResponse> {
  return api<ReportResponse>(`/reports/monthly/${encodeURIComponent(reportId)}`);
}

export async function regenerateMonthlyReport(reportId: string): Promise<ReportResponse> {
  return api<ReportResponse>(`/reports/monthly/${encodeURIComponent(reportId)}/regenerate`, {
    method: "POST",
  });
}

export async function generateAiMonthlyReport(
  payload: MonthlyReportRequest,
): Promise<MonthlyReportResponse> {
  return api<MonthlyReportResponse>("/ai/reports/monthly", {
    method: "POST",
    body: payload,
  });
}

export async function generateAiMonthlyReportAlias(
  payload: MonthlyReportRequest,
): Promise<MonthlyReportResponse> {
  return api<MonthlyReportResponse>("/ai/reports/monthly/generate", {
    method: "POST",
    body: payload,
  });
}

export async function generateAiMonthlyReportInsights(
  payload: MonthlyReportRequest,
): Promise<MonthlyReportInsights> {
  return api<MonthlyReportInsights>("/ai/reports/monthly/insights", {
    method: "POST",
    body: payload,
  });
}

export async function refreshAiMonthlyReportInsights(
  reportId: string,
  payload?: MonthlyReportRequest | null,
): Promise<MonthlyReportInsights> {
  return api<MonthlyReportInsights>(`/ai/reports/monthly/${encodeURIComponent(reportId)}/insights`, {
    method: "POST",
    body: payload ?? undefined,
  });
}

export async function getAiMonthlyReportStatus(reportId: string): Promise<ReportStatusResponse> {
  return api<ReportStatusResponse>(`/ai/reports/monthly/${encodeURIComponent(reportId)}/status`);
}

export async function renderAiMonthlyReportPdf(payload: ReportPdfRequest): Promise<Uint8Array> {
  return apiBinary("/ai/reports/monthly/pdf", {
    method: "POST",
    body: payload,
  });
}

export async function downloadAiMonthlyReportPdf(reportId: string): Promise<Uint8Array> {
  return apiBinary(`/ai/reports/monthly/${encodeURIComponent(reportId)}/pdf`);
}
