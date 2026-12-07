import type { Metadata } from "next";
import { Suspense } from "react";
import { BusinessScreen } from "@/features/profile-and-business/business-screen";
import { pageTitles } from "@/features/profile-and-business/content";
import { SettingsFallback } from "@/features/profile-and-business/settings-skeleton";

export const instant = false;

export const metadata: Metadata = { title: pageTitles.business };

export default function BusinessPage() {
  return (
    <Suspense fallback={<SettingsFallback />}>
      <BusinessScreen />
    </Suspense>
  );
}
