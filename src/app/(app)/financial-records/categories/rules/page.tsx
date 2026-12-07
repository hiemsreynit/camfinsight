import type { Metadata } from "next";
import { Suspense } from "react";
import { pageTitles } from "@/features/financial-records/content";
import { RulesFallback, RulesScreen } from "@/features/financial-records/rules-screen";

export const instant = false;

export const metadata: Metadata = { title: pageTitles.rules };

export default function RulesPage() {
  return (
    <Suspense fallback={<RulesFallback />}>
      <RulesScreen />
    </Suspense>
  );
}
