import type { Metadata } from "next";
import { Suspense } from "react";
import { pageTitles } from "@/features/financial-records/content";
import { BillsFallback, BillsScreen } from "@/features/financial-records/bills-screen";

export const instant = false;

export const metadata: Metadata = { title: pageTitles.bills };

export default function BillsPage() {
  return (
    <Suspense fallback={<BillsFallback />}>
      <BillsScreen />
    </Suspense>
  );
}
