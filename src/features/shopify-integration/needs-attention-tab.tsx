"use client";

import { Field } from "@base-ui/react/field";
import { useEffect } from "react";
import { CheckCircle2Icon } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { PendingButton } from "@/components/shared/pending-button";
import { ScreenLoad } from "@/components/shared/screen-load";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ListFooter } from "@/components/shared/list-footer";
import { PAGE_SIZE } from "@/lib/page-size";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDate } from "@/lib/format";
import type { ShopifyOrderRecord } from "@/lib/types/integrations";
import { columns, emptyList, labels, loadError, picker, recordActions } from "./content";
import { labels as listLabels } from "@/features/item-management/content";
import { needsAttentionCount, needsAttentionRecords, shopifyStores } from "./integration-rows";
import { useIntegrationRows, useStoreBranches } from "./integration-rows-provider";
import { LinkItemDialog } from "./link-item-dialog";
import { formatRecordTotal, orderText, problemText } from "./record-text";
import { RejectDialog } from "./reject-dialog";
import { RECORD_ACTIONS, type RecordAction } from "./rules";
import { ListSkeleton } from "./skeletons";
import { StoreCard } from "./store-card";
import { TryAllNotice, type TryAllState } from "./try-all-notice";
import { useIntegrationsLoad, useRecordsLoad } from "./use-integrations-load";
import { useRecordActions } from "./use-record-actions";

export function NeedsAttentionTab({ onDone, tryAll, setTryAll }: { onDone: () => void; tryAll: TryAllState; setTryAll: (state: TryAllState) => void }) {
  const load = useIntegrationsLoad();
  const { rows, backend } = useIntegrationRows();
  const allBranches = useStoreBranches();
  const actions = useRecordActions({ onDone });
  const stores = shopifyStores(rows);
  const wanted = load.view.params.get("store");
  const selected = stores.find((store) => store.integration_id === wanted) ?? stores[0];
  const allRecords = selected ? needsAttentionRecords(rows, selected.integration_id) : [];
  // Against the service the rows held are the page read; without one they are all of them, paged here
  const records = backend ? allRecords : allRecords.slice((Math.max(1, Number(load.view.params.get("page")) || 1) - 1) * PAGE_SIZE, Math.max(1, Number(load.view.params.get("page")) || 1) * PAGE_SIZE);
  const pageParam = Math.max(1, Number(load.view.params.get("page")) || 1);
  const recordLoad = useRecordsLoad(selected?.integration_id, pageParam);
  const total = backend ? (recordLoad.total ?? records.length) : records.length;
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(pageParam, pageCount);
  // The last order of the last page was dealt with: go back to the page that still has orders
  useEffect(() => {
    if (backend && recordLoad.state === "ready" && pageParam > pageCount) load.view.setPage(pageCount);
  }, [backend, recordLoad.state, pageParam, pageCount, load.view]);
  const listState = backend && load.state === "ready" ? recordLoad.state : load.state;
  const retryList = backend && load.state === "ready" ? recordLoad.retry : load.retry;
  const branchName = (branch_id: string) => allBranches.find((branch) => branch.branch_id === branch_id)?.branch_name ?? "";
  const options = stores.map((store) => ({ value: store.integration_id, label: store.shop_domain ?? "" }));

  return (
    <div className="flex flex-col gap-4" data-screen="needs-attention">
      {stores.length > 1 && selected ? (
        <Field.Root name="store" className="flex max-w-md min-w-0 flex-col items-stretch gap-1.5">
          <Field.Label className="text-sm font-medium">{picker.store}</Field.Label>
          <Select value={selected.integration_id} items={options} onValueChange={(next) => {
              setTryAll(null);
              load.view.set({ store: String(next ?? "") });
            }}>
            <SelectTrigger data-size="field" className="h-10 w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent alignItemWithTrigger={false}>
              {options.map((option) => (
                <SelectItem key={option.value} value={option.value} className="min-h-10">
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field.Root>
      ) : null}
      {selected ? (
        <StoreCard integration={selected} branchName={branchName(selected.branch_id)} count={needsAttentionCount(rows, selected.integration_id)} mode="readonly" />
      ) : null}
      {selected && (tryAll?.integration_id === selected.integration_id || needsAttentionCount(rows, selected.integration_id) > 0) ? (
        <TryAllNotice
          always={tryAll?.integration_id !== selected.integration_id}
          state={tryAll?.integration_id === selected.integration_id ? tryAll : { integration_id: selected.integration_id, count: needsAttentionCount(rows, selected.integration_id) }}
          onDone={() => {
            setTryAll(null);
            onDone();
          }}
        />
      ) : null}
      <ScreenLoad state={listState} skeleton={<ListSkeleton />} errorText={loadError.text} retryLabel={loadError.tryAgain} onRetry={retryList}>
        {records.length === 0 ? (
          <div className="rounded-xl border bg-card">
            <EmptyState icon={<CheckCircle2Icon />} title={emptyList.text} />
          </div>
        ) : (
          <div className="@container overflow-hidden rounded-xl border bg-card" data-slot="records">
            <div className="hidden @2xl:block">
              <Table className="[&_tr>*:first-child]:pl-4 [&_tr>*:last-child]:pr-4">
                <TableHeader>
                  <TableRow>
                    <TableHead scope="col">{columns.order}</TableHead>
                    <TableHead scope="col">{columns.date}</TableHead>
                    <TableHead scope="col" className="text-right">
                      {columns.total}
                    </TableHead>
                    <TableHead scope="col" className="pl-4">
                      {columns.problem}
                    </TableHead>
                    <TableHead scope="col">
                      <span className="sr-only">{labels.actions}</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {records.map((record) => (
                    <TableRow key={record.shopify_order_record_id} data-row={record.shopify_order_record_id} className="align-top">
                      <TableCell className="font-medium whitespace-nowrap">{orderText(record)}</TableCell>
                      <TableCell className="whitespace-nowrap text-muted-foreground">{formatDate(record.processed_at)}</TableCell>
                      <TableCell className="text-right whitespace-nowrap">
                        <span className="font-numeric tabular-nums">{formatRecordTotal(record.total_amount, record.currency)}</span>
                      </TableCell>
                      <TableCell className="min-w-40 pl-4 whitespace-normal wrap-anywhere">{problemText(record)}</TableCell>
                      <TableCell className="w-60 min-w-60 pr-4">
                        <RowActions record={record} actions={actions} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <ul className="divide-y @2xl:hidden">
              {records.map((record) => (
                <li key={record.shopify_order_record_id} data-row={record.shopify_order_record_id} className="flex flex-col gap-3 p-4 wrap-anywhere">
                  <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-sm">
                    <dt className="text-muted-foreground">{columns.order}</dt>
                    <dd className="font-medium">{orderText(record)}</dd>
                    <dt className="text-muted-foreground">{columns.date}</dt>
                    <dd>{formatDate(record.processed_at)}</dd>
                    <dt className="text-muted-foreground">{columns.total}</dt>
                    <dd>
                      <span className="font-numeric tabular-nums">{formatRecordTotal(record.total_amount, record.currency)}</span>
                    </dd>
                    <dt className="text-muted-foreground">{columns.problem}</dt>
                    <dd>{problemText(record)}</dd>
                  </dl>
                  <RowActions record={record} actions={actions} />
                </li>
              ))}
            </ul>
            <ListFooter
              page={{ total, page, page_size: PAGE_SIZE }}
              showing={emptyList.showing}
              labels={{ pagination: listLabels.pagination, previous: listLabels.previousPage, next: listLabels.nextPage }}
              onPageChange={load.view.setPage}
            />
          </div>
        )}
      </ScreenLoad>
      <LinkItemDialog
        state={actions.linkState}
        onClose={actions.closeLink}
        onLinked={(answer) => setTryAll(selected && answer.other_unmatched_count > 0 ? { integration_id: selected.integration_id, count: answer.other_unmatched_count } : null)}
      />
      <RejectDialog state={actions.dialog} pending={actions.busy} onClose={actions.closeDialog} onConfirm={actions.confirmReject} />
    </div>
  );
}

const LABEL: Record<RecordAction, string> = { link: recordActions.link, retry: recordActions.retry, reject: recordActions.reject, handle: recordActions.handle };

function RowActions({ record, actions }: { record: ShopifyOrderRecord; actions: ReturnType<typeof useRecordActions> }) {
  const id = record.shopify_order_record_id;
  const offered = record.problem_code ? RECORD_ACTIONS[record.problem_code] : [];
  const withLink = offered.includes("link");
  return (
    <div className="flex flex-wrap gap-2">
      {offered.map((action) =>
        action === "reject" ? (
          <Button key={action} type="button" variant="outline" className="h-10 px-4" disabled={actions.busy} onClick={(event) => actions.askReject(id, event.currentTarget)}>
            {LABEL[action]}
          </Button>
        ) : (
          <PendingButton
            key={action}
            type="button"
            compact
            variant={action === "link" || (action === "retry" && !withLink) ? "default" : "outline"}
            pending={actions.isPending(id, action)}
            disabled={actions.busy}
            onClick={(event) =>
              action === "link" ? actions.link(record, event.currentTarget) : action === "retry" ? actions.retry(id) : actions.handle(id)
            }
          >
            {LABEL[action]}
          </PendingButton>
        ),
      )}
    </div>
  );
}
