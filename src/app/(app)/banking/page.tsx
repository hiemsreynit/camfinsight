import type { Metadata } from "next";
import { Suspense } from "react";
import { BankingFallback, BankingScreen } from "@/features/banking/banking-screen";
import { pageTitles } from "@/features/banking/content";

export const instant = false;

export const metadata: Metadata = { title: pageTitles.overview };

export default function BankingPage() {
  return (
    <Suspense fallback={<BankingFallback />}>
      <BankingScreen />
    </Suspense>
  );
}
