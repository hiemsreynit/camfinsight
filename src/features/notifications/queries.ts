import { orderBranches } from "@/lib/branch-helpers";
import { phnomPenhDay } from "@/lib/format";
import { canSee } from "@/lib/permissions";
import type { RoleName } from "@/lib/types/authentication";
import type { Branch } from "@/lib/types/business-and-branches";
import type { AlertType, Notification } from "@/lib/types/notifications";
import type { NotificationRows } from "./notification-rows";
import { ALERT_RULES, ALERT_TYPES, typesForRole } from "./rules";

type Params = { get(name: string): string | null };

/** The viewer as these helpers need them */
export type ViewerUser = { user_id: string; role_name: RoleName; branch_id?: string | null };

export const PAGE_SIZE = 20;
export const BELL_ROWS = 10;

export function allRows(store: Pick<NotificationRows, "notifications" | "many_rows">): Notification[] {
  return store.notifications;
}

export function visibleRows(rows: Notification[], user: ViewerUser | null): Notification[] {
  if (user === null) return [];
  const owner = user.role_name === "BUSINESS_OWNER";
  return rows.filter((row) => {
    // The list is the caller's own; a row without user_id (identity-service doesn't send it) is theirs
    if (row.user_id && row.user_id !== user.user_id) return false;
    if (owner) return true;
    if (row.branch_id != null) return row.branch_id === user.branch_id;
    return canSee(user, ALERT_RULES[row.alert_type].roles);
  });
}

export function withOverlay(rows: Notification[], overlay: Record<string, boolean>): Notification[] {
  if (Object.keys(overlay).length === 0) return rows;
  return rows.map((row) => {
    const is_read = overlay[row.notification_id];
    return is_read === undefined || is_read === row.is_read ? row : ({ ...row, is_read } as Notification);
  });
}

export type UnreadCounts = { total: number; financial: number; system: number };

export function unreadCounts(visible: Notification[]): UnreadCounts {
  let financial = 0;
  let system = 0;
  for (const row of visible) {
    if (row.is_read) continue;
    if (row.feed === "FINANCIAL") financial += 1;
    else system += 1;
  }
  return { total: financial + system, financial, system };
}

// ---- The order ----------------------------------------------------------------------------------------------------
const newest = (a: Notification, b: Notification) =>
  Date.parse(b.created_at) - Date.parse(a.created_at) || (a.notification_id < b.notification_id ? 1 : a.notification_id > b.notification_id ? -1 : 0);

export function latestForBell(visible: Notification[]): Notification[] {
  const latest = [...visible].sort(newest).slice(0, BELL_ROWS);
  return [...latest.filter((row) => !row.is_read), ...latest.filter((row) => row.is_read)];
}

export type Tab = "all" | "unread" | "financial" | "system";
export const TABS: readonly Tab[] = ["all", "unread", "financial", "system"];

export type NotificationView = { tab: Tab; alert_type: AlertType | null; branch: string | null };

export function typesFor(tab: Tab, user: { role_name: RoleName } | null): AlertType[] {
  const feed = tab === "financial" ? "FINANCIAL" : tab === "system" ? "SYSTEM" : null;
  return typesForRole(user).filter((type) => feed === null || ALERT_RULES[type].feed === feed);
}

export function parseView(params: Params, user: { role_name: RoleName } | null, branches: Branch[]): NotificationView {
  const tab = TABS.find((value) => value === params.get("tab")) ?? "all";
  const type = typesFor(tab, user).find((value) => value === params.get("alert_type")) ?? null;
  const wanted = params.get("branch");
  const owner = user !== null && canSee(user, ["BUSINESS_OWNER"]);
  const branch = owner && wanted !== null && branches.some((candidate) => candidate.branch_id === wanted) ? wanted : null;
  return { tab, alert_type: type, branch };
}

export const viewKey = (view: NotificationView) => `${view.tab}|${view.alert_type ?? ""}|${view.branch ?? ""}`;

export function queryNotifications(visible: Notification[], view: NotificationView): Notification[] {
  return visible
    .filter(
      (row) =>
        (view.tab === "all" ||
          (view.tab === "unread" && !row.is_read) ||
          (view.tab === "financial" && row.feed === "FINANCIAL") ||
          (view.tab === "system" && row.feed === "SYSTEM")) &&
        (view.alert_type === null || row.alert_type === view.alert_type) &&
        (view.branch === null || row.branch_id === view.branch),
    )
    .sort(newest);
}

export const branchOptions = (branches: Branch[]): Branch[] => orderBranches(branches);

export type Group = "today" | "yesterday" | "earlier";
export type DayGroup = { group: Group; rows: Notification[] };

/** Groups backend timestamps by their Phnom Penh calendar day. */
export function groupByDay(rows: Notification[]): DayGroup[] {
  const now = Date.now();
  const today = phnomPenhDay(new Date(now).toISOString());
  const yesterday = phnomPenhDay(new Date(now - 86_400_000).toISOString());
  const groups: DayGroup[] = [];
  for (const row of rows) {
    const day = phnomPenhDay(row.created_at);
    const group: Group = day === today ? "today" : day === yesterday ? "yesterday" : "earlier";
    const last = groups[groups.length - 1];
    if (last?.group === group) last.rows.push(row);
    else groups.push({ group, rows: [row] });
  }
  return groups;
}

export type CalendarDay = { day: string; relative: "today" | "yesterday" | null; rows: Notification[] };

/** The rows grouped by their Phnom Penh calendar day, in the order given: one heading per day, each with its own date */
export function groupByCalendarDay(rows: Notification[], now: number = Date.now()): CalendarDay[] {
  const today = phnomPenhDay(new Date(now).toISOString());
  const yesterday = phnomPenhDay(new Date(now - 86_400_000).toISOString());
  const days: CalendarDay[] = [];
  for (const row of rows) {
    const day = phnomPenhDay(row.created_at);
    const last = days[days.length - 1];
    if (last?.day === day) last.rows.push(row);
    else days.push({ day, relative: day === today ? "today" : day === yesterday ? "yesterday" : null, rows: [row] });
  }
  return days;
}

export type EmptyKind = "none" | "unread" | "filtered";

export function emptyKind(viewerRowCount: number, view: NotificationView): EmptyKind {
  if (viewerRowCount === 0) return "none";
  if (view.tab === "unread" && view.alert_type === null && view.branch === null) return "unread";
  return "filtered";
}

export const hasFilter = (view: NotificationView) => view.alert_type !== null || view.branch !== null;

export { ALERT_TYPES };
