import type { Metadata } from "next";
import { Suspense } from "react";
import { pageTitles } from "@/features/profile-and-business/content";
import { SecurityScreen } from "@/features/profile-and-business/security-screen";
import { SettingsFallback } from "@/features/profile-and-business/settings-skeleton";

export const instant = false;

export const metadata: Metadata = { title: pageTitles.security };

export default function SecurityPage() {
  return (
    <Suspense fallback={<SettingsFallback />}>
      <SecurityScreen />
    </Suspense>
  );
}
