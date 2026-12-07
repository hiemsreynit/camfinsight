import type { Metadata } from "next";
import { Suspense } from "react";
import { pageTitles } from "@/features/financial-records/content";
import { ReceiptDetails } from "@/features/financial-records/receipt-details";

export const instant = false;

export const metadata: Metadata = { title: pageTitles.receipt };

export default function ReceiptPage({ params }: PageProps<"/financial-records/receipts/[receipt_id]">) {
  return (
    <Suspense fallback={null}>
      <Details params={params} />
    </Suspense>
  );
}

async function Details({ params }: { params: PageProps<"/financial-records/receipts/[receipt_id]">["params"] }) {
  const { receipt_id } = await params;
  return <ReceiptDetails receipt_id={receipt_id} />;
}
