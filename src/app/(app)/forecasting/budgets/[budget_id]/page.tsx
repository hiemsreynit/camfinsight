import type { Metadata } from "next";
import { Suspense } from "react";
import { BudgetScreen } from "@/features/forecasting/budget-screen";
import { pageTitles } from "@/features/forecasting/content";
import { ForecastSkeleton } from "@/features/forecasting/other-states";

export const instant = false;

export const metadata: Metadata = { title: pageTitles.budget };

export default function TargetBudgetPage({ params }: PageProps<"/forecasting/budgets/[budget_id]">) {
  return (
    <Suspense fallback={<ForecastSkeleton />}>
      <Budget params={params} />
    </Suspense>
  );
}

async function Budget({ params }: { params: PageProps<"/forecasting/budgets/[budget_id]">["params"] }) {
  const { budget_id } = await params;
  return <BudgetScreen budget_id={budget_id} />;
}
