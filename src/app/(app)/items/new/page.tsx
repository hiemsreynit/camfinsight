import type { Metadata } from "next";
import { OwnerGate } from "@/components/layout/owner-gate";
import { pageTitles } from "@/features/item-management/content";
import { AddItem } from "@/features/item-management/item-form";

export const metadata: Metadata = { title: pageTitles.addItem };
export const instant = false;

export default function AddItemPage() {
  return (
    <OwnerGate area="item_catalog">
      <AddItem />
    </OwnerGate>
  );
}
