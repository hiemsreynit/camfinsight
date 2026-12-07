import { formatDayMonth } from "@/lib/format";
import { canSee, ALL_ROLES } from "@/lib/permissions";
import type { RoleName } from "@/lib/types/authentication";
import type { AlertChannels, AlertType, Notification, NotificationFeed, NotificationPreferences } from "@/lib/types/notifications";
import { fill, relativeTimes } from "./content";

export type AlertRule = {
  feed: NotificationFeed;
  roles: readonly RoleName[];
  locked: boolean;
  /** The Telegram default */
  default_telegram: boolean;
};

const OWNER: readonly RoleName[] = ["BUSINESS_OWNER"];
const MANAGER: readonly RoleName[] = ["BRANCH_MANAGER"];

/** One entry per alert type, in display order */
export const ALERT_RULES: Record<AlertType, AlertRule> = {
  DUE_DATE: { feed: "FINANCIAL", roles: ALL_ROLES, locked: false, default_telegram: true },
  STOCK: { feed: "FINANCIAL", roles: ALL_ROLES, locked: false, default_telegram: true },
  IMPORT: { feed: "SYSTEM", roles: ALL_ROLES, locked: false, default_telegram: false },
  MONTHLY_REPORT: { feed: "FINANCIAL", roles: ALL_ROLES, locked: false, default_telegram: true },
  UNMATCHED_LINES: { feed: "FINANCIAL", roles: ALL_ROLES, locked: false, default_telegram: false },
  INTEGRATION_FAILURE: { feed: "SYSTEM", roles: OWNER, locked: true, default_telegram: true },
  REVENUE_DRIFT: { feed: "FINANCIAL", roles: OWNER, locked: false, default_telegram: false },
  BUDGET_EXCEEDED: { feed: "FINANCIAL", roles: ALL_ROLES, locked: false, default_telegram: true },
  REVIEW_SUBMITTED: { feed: "SYSTEM", roles: OWNER, locked: true, default_telegram: true },
  REVIEW_RETURNED: { feed: "SYSTEM", roles: MANAGER, locked: true, default_telegram: true },
  REVIEW_SIGNED_OFF: { feed: "SYSTEM", roles: MANAGER, locked: true, default_telegram: true },
  CATEGORY_REQUEST: { feed: "SYSTEM", roles: OWNER, locked: true, default_telegram: false },
  DAILY_SALES: { feed: "FINANCIAL", roles: ALL_ROLES, locked: false, default_telegram: true },
  INVOICE_PAID: { feed: "FINANCIAL", roles: ALL_ROLES, locked: false, default_telegram: true },
};

export const ALERT_TYPES = Object.keys(ALERT_RULES) as AlertType[];

type Viewer = { role_name: RoleName } | null;

export function typesForRole(user: Viewer): AlertType[] {
  return ALERT_TYPES.filter((type) => canSee(user, ALERT_RULES[type].roles));
}

export const isOwnerOnly = (type: AlertType) => !ALERT_RULES[type].roles.includes("BRANCH_MANAGER");

/** The matrix of a screen: one entry per type of the role */
export type Matrix = Partial<Record<AlertType, AlertChannels>>;

const defaultsOf = (type: AlertType): AlertChannels => ({ in_app: true, telegram: ALERT_RULES[type].default_telegram });

/** Default preferences for each role's alert types */
export function defaultMatrix(user: Viewer): Matrix {
  return Object.fromEntries(typesForRole(user).map((type) => [type, defaultsOf(type)]));
}

export function mergePreferences(stored: NotificationPreferences | null | undefined, user: Viewer): Matrix {
  return Object.fromEntries(
    typesForRole(user).map((type) => {
      const found = stored?.alerts[type];
      const channels = found ?? defaultsOf(type);
      return [type, { in_app: ALERT_RULES[type].locked ? true : channels.in_app, telegram: channels.telegram }];
    }),
  );
}

export function setInApp(matrix: Matrix, type: AlertType, on: boolean): Matrix {
  const current = matrix[type];
  if (ALERT_RULES[type].locked || !current) return matrix;
  return { ...matrix, [type]: { in_app: on, telegram: on ? current.telegram : false } };
}

export function setTelegram(matrix: Matrix, type: AlertType, on: boolean): Matrix {
  const current = matrix[type];
  if (!current || !current.in_app) return matrix;
  return { ...matrix, [type]: { ...current, telegram: on } };
}

export function resetMatrix(current: Matrix, user: Viewer, telegramLinked: boolean): Matrix {
  const defaults = defaultMatrix(user);
  if (telegramLinked) return defaults;
  return Object.fromEntries(
    Object.entries(defaults).map(([type, channels]) => [type, { ...channels, telegram: current[type as AlertType]?.telegram ?? channels.telegram }]),
  );
}

export function routeFor(row: Notification): string | null {
  switch (row.alert_type) {
    case "STOCK":
      return row.related_record_id ? `/items/${row.related_record_id}` : null;
    case "INVOICE_PAID":
      return row.related_record_id ? `/sales/invoices/${row.related_record_id}` : null;
    case "DAILY_SALES":
      return `/items/sales?date=${row.params.date}`;
    case "MONTHLY_REPORT":
      return `/monthly-reports/${row.params.report_month}`;
    case "INTEGRATION_FAILURE":
      return row.params.provider === "POS" ? "/settings/integrations" : null;
    case "REVENUE_DRIFT":
      return "/forecasting";
    case "BUDGET_EXCEEDED":
      return row.related_record_id ? `/forecasting/scenarios/${row.related_record_id}` : null;
    case "DUE_DATE":
      if (!row.related_record_id) return null;
      if (row.related_record_type === "invoices") return `/sales/invoices/${row.related_record_id}`;
      return row.params.record_kind === "BILL" ? `/financial-records/bills/${row.related_record_id}` : null;
    case "REVIEW_SUBMITTED":
    case "REVIEW_RETURNED":
    case "REVIEW_SIGNED_OFF":
      return row.related_record_id ? `/financial-records/reconciliation/${row.related_record_id}` : null;
    case "CATEGORY_REQUEST":
      return "/financial-records/categories";
    default:
      return null;
  }
}

// ---- Figures ------------------------------------------------------------------------------------------------
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export function relativeTime(created_at: string, now: string = new Date().toISOString()): string {
  const elapsed = Date.parse(now) - Date.parse(created_at);
  if (elapsed < MINUTE) return relativeTimes.now;
  if (elapsed < HOUR) {
    const n = Math.floor(elapsed / MINUTE);
    return n === 1 ? relativeTimes.oneMinute : fill(relativeTimes.minutes, { n });
  }
  if (elapsed < DAY) {
    const n = Math.floor(elapsed / HOUR);
    return n === 1 ? relativeTimes.oneHour : fill(relativeTimes.hours, { n });
  }
  if (elapsed < 7 * DAY) {
    const n = Math.floor(elapsed / DAY);
    return n === 1 ? relativeTimes.oneDay : fill(relativeTimes.days, { n });
  }
  return formatDayMonth(created_at);
}

export const capCount = (count: number): string => (count > 99 ? "99+" : String(count));
