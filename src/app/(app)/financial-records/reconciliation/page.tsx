import type { Metadata } from "next";
import { Suspense } from "react";
import { pageTitles } from "@/features/financial-records/content";
import { ReconciliationFallback, ReconciliationScreen } from "@/features/financial-records/reconciliation-screen";

export const instant = false;

export const metadata: Metadata = { title: pageTitles.reconciliation };

export default function ReconciliationPage() {
  return (
    <Suspense fallback={<ReconciliationFallback />}>
      <ReconciliationScreen />
    </Suspense>
  );
}
