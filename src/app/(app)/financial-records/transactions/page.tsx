import type { Metadata } from "next";
import { Suspense } from "react";
import { pageTitles } from "@/features/financial-records/content";
import { TransactionsFallback, TransactionsScreen } from "@/features/financial-records/transactions-screen";

export const instant = false;

export const metadata: Metadata = { title: pageTitles.transactions };

export default function TransactionsPage() {
  return (
    <Suspense fallback={<TransactionsFallback />}>
      <TransactionsScreen />
    </Suspense>
  );
}
