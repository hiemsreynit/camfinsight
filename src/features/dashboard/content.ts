import { fill } from "@/lib/fill";

export { fill };

// ---- Page title ---------------------------------------------------------------------------
export const pageTitles = {
  dashboard: "Dashboard · CamFinSight",
  attention: "Needs attention · Dashboard",
} as const;

export const PREVIOUS_MONTH = "Previous period";
/** `{range}` of the chart's period line */
export const RANGE = "Selected period";

export const header = {
  title: "Dashboard",
  loading: "Loading your {month} figures…",
  summary: "{greeting}, {first_name}. Here is how {scope} did in {month}.",
  summaryAllTime: "{greeting}, {first_name}. Here is how {scope} did, all time.",
  month: "Current month",
  scopeAll: "all branches",
  scopeBranch: "{branch} Branch",
  morning: "Good morning",
  afternoon: "Good afternoon",
  evening: "Good evening",
  defaultLayout: "Default layout",
} as const;

export const kpi = {
  revenue: "Monthly revenue",
  expenses: "Monthly expenses",
  netProfit: "Net profit",
  /** The cards when they add up everything so far */
  allTimeLabels: { revenue: "Total revenue", expenses: "Total expenses", net_profit: "Total net profit" },
  sinceFirst: "Since the first record",
  health: "Business health score",
  vsLastMonth: "vs last month",
  pointsVsLastMonth: "points vs last month",
  basedOn: "Based on {branch} records",
  outOf: "/100 · {band}",
  poor: "Poor",
  fair: "Fair",
  good: "Good",
  noData: "No data yet",
  noScore: "—",
} as const;

export const chart = {
  title: "Income vs spending",
  incomeByCategoryPeriod: "Income by category, {range}",
  expensesByCategoryPeriod: "Expenses by category, {range}",
  period: "Daily totals, {range}",
  periodMonthly: "Monthly totals, {range}",
  income: "Income",
  spending: "Spending",
  october: "Current period",
  september: "Previous period",
  previous: "{amount} {previous_month}",
  measure: "Measure",
  tableDate: "Date",
  dayLabel: "Day {day}",
  tableSeptemberNone: "—",
} as const;

export const attention = {
  title: "Needs attention",
  overdueInvoices: "{count} invoices overdue",
  overdueOne: "{number} overdue",
  dueSoon: "{number} due in {days} days",
  dueTomorrow: "{number} due tomorrow",
  dueToday: "{number} due today",
  oldest: "Oldest: {days} days",
  oldestOne: "Oldest: 1 day",
  overdue: "Overdue",
  today: "Due today",
  tomorrow: "Due tomorrow",
  inDays: "Due in {days} days",
  emptyTitle: "Nothing overdue",
  emptyText: "No overdue invoices, overdue bills or upcoming invoices for {scope}.",
  viewAll: "View all",
  viewAllLabel: "View everything that needs attention",
  dashboard: "Dashboard",
  breadcrumbs: "Breadcrumb",
  pageText: "Overdue invoices and bills, and invoices due soon.",
  groupOverdueInvoices: "Overdue invoices",
  groupOverdueBills: "Overdue bills",
  groupUpcoming: "Due soon",
  openAllInvoices: "Open all {count} in Invoices",
  openAllBills: "Open all {count} in Bills",
  loadFailed: "We couldn't load what needs attention.",
  tryAgain: "Try again",
} as const;

export const accounts = {
  receivable: "Accounts receivable",
  payable: "Accounts payable",
  invoicesAll: "{count} open invoices · money owed to you",
  invoiceAll: "{count} open invoice · money owed to you",
  invoicesBranch: "{count} open invoices · this branch",
  invoiceBranch: "{count} open invoice · this branch",
  billsAll: "{count} open bills · money you owe",
  billAll: "{count} open bill · money you owe",
  billsBranch: "{count} open bills · this branch",
  billBranch: "{count} open bill · this branch",
  notDue: "Not yet due",
  within7: "Due within 7 days",
  overdue: "Overdue",
  viewInvoices: "View invoices",
  viewBills: "View bills",
  usd: "USD",
  khr: "KHR",
} as const;

export const transactions = {
  title: "Recent transactions",
  viewAll: "View all",
  date: "Date",
  description: "Description",
  category: "Category",
  amount: "Amount",
  currencyOnly: "{currency}",
  approx: "{currency} · ≈ {amount}",
} as const;

export const welcome = {
  title: "Welcome to CamFinSight, {first_name}",
  ownerText: "{business_name} is ready. Add your data to see your dashboard come to life.",
  managerText: "{branch} Branch is ready. Add your data to see your dashboard come to life.",
  setUp: "Get set up",
  progressName: "Setup progress",
  done: "Done",
  start: "Start",
  chartEmptyTitle: "No transactions yet",
  chartEmptyText: "Record a sale or import a statement to see your daily trend.",
} as const;

export const notEnough = {
  text: "There isn't enough data to show {branch} Branch yet.",
} as const;

export const layout = {
  allShown: "All cards are back on your dashboard.",
  restored: "Dashboard back to the default layout.",
  failed: "Your layout couldn't be saved to your account. It's kept on this browser for now; try again later.",
  moved: "Moved {card} to position {n} of {total}.",
  instruction: "Press Space to pick up this card, the arrow keys to move it, and Space to drop it.",
  handle: "Move {card}",
  hide: "Hide {card}",
  hiddenMenu: "Hidden cards ({n})",
  show: "Show {card}",
  showAll: "Show all",
  hidden: "{card} hidden. Add it back from Hidden cards.",
  shown: "{card} is back on your dashboard.",
  allHidden: "All cards are hidden. Add them back from Hidden cards above.",
} as const;
