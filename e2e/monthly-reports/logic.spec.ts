import { expect, test } from "@playwright/test";
import type { ReportResponse, ReportRowItem } from "../../src/lib/api/monthly-reports";
import { reportsCsv } from "../../src/features/monthly-reports/csv";
import {
  daysIn,
  isReportMonth,
  margin,
  percentChange,
  previousMonth,
} from "../../src/features/monthly-reports/figures";
import {
  cashPosition,
  dailyFor,
  expenseCategoriesFor,
  figuresForMonth,
  generatedAt,
  normalizeReportMonth,
  openItems,
  syncLiveReportDetail,
  syncLiveReportRow,
  topItemsFor,
} from "../../src/features/monthly-reports/report-data";
import {
  appendGeneratedVersion,
  emptyReportRows,
  reportFor,
} from "../../src/features/monthly-reports/report-rows";
import type { ReportScope } from "../../src/features/monthly-reports/scope";
import { latestPerMonth } from "../../src/features/monthly-reports/queries";
import type { Version } from "../../src/features/monthly-reports/report-rows";
import { tidyMissingItems } from "../../src/features/monthly-reports/missing-items";

test("MRP-L2 missing items are said once and plainly: accounts without a statement in one line; unknown items kept", () => {
  expect(
    tidyMissingItems([
      "Month to date, not final",
      'No bank statement imported for "ABA Business Account" (November 2026)',
      'No bank statement imported for "nitnit" (November 2026)',
      'No bank statement imported for "Sreynit" (November 2026)',
      "1 transactions are uncategorized",
      "AI summary is not available: regenerate the report to try again",
      "Something new from the API",
    ]),
  ).toEqual([
    "Month to date: the month isn't over yet",
    "No bank statement for ABA Business Account, nitnit and Sreynit",
    "1 transaction has no category",
    "No AI summary: regenerate the report to try again",
    "Something new from the API",
  ]);
});

test("MRP-L1 the All reports list keeps one row per month and scope: its latest version", () => {
  const version = (month: string, n: number, scope = "all"): Version =>
    ({ version: n, month, scope, status: "INCOMPLETE", missing: null, generated_at: "2026-11-18T09:43:00Z", checks_passed: null, checks_total: null, included: [], variant: false }) as unknown as Version;
  const reports = [version("2026-11", 2), version("2026-11", 1), version("2026-10", 1), version("2026-11", 1, "branch-a")];
  expect(latestPerMonth(reports).map((v) => `${v.scope}|${v.month}|v${v.version}`)).toEqual(["all|2026-11|v2", "all|2026-10|v1", "branch-a|2026-11|v1"]);
});

const branchId = "branch-fixture-for-report-tests";
const month = "2026-04";

const detailResponse = {
  monthly_report_id: "report-fixture-1",
  report_month: `${month}-01`,
  exchange_rate_to_khr: 4100,
  audience: "BRANCH_MANAGER",
  branch_id: branchId,
  total_revenue: 1200.5,
  total_expenses: 700.25,
  net_profit: 500.25,
  profit_margin: 41.67,
  opening_cash: 300,
  cash_inflows: 1200.5,
  cash_outflows: 700.25,
  closing_cash: 800.25,
  receivables_outstanding: 160,
  receivables_overdue: 40,
  payables_outstanding: 90,
  payables_overdue: 15,
  chart_data: {
    daily_points: [
      { day: 1, revenue: 500, expenses: 200 },
      { day: 2, revenue: 700.5, expenses: 500.25 },
    ],
    expenses_by_category: [{ category_name: "Office supplies", amount: 700.25 }],
    top_selling_items: [{ item_name: "Product A", total_sales: 900 }],
  },
  ai_insights: [],
  summary_what_changed: "Revenue increased in the report period.",
  summary_why: "The value comes from the API response fixture.",
  summary_next_steps: "Review the supporting transactions.",
  is_complete: true,
  missing_items: [],
  generated_at: "2026-05-01T03:00:00Z",
} satisfies ReportResponse;

test("monthly report detail mapping renders only values supplied by the API response", () => {
  syncLiveReportDetail(detailResponse);

  expect(figuresForMonth(branchId, month)).toEqual({ revenue: 1200.5, expenses: 700.25, net_profit: 500.25 });
  expect(cashPosition[branchId][month]).toEqual({ opening: 300, inflows: 1200.5, outflows: 700.25, closing: 800.25 });
  expect(openItems[branchId][month]).toEqual({ receivables: 160, receivables_overdue: 40, payables: 90, payables_overdue: 15 });
  expect(dailyFor(branchId, month)).toEqual([
    { day: 1, revenue: 500, expenses: 200 },
    { day: 2, revenue: 700.5, expenses: 500.25 },
  ]);
  expect(expenseCategoriesFor(branchId, month)).toEqual([{ name: "Office supplies", amount: 700.25 }]);
  expect(topItemsFor(branchId, month)).toEqual([{ rank: 1, item: "Product A", sales: 900, share: 75 }]);
  expect(generatedAt[month]).toBe(detailResponse.generated_at);
});

test("monthly report list rows map backend totals and ignore invalid periods", () => {
  const row = {
    monthly_report_id: "report-row-fixture-1",
    report_month: "2026-06-01",
    audience: "BUSINESS_OWNER",
    branch_id: null,
    total_revenue: 2100,
    total_expenses: 1250,
    net_profit: 850,
    is_complete: true,
    generated_at: "2026-07-01T03:00:00Z",
  } satisfies ReportRowItem;

  syncLiveReportRow(row);
  expect(figuresForMonth("all", "2026-06")).toEqual({ revenue: 2100, expenses: 1250, net_profit: 850 });
  expect(generatedAt["2026-06"]).toBe(row.generated_at);
  expect(normalizeReportMonth("2026-13-01")).toBeNull();
  expect(normalizeReportMonth("not-a-date")).toBeNull();
  expect(isReportMonth("2026-06")).toBe(true);
  expect(isReportMonth("2026-13")).toBe(false);
});

test("monthly report calculations and CSV formatting preserve backend totals and escape CSV fields", () => {
  expect(margin({ revenue: 1200.5, net_profit: 500.25 })).toBe(41.7);
  expect(percentChange(120, 100)).toBe(20);
  expect(percentChange(100, 0)).toBeNull();
  expect(previousMonth("2026-01")).toBe("2025-12");
  expect(daysIn("2026-04")).toBe(30);

  const csv = reportsCsv(
    [{ period: "April 2026", scope: 'Branch, "A"', status: "Complete", revenue: 1200.5, expenses: 700.25, net_profit: 500.25, missing: "—", generated: "1 May 2026" }],
    "USD",
    4100,
    { period: "Period", scope: "Scope", status: "Status", revenue: "Revenue", expenses: "Expenses", net_profit: "Net profit", missing: "Missing", generated: "Generated" },
  );
  expect(csv).toContain('"Branch, ""A"""');
  expect(csv).toContain("1200.50,700.25,500.25");
  expect(csv.endsWith("\r\n")).toBe(true);
});

test("monthly report version state distinguishes a missing report from a backend-linked version", () => {
  const scope: ReportScope = { kind: "branch", branch_id: branchId, locked: true, key: branchId };
  const initial = emptyReportRows();
  expect(reportFor(initial, month, scope)).toEqual({ kind: "missing", month, scope: branchId });

  const result = appendGeneratedVersion(initial, {
    month,
    scope: branchId,
    generated_by: "user-fixture-1",
    generated_at: "2026-05-01T03:00:00Z",
    backend_id: "backend-report-fixture-1",
    missing_items: [],
    statusOverride: "COMPLETE",
  });
  expect(result.version.backend_id).toBe("backend-report-fixture-1");
  expect(reportFor(result.rows, month, scope)).toMatchObject({ kind: "ok", report: { version: 1, status: "COMPLETE" } });
});
