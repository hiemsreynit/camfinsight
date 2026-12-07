"use client";

import { useEffect, useState } from "react";
import { Fresh } from "@/components/shared/fresh";
import { clearCarriedFile, peekCarriedFile } from "./carried-file";
import { billForm, billsPage, labels } from "./content";
import { BillForm, blankValues, type CarriedFile } from "./bill-form";
import { FormSkeleton } from "./list-skeleton";
import { PageHeader } from "./page-header";
import { useViewer } from "./use-viewer";

export function BillCreate() {
  const viewer = useViewer(null);
  const [attachment] = useState<CarriedFile | null>(() => peekCarriedFile());
  useEffect(() => {
    clearCarriedFile();
  }, []);
  if (!viewer.ready) {
    return (
      <div aria-busy="true" className="flex flex-col gap-6">
        <PageHeader title={billForm.createHeading} />
        <FormSkeleton />
      </div>
    );
  }
  return (
    <Fresh>
      <BillForm
        heading={billForm.createHeading}
        intro={billForm.createIntro}
        crumbs={[
          { label: labels.financialRecords },
          { label: billsPage.heading, href: "/financial-records/bills" },
          { label: billForm.newBillCrumb },
        ]}
        cancelHref="/financial-records/bills"
        initial={blankValues(viewer.scope.locked ? (viewer.scope.branch_id ?? "") : "")}
        attachment={attachment}
      />
    </Fresh>
  );
}
