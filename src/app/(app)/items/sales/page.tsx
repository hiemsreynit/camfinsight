import type { Metadata } from "next";
import { Suspense } from "react";
import { pageTitles } from "@/features/item-management/content";
import { SalesFallback, SalesList } from "@/features/item-management/sales-list";

export const instant = false;

export const metadata: Metadata = { title: pageTitles.sales };

export default function SalesPage() {
  return (
    <Suspense fallback={<SalesFallback />}>
      <SalesList />
    </Suspense>
  );
}
