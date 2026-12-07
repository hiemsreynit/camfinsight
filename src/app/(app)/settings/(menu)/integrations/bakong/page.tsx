import type { Metadata } from "next";
import { Suspense } from "react";
import { BakongScreen } from "@/features/bakong-khqr/bakong-screen";
import { pageTitle } from "@/features/bakong-khqr/content";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = { title: pageTitle };

export const instant = false;

export default function BakongIntegrationsPage() {
  return (
    <Suspense fallback={<Skeleton aria-busy="true" className="h-64 w-full" />}>
      <BakongScreen />
    </Suspense>
  );
}
