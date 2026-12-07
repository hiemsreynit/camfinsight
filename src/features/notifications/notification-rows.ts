import type { Notification, NotificationPreferences } from "@/lib/types/notifications";

export type NotificationRows = {
  notifications: Notification[];
  many_rows: Notification[];
  notification_preferences: Record<string, NotificationPreferences | null>;
};

/** Key shared by the page and bell while the backend mark-all request is pending. */
export const READ_ALL = "read-all";
