import type { Metadata } from "next";
import { Suspense } from "react";
import { pageTitles } from "@/features/sales-management/content";
import { ReviewScreen } from "@/features/sales-management/review-screen";

export const instant = false;

export const metadata: Metadata = { title: pageTitles.reviewInvoice };

export default function ReviewInvoicePage({ params }: PageProps<"/sales/invoices/[invoiceId]/review">) {
  return (
    <Suspense fallback={null}>
      <Review params={params} />
    </Suspense>
  );
}

async function Review({ params }: { params: PageProps<"/sales/invoices/[invoiceId]/review">["params"] }) {
  const { invoiceId } = await params;
  return <ReviewScreen invoice_id={invoiceId} />;
}
