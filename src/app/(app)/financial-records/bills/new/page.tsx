import type { Metadata } from "next";
import { BillCreate } from "@/features/financial-records/bill-create";
import { pageTitles } from "@/features/financial-records/content";

export const instant = false;

export const metadata: Metadata = { title: pageTitles.newBill };

export default function NewBillPage() {
  return <BillCreate />;
}
