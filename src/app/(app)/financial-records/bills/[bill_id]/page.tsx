import type { Metadata } from "next";
import { Suspense } from "react";
import { BillDetails } from "@/features/financial-records/bill-details";
import { pageTitles } from "@/features/financial-records/content";

export const instant = false;

export const metadata: Metadata = { title: pageTitles.bill };

export default function BillPage({ params }: PageProps<"/financial-records/bills/[bill_id]">) {
  return (
    <Suspense fallback={null}>
      <Details params={params} />
    </Suspense>
  );
}

async function Details({ params }: { params: PageProps<"/financial-records/bills/[bill_id]">["params"] }) {
  const { bill_id } = await params;
  return <BillDetails bill_id={bill_id} />;
}
