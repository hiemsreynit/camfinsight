import type { Metadata } from "next";
import { Suspense } from "react";
import { pageTitles } from "@/features/financial-records/content";
import { ReceiptsFallback, ReceiptsScreen } from "@/features/financial-records/receipts-screen";

export const instant = false;

export const metadata: Metadata = { title: pageTitles.receipts };

export default function ReceiptsPage() {
  return (
    <Suspense fallback={<ReceiptsFallback />}>
      <ReceiptsScreen />
    </Suspense>
  );
}
