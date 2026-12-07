import type { Metadata } from "next";
import { Suspense } from "react";
import { BillEdit } from "@/features/financial-records/bill-edit";
import { pageTitles } from "@/features/financial-records/content";

export const instant = false;

export const metadata: Metadata = { title: pageTitles.editBill };

export default function EditBillPage({ params }: PageProps<"/financial-records/bills/[bill_id]/edit">) {
  return (
    <Suspense fallback={null}>
      <Edit params={params} />
    </Suspense>
  );
}

async function Edit({ params }: { params: PageProps<"/financial-records/bills/[bill_id]/edit">["params"] }) {
  const { bill_id } = await params;
  return <BillEdit bill_id={bill_id} />;
}
