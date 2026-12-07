import type { Metadata } from "next";
import { Suspense } from "react";
import { pageTitles } from "@/features/monthly-reports/content";
import { ReportScreen } from "@/features/monthly-reports/report-screen";
import { ReportsSkeleton } from "@/features/monthly-reports/reports-skeleton";

export const instant = false;

export const metadata: Metadata = { title: pageTitles.report };

export default function ReportPage({ params }: PageProps<"/monthly-reports/[month]">) {
  return (
    <Suspense fallback={<ReportsSkeleton kind="report" heading="" />}>
      <Report params={params} />
    </Suspense>
  );
}

async function Report({ params }: { params: PageProps<"/monthly-reports/[month]">["params"] }) {
  const { month } = await params;
  return <ReportScreen month={month} />;
}
