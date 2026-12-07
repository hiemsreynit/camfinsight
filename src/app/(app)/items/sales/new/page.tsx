import type { Metadata } from "next";
import { pageTitles } from "@/features/item-management/content";
import { RecordSale } from "@/features/item-management/sale-form";

export const instant = false;

export const metadata: Metadata = { title: pageTitles.recordSale };

export default function RecordSalePage() {
  return <RecordSale />;
}
