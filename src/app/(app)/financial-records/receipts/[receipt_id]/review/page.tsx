import { redirect } from "next/navigation";

export const instant = false;

/** The review page of an earlier version: a receipt now has one page for every status */
export default async function ReviewReceiptPage({ params }: PageProps<"/financial-records/receipts/[receipt_id]/review">) {
  const { receipt_id } = await params;
  redirect(`/financial-records/receipts/${receipt_id}`);
}
