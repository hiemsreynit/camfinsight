import type { MonthlyReportInsights, MonthlyReportResponse, ReportResponse } from "@/lib/api/monthly-reports";
import type { Currency } from "@/lib/types/financial-accounts";
import { wholeAmountText } from "./figures";

import { normalizeReportMonth } from "./report-data";
import { ALL_SCOPE, type ReportMonth, type ScopeKey } from "./types";

export type InsightDirection = "up" | "down" | "alert" | "warning" | "idea";
export type InsightGroup = "key" | "issue" | "action";
export type InsightLink = "stock" | "invoices" | "bills" | "review" | "reviewDisabled" | "report" | "walkin";

export type Insight = {
  id: string;
  group: InsightGroup;
  direction: InsightDirection;
  title: string;
  text: string;
  shortTitle?: string;
  shortText?: string;
  source: string;
  link: InsightLink;
  values: Record<string, number>;
};

export type ReportText = {
  changed: string;
  why: string;
  next: string;
  source: string;
  values: Record<string, number>;
  insights: Insight[];
};

const emptyReportText = (): ReportText => ({
  changed: "",
  why: "",
  next: "",
  source: "Generated from live financial records",
  values: {},
  insights: [],
});

const liveReportTextStore: Record<string, ReportText> = {};

export const drawnSummary: Record<string, Omit<ReportText, "insights">> = {};
export const drawnInsights: Record<string, Record<string, Insight>> = {};

export function renderText(template: string, values: Record<string, number>, currency: Currency, rate: number): string {
  return template.replace(/\{([a-z0-9_]+)\}/gi, (_, key: string) => {
    const usd = values[key];
    return usd === undefined ? `{${key}}` : wholeAmountText(usd, currency, rate);
  });
}

export function textFor(scope: ScopeKey, month: ReportMonth, variant = false): ReportText {
  void variant;
  return liveReportTextStore[`${month}|${scope}`] ?? emptyReportText();
}

export function syncLiveReportText(detail: ReportResponse) {
  const month = normalizeReportMonth(detail.report_month);
  if (!month) return;
  const scope: ScopeKey = detail.branch_id ?? ALL_SCOPE;
  const key = `${month}|${scope}`;

  const rawInsights = Array.isArray(detail.ai_insights) ? detail.ai_insights : [];
  const insights: Insight[] = rawInsights.map((item, idx) => {
    const groupRaw = String(item.group ?? item.category ?? "").toLowerCase();
    const group: InsightGroup = groupRaw.includes("issue") || groupRaw.includes("concern")
      ? "issue"
      : groupRaw.includes("action") || groupRaw.includes("recommend")
        ? "action"
        : "key";
    const dirRaw = String(item.direction ?? "").toLowerCase();
    const direction: InsightDirection =
      dirRaw === "down"
        ? "down"
        : dirRaw === "alert"
          ? "alert"
          : dirRaw === "warning" || group === "issue"
            ? "warning"
            : dirRaw === "idea" || group === "action"
              ? "idea"
              : "up";
    return {
      id: String(item.id ?? `${key}-${idx}`),
      group,
      direction,
      title: String(item.title ?? item.heading ?? `Insight ${idx + 1}`),
      text: String(item.text ?? item.description ?? item.summary ?? ""),
      source: String(item.source ?? "Generated from live financial records"),
      link: "report",
      values: {},
    };
  });

  liveReportTextStore[key] = {
    changed: detail.summary_what_changed ?? "",
    why: detail.summary_why ?? "",
    next: detail.summary_next_steps ?? "",
    source: "Generated from live financial records",
    values: {},
    insights,
  };
}

export function syncLiveAiInsights(
  scope: ScopeKey,
  month: ReportMonth,
  aiData: MonthlyReportResponse | MonthlyReportInsights,
) {
  const key = `${month}|${scope}`;
  const current = liveReportTextStore[key] ?? emptyReportText();
  const insights: Insight[] = [
    ...(aiData.key_highlights ?? []).map((line, idx): Insight => ({
      id: `${key}-highlight-${idx}`,
      group: "key",
      direction: "up",
      title: line.slice(0, 80),
      text: line,
      source: "AI Financial Report",
      link: "report",
      values: {},
    })),
    ...(aiData.concerns_and_anomalies ?? []).map((line, idx): Insight => ({
      id: `${key}-concern-${idx}`,
      group: "issue",
      direction: "warning",
      title: line.slice(0, 80),
      text: line,
      source: "AI Financial Report",
      link: "report",
      values: {},
    })),
    ...(aiData.actionable_recommendations ?? []).map((line, idx): Insight => ({
      id: `${key}-action-${idx}`,
      group: "action",
      direction: "idea",
      title: line.slice(0, 80),
      text: line,
      source: "AI Financial Report",
      link: "report",
      values: {},
    })),
  ];

  liveReportTextStore[key] = {
    changed: aiData.key_highlights?.[0] || current.changed || aiData.executive_summary || "",
    why: aiData.executive_summary || current.why || "",
    next: aiData.actionable_recommendations?.[0] || current.next || "",
    source: "AI Financial Report",
    values: {},
    insights: insights.length > 0 ? insights : current.insights,
  };
}
