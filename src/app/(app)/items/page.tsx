import type { Metadata } from "next";
import { Suspense } from "react";
import { pageTitles } from "@/features/item-management/content";
import { ItemsFallback, ItemsScreen } from "@/features/item-management/items-screen";

export const instant = false;

export const metadata: Metadata = { title: pageTitles.items };

export default function ItemsPage() {
  return (
    <Suspense fallback={<ItemsFallback />}>
      <ItemsScreen />
    </Suspense>
  );
}
