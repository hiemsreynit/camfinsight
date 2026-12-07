import type { Metadata } from "next";
import { Suspense } from "react";
import { pageTitles } from "@/features/sales-management/content";
import { InvoiceForm } from "@/features/sales-management/invoice-form";

export const instant = false;

export const metadata: Metadata = { title: pageTitles.editInvoice };

export default function EditInvoicePage({ params }: PageProps<"/sales/invoices/[invoiceId]/edit">) {
  return (
    <Suspense fallback={null}>
      <Edit params={params} />
    </Suspense>
  );
}

async function Edit({ params }: { params: PageProps<"/sales/invoices/[invoiceId]/edit">["params"] }) {
  const { invoiceId } = await params;
  return <InvoiceForm invoice_id={invoiceId} />;
}
