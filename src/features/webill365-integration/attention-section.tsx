"use client";

import { AlertCircleIcon } from "lucide-react";
import { useState } from "react";
import { EmptyState } from "@/components/shared/empty-state";
import { Money } from "@/components/shared/money";
import { PendingButton } from "@/components/shared/pending-button";
import { notify } from "@/components/shared/toaster";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDateTime } from "@/lib/format";
import type { WebillPaymentUpdate } from "@/lib/types/integrations";
import { retryPaymentUpdateAction } from "./actions";
import { attention as copy, loadError } from "./content";
import { ListSkeleton } from "./skeletons";
import { useAttentionLoad } from "./use-webill-load";

type Outcome =
  | { kind: "processed" }
  | { kind: "failed"; error_message: string }
  | { kind: "not_failed" }
  | { kind: "refused"; message: string; reload: boolean };

export function AttentionSection({ count, onResolved }: { count: number; onResolved: () => void }) {
  const list = useAttentionLoad({ count });
  const { rows, setRows } = list;
  const [calling, setCalling] = useState(false);
  const [current, setCurrent] = useState<string | null>(null);
  const pending = calling;
  const sorted = [...rows].sort((a, b) => Date.parse(b.received_at) - Date.parse(a.received_at));

  function settle(id: string, outcome: Outcome) {
    setCurrent(null);
    switch (outcome.kind) {
      case "processed":
        setRows((all) => all.filter((row) => row.webill_callback_event_id !== id));
        notify({ title: copy.processed });
        onResolved();
        return;
      case "failed":
        setRows((all) => all.map((row) => (row.webill_callback_event_id === id ? { ...row, error_message: outcome.error_message } : row)));
        return;
      case "not_failed":
        setRows((all) => all.filter((row) => row.webill_callback_event_id !== id));
        notify({ title: copy.notNeeded, tone: "warning" });
        list.reload();
        return;
      case "refused":
        notify({ title: outcome.message, tone: "error" });
        if (outcome.reload) list.reload();
        return;
    }
  }

  function tryAgain(id: string) {
    setCurrent(id);
    setCalling(true);
    void retryPaymentUpdateAction(id).then((answer) => {
      setCalling(false);
      if (answer.ok) {
        settle(id, answer.data.process_status === "FAILED" ? { kind: "failed", error_message: answer.data.error_message ?? "" } : { kind: "processed" });
      } else if (answer.code === "EVENT_NOT_FAILED") {
        settle(id, { kind: "not_failed" });
      } else {
        // A row that is gone (404) means the list is stale; any other refusal keeps the row and says why
        settle(id, { kind: "refused", message: answer.message, reload: answer.code === "NOT_FOUND" });
      }
    });
  }

  if (list.state === "loading") {
    return list.expected ? (
      <div aria-busy="true" data-slot="attention-loading">
        <ListSkeleton />
      </div>
    ) : null;
  }
  if (list.state === "error") {
    return (
      <section aria-labelledby="webill-attention-heading" data-slot="attention" className="flex flex-col gap-3">
        <h3 id="webill-attention-heading" className="text-base font-semibold">
          {copy.heading}
        </h3>
        <div className="rounded-xl border bg-card">
          <EmptyState icon={<AlertCircleIcon />} title={loadError.text}>
            <Button type="button" variant="outline" className="h-10 px-4" onClick={list.retry}>
              {loadError.tryAgain}
            </Button>
          </EmptyState>
        </div>
      </section>
    );
  }
  if (sorted.length === 0) return null;

  const action = (payment: WebillPaymentUpdate) => (
    <PendingButton
      type="button"
      compact
      variant="outline"
      pending={pending && current === payment.webill_callback_event_id}
      disabled={pending}
      onClick={() => tryAgain(payment.webill_callback_event_id)}
    >
      {copy.tryAgain}
    </PendingButton>
  );

  return (
    <section aria-labelledby="webill-attention-heading" data-slot="attention" className="flex flex-col gap-3">
      <h3 id="webill-attention-heading" className="text-base font-semibold">
        {copy.heading}
      </h3>
      <div className="@container overflow-hidden rounded-xl border bg-card">
        <div className="hidden @2xl:block">
          <Table className="[&_tr>*:first-child]:pl-4 [&_tr>*:last-child]:pr-4">
            <TableHeader>
              <TableRow>
                <TableHead scope="col">{copy.time}</TableHead>
                <TableHead scope="col" className="text-right">
                  {copy.amount}
                </TableHead>
                <TableHead scope="col" className="pl-6">
                  {copy.problem}
                </TableHead>
                <TableHead scope="col">
                  <span className="sr-only">{copy.actions}</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sorted.map((payment) => (
                <TableRow key={payment.webill_callback_event_id} data-row={payment.webill_callback_event_id} className="align-top">
                  <TableCell className="whitespace-nowrap text-muted-foreground">{formatDateTime(payment.received_at)}</TableCell>
                  <TableCell className="text-right whitespace-nowrap">
                    <Money amount={payment.amount} currency={payment.currency} />
                  </TableCell>
                  <TableCell className="min-w-40 pl-6 whitespace-normal wrap-anywhere">
                    <p>{copy.problemText}</p>
                    {payment.error_message ? (
                      <p data-field="error_message" className="mt-1 text-muted-foreground">
                        {payment.error_message}
                      </p>
                    ) : null}
                  </TableCell>
                  <TableCell>{action(payment)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <ul className="divide-y @2xl:hidden">
          {sorted.map((payment) => (
            <li key={payment.webill_callback_event_id} data-row={payment.webill_callback_event_id} className="flex flex-col gap-3 p-4 wrap-anywhere">
              <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-sm">
                <dt className="text-muted-foreground">{copy.time}</dt>
                <dd>{formatDateTime(payment.received_at)}</dd>
                <dt className="text-muted-foreground">{copy.amount}</dt>
                <dd>
                  <Money amount={payment.amount} currency={payment.currency} />
                </dd>
                <dt className="text-muted-foreground">{copy.problem}</dt>
                <dd>
                  <p>{copy.problemText}</p>
                  {payment.error_message ? (
                    <p data-field="error_message" className="mt-1 text-muted-foreground">
                      {payment.error_message}
                    </p>
                  ) : null}
                </dd>
              </dl>
              <div className="flex">{action(payment)}</div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
