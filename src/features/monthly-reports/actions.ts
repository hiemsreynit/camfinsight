"use server";

import {
  downloadAiMonthlyReportPdf,
  generateAiMonthlyReport,
  generateAiMonthlyReportAlias,
  generateAiMonthlyReportInsights,
  generateMonthlyReport,
  getAiMonthlyReportStatus,
  getMonthlyReport,
  listMonthlyReports,
  refreshAiMonthlyReportInsights,
  regenerateMonthlyReport,
  renderAiMonthlyReportPdf,
  type GenerateMonthlyReportPayload,
  type ListMonthlyReportsParams,
  type MonthlyReportInsights,
  type MonthlyReportRequest,
  type MonthlyReportResponse,
  type PageResponseReportRow,
  type ReportPdfRequest,
  type ReportResponse,
  type ReportStatusResponse,
} from "@/lib/api/monthly-reports";

export async function listMonthlyReportsAction(
  params: ListMonthlyReportsParams = {},
): Promise<PageResponseReportRow | null> {
  try {
    return await listMonthlyReports(params);
  } catch {
    return null;
  }
}

export async function getMonthlyReportAction(
  reportId: string,
): Promise<ReportResponse | null> {
  if (!reportId) return null;
  try {
    return await getMonthlyReport(reportId);
  } catch {
    return null;
  }
}

export async function generateMonthlyReportAction(
  payload: GenerateMonthlyReportPayload,
): Promise<ReportResponse | null> {
  try {
    return await generateMonthlyReport(payload);
  } catch {
    return null;
  }
}

export async function regenerateMonthlyReportAction(
  reportId: string,
): Promise<ReportResponse | null> {
  if (!reportId) return null;
  try {
    return await regenerateMonthlyReport(reportId);
  } catch {
    return null;
  }
}

export async function generateAiMonthlyReportAction(
  payload: MonthlyReportRequest,
): Promise<MonthlyReportResponse | null> {
  try {
    return await generateAiMonthlyReport(payload);
  } catch {
    try {
      return await generateAiMonthlyReportAlias(payload);
    } catch {
      return null;
    }
  }
}

export async function generateAiMonthlyReportInsightsAction(
  payload: MonthlyReportRequest,
): Promise<MonthlyReportInsights | null> {
  try {
    return await generateAiMonthlyReportInsights(payload);
  } catch {
    return null;
  }
}

export async function refreshAiMonthlyReportInsightsAction(
  reportId: string,
  payload?: MonthlyReportRequest | null,
): Promise<MonthlyReportInsights | null> {
  if (!reportId) return null;
  try {
    return await refreshAiMonthlyReportInsights(reportId, payload);
  } catch {
    return null;
  }
}

export async function getAiMonthlyReportStatusAction(
  reportId: string,
): Promise<ReportStatusResponse | null> {
  if (!reportId) return null;
  try {
    return await getAiMonthlyReportStatus(reportId);
  } catch {
    return null;
  }
}

export async function renderAiMonthlyReportPdfAction(
  payload: ReportPdfRequest,
): Promise<string | null> {
  try {
    const bytes = await renderAiMonthlyReportPdf(payload);
    return Buffer.from(bytes).toString("base64");
  } catch {
    return null;
  }
}

export async function downloadAiMonthlyReportPdfAction(
  reportId: string,
): Promise<string | null> {
  if (!reportId) return null;
  try {
    const bytes = await downloadAiMonthlyReportPdf(reportId);
    return Buffer.from(bytes).toString("base64");
  } catch {
    return null;
  }
}
