import type { Metadata } from "next";
import { Suspense } from "react";
import { pageTitles } from "@/features/sales-management/content";
import { CustomersFallback, CustomersScreen } from "@/features/sales-management/customers-screen";

export const instant = false;

export const metadata: Metadata = { title: pageTitles.customers };

export default function CustomersPage() {
  return (
    <Suspense fallback={<CustomersFallback />}>
      <CustomersScreen />
    </Suspense>
  );
}
