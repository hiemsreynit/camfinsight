import type { Metadata } from "next";
import { Suspense } from "react";
import { pageTitles } from "@/features/sales-management/content";
import { InvoiceDetails } from "@/features/sales-management/invoice-details";

export const instant = false;

export const metadata: Metadata = { title: pageTitles.invoiceDetails };

export default function InvoiceDetailsPage({ params }: PageProps<"/sales/invoices/[invoiceId]">) {
  return (
    <Suspense fallback={null}>
      <Details params={params} />
    </Suspense>
  );
}

async function Details({ params }: { params: PageProps<"/sales/invoices/[invoiceId]">["params"] }) {
  const { invoiceId } = await params;
  return <InvoiceDetails invoice_id={invoiceId} />;
}
