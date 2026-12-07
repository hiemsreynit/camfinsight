import type { Metadata } from "next";
import { Suspense } from "react";
import { pageTitles } from "@/features/dashboard/content";
import { DashboardScreen } from "@/features/dashboard/dashboard-screen";
import { DashboardSkeleton } from "@/features/dashboard/dashboard-skeleton";

export const instant = false;

export const metadata: Metadata = { title: pageTitles.dashboard };

export default function DashboardPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <DashboardScreen />
    </Suspense>
  );
}
