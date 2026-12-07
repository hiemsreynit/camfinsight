import type { Metadata } from "next";
import { Suspense } from "react";
import { pageTitles } from "@/features/profile-and-business/content";
import { ProfileScreen } from "@/features/profile-and-business/profile-screen";
import { SettingsFallback } from "@/features/profile-and-business/settings-skeleton";

export const instant = false;

export const metadata: Metadata = { title: pageTitles.profile };

export default function ProfilePage() {
  return (
    <Suspense fallback={<SettingsFallback />}>
      <ProfileScreen />
    </Suspense>
  );
}
