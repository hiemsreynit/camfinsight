import type { Metadata } from "next";
import { Suspense } from "react";
import { pageTitles } from "@/features/shopify-integration/content";
import { IntegrationsScreen } from "@/features/shopify-integration/integrations-screen";
import { ShopifyFallback } from "@/features/shopify-integration/skeletons";

export const instant = false;

export const metadata: Metadata = { title: pageTitles.integrations };

export default function IntegrationsPage() {
  return (
    <Suspense fallback={<ShopifyFallback />}>
      <IntegrationsScreen />
    </Suspense>
  );
}
