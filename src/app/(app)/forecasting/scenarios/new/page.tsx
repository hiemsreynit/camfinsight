import type { Metadata } from "next";
import { Suspense } from "react";
import { pageTitles } from "@/features/forecasting/content";
import { ForecastSkeleton } from "@/features/forecasting/other-states";
import { ScenarioScreen } from "@/features/forecasting/scenario-builder";

export const metadata: Metadata = { title: pageTitles.newScenario };
export const instant = false;

export default function NewScenarioPage() {
  return (
    <Suspense fallback={<ForecastSkeleton />}>
      <ScenarioScreen />
    </Suspense>
  );
}
