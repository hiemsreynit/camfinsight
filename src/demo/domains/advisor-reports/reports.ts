import "server-only";

import type {
  MonthlyReportInsights,
  MonthlyReportRequest,
  MonthlyReportResponse,
  ReportAudience,
  ReportResponse,
  ReportRowItem,
} from "@/lib/api/monthly-reports";
import { samplePdf } from "../../core/files";
import { invalid, notFound, paginate, sortRows } from "../../core/http";
import type { Ctx, Router } from "../../core/router";
import { type DemoDb, domainState } from "../../core/store";
import { isoNow, monthKey, newId, round2, stableId } from "../../core/util";
import { BRANCH } from "../../seed/core";
import {
  branchName,
  cashFlow,
  dailyPoints,
  expensesByCategory,
  knownMonths,
  marginOf,
  monthLong,
  openAmounts,
  pct,
  percentChange,
  scopeBranches,
  shiftMonth,
  topItems,
  totals,
  usd,
} from "./figures";

/** Monthly reports (finance-service `/reports/monthly*`) and their AI narrative (ai-service `/ai/reports/monthly*`). */

export type ReportsState = {
  reports: ReportResponse[];
  /** AI narratives by report id, for the status, insights and PDF endpoints */
  ai: Map<string, MonthlyReportResponse>;
};

const NOT_FINAL = "Month to date, not final.";
const NO_AI = "AI summary is not available for this report yet.";

const statementMissing = (account: string, month: string) => `No bank statement imported for "${account}" (${monthLong(month)}).`;

/** Generated just after the month closed (08:30 Phnom Penh on the 1st), never in the future */
function closedAt(month: string): string {
  const at = Date.parse(`${shiftMonth(month, 1)}-01T01:30:00.000Z`);
  return new Date(Math.min(at, Date.now() - 3_600_000)).toISOString();
}

type Insight = { id: string; group: "key" | "issue" | "action"; direction: string; title: string; text: string; source: string };

function narrative(db: DemoDb, month: string, branchId: string | null) {
  const t = totals(db, month, branchId)!;
  const prev = totals(db, shiftMonth(month, -1), branchId);
  const categories = expensesByCategory(db, month, branchId);
  const prevCategories = new Map(expensesByCategory(db, shiftMonth(month, -1), branchId).map((c) => [c.category_name, c.amount]));
  const best = topItems(db, month, branchId, 3);
  const open = openAmounts(db, month, branchId);
  const cash = cashFlow(db, month, branchId)!;
  const revChange = prev ? percentChange(t.income, prev.income) : null;
  const expChange = prev ? percentChange(t.expense, prev.expense) : null;
  const riser = [...categories]
    .map((c) => ({ ...c, diff: round2(c.amount - (prevCategories.get(c.category_name) ?? 0)) }))
    .sort((a, b) => b.diff - a.diff)[0];
  const scope = branchId ? branchName(db, branchId) : "the business";
  const margin = marginOf(t);

  const changed = prev
    ? `Revenue was ${usd(t.income)} (${pct(revChange ?? 0)} on ${monthLong(prev.month)}) and expenses ${usd(t.expense)} (${pct(expChange ?? 0)}), leaving a net profit of ${usd(t.profit)} at a ${margin.toFixed(1)}% margin.`
    : `Revenue was ${usd(t.income)} and expenses ${usd(t.expense)}, leaving a net profit of ${usd(t.profit)} at a ${margin.toFixed(1)}% margin.`;
  const why = `${best[0] ? `${best[0].item_name} and ${best[1]?.item_name ?? "other best sellers"} led sales. ` : ""}${riser && riser.diff > 0 ? `${riser.category_name} rose ${usd(riser.diff)} on last month, the biggest change in spending.` : `Spending held steady; ${categories[0]?.category_name ?? "inventory purchases"} remained the largest cost.`}`;
  const next = open.receivables_overdue > 0
    ? `Collect the ${usd(open.receivables_overdue)} of overdue invoices and keep ${best[0]?.item_name ?? "your best sellers"} in stock for next month.`
    : `Keep ${best[0]?.item_name ?? "your best sellers"} in stock and review ${categories[0]?.category_name ?? "your largest cost"} before the next order.`;

  const id = (n: string) => stableId(`report-insight:${month}:${branchId ?? "all"}:${n}`);
  const insights: Insight[] = [
    {
      id: id("revenue"),
      group: "key",
      direction: (revChange ?? 0) >= 0 ? "up" : "down",
      title: (revChange ?? 0) >= 0 ? "Revenue grew" : "Revenue dipped",
      text: `${scope === "the business" ? "Revenue" : `${scope} revenue`} was ${usd(t.income)}${revChange === null ? "" : `, ${pct(revChange)} on last month`}.`,
      source: "Sales records",
    },
    {
      id: id("cash"),
      group: "key",
      direction: cash.closing >= cash.opening ? "up" : "down",
      title: "Cash position",
      text: `Cash went from ${usd(cash.opening)} to ${usd(cash.closing)}: ${usd(cash.inflows)} in, ${usd(cash.outflows)} out.`,
      source: "Financial accounts",
    },
    {
      id: id("cost"),
      group: "issue",
      direction: "warning",
      title: riser && riser.diff > 0 ? `${riser.category_name} went up` : "Largest cost",
      text: riser && riser.diff > 0 ? `${riser.category_name} cost ${usd(riser.amount)}, up ${usd(riser.diff)} on last month.` : `${categories[0]?.category_name} was ${categories[0]?.percentage_of_total}% of spending.`,
      source: "Transactions",
    },
    {
      id: id("collect"),
      group: "action",
      direction: "idea",
      title: "Chase overdue invoices",
      text: `${usd(open.receivables_overdue)} of ${usd(open.receivables)} owed by customers is overdue. Send reminders this week.`,
      source: "Invoices",
    },
    {
      id: id("stock"),
      group: "action",
      direction: "idea",
      title: `Keep ${best[0]?.item_name ?? "best sellers"} in stock`,
      text: `${best[0]?.item_name ?? "Your best seller"} brought in ${usd(best[0]?.total_sales ?? 0)} this month. Running out costs more than holding a few extra cases.`,
      source: "Sale items",
    },
  ];
  return { changed, why, next, insights };
}

function buildReport(db: DemoDb, id: string, month: string, branchId: string | null, missing: string[], audience: ReportAudience, generatedAt: string): ReportResponse {
  const t = totals(db, month, branchId);
  if (!t) throw invalid(`There are no records for ${monthLong(month)}.`, { report_month: "Choose a month with records." });
  const cash = cashFlow(db, month, branchId)!;
  const open = openAmounts(db, month, branchId);
  const noAi = missing.includes(NO_AI);
  const text = narrative(db, month, branchId);
  const chart: Record<string, unknown> = {
    daily_points: dailyPoints(db, month, branchId),
    expenses_by_category: expensesByCategory(db, month, branchId),
    top_selling_items: topItems(db, month, branchId, 5).map(({ item_name, quantity_sold, total_sales }) => ({ item_name, quantity_sold, total_sales })),
  };
  if (!branchId) {
    chart.revenue_by_branch = scopeBranches(db, null).map((id) => ({ branch_id: id, branch_name: branchName(db, id), revenue: totals(db, month, id)?.income ?? 0 }));
  }
  return {
    monthly_report_id: id,
    report_month: month,
    exchange_rate_to_khr: db.core.business.exchange_rate,
    audience,
    branch_id: branchId,
    total_revenue: t.income,
    total_expenses: t.expense,
    net_profit: t.profit,
    profit_margin: marginOf(t),
    opening_cash: cash.opening,
    cash_inflows: cash.inflows,
    cash_outflows: cash.outflows,
    closing_cash: cash.closing,
    receivables_outstanding: open.receivables,
    receivables_overdue: open.receivables_overdue,
    payables_outstanding: open.payables,
    payables_overdue: open.payables_overdue,
    chart_data: chart,
    ai_insights: noAi ? [] : text.insights,
    summary_what_changed: noAi ? "" : text.changed,
    summary_why: noAi ? "" : text.why,
    summary_next_steps: noAi ? "" : text.next,
    is_complete: missing.length === 0,
    missing_items: missing,
    generated_at: generatedAt,
  };
}

function seed(db: DemoDb): ReportsState {
  const reports: ReportResponse[] = [];
  const missingFor = (offset: number, branchId: string | null): string[] => {
    const month = monthKey(offset);
    if (offset === 1 && branchId === null) return [statementMissing("Mekong Trade Bank · Riel", month), statementMissing("KHQR Wallet · Siem Reap", month), "3 transactions are uncategorised."];
    if (offset === 1 && branchId === BRANCH.kampot) return [statementMissing("Kampot Cash Drawer", month), "1 transaction is uncategorised."];
    if (offset === 4 && branchId === BRANCH.siemReap) return ["2 transactions are uncategorised."];
    if (offset === 5 && branchId === BRANCH.siemReap) return [NO_AI];
    return [];
  };
  for (let offset = 1; offset <= 6; offset++) {
    const month = monthKey(offset);
    if (!knownMonths(db).includes(month)) continue;
    for (const branchId of [null, ...scopeBranches(db, null)]) {
      const id = stableId(`monthly-report:${month}:${branchId ?? "all"}`);
      reports.push(buildReport(db, id, month, branchId, missingFor(offset, branchId), branchId ? "BRANCH_MANAGER" : "BUSINESS_OWNER", closedAt(month)));
    }
  }
  return { reports, ai: new Map() };
}

export const reportsState = (db: DemoDb) => domainState<ReportsState>(db, "monthly-reports", seed);

const row = (r: ReportResponse): ReportRowItem => ({
  monthly_report_id: r.monthly_report_id,
  report_month: r.report_month,
  audience: r.audience,
  branch_id: r.branch_id,
  total_revenue: r.total_revenue,
  total_expenses: r.total_expenses,
  net_profit: r.net_profit,
  is_complete: r.is_complete,
  generated_at: r.generated_at,
});

const visible = (ctx: Ctx, r: ReportResponse) => ctx.user.role_name !== "BRANCH_MANAGER" || r.branch_id === ctx.user.branch_id;

function findReport(ctx: Ctx, id: string): ReportResponse {
  const found = reportsState(ctx.db).reports.find((r) => r.monthly_report_id === id);
  if (!found || !visible(ctx, found)) throw notFound("Monthly report");
  return found;
}

// ---- AI narrative ------------------------------------------------------------------------------------------

function aiNarrative(payload: MonthlyReportRequest, reportId: string): MonthlyReportResponse {
  const k = payload.kpis ?? { monthly_revenue: 0, monthly_expenses: 0, net_profit: 0, profit_margin_pct: 0 };
  const cash = payload.cash_position ?? { opening_cash: 0, cash_inflows: 0, cash_outflows: 0, closing_cash: 0 };
  const rp = payload.receivables_payables ?? { total_receivables: 0, total_payables: 0 };
  const period = /^\d{4}-\d{2}/.test(payload.period ?? "") ? payload.period.slice(0, 7) : monthKey(1);
  const label = monthLong(period);
  const items = payload.top_selling_items ?? [];
  const categories = [...(payload.expenses_by_category ?? [])].sort((a, b) => b.amount - a.amount);
  const incomplete = payload.status === "INCOMPLETE" && (payload.missing_items?.length ?? 0) > 0;

  const executive_summary = `In ${label} the business earned ${usd(k.monthly_revenue)} and spent ${usd(k.monthly_expenses)}, for a net profit of ${usd(k.net_profit)} (${Number(k.profit_margin_pct ?? 0).toFixed(1)}% margin). Cash closed at ${usd(cash.closing_cash)}.${incomplete ? " Some records are still missing, so figures may change once they are added." : ""}`;
  const key_highlights = [
    `Net profit of ${usd(k.net_profit)} at a ${Number(k.profit_margin_pct ?? 0).toFixed(1)}% margin.`,
    ...(items[0] ? [`${items[0].item_name} was the best seller with ${usd(items[0].total_sales)} in sales.`] : []),
    `Cash moved from ${usd(cash.opening_cash)} to ${usd(cash.closing_cash)}.`,
  ];
  const concerns_and_anomalies = [
    ...(categories[0] ? [`${categories[0].category_name} is the largest cost at ${usd(categories[0].amount)}${categories[0].percentage_of_total ? ` (${categories[0].percentage_of_total}% of spending)` : ""}.`] : []),
    ...((rp.overdue_invoices_amount ?? 0) > 0 ? [`${usd(rp.overdue_invoices_amount ?? 0)} of customer invoices are overdue.`] : []),
    ...(incomplete ? [`The report is incomplete: ${payload.missing_items!.length} item(s) still need attention.`] : []),
  ];
  const actionable_recommendations = [
    ...((rp.overdue_invoices_amount ?? 0) > 0 ? ["Send payment reminders for overdue invoices this week."] : []),
    ...(items[0] ? [`Keep ${items[0].item_name} and the other top sellers well stocked for next month.`] : []),
    ...(categories[0] ? [`Review ${categories[0].category_name.toLowerCase()} before the next order to protect your margin.`] : []),
    ...(incomplete ? ["Import the missing bank statements and categorise the open transactions, then regenerate the report."] : []),
  ];
  const md = [
    `# Monthly financial report: ${label}`,
    "",
    "## Executive summary",
    executive_summary,
    "",
    "## Key highlights",
    ...key_highlights.map((l) => `- ${l}`),
    "",
    "## Concerns and anomalies",
    ...(concerns_and_anomalies.length ? concerns_and_anomalies.map((l) => `- ${l}`) : ["- None this month."]),
    "",
    "## Recommendations",
    ...actionable_recommendations.map((l) => `- ${l}`),
    "",
    "## Figures",
    `- Revenue: ${usd(k.monthly_revenue)}`,
    `- Expenses: ${usd(k.monthly_expenses)}`,
    `- Net profit: ${usd(k.net_profit)}`,
    `- Receivables: ${usd(rp.total_receivables)} · Payables: ${usd(rp.total_payables)}`,
  ].join("\n");
  return {
    report_id: reportId,
    period,
    generated_at: isoNow(),
    language: payload.language ?? "en",
    currency: payload.currency ?? "USD",
    executive_summary,
    key_highlights,
    concerns_and_anomalies,
    actionable_recommendations,
    full_narrative_markdown: md,
  };
}

const insightsOf = (ai: MonthlyReportResponse): MonthlyReportInsights => ({
  report_id: ai.report_id,
  period: ai.period,
  generated_at: ai.generated_at,
  language: ai.language,
  executive_summary: ai.executive_summary,
  key_highlights: ai.key_highlights,
  concerns_and_anomalies: ai.concerns_and_anomalies,
  actionable_recommendations: ai.actionable_recommendations,
});

function requirePayload(body: unknown): MonthlyReportRequest {
  const payload = body as MonthlyReportRequest | undefined;
  if (!payload || typeof payload !== "object" || !payload.kpis || !payload.period) throw invalid("The report figures are missing.", { kpis: "Required." });
  return payload;
}

const pdfLines = (markdown: string) =>
  markdown
    .split("\n")
    .filter((l) => !l.startsWith("# "))
    .flatMap((l) => {
      const text = l.replace(/^#+\s*/, "").replace(/·/g, "|");
      const out: string[] = [];
      for (let rest = text; rest.length > 0; ) {
        const cut = rest.length <= 90 ? rest.length : rest.lastIndexOf(" ", 90) > 0 ? rest.lastIndexOf(" ", 90) : 90;
        out.push(rest.slice(0, cut));
        rest = rest.slice(cut).trimStart();
      }
      return out.length ? out : [""];
    });

const pdfResponse = (title: string, markdown: string) =>
  new Response(samplePdf(title, pdfLines(markdown)) as BodyInit, {
    headers: { "content-type": "application/pdf", "content-disposition": `attachment; filename="${title.replace(/[^\w -]/g, "")}.pdf"` },
  });

export function registerReports(r: Router) {
  r.get("/reports/monthly", (ctx) => {
    const month = ctx.query.get("month");
    const scope = ctx.branchScope(ctx.query.get("branchId"));
    let rows = reportsState(ctx.db).reports.filter((x) => visible(ctx, x));
    if (month) rows = rows.filter((x) => x.report_month.startsWith(month.slice(0, 7)));
    if (scope) rows = rows.filter((x) => x.branch_id === scope);
    return paginate(sortRows(rows.map(row), ctx.query, "report_month,desc"), ctx.query);
  });

  r.post("/reports/monthly", (ctx) => {
    const body = (ctx.body ?? {}) as { report_month?: string; branch_id?: string | null };
    const month = (body.report_month ?? monthKey(1)).slice(0, 7);
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw invalid("Choose a valid month.", { report_month: "Use YYYY-MM." });
    if (month > monthKey(0)) throw invalid("You can't generate a report for a future month.", { report_month: "Choose this month or an earlier one." });
    const branchId = ctx.branchScope(body.branch_id ?? null);
    if (branchId && !ctx.db.core.branches.some((b) => b.branch_id === branchId && b.is_active)) throw invalid("Choose an active branch.", { branch_id: "Unknown branch." });
    const missing = month === monthKey(0) ? [NOT_FINAL] : [];
    const audience: ReportAudience = ctx.user.role_name === "BRANCH_MANAGER" ? "BRANCH_MANAGER" : "BUSINESS_OWNER";
    const report = buildReport(ctx.db, newId(), month, branchId, missing, audience, isoNow());
    reportsState(ctx.db).reports.unshift(report);
    return report;
  });

  r.get("/reports/monthly/:id", (ctx) => findReport(ctx, ctx.params.id));

  // Regenerating recomputes the figures in place; a missing AI summary is filled in, other gaps stay until fixed
  r.post("/reports/monthly/:id/regenerate", (ctx) => {
    const current = findReport(ctx, ctx.params.id);
    const state = reportsState(ctx.db);
    const missing = current.report_month === monthKey(0) ? [NOT_FINAL] : current.missing_items.filter((m) => m !== NO_AI && m !== NOT_FINAL);
    const next = buildReport(ctx.db, current.monthly_report_id, current.report_month, current.branch_id, missing, current.audience, isoNow());
    state.reports = state.reports.map((x) => (x === current ? next : x));
    return next;
  });

  const generate = (ctx: Ctx) => {
    const ai = aiNarrative(requirePayload(ctx.body), newId());
    reportsState(ctx.db).ai.set(ai.report_id, ai);
    return ai;
  };
  r.post("/ai/reports/monthly", generate);
  r.post("/ai/reports/monthly/generate", generate);

  r.post("/ai/reports/monthly/insights", (ctx) => {
    const ai = aiNarrative(requirePayload(ctx.body), newId());
    reportsState(ctx.db).ai.set(ai.report_id, ai);
    return insightsOf(ai);
  });

  r.post("/ai/reports/monthly/pdf", (ctx) => {
    const body = (ctx.body ?? {}) as { full_narrative_markdown?: string; period?: string | null };
    const markdown = String(body.full_narrative_markdown ?? "").trim();
    if (!markdown) throw invalid("The report text is missing.", { full_narrative_markdown: "Required." });
    const title = /^# (.+)$/m.exec(markdown)?.[1] ?? `Monthly financial report${body.period ? `: ${monthLong(body.period.slice(0, 7))}` : ""}`;
    return pdfResponse(title, markdown);
  });

  r.post("/ai/reports/monthly/:reportId/insights", (ctx) => {
    const state = reportsState(ctx.db);
    const existing = state.ai.get(ctx.params.reportId);
    const payload = ctx.body as MonthlyReportRequest | undefined;
    if (payload && payload.kpis && payload.period) {
      const ai = aiNarrative(payload, ctx.params.reportId);
      state.ai.set(ai.report_id, ai);
      return insightsOf(ai);
    }
    if (!existing) throw notFound("AI report");
    return insightsOf({ ...existing, generated_at: isoNow() });
  });

  r.get("/ai/reports/monthly/:reportId/status", (ctx) => {
    const found = reportsState(ctx.db).ai.has(ctx.params.reportId);
    return {
      report_id: ctx.params.reportId,
      report_available: found,
      report_expires_in_seconds: found ? 86_400 : null,
      pipeline_ready: true,
      components: [
        { name: "narrative", status: "ok", detail: null },
        { name: "pdf_renderer", status: "ok", detail: null },
        { name: "llm", status: "ok", detail: "Demo mode: sample narrative" },
      ],
    };
  });

  r.get("/ai/reports/monthly/:reportId/pdf", (ctx) => {
    const ai = reportsState(ctx.db).ai.get(ctx.params.reportId);
    if (!ai) throw notFound("AI report");
    return pdfResponse(`Monthly financial report: ${monthLong(ai.period)}`, ai.full_narrative_markdown);
  });
}
