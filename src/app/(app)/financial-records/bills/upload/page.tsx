import type { Metadata } from "next";
import { BillUpload } from "@/features/financial-records/bill-upload";
import { pageTitles } from "@/features/financial-records/content";

export const instant = false;

export const metadata: Metadata = { title: pageTitles.uploadBill };

export default function UploadBillPage() {
  return <BillUpload />;
}
