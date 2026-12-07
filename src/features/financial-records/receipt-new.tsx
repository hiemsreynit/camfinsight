"use client";

import { Fresh } from "@/components/shared/fresh";
import { FormSkeleton } from "./list-skeleton";
import { PageHeader } from "./page-header";
import { ReceiptForm } from "./receipt-form";
import { receiptForm } from "./content";
import { useViewer } from "./use-viewer";

/** /financial-records/receipts/new: the empty form, no file, no reading. The form starts once the user and their branch are known. */
export function ReceiptNew() {
  const viewer = useViewer(null);
  if (!viewer.ready) {
    return (
      <div aria-busy="true" className="flex flex-col gap-6">
        <PageHeader title={receiptForm.newHeading} />
        <FormSkeleton />
      </div>
    );
  }
  return (
    <Fresh>
      <ReceiptForm mode="new" />
    </Fresh>
  );
}
