"use client";

import { useState } from "react";
import { useFinanceRows } from "@/components/layout/finance-rows-provider";
import { ListFooter } from "@/components/shared/list-footer";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { THIS_MONTH } from "@/lib/finance-figures";
import { formatMonth } from "@/lib/format";
import { useView } from "@/lib/use-view";
import { answers, fill, labels, overview } from "./content";
import { TransactionLine } from "./overview-parts";
import { listMonthTransactions } from "./financial-service";
import { useViewer } from "./use-viewer";

export function MonthTransactionsPanel({ onClose, onOpen }: { onClose: () => void; onOpen: (id: string) => void }) {
  const view = useView();
  const viewer = useViewer(null);
  const { rows: stored } = useFinanceRows();
  const rows = stored;
  const [state, setState] = useState<"loading" | "error" | "ready">("ready");
  const [page, setPage] = useState<string | null>(null);

  const answer = viewer.user ? listMonthTransactions(rows, { user: viewer.user }, { page, page_size: view.params.get("page_size") }) : null;
  const data = answer?.data ?? null;
  const month = formatMonth(`${THIS_MONTH}-01`);

  return (
    <Sheet open onOpenChange={(open) => (open ? undefined : onClose())}>
      <SheetContent side="right" className="gap-4 overflow-y-auto p-5 wrap-anywhere sm:max-w-md" data-slot="month-transactions-panel">
        <SheetHeader className="p-0 pr-12">
          <SheetTitle className="text-base font-semibold">{fill(overview.panelTitle, { month: month.split(" ")[0] })}</SheetTitle>
          <SheetDescription>{fill(overview.panelSub, { n: data?.total ?? 0 })}</SheetDescription>
        </SheetHeader>
        {state === "loading" ? (
          <div aria-busy="true" className="flex flex-col gap-3">
            {Array.from({ length: 6 }, (_, i) => (
              <Skeleton key={i} className="h-12" />
            ))}
          </div>
        ) : state === "error" || !data ? (
          <div role="alert" className="flex flex-col items-start gap-2 text-sm">
            <p className="font-medium">{overview.partFailed}</p>
            <p className="text-muted-foreground">{answers.loadFailedText}</p>
            <Button type="button" variant="outline" className="h-10 px-4" onClick={() => setState("loading")}>
              {labels.tryAgain}
            </Button>
          </div>
        ) : data.total === 0 ? (
          <div className="flex flex-col gap-1 text-sm">
            <p className="font-medium">{fill(overview.panelEmpty.title, { month: month.split(" ")[0] })}</p>
            <p className="text-muted-foreground">{overview.panelEmpty.text}</p>
          </div>
        ) : (
          <>
            <ul aria-label={overview.panelLabel} className="flex flex-col divide-y">
              {data.items.map((t) => (
                <li key={t.transaction_id} data-row={t.transaction_id}>
                  <TransactionLine t={t} categories={rows.categories} onOpen={onOpen} />
                </li>
              ))}
            </ul>
            <ListFooter page={{ total: data.total, page: data.page, page_size: data.page_size }} showing={overview.panelShowing} labels={{ pagination: labels.pagination, previous: labels.previousPage, next: labels.nextPage }} onPageChange={(next) => setPage(String(next))} />
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
