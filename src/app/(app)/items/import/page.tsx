import type { Metadata } from "next";
import { OwnerGate } from "@/components/layout/owner-gate";
import { pageTitles } from "@/features/item-management/content";
import { ImportItems } from "@/features/item-management/import-wizard";

export const metadata: Metadata = { title: pageTitles.importItems };
export const instant = false;

export default function ImportPage() {
  return (
    <OwnerGate area="item_catalog">
      <ImportItems />
    </OwnerGate>
  );
}
