import type { Metadata } from "next";
import { Suspense } from "react";
import { pageTitles } from "@/features/notifications/content";
import { NotificationsFallback, NotificationsScreen } from "@/features/notifications/notifications-screen";

export const instant = false;

export const metadata: Metadata = { title: pageTitles.notifications };

export default function NotificationsPage() {
  return (
    <Suspense fallback={<NotificationsFallback />}>
      <NotificationsScreen />
    </Suspense>
  );
}
