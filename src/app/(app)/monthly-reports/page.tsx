import type { Metadata } from "next";
import { Suspense } from "react";
import { pageTitles } from "@/features/monthly-reports/content";
import { MonthlyReportsScreen } from "@/features/monthly-reports/monthly-reports-screen";
import { ReportsSkeleton } from "@/features/monthly-reports/reports-skeleton";

export const instant = false;

export const metadata: Metadata = { title: pageTitles.overview };

export default function MonthlyReportsPage() {
  return (
    <Suspense fallback={<ReportsSkeleton />}>
      <MonthlyReportsScreen />
    </Suspense>
  );
}
