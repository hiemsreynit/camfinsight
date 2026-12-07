"use client";

import { SearchXIcon } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { FilterMenu } from "@/components/shared/filter-menu";
import { ListFooter } from "@/components/shared/list-footer";
import { Button } from "@/components/ui/button";
import { formatMoney } from "@/lib/money";
import { useView } from "@/lib/use-view";
import { BankingLoad } from "./banking-load";
import { BankingSkeleton } from "./banking-skeleton";
import { common, details, fill, m, transactionsTab } from "./content";
import { ExportMenu } from "./export-menu";
import { getTransactions, patchTransaction, type TransactionDto, type TransactionList, type TransactionQuery } from "./banking-service";
import { queryOf, UNCATEGORISED } from "./transactions-query";
import { transactionsView } from "./queries";
import { SearchBox } from "./search-box";
import { TransactionsTable } from "./transactions-table";
import { useBankingRead } from "./use-banking-api";
import { useLineActions, type FailedSave } from "./import/shared";
import { monthLabel, currentMonth, previousMonth, monthStart } from "./rules";
import type { AccountDto } from "./banking-env";
import type { TransactionCategory } from "@/lib/types/banking";

const money = (amount: number | null, currency: "USD" | "KHR") => formatMoney(amount, currency);

export function TransactionsTab({ account }: { account: AccountDto }) {
  const view = useView();
  const current = transactionsView(view.params);
  const query = queryOf(current);
  const read = useBankingRead((env) => getTransactions(env, account.financial_account_id, query));
  const { send, pending, busy, failed, retry } = useLineActions({ inline: true });

  function setCategory(t: TransactionDto, category_id: string) {
    send(t.transaction_id, category_id, (env) => patchTransaction(env, t.transaction_id, { transaction_category_id: category_id }));
  }

  return (
    <div className="flex flex-col gap-4">
      <BankingLoad read={read} skeleton={<BankingSkeleton cards={4} rows={6} />}>
        {(data) => <Body account={account} data={data} view={view} current={current} query={query} categories={read.env?.rows.categories ?? []} onCategory={setCategory} pendingId={pending ? busy : null} failed={failed} onRetry={retry} />}
      </BankingLoad>
    </div>
  );
}

function monthOptions(account: AccountDto, defaultMonth: string) {
  const first = monthStart(account.opening_balance_date);
  const months: string[] = [];
  for (let month = currentMonth(); month >= first; month = previousMonth(month)) months.push(month);
  const ordered = [defaultMonth, ...months.filter((month) => month !== defaultMonth)];
  return [...ordered.map((month) => ({ value: month, label: monthLabel(month) })), { value: "all", label: transactionsTab.dateAll }];
}

function Body({
  account,
  data,
  view,
  current,
  query,
  categories,
  onCategory,
  pendingId,
  failed,
  onRetry,
}: {
  account: AccountDto;
  data: TransactionList;
  view: ReturnType<typeof useView>;
  current: ReturnType<typeof transactionsView>;
  query: TransactionQuery;
  categories: TransactionCategory[];
  onCategory: (t: TransactionDto, category_id: string) => void;
  pendingId: string | null;
  failed: Record<string, FailedSave>;
  onRetry: (transaction_id: string) => void;
}) {
  const till = account.account_type === "CASH_TILL";
  const dates = monthOptions(account, data.default_month);
  const dateValue = current.date === undefined ? data.default_month : current.date === null ? "all" : current.date;
  const dateLabel = dates.find((d) => d.value === dateValue)?.label ?? monthLabel(data.default_month);
  const typeOptions = [
    { value: "", label: transactionsTab.typeAll },
    { value: "IN", label: transactionsTab.typeIn },
    { value: "OUT", label: transactionsTab.typeOut },
  ];
  const categoryOptions = [{ value: "", label: transactionsTab.categoryAll }, { value: UNCATEGORISED, label: transactionsTab.categoryUncategorised }, ...categories.map((c) => ({ value: c.transaction_category_id, label: c.category_name }))];
  const triggerOf = (label: string, value: string | null, options: { value: string; label: string }[]) => fill(common.filterTrigger, { label, value: options.find((o) => o.value === (value ?? ""))?.label ?? options[0]?.label ?? "" });
  const reconOptions = [
    { value: "", label: transactionsTab.reconAll },
    { value: "MATCHED", label: details.txMatched },
    { value: "NEEDS_REVIEW", label: details.txNeedsReview },
    { value: "UNMATCHED", label: details.txUnmatched },
  ];
  const filtered = current.q !== "" || current.type !== null || current.category !== null || current.reconciliation !== null;
  const sizes = ["10", "25", "50"];
  return (
    <>
      <div className="flex flex-col gap-3" data-slot="transaction-totals">
        {data.totals_by_currency.map((t) => (
          <div key={t.currency} className="grid grid-cols-2 gap-3 lg:grid-cols-4" data-currency={t.currency}>
            {(
              [
                [transactionsTab.opening, t.opening_balance, "opening"],
                [transactionsTab.credits, t.total_credits, "credits"],
                [transactionsTab.debits, t.total_debits, "debits"],
                [transactionsTab.closing, t.closing_balance, "closing"],
              ] as const
            ).map(([label, amount, key]) => (
              <div key={key} data-figure={key} className="flex min-w-0 flex-col gap-1 rounded-xl border bg-card p-4">
                <span className="text-xs text-muted-foreground">{till ? fill(common.labelCurrency, { label, currency: t.currency }) : label}</span>
                <span className="font-numeric text-lg font-semibold whitespace-nowrap tabular-nums">{money(amount, t.currency)}</span>
              </div>
            ))}
          </div>
        ))}
      </div>
      <div className="flex flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-center">
        <SearchBox label={transactionsTab.search} q={current.q} onSearch={view.setSearch} />
        <div className="flex flex-wrap items-center gap-2">
          <FilterMenu triggerLabel={fill(common.filterTrigger, { label: transactionsTab.date, value: dateLabel })} value={dateValue} options={dates} onChange={(next) => view.set({ date: next === data.default_month ? null : next })} />
          <FilterMenu triggerLabel={triggerOf(transactionsTab.type, current.type, typeOptions)} value={current.type ?? ""} options={typeOptions} onChange={(next) => view.set({ type: next || null })} />
          <FilterMenu triggerLabel={triggerOf(transactionsTab.category, current.category, categoryOptions)} value={current.category ?? ""} options={categoryOptions} onChange={(next) => view.set({ category: next || null })} />
          {till ? null : <FilterMenu triggerLabel={triggerOf(transactionsTab.reconciliation, current.reconciliation, reconOptions)} value={current.reconciliation ?? ""} options={reconOptions} onChange={(next) => view.set({ recon: next || null })} />}
        </div>
        <div className="flex items-center gap-2 lg:ml-auto">
          <FilterMenu triggerLabel={fill(common.filterTrigger, { label: transactionsTab.rowsPerPage, value: current.size })} value={sizes.includes(current.size) ? current.size : "10"} options={sizes.map((value) => ({ value, label: value }))} onChange={(next) => view.set({ size: next === "10" ? null : next })} />
          <ExportMenu id={account.financial_account_id} query={query} total={data.total} />
        </div>
      </div>
      <div className="rounded-xl border bg-card">
        {data.rows.length === 0 ? (
          <EmptyState icon={<SearchXIcon />} title={m.M30NoTransactions}>
            {filtered ? (
              <Button type="button" variant="outline" className="h-10 px-4" onClick={() => view.set({ q: null, type: null, category: null, recon: null })}>
                {transactionsTab.clearFilters}
              </Button>
            ) : null}
          </EmptyState>
        ) : (
          <>
            <TransactionsTable rows={data.rows} till={till} categories={categories} onCategory={onCategory} pendingId={pendingId} failed={failed} onRetry={onRetry} />
            <ListFooter page={data} showing={transactionsTab.showing} labels={{ pagination: common.pagination, previous: common.previous, next: common.next }} onPageChange={view.setPage} />
          </>
        )}
      </div>
    </>
  );
}

