import { expect, test } from "@playwright/test";
import type {
  DashboardAlertsData,
  DashboardExpensesByCategoryData,
  DashboardHealthScoreData,
  DashboardIncomeSpendingData,
  DashboardKpisData,
  DashboardPayablesReceivablesData,
  DashboardRecentTransaction,
} from "../../src/lib/api/dashboard";
import {
  ALL_BRANCHES,
  bucketOf,
  changeView,
  healthBand,
  liveDashboardFigures,
} from "../../src/features/dashboard/figures";
import {
  CARD_IDS,
  DEFAULT_LAYOUT,
  CARD_SPAN,
  boardRowStarts,
  boardRows,
  type CardId,
  hideCard,
  initialLayout,
  isDefaultLayout,
  moveCard,
  moveVisibleCard,
  parseLayout,
  showAllCards,
  showCard,
  visibleCards,
} from "../../src/features/dashboard/layout-store";

const responseFixture = {
  kpis: {
    month: "2026-10",
    revenue: 12000,
    revenue_change_percent: 5,
    expenses: 7000,
    expenses_change_percent: -2,
    net_profit: 5000,
    net_profit_change_percent: 18,
    margin_percent: 41.7,
  } satisfies DashboardKpisData,
  incomeSpending: {
    range: "LAST_30_DAYS",
    points: [
      { period: "2026-10-01", income: 400, spending: 250, net: 150 },
      { period: "2026-10-02", income: 600, spending: 300, net: 300 },
    ],
  } satisfies DashboardIncomeSpendingData,
  healthScore: {
    score: 82,
    band: "good",
    components: [{ name: "Cash flow", weight: 1, points: 82, metric: 0.82 }],
  } satisfies DashboardHealthScoreData,
  expensesByCategory: {
    month: "2026-10",
    total: 7000,
    categories: [{ business_category_id: "category-fixture-1", category_name: "Operating costs", amount: 7000, percentage: 100 }],
  } satisfies DashboardExpensesByCategoryData,
  alerts: {
    overdue_invoices: {
      count: 2,
      rows: [
        { record_id: "invoice-fixture-1", record_type: "INVOICE", counterparty: "Customer A", number: "INV-TEST-1", balance_due: 200, days: 12 },
        { record_id: "invoice-fixture-2", record_type: "INVOICE", counterparty: "Customer B", number: "INV-TEST-2", balance_due: 300, days: 20 },
      ],
    },
    overdue_bills: {
      count: 1,
      rows: [{ record_id: "bill-fixture-1", record_type: "BILL", counterparty: "Supplier A", number: "BILL-TEST-1", balance_due: 80, days: 4 }],
    },
    upcoming_invoices: {
      count: 1,
      rows: [{ record_id: "invoice-fixture-3", record_type: "INVOICE", counterparty: "Customer C", number: "INV-TEST-3", balance_due: 90, days: 3 }],
    },
  } satisfies DashboardAlertsData,
  payablesReceivables: {
    payables: { outstanding: 800, open_count: 3, overdue: 100, overdue_count: 1, due_next7_days: 200 },
    receivables: { outstanding: 1200, open_count: 4, overdue: 250, overdue_count: 1, due_next7_days: 300 },
  } satisfies DashboardPayablesReceivablesData,
  recentTransactions: [
    {
      transaction_id: "transaction-fixture-1",
      transaction_date: "2026-10-02",
      description: null,
      counterparty_name: "Office Supplier",
      transaction_type: "EXPENSE",
      original_amount: 35,
      original_currency: "USD",
      usd_equivalent: 35,
      business_category_id: null,
      category_name: null,
      is_uncategorized: true,
      financial_account_id: "account-fixture-1",
      account_name: "Operating account",
    },
  ] satisfies DashboardRecentTransaction[],
};

test("dashboard figures map KPI, chart, health, receivable, category, alert, and transaction API responses", () => {
  const figures = liveDashboardFigures({
    scope: ALL_BRANCHES,
    currency: "USD",
    rate: 4100,
    ...responseFixture,
    previousKpis: null,
  });

  expect(figures.kpi.revenue).toEqual({ amount: { usd: 12000, shown: 12000 }, change: 5 });
  expect(figures.kpi.net_profit).toEqual({ amount: { usd: 5000, shown: 5000 }, change: 18 });
  expect(figures.kpi.health).toMatchObject({ score: 82, hasScore: true, band: "good" });
  expect(figures.chart.income.october).toEqual([400, 600]);
  expect(figures.chart.income.october_total).toBe(1000);
  expect(figures.chart.spending.october_total).toBe(550);
  expect(figures.receivable).toMatchObject({ available: true, count: 4, total: 1200, not_due: 650, within_7: 300, overdue: 250 });
  expect(figures.expensesByCategory?.categories[0]).toMatchObject({ category_name: "Operating costs", amount: { usd: 7000, shown: 7000 }, percentage: 100 });
  expect(figures.attention).toMatchObject([
    { kind: "overdue_invoices", count: 2, usd: 500, oldest_days: 20 },
    { kind: "overdue_bill", number: "BILL-TEST-1", usd: 80 },
    { kind: "upcoming_invoice", number: "INV-TEST-3", usd: 90, days: 3 },
  ]);
  expect(figures.transactions[0]).toMatchObject({ key: "transaction-fixture-1", description: "Office Supplier", amount: -35, category: "Uncategorised" });
});

test("dashboard shared presentation helpers handle boundaries without seeded business figures", () => {
  expect([39, 40, 69, 70].map(healthBand)).toEqual(["poor", "fair", "fair", "good"]);
  expect(changeView(-2.34)).toEqual({ text: "2.3", direction: "down", tone: "bad" });
  expect(changeView(0.04)).toEqual({ text: "0.0", direction: "none", tone: "neutral" });
  expect(changeView(3, 1, "bad").tone).toBe("bad");
  expect(bucketOf("2026-10-31", "2026-10-30")).toBe("within_7");
  expect(bucketOf("2026-10-29", "2026-10-30")).toBe("overdue");
  expect(bucketOf("2026-11-08", "2026-10-30")).toBe("not_due");
});

test("dashboard card layout parsing preserves valid orders and rejects malformed data", () => {
  const reversed = [...CARD_IDS].reverse();
  // A layout saved before cards could be hidden shows every card
  expect(parseLayout(JSON.stringify({ cards: reversed }))).toEqual({ cards: reversed, hidden: [] });
  expect(parseLayout("not-json")).toBeNull();
  expect(parseLayout(JSON.stringify({ cards: ["revenue", "revenue"] }))).toBeNull();
  expect(moveCard(DEFAULT_LAYOUT.cards, 0, DEFAULT_LAYOUT.cards.length - 1)).toEqual([
    ...DEFAULT_LAYOUT.cards.slice(1),
    DEFAULT_LAYOUT.cards[0],
  ]);
});

test("dashboard cards can be hidden and shown again, in their place", () => {
  const cards = [...CARD_IDS];
  expect(parseLayout(JSON.stringify({ cards, hidden: ["chart", "health"] }))).toEqual({ cards, hidden: ["chart", "health"] });
  expect(parseLayout(JSON.stringify({ cards, hidden: ["nope"] }))).toBeNull();
  expect(parseLayout(JSON.stringify({ cards, hidden: ["chart", "chart"] }))).toBeNull();
  expect(parseLayout(JSON.stringify({ cards, hidden: "chart" }))).toBeNull();

  const hidden = hideCard(DEFAULT_LAYOUT, "chart");
  expect(visibleCards(hidden)).not.toContain("chart");
  expect(hidden.cards).toEqual(DEFAULT_LAYOUT.cards); // keeps its slot
  expect(isDefaultLayout(hidden)).toBe(false);
  expect(hideCard(hidden, "chart")).toBe(hidden);
  expect(visibleCards(showCard(hidden, "chart"))).toEqual(DEFAULT_LAYOUT.cards);
  expect(isDefaultLayout(showAllCards(hideCard(hidden, "payable")))).toBe(true);
});

test("cards keep their size whatever is hidden, and a row only holds cards of one kind", () => {
  // Every card has one width; nothing stretches when others are hidden
  expect(CARD_SPAN).toMatchObject({ revenue: 3, chart: 8, attention: 4, receivable: 6, transactions: 12 });
  // Default: the KPI row, chart + attention, the two accounts, transactions
  expect(boardRows([...CARD_IDS])).toEqual([
    ["revenue", "expenses", "net_profit", "health"],
    ["chart", "attention"],
    ["receivable", "payable"],
    ["transactions"],
  ]);
  // One KPI left: alone on its row, so the chart is not pulled up beside it
  expect(boardRows(["revenue", "chart", "attention"])).toEqual([["revenue"], ["chart", "attention"]]);
  // Attention hidden: Needs attention's room stays empty; the accounts don't move up into it (they'd stretch)
  expect(boardRows(["chart", "receivable", "payable"])).toEqual([["chart"], ["receivable", "payable"]]);
  // Moved between the panels, a KPI or an account still gets a row of its own
  expect(boardRows(["chart", "revenue", "attention"])).toEqual([["chart"], ["revenue"], ["attention"]]);
  expect(boardRows(["attention", "receivable"])).toEqual([["attention"], ["receivable"]]);
  // The first card of each row starts a new grid line
  expect([...boardRowStarts([...CARD_IDS])]).toEqual(["revenue", "chart", "receivable", "transactions"]);
  // Whatever is hidden, no row is wider than 12
  for (const hidden of [["health"], ["chart", "payable"], ["revenue", "expenses", "attention"]] as CardId[][]) {
    for (const row of boardRows(CARD_IDS.filter((id) => !hidden.includes(id)))) {
      expect(row.reduce((sum, id) => sum + CARD_SPAN[id], 0)).toBeLessThanOrEqual(12);
    }
  }
});

test("the board opens with the layout saved to the account, checked against its own cards", () => {
  const cards = [...CARD_IDS].reverse();
  expect(initialLayout("user-1", { state: "saved", layout: { cards, hidden: ["chart"] } })).toEqual({ cards, hidden: ["chart"] });
  // Nothing saved, or a saved layout that doesn't fit the board's cards (one removed or unknown): the default
  expect(initialLayout("user-1", { state: "none" })).toEqual(DEFAULT_LAYOUT);
  expect(initialLayout("user-1", { state: "saved", layout: { cards: ["revenue", "chart"], hidden: [] } })).toEqual(DEFAULT_LAYOUT);
  expect(initialLayout("user-1", { state: "saved", layout: { cards: [...CARD_IDS], hidden: ["forecast"] } })).toEqual(DEFAULT_LAYOUT);
  // The account can't be read and this browser has no copy (no storage here): the default
  expect(initialLayout("user-1", { state: "unavailable" })).toEqual(DEFAULT_LAYOUT);
});

test("dragging moves the visible cards and leaves hidden ones in their slots", () => {
  // revenue, expenses, [net_profit hidden], health, ...: drag revenue (visible 0) to visible 2 (health)
  const layout = hideCard(DEFAULT_LAYOUT, "net_profit");
  const moved = moveVisibleCard(layout, 0, 2);
  expect(visibleCards(moved).slice(0, 3)).toEqual(["expenses", "health", "revenue"]);
  expect(moved.cards.indexOf("net_profit")).toBe(2);
  expect(moved.hidden).toEqual(["net_profit"]);
  expect(new Set(moved.cards).size).toBe(CARD_IDS.length);
});
