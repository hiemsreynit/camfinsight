import type { Metadata } from "next";
import { Suspense } from "react";
import { AdjustmentsFallback, AdjustmentsList } from "@/features/item-management/adjustments-list";
import { pageTitles } from "@/features/item-management/content";

export const instant = false;

export const metadata: Metadata = { title: pageTitles.adjustments };

export default function AdjustmentsPage() {
  return (
    <Suspense fallback={<AdjustmentsFallback />}>
      <AdjustmentsList />
    </Suspense>
  );
}
