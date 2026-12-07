import type { Metadata } from "next";
import { Suspense } from "react";
import { pageTitles } from "@/features/sales-management/content";
import { PaymentsFallback, PaymentsScreen } from "@/features/sales-management/payments-screen";

export const instant = false;

export const metadata: Metadata = { title: pageTitles.payments };

export default function PaymentsPage() {
  return (
    <Suspense fallback={<PaymentsFallback />}>
      <PaymentsScreen />
    </Suspense>
  );
}
