import type { Metadata } from "next";
import { Suspense } from "react";
import { pageTitles } from "@/features/notifications/content";
import { PreferencesFallback, PreferencesScreen } from "@/features/notifications/preferences-screen";

export const instant = false;

export const metadata: Metadata = { title: pageTitles.preferences };

export default function NotificationPreferencesSettingsPage() {
  return (
    <Suspense fallback={<PreferencesFallback />}>
      <PreferencesScreen embedded />
    </Suspense>
  );
}
