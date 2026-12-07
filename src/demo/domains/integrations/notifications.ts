import "server-only";

import type { AlertChannels, AlertType, NotificationFeed, NotificationParams, RelatedRecordType } from "@/lib/types/notifications";
import { invalid, notFound, paginate } from "../../core/http";
import type { Router } from "../../core/router";
import { type DemoDb, domainState } from "../../core/store";
import { dateAgo, daysAgo, isoNow, monthBounds, monthKey, round2, stableId } from "../../core/util";
import { BRANCH, type DemoUser, EXCHANGE_RATE, USER } from "../../seed/core";

/** In-app notifications (identity-service): one list per user, seeded on the user's first visit. */

export type DemoNotification = {
  notification_id: string;
  feed: NotificationFeed;
  alert_type: AlertType;
  message: string;
  params: NotificationParams[AlertType];
  related_record_type: RelatedRecordType | null;
  related_record_id: string | null;
  is_read: boolean;
  read_at: string | null;
  dedup_key: string;
  is_sent_to_telegram: boolean;
  created_at: string;
  user_id: string;
  branch_id: string | null;
};

export type NotificationsState = {
  byUser: Record<string, DemoNotification[]>;
  preferences: Record<string, Partial<Record<AlertType, AlertChannels>>>;
};

export const notificationsState = (db: DemoDb) =>
  domainState<NotificationsState>(db, "notifications", () => ({ byUser: {}, preferences: {} }));

const FEED: Record<AlertType, NotificationFeed> = {
  DUE_DATE: "FINANCIAL",
  STOCK: "FINANCIAL",
  IMPORT: "SYSTEM",
  MONTHLY_REPORT: "FINANCIAL",
  UNMATCHED_LINES: "FINANCIAL",
  INTEGRATION_FAILURE: "SYSTEM",
  REVENUE_DRIFT: "FINANCIAL",
  BUDGET_EXCEEDED: "FINANCIAL",
  REVIEW_SUBMITTED: "SYSTEM",
  REVIEW_RETURNED: "SYSTEM",
  REVIEW_SIGNED_OFF: "SYSTEM",
  CATEGORY_REQUEST: "SYSTEM",
  DAILY_SALES: "FINANCIAL",
  INVOICE_PAID: "FINANCIAL",
};

const OWNER_ONLY = new Set<AlertType>(["INTEGRATION_FAILURE", "REVENUE_DRIFT", "REVIEW_SUBMITTED", "CATEGORY_REQUEST"]);
const MANAGER_ONLY = new Set<AlertType>(["REVIEW_RETURNED", "REVIEW_SIGNED_OFF"]);
/** Always shown in the app; only Telegram can be turned off */
const LOCKED = new Set<AlertType>(["INTEGRATION_FAILURE", "REVIEW_SUBMITTED", "REVIEW_RETURNED", "REVIEW_SIGNED_OFF", "CATEGORY_REQUEST"]);

type Template = {
  key: string;
  type: AlertType;
  branch: string | null;
  /** Days ago, fractional for earlier today */
  age: number;
  hour: number;
  read: boolean;
  params: NotificationParams[AlertType];
  message: string;
  related_type?: RelatedRecordType;
  related_id?: string | null;
};

const money = (amount: number, currency: "USD" | "KHR") =>
  currency === "KHR" ? `${Math.round(amount).toLocaleString("en-US")} KHR` : `$${amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const monthName = (key: string) => `${MONTHS[Number(key.slice(5, 7)) - 1]} ${key.slice(0, 4)}`;

function templates(db: DemoDb): Template[] {
  const name = (userId: string) => db.core.users.find((u) => u.user_id === userId)?.user_name ?? "A branch manager";
  const lastMonth = monthKey(1);
  const lastMonthEnd = monthBounds(lastMonth).to;
  const out: Template[] = [];

  // Low stock: real items that are below their minimum somewhere, so the link opens an existing item
  const low: { item: (typeof db.core.items)[number]; branch: string; qty: number }[] = [];
  for (const branch of [BRANCH.kampot, BRANCH.phnomPenh, BRANCH.siemReap]) {
    for (const item of db.core.items) {
      const qty = item.stock[branch];
      if (item.is_active && item.minimum_stock !== null && qty !== undefined && qty < item.minimum_stock) low.push({ item, branch, qty });
    }
  }
  const picked = [...low.filter((l) => l.branch === BRANCH.kampot).slice(0, 3), ...low.filter((l) => l.branch !== BRANCH.kampot).slice(0, 3)];
  picked.forEach(({ item, branch, qty }, i) => {
    const min = item.minimum_stock ?? 0;
    out.push({
      key: `stock:${item.item_id}:${branch}`,
      type: "STOCK",
      branch,
      age: [0, 2, 5, 1, 4, 9][i] ?? 6,
      hour: 8 + i,
      read: i >= 3,
      params: { item_name: item.item_name, quantity: qty, minimum_stock: min },
      message: `${item.item_name} is low: ${qty} left (minimum ${min}).`,
      related_type: "items",
      related_id: item.item_id,
    });
  });

  const due = (key: string, branch: string, age: number, read: boolean, p: NotificationParams["DUE_DATE"]): Template => ({
    key,
    type: "DUE_DATE",
    branch,
    age,
    hour: 8,
    read,
    params: p,
    message:
      p.record_kind === "BILL"
        ? `Bill ${p.number} from ${p.counterparty_name} ${p.due_state === "OVERDUE" ? "is overdue" : "is due soon"} (${money(p.amount, p.currency)}).`
        : `Invoice ${p.number} for ${p.counterparty_name} ${p.due_state === "OVERDUE" ? "is overdue" : "is due soon"} (${money(p.amount, p.currency)}).`,
    related_type: p.record_kind === "BILL" ? "bills" : "invoices",
    related_id: null,
  });
  out.push(
    due("due:bill-0142", BRANCH.phnomPenh, 1, false, { record_kind: "BILL", number: "BILL-0142", counterparty_name: "Mekong Beverage Distributors", due_date: dateAgo(3), amount: 1240, currency: "USD", due_state: "OVERDUE" }),
    due("due:bill-0157", BRANCH.kampot, 0, false, { record_kind: "BILL", number: "BILL-0157", counterparty_name: "Kampot Ice Supply", due_date: dateAgo(-3), amount: 410000, currency: "KHR", due_state: "DUE_SOON" }),
    due("due:inv-0291", BRANCH.phnomPenh, 6, true, { record_kind: "INVOICE", number: "INV-0291", counterparty_name: "Golden Lotus Café", due_date: dateAgo(6), amount: 386.4, currency: "USD", due_state: "OVERDUE" }),
    due("due:inv-0305", BRANCH.kampot, 3, true, { record_kind: "INVOICE", number: "INV-0305", counterparty_name: "Kampot River Lodge", due_date: dateAgo(-1), amount: 215, currency: "USD", due_state: "DUE_SOON" }),
  );

  const imp = (key: string, branch: string, age: number, read: boolean, status: NotificationParams["IMPORT"]["import_status"], source: string): Template => ({
    key,
    type: "IMPORT",
    branch,
    age,
    hour: 14,
    read,
    params: { import_status: status, source_name: source },
    message:
      status === "COMPLETED"
        ? `${source} was imported.`
        : status === "NEEDS_REVIEW"
          ? `${source} was imported and needs your review.`
          : `${source} couldn't be imported.`,
    related_type: "import_jobs",
    related_id: null,
  });
  out.push(
    imp("import:operating-statement", BRANCH.phnomPenh, 2, true, "COMPLETED", "Mekong Trade Bank statement.csv"),
    imp("import:kampot-statement", BRANCH.kampot, 4, false, "NEEDS_REVIEW", "Coastal Rural Bank statement Kampot.pdf"),
    imp("import:wallet-statement", BRANCH.siemReap, 11, true, "FAILED", "KHQR wallet export Siem Reap.xlsx"),
  );

  out.push(
    {
      key: `report:${lastMonth}`,
      type: "MONTHLY_REPORT",
      branch: null,
      age: 5,
      hour: 7,
      read: false,
      params: { report_month: lastMonth, is_complete: true },
      message: `Your report for ${monthName(lastMonth)} is ready.`,
      related_type: "monthly_reports",
      related_id: null,
    },
    {
      key: `report:${lastMonth}:kampot`,
      type: "MONTHLY_REPORT",
      branch: BRANCH.kampot,
      age: 5,
      hour: 7,
      read: true,
      params: { report_month: lastMonth, is_complete: true },
      message: `The Kampot report for ${monthName(lastMonth)} is ready.`,
      related_type: "monthly_reports",
      related_id: null,
    },
    {
      key: "unmatched:pp",
      type: "UNMATCHED_LINES",
      branch: BRANCH.phnomPenh,
      age: 2,
      hour: 15,
      read: false,
      params: { unmatched_count: 7, source_name: "Mekong Trade Bank statement.csv" },
      message: "7 statement lines from Mekong Trade Bank statement.csv don't match any record yet.",
    },
    {
      key: "unmatched:kampot",
      type: "UNMATCHED_LINES",
      branch: BRANCH.kampot,
      age: 4,
      hour: 15,
      read: false,
      params: { unmatched_count: 3, source_name: "Coastal Rural Bank statement Kampot.pdf" },
      message: "3 statement lines from Coastal Rural Bank statement Kampot.pdf don't match any record yet.",
    },
    {
      key: "integration:shopify-token",
      type: "INTEGRATION_FAILURE",
      branch: BRANCH.phnomPenh,
      age: 13,
      hour: 3,
      read: true,
      params: { provider: "SHOPIFY", reason: "Shopify didn't answer for 20 minutes. Orders were imported again once it was back." },
      message: "Shopify sync failed: Shopify didn't answer for 20 minutes.",
      related_type: "integrations",
    },
    {
      key: "drift:sr",
      type: "REVENUE_DRIFT",
      branch: BRANCH.siemReap,
      age: 1,
      hour: 9,
      read: false,
      params: { drift_percent: -12, period_start: dateAgo(8), period_end: dateAgo(1) },
      message: "Siem Reap revenue is 12% below the forecast this week.",
      related_type: "forecasts",
    },
    {
      key: "budget:kampot-utilities",
      type: "BUDGET_EXCEEDED",
      branch: BRANCH.kampot,
      age: 7,
      hour: 10,
      read: true,
      params: { budget_name: "Q4 operating budget", category_name: "Utilities" },
      message: "Utilities spending is over the Q4 operating budget.",
      related_type: "target_budgets",
      related_id: null,
    },
    {
      key: "review-submitted:kampot",
      type: "REVIEW_SUBMITTED",
      branch: BRANCH.kampot,
      age: 3,
      hour: 17,
      read: false,
      params: { account_name: "Coastal Rural Bank · Kampot", period_end: lastMonthEnd, submitted_by_name: name(USER.kampot) },
      message: `${name(USER.kampot)} submitted the Coastal Rural Bank · Kampot reconciliation for review.`,
      related_type: "reconciliations",
      related_id: null,
    },
    {
      key: "review-submitted:sr",
      type: "REVIEW_SUBMITTED",
      branch: BRANCH.siemReap,
      age: 16,
      hour: 16,
      read: true,
      params: { account_name: "Cash drawer – Siem Reap", period_end: monthBounds(monthKey(2)).to, submitted_by_name: name(USER.siemReap) },
      message: `${name(USER.siemReap)} submitted the Cash drawer – Siem Reap reconciliation for review.`,
      related_type: "reconciliations",
      related_id: null,
    },
    {
      key: "review-returned:kampot",
      type: "REVIEW_RETURNED",
      branch: BRANCH.kampot,
      age: 2,
      hour: 11,
      read: false,
      params: { account_name: "Coastal Rural Bank · Kampot", period_end: lastMonthEnd, review_note: "Two cash withdrawals on the 18th have no receipt. Attach them and submit again." },
      message: "The Coastal Rural Bank · Kampot reconciliation was returned to you.",
      related_type: "reconciliations",
      related_id: null,
    },
    {
      key: "review-signed:kampot",
      type: "REVIEW_SIGNED_OFF",
      branch: BRANCH.kampot,
      age: 18,
      hour: 12,
      read: true,
      params: { account_name: "Cash drawer – Kampot", period_end: monthBounds(monthKey(2)).to, signed_off_by_name: name(USER.owner) },
      message: `${name(USER.owner)} signed off the Cash drawer – Kampot reconciliation.`,
      related_type: "reconciliations",
      related_id: null,
    },
    {
      key: "review-signed:sr",
      type: "REVIEW_SIGNED_OFF",
      branch: BRANCH.siemReap,
      age: 15,
      hour: 12,
      read: true,
      params: { account_name: "Cash drawer – Siem Reap", period_end: monthBounds(monthKey(2)).to, signed_off_by_name: name(USER.owner) },
      message: `${name(USER.owner)} signed off the Cash drawer – Siem Reap reconciliation.`,
      related_type: "reconciliations",
      related_id: null,
    },
    {
      key: "category:packaging",
      type: "CATEGORY_REQUEST",
      branch: BRANCH.siemReap,
      age: 8,
      hour: 13,
      read: false,
      params: { category_name: "Packaging", category_type: "EXPENSE", reason: "Takeaway bags and boxes are now a regular cost.", requested_by_name: name(USER.siemReap) },
      message: `${name(USER.siemReap)} asked for a new expense category: Packaging.`,
      related_type: "business_categories",
    },
  );

  // Yesterday's sales per branch, from the shared monthly figures so they agree with the dashboard
  const thisMonth = monthKey(0);
  [BRANCH.phnomPenh, BRANCH.siemReap, BRANCH.kampot].forEach((branch, i) => {
    const figure = db.core.monthly.find((m) => m.month === thisMonth && m.branch_id === branch) ?? db.core.monthly.find((m) => m.month === monthKey(1) && m.branch_id === branch);
    const revenue = round2((figure?.income ?? 9000) / 30);
    const count = Math.max(8, Math.round(revenue / 6.5));
    const top = ["Drinking water 500ml", "Iced coffee can 250ml", "Kampot pepper 100g"][i];
    out.push({
      key: `daily:${branch}:${dateAgo(1)}`,
      type: "DAILY_SALES",
      branch,
      age: 0,
      hour: 7,
      read: i === 0,
      params: { date: dateAgo(1), sales_count: count, revenue_usd: revenue, top_item_name: top, refunds_count: i === 1 ? 1 : 0 },
      message: `Yesterday: ${count} sales, ${money(revenue, "USD")}. Top item: ${top}.`,
      related_type: "sales",
    });
  });

  const paid = (key: string, branch: string, age: number, read: boolean, p: NotificationParams["INVOICE_PAID"]): Template => ({
    key,
    type: "INVOICE_PAID",
    branch,
    age,
    hour: 16,
    read,
    params: p,
    message: p.is_fully_paid
      ? `${p.customer_name} paid invoice ${p.invoice_number} (${money(p.amount, p.currency)}).`
      : `${p.customer_name} paid ${money(p.amount, p.currency)} of invoice ${p.invoice_number}; ${money(p.balance_due, p.currency)} still due.`,
    related_type: "invoices",
    related_id: null,
  });
  out.push(
    paid("paid:inv-0318", BRANCH.siemReap, 1, false, { invoice_number: "INV-0318", customer_name: "Angkor Guesthouse", amount: 540, currency: "USD", balance_due: 0, is_fully_paid: true }),
    paid("paid:inv-0296", BRANCH.phnomPenh, 9, true, { invoice_number: "INV-0296", customer_name: "Sokha Catering", amount: 820000, currency: "KHR", balance_due: Math.round(150 * EXCHANGE_RATE), is_fully_paid: false }),
    paid("paid:inv-0311", BRANCH.kampot, 6, true, { invoice_number: "INV-0311", customer_name: "Pepper Farm Shop", amount: 132.5, currency: "USD", balance_due: 0, is_fully_paid: true }),
  );
  return out;
}

function seedFor(db: DemoDb, user: DemoUser): DemoNotification[] {
  const manager = user.role_name === "BRANCH_MANAGER";
  return templates(db)
    .filter((t) => (manager ? !OWNER_ONLY.has(t.type) && t.branch === user.branch_id : !MANAGER_ONLY.has(t.type)))
    .map((t) => {
      const created_at = daysAgo(t.age, t.hour, (t.key.length * 7) % 60);
      return {
        notification_id: stableId(`notification:${user.user_id}:${t.key}`),
        feed: FEED[t.type],
        alert_type: t.type,
        message: t.message,
        params: t.params,
        related_record_type: t.related_type ?? null,
        related_record_id: t.related_id ?? null,
        is_read: t.read,
        read_at: t.read ? created_at : null,
        dedup_key: t.key,
        is_sent_to_telegram: user.telegram_linked && t.type !== "IMPORT",
        created_at,
        user_id: user.user_id,
        branch_id: t.branch,
      };
    })
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

const listOf = (db: DemoDb, user: DemoUser) => {
  const state = notificationsState(db);
  return (state.byUser[user.user_id] ??= seedFor(db, user));
};

function view(db: DemoDb, n: DemoNotification) {
  const branch = n.branch_id ? db.core.branches.find((b) => b.branch_id === n.branch_id) : null;
  return {
    ...n,
    branch: branch ? { branch_id: branch.branch_id, branch_name: branch.branch_name, is_active: branch.is_active } : null,
  };
}

function find(db: DemoDb, user: DemoUser, id: string) {
  const found = listOf(db, user).find((n) => n.notification_id === id);
  if (!found) throw notFound("Notification");
  return found;
}

export function registerNotifications(r: Router) {
  r.get("/notifications", ({ db, user, query }) => {
    let rows = listOf(db, user);
    const feed = query.get("feed")?.toUpperCase();
    if (feed && feed !== "ALL") rows = rows.filter((n) => n.feed === feed);
    const isRead = query.get("is_read");
    if (isRead === "true" || isRead === "false") rows = rows.filter((n) => n.is_read === (isRead === "true"));
    const type = query.get("alert_type")?.toUpperCase();
    if (type) rows = rows.filter((n) => n.alert_type === type);
    rows = [...rows].sort((a, b) => b.created_at.localeCompare(a.created_at));
    const page = paginate(rows, query, { defaultSize: 100 });
    return { ...page, items: page.items.map((n) => view(db, n)) };
  });
  r.get("/notifications/unread-count", ({ db, user }) => ({ unread_count: listOf(db, user).filter((n) => !n.is_read).length }));
  r.post("/notifications/read-all", ({ db, user }) => {
    const at = isoNow();
    let updated = 0;
    for (const n of listOf(db, user)) {
      if (n.is_read) continue;
      n.is_read = true;
      n.read_at = at;
      updated++;
    }
    return { updated_count: updated };
  });
  r.post("/notifications/:id/read", ({ db, user, params }) => {
    const n = find(db, user, params.id);
    if (!n.is_read) {
      n.is_read = true;
      n.read_at = isoNow();
    }
    return view(db, n);
  });
  r.post("/notifications/:id/unread", ({ db, user, params }) => {
    const n = find(db, user, params.id);
    n.is_read = false;
    n.read_at = null;
    return view(db, n);
  });
  r.get("/notifications/preferences", ({ db, user }) => ({
    version: 1,
    alerts: notificationsState(db).preferences[user.user_id] ?? {},
  }));
  r.put("/notifications/preferences", ({ db, user, body }) => {
    const alerts = body?.alerts;
    if (!alerts || typeof alerts !== "object" || Array.isArray(alerts)) throw invalid("Send the alert preferences.");
    const clean: Partial<Record<AlertType, AlertChannels>> = {};
    for (const [type, channels] of Object.entries(alerts as Record<string, unknown>)) {
      if (!(type in FEED) || !channels || typeof channels !== "object") continue;
      const c = channels as Record<string, unknown>;
      const in_app = LOCKED.has(type as AlertType) ? true : c.in_app !== false;
      clean[type as AlertType] = { in_app, telegram: in_app && c.telegram === true };
    }
    notificationsState(db).preferences[user.user_id] = clean;
    return { version: 1, alerts: clean };
  });
}
