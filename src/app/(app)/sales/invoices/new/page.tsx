import type { Metadata } from "next";
import { Suspense } from "react";
import { pageTitles } from "@/features/sales-management/content";
import { InvoiceForm } from "@/features/sales-management/invoice-form";

export const instant = false;

export const metadata: Metadata = { title: pageTitles.newInvoice };

export default function NewInvoicePage() {
  return (
    <Suspense fallback={null}>
      <InvoiceForm />
    </Suspense>
  );
}
