import type { Metadata } from "next";
import { Suspense } from "react";
import { pageTitles } from "@/features/item-management/content";
import { ItemDetails } from "@/features/item-management/item-details";

export const instant = false;

export const metadata: Metadata = { title: pageTitles.itemDetails };

export default function ItemDetailsPage({ params }: PageProps<"/items/[itemId]">) {
  return (
    <Suspense fallback={null}>
      <Details params={params} />
    </Suspense>
  );
}

async function Details({ params }: { params: PageProps<"/items/[itemId]">["params"] }) {
  const { itemId } = await params;
  return <ItemDetails item_id={itemId} />;
}
