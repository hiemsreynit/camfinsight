import type { Metadata } from "next";
import { Suspense } from "react";
import { OwnerGate } from "@/components/layout/owner-gate";
import { pageTitles } from "@/features/item-management/content";
import { EditItem } from "@/features/item-management/item-form";

export const metadata: Metadata = { title: pageTitles.editItem };
export const instant = false;

export default function EditItemPage({ params }: PageProps<"/items/[itemId]/edit">) {
  return (
    <Suspense fallback={null}>
      <Edit params={params} />
    </Suspense>
  );
}

async function Edit({ params }: { params: PageProps<"/items/[itemId]/edit">["params"] }) {
  const { itemId } = await params;
  return (
    <OwnerGate area="item_catalog">
      <EditItem item_id={itemId} />
    </OwnerGate>
  );
}
