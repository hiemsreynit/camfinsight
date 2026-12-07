import type { Metadata } from "next";
import { pageTitles } from "@/features/financial-records/content";
import { ReceiptNew } from "@/features/financial-records/receipt-new";

export const instant = false;

export const metadata: Metadata = { title: pageTitles.newReceipt };

export default function NewReceiptPage() {
  return <ReceiptNew />;
}
