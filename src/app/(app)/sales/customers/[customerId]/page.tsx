import type { Metadata } from "next";
import { Suspense } from "react";
import { pageTitles } from "@/features/sales-management/content";
import { CustomerDetails } from "@/features/sales-management/customer-details";

export const instant = false;

export const metadata: Metadata = { title: pageTitles.customerDetails };

export default function CustomerDetailsPage({ params }: PageProps<"/sales/customers/[customerId]">) {
  return (
    <Suspense fallback={null}>
      <Details params={params} />
    </Suspense>
  );
}

async function Details({ params }: { params: PageProps<"/sales/customers/[customerId]">["params"] }) {
  const { customerId } = await params;
  return <CustomerDetails customer_id={customerId} />;
}
