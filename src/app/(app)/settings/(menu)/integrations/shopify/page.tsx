import type { Metadata } from "next";
import { Suspense } from "react";
import { pageTitles } from "@/features/shopify-integration/content";
import { ShopifyScreen } from "@/features/shopify-integration/shopify-screen";
import { ShopifyFallback } from "@/features/shopify-integration/skeletons";

export const instant = false;

export const metadata: Metadata = { title: pageTitles.shopify };

export default function ShopifyPage() {
  return (
    <Suspense fallback={<ShopifyFallback />}>
      <ShopifyScreen />
    </Suspense>
  );
}
