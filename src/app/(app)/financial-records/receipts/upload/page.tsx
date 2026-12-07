import type { Metadata } from "next";
import { pageTitles } from "@/features/financial-records/content";
import { ReceiptUpload } from "@/features/financial-records/receipt-upload";

export const instant = false;

export const metadata: Metadata = { title: pageTitles.uploadReceipt };

export default function UploadReceiptPage() {
  return <ReceiptUpload />;
}
