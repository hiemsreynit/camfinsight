import type { Metadata } from "next";
import { Suspense } from "react";
import { AdvisorFrame } from "@/features/advisor/advisor-frame";
import { AdvisorFallback } from "@/features/advisor/advisor-skeleton";
import { pageTitles } from "@/features/advisor/content";

export const metadata: Metadata = { title: pageTitles.advisor };

export default function AdvisorLayout({ children }: LayoutProps<"/advisor">) {
  return (
    <Suspense fallback={<AdvisorFallback />}>
      <AdvisorFrame>{children}</AdvisorFrame>
    </Suspense>
  );
}
