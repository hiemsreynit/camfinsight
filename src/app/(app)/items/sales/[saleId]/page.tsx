import type { Metadata } from "next";
import { Suspense } from "react";
import { pageTitles } from "@/features/item-management/content";
import { SaleDetails } from "@/features/item-management/sale-details";

export const instant = false;

export const metadata: Metadata = { title: pageTitles.saleDetails };

export default function SaleDetailsPage({ params }: PageProps<"/items/sales/[saleId]">) {
  return (
    <Suspense fallback={null}>
      <Details params={params} />
    </Suspense>
  );
}

async function Details({ params }: { params: PageProps<"/items/sales/[saleId]">["params"] }) {
  const { saleId } = await params;
  return <SaleDetails sale_id={saleId} />;
}
