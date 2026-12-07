"use server";

import { revalidatePath } from "next/cache";
import { ApiError } from "@/lib/api/client";
import {
  listNotifications,
  getUnreadCount,
  markNotificationRead,
  markNotificationUnread,
  markAllNotificationsRead,
  getNotificationPreferences,
  updateNotificationPreferences,
  type ListNotificationsParams,
  type NotificationPreferencesPayload,
} from "@/lib/api/notifications";
import type { Notification, NotificationPreferences } from "@/lib/types/notifications";

export type ActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; code: string; message: string; data?: unknown; status: number };

async function runAction<T>(call: () => Promise<T>, pathsToRevalidate: string[] = []): Promise<ActionResult<T>> {
  try {
    const data = await call();
    for (const p of pathsToRevalidate) revalidatePath(p);
    return { ok: true, data };
  } catch (err: unknown) {
    if (err instanceof ApiError) {
      return {
        ok: false,
        code: err.code || "REQUEST_FAILED",
        message: err.message,
        data: err.data,
        status: err.status ?? 400,
      };
    }
    const message = err instanceof Error ? err.message : "An unexpected error occurred";
    return {
      ok: false,
      code: "UNKNOWN_ERROR",
      message,
      status: 500,
    };
  }
}

export async function listNotificationsAction(
  params: ListNotificationsParams = {},
): Promise<ActionResult<{ notifications: Notification[]; total: number }>> {
  return runAction(() => listNotifications(params));
}

export async function getUnreadCountAction(): Promise<ActionResult<number>> {
  return runAction(() => getUnreadCount());
}

export async function markNotificationReadAction(notificationId: string): Promise<ActionResult<void>> {
  return runAction(
    async () => {
      await markNotificationRead(notificationId);
    },
    ["/notifications"],
  );
}

export async function markNotificationUnreadAction(notificationId: string): Promise<ActionResult<void>> {
  return runAction(
    async () => {
      await markNotificationUnread(notificationId);
    },
    ["/notifications"],
  );
}

export async function markAllNotificationsReadAction(): Promise<ActionResult<void>> {
  return runAction(
    async () => {
      await markAllNotificationsRead();
    },
    ["/notifications"],
  );
}

export async function getNotificationPreferencesAction(): Promise<ActionResult<NotificationPreferences>> {
  return runAction(() => getNotificationPreferences());
}

export async function updateNotificationPreferencesAction(
  body: NotificationPreferencesPayload,
): Promise<ActionResult<NotificationPreferences>> {
  return runAction(
    () => updateNotificationPreferences(body),
    ["/notifications/preferences"],
  );
}

