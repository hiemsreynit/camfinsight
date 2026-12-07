import type { Metadata } from "next";
import { Suspense } from "react";
import { pageTitles } from "@/features/sales-management/content";
import { InvoicesFallback, InvoicesScreen } from "@/features/sales-management/invoices-screen";

export const instant = false;

export const metadata: Metadata = { title: pageTitles.invoices };

export default function InvoicesPage() {
  return (
    <Suspense fallback={<InvoicesFallback />}>
      <InvoicesScreen />
    </Suspense>
  );
}
