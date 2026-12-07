import type { Metadata } from "next";
import { Suspense } from "react";
import { pageTitle } from "@/features/webill365-integration/content";
import { WebillScreen } from "@/features/webill365-integration/webill-screen";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = { title: pageTitle };

export const instant = false;

export default function WebillIntegrationsPage() {
  return (
    <Suspense fallback={<Skeleton aria-busy="true" className="h-64 w-full" />}>
      <WebillScreen />
    </Suspense>
  );
}
