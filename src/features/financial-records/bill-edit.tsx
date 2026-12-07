"use client";

import { useEffect, useState } from "react";
import { Fresh } from "@/components/shared/fresh";
import { NotFoundScreen } from "@/components/shared/not-found-screen";
import { ScreenLoad, type LoadState } from "@/components/shared/screen-load";
import { Skeleton } from "@/components/ui/skeleton";
import { BillForm, valuesFromBill } from "./bill-form";
import { billName } from "./bill-row";
import { answers, billDetails, billForm, billsPage, fill, labels } from "./content";
import { FormSkeleton } from "./list-skeleton";
import { useViewer } from "./use-viewer";
import { getBillAction } from "./actions";
import type { Bill, BillLine, BillPayment } from "@/lib/types/bills";

type BillEditData = { bill: Bill; lines: BillLine[]; payments: BillPayment[]; document: unknown | null };

export function BillEdit({ bill_id }: { bill_id: string }) {
  const viewer = useViewer(null);
  const [detail, setDetail] = useState<BillEditData | null>(null);
  const [load, setLoad] = useState<LoadState>("loading");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    if (viewer.user) {
      getBillAction(bill_id).then((res) => {
        if (!active) return;
        if (res.ok) {
          setDetail(res.data);
          setLoad("ready");
        } else {
          setLoad("error");
        }
      }).catch(() => {
        if (active) setLoad("error");
      });
    }
    return () => {
      active = false;
    };
  }, [viewer.user, bill_id, attempt]);

  if (!viewer.ready || !viewer.user) {
    return (
      <div aria-busy="true" className="flex flex-col gap-6">
        <Skeleton className="h-10 w-72 max-w-full" />
        <FormSkeleton />
      </div>
    );
  }
  if (load === "loading") {
    return <div aria-busy="true" className="flex flex-col gap-6"><Skeleton className="h-10 w-72 max-w-full" /><FormSkeleton /></div>;
  }
  if (load === "error") {
    return <ScreenLoad state="error" skeleton={<FormSkeleton />} errorText={answers.loadFailed} errorHint={answers.loadFailedText} retryLabel={labels.tryAgain} onRetry={() => { setLoad("loading"); setAttempt((value) => value + 1); }}>{null}</ScreenLoad>;
  }
  if (!detail || detail.bill.status === "CANCELLED") return <NotFoundScreen title={billDetails.notFound} href="/financial-records/bills" linkLabel={billDetails.backToBills} />;
  const { bill, lines } = detail;
  const name = billName(bill);
  return (
    <Fresh>
      <BillForm
        key={`${bill.bill_id}-${bill.updated_at}`}
        bill={bill}
        heading={fill(billForm.editTitle, { bill: name })}
        intro={bill.status === "DRAFT" ? billForm.editDraft : billForm.editOpen}
        crumbs={[{ label: labels.financialRecords }, { label: billsPage.heading, href: "/financial-records/bills" }, { label: name, href: `/financial-records/bills/${bill.bill_id}` }, { label: billForm.editBillCrumb }]}
        cancelHref={`/financial-records/bills/${bill.bill_id}`}
        initial={valuesFromBill(bill, lines)}
      />
    </Fresh>
  );
}
