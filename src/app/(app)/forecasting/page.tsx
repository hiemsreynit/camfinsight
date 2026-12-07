import type { Metadata } from "next";
import { Suspense } from "react";
import { pageTitles } from "@/features/forecasting/content";
import { ForecastScreen } from "@/features/forecasting/forecast-screen";
import { ForecastSkeleton } from "@/features/forecasting/other-states";

export const metadata: Metadata = { title: pageTitles.forecast };
export const instant = false;

export default function ForecastingPage() {
  return (
    <Suspense fallback={<ForecastSkeleton />}>
      <ForecastScreen />
    </Suspense>
  );
}
