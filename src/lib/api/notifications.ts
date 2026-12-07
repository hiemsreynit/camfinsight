import "server-only";

import { api } from "./client";
import type {
  AlertType,
  AlertChannels,
  Notification,
  NotificationFeed,
  NotificationPreferences,
  NotificationParams,
  RelatedRecordType,
} from "@/lib/types/notifications";

const rowsOf = <T>(data: unknown): T[] => {
  if (!data || typeof data !== "object") throw new Error("Notifications API returned an invalid response.");
  if (Array.isArray(data)) return data;
  const obj = data as Record<string, unknown>;
  if (Array.isArray(obj.notifications)) return obj.notifications as T[];
  if (Array.isArray(obj.items)) return obj.items as T[];
  if (Array.isArray(obj.content)) return obj.content as T[];
  if (Array.isArray(obj.data)) return obj.data as T[];
  throw new Error("Notifications API response did not contain a notification list.");
};

export function normalizeNotification(raw: unknown): Notification {
  if (!raw || typeof raw !== "object") {
    throw new Error("Notifications API returned an invalid notification record.");
  }

  const obj = raw as Record<string, unknown>;
  const item = (obj.data && typeof obj.data === "object" && !Array.isArray(obj.data)
    ? obj.data
    : obj.notification && typeof obj.notification === "object"
    ? obj.notification
    : obj) as Record<string, unknown>;

  const notification_id = item.notification_id ?? item.notificationId ?? item.id;
  const rawFeed = typeof item.feed === "string" ? item.feed.toUpperCase() : "";
  const feed = rawFeed as NotificationFeed;
  const rawAlertType = item.alert_type ?? item.alertType;
  const alert_type = typeof rawAlertType === "string" ? rawAlertType.toUpperCase() as AlertType : null;
  const message = item.message;
  const params = item.params;
  if (typeof notification_id !== "string" || !notification_id || (feed !== "SYSTEM" && feed !== "FINANCIAL") || !alert_type || typeof message !== "string" || !params || typeof params !== "object" || Array.isArray(params)) {
    throw new Error("Notifications API returned an incomplete notification record.");
  }
  const related_record_type = (item.related_record_type ?? item.relatedRecordType ?? null) as RelatedRecordType | null;
  const related_record_id = (item.related_record_id ?? item.relatedRecordId ?? null) as string | null;
  const is_read = item.is_read ?? item.isRead;
  const read_at = (item.read_at ?? item.readAt ?? null) as string | null;
  // identity-service's list doesn't return dedup_key, is_sent_to_telegram or user_id (no screen reads them): defaults
  const rawDedup = item.dedup_key ?? item.dedupKey;
  const dedup_key = typeof rawDedup === "string" ? rawDedup : notification_id;
  const rawTelegram = item.is_sent_to_telegram ?? item.isSentToTelegram;
  const is_sent_to_telegram = typeof rawTelegram === "boolean" ? rawTelegram : false;
  const rawUser = item.user_id ?? item.userId;
  const user_id = typeof rawUser === "string" ? rawUser : "";
  const created_at = item.created_at ?? item.createdAt;
  if (typeof is_read !== "boolean" || typeof created_at !== "string") {
    throw new Error("Notifications API returned an incomplete notification record.");
  }
  // The branch comes as `branch: { branch_id, branch_name, is_active }`
  const branch = item.branch && typeof item.branch === "object" ? (item.branch as Record<string, unknown>) : null;
  const branch_id = (item.branch_id ?? item.branchId ?? branch?.branch_id ?? null) as string | null;

  return {
    notification_id,
    feed,
    alert_type,
    message,
    params: params as NotificationParams[AlertType],
    related_record_type,
    related_record_id,
    is_read,
    read_at,
    dedup_key,
    is_sent_to_telegram,
    created_at,
    user_id,
    branch_id,
  } as Notification;
}

export type ListNotificationsParams = {
  feed?: string;
  is_read?: boolean;
  alert_type?: string;
  page?: number;
  size?: number;
};

export type UnreadCountResponse = {
  unread_count?: number;
  count?: number;
  total?: number;
};

export const listNotifications = async (
  params: ListNotificationsParams = {},
): Promise<{ notifications: Notification[]; total: number }> => {
  const size = params.size ?? 100;
  const fetchPage = async (page: number) => {
    const qs = new URLSearchParams();
    if (params.feed) qs.set("feed", params.feed);
    if (params.is_read !== undefined) qs.set("is_read", String(params.is_read));
    if (params.alert_type) qs.set("alert_type", params.alert_type);
    qs.set("page", String(page));
    qs.set("size", String(size));
    return api<unknown>(`/notifications?${qs.toString()}`);
  };

  const first = await fetchPage(params.page ?? 0);
  const firstRows = rowsOf(first);
  const firstPage = first as Record<string, unknown>;
  const totalValue = firstPage.total_elements ?? firstPage.totalElements;
  const total = typeof totalValue === "number" && Number.isFinite(totalValue) ? totalValue : firstRows.length;
  if (params.page !== undefined) return { notifications: firstRows.map(normalizeNotification), total };

  const pagesValue = firstPage.total_pages ?? firstPage.totalPages;
  const pageCount = typeof pagesValue === "number" && Number.isInteger(pagesValue)
    ? pagesValue
    : Math.ceil(total / size);
  if (pageCount > 1000) throw new Error("Notifications API returned an invalid page count.");
  const notifications = [...firstRows];
  for (let page = 1; page < pageCount; page += 1) {
    notifications.push(...rowsOf(await fetchPage(page)));
  }
  if (pagesValue === undefined && totalValue === undefined && firstRows.length === size) {
    for (let page = 1; page < 1000; page += 1) {
      const next = rowsOf(await fetchPage(page));
      notifications.push(...next);
      if (next.length < size) break;
      if (page === 999) throw new Error("Notifications API returned more than 1000 pages without pagination metadata.");
    }
  }
  if (totalValue !== undefined && notifications.length < total) {
    throw new Error("Notifications API did not return all records reported by its page metadata.");
  }
  return { notifications: notifications.map(normalizeNotification), total };
};

export const getUnreadCount = async (): Promise<number> => {
  const res = await api<UnreadCountResponse | number>("/notifications/unread-count");
  if (typeof res === "number") return res;
  if (res && typeof res === "object") {
    const value = res.unread_count ?? res.count ?? res.total;
    if (typeof value === "number" && Number.isFinite(value) && value >= 0) return value;
  }
  throw new Error("Unread notification count was missing from the API response.");
};

export const markNotificationRead = (notificationId: string) =>
  api<unknown>(`/notifications/${encodeURIComponent(notificationId)}/read`, { method: "POST" });

export const markNotificationUnread = (notificationId: string) =>
  api<unknown>(`/notifications/${encodeURIComponent(notificationId)}/unread`, { method: "POST" });

export const markAllNotificationsRead = () =>
  api<unknown>("/notifications/read-all", { method: "POST" });

export type NotificationPreferencesPayload = {
  version: 1;
  alerts: Partial<Record<AlertType, AlertChannels>>;
};

export const getNotificationPreferences = async (): Promise<NotificationPreferences> => {
  const res = await api<unknown>("/notifications/preferences");
  if (res && typeof res === "object") {
    const obj = res as Record<string, unknown>;
    const wrapped = obj.preferences && typeof obj.preferences === "object" ? obj.preferences as Record<string, unknown> : {};
    const alerts = obj.alerts ?? wrapped.alerts;
    if (!alerts || typeof alerts !== "object" || Array.isArray(alerts)) throw new Error("Notification preferences are missing from the API response.");
    return {
      version: 1,
      alerts: alerts as Partial<Record<AlertType, AlertChannels>>,
    };
  }
  throw new Error("Notification preferences API returned an invalid response.");
};

export const updateNotificationPreferences = async (
  body: NotificationPreferencesPayload,
): Promise<NotificationPreferences> => {
  await api<unknown>("/notifications/preferences", { method: "PUT", body });
  return getNotificationPreferences();
};

