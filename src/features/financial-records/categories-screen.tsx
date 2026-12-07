"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ListChecksIcon, LockIcon, PencilIcon, PlusIcon } from "lucide-react";
import { useFinanceRows } from "@/components/layout/finance-rows-provider";
import { EmptyState } from "@/components/shared/empty-state";
import { ScreenLoad, type LoadState } from "@/components/shared/screen-load";
import { SearchBox } from "@/components/shared/search-box";
import { Button, buttonVariants } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { formatDateRange, formatMonth, formatMonthShort } from "@/lib/format";
import { THIS_MONTH } from "@/lib/finance-figures";
import { lastDayOf } from "@/lib/format";
import { useFocusOnArrival } from "@/lib/use-focus";
import { useTransientDialog } from "@/lib/use-transient-dialog";
import { useView } from "@/lib/use-view";
import { cn } from "@/lib/utils";
import { CategoryDetailDialog } from "./category-detail-dialog";
import { TurnOffCategoryDialog } from "./category-dialogs";
import { answers, categoriesPage, fill, labels } from "./content";
import { CreateCategoryDialog } from "./create-category-dialog";
import { ListSkeleton } from "./list-skeleton";
import { PageHeader } from "./page-header";
import { TableFootnote } from "./table-footnote";
import { updateCategory, type CategoryItem } from "./financial-service";
import { useFinanceCall } from "./use-finance-call";
import { useViewer } from "./use-viewer";
import { getFinancialCategoryAction, listFinancialCategoriesAction } from "./actions";
import type { FinancialCategoryDetail } from "@/lib/types/financial-categories";

const DOT: Record<string, string> = { blue: "bg-primary", teal: "bg-highlight", orange: "bg-chart-expense", sky: "bg-chart-2", green: "bg-success", pink: "bg-chart-5", grey: "bg-muted-foreground" };
export const dotOf = (color: string) => DOT[color] ?? "bg-muted-foreground";

export function CategoriesScreen() {
  const root = useFocusOnArrival();
  const view = useView();
  const viewer = useViewer(null);
  const { rows: stored, update } = useFinanceRows();
  const rows = stored;
  const [loadState, setLoadState] = useState<LoadState>("loading");
  const [loadFailure, setLoadFailure] = useState<{ code: string; status: number; message: string } | null>(null);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [categoryStats, setCategoryStats] = useState<Record<string, FinancialCategoryDetail>>({});
  const [statsUnavailable, setStatsUnavailable] = useState(false);
  const [statsFailure, setStatsFailure] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [add, setAdd] = useTransientDialog();
  const requestKey = `${viewer.user?.user_id ?? "anonymous"}:${attempt}`;

  useEffect(() => {
    let active = true;
    if (!viewer.user) return;
    void (async () => {
      try {
        const res = await listFinancialCategoriesAction();
        if (!active) return;
        if (!res.ok) {
          setLoadedKey(requestKey);
          setLoadFailure({ code: res.code, status: res.status, message: res.message });
          setLoadState("error");
          return;
        }
        update((prev) => ({ ...prev, categories: res.data }));
        setLoadFailure(null);
        if (viewer.canManageCategories) {
          const details = await Promise.all(res.data.map((category) => getFinancialCategoryAction(category.category_id, THIS_MONTH)));
          if (!active) return;
          const nextStats: Record<string, FinancialCategoryDetail> = {};
          details.forEach((detail) => {
            if (detail.ok) nextStats[detail.data.category.category_id] = detail.data;
          });
          setCategoryStats(nextStats);
          setStatsUnavailable(details.some((detail) => !detail.ok));
          const firstFailure = details.find((detail) => !detail.ok);
          setStatsFailure(firstFailure && !firstFailure.ok
            ? `Category detail API request failed (${firstFailure.code}${firstFailure.status > 0 ? `, HTTP ${firstFailure.status}` : ""}): ${firstFailure.message}`
            : null);
        } else {
          setCategoryStats({});
          setStatsUnavailable(true);
          setStatsFailure(null);
        }
        setLoadedKey(requestKey);
        setLoadState("ready");
      } catch (error) {
        if (!active) return;
        setLoadedKey(requestKey);
        setLoadFailure({ code: "UNEXPECTED_ERROR", status: 0, message: error instanceof Error ? error.message : answers.loadFailedText });
        setLoadState("error");
      }
    })();
    return () => {
      active = false;
    };
  }, [viewer.user, viewer.canManageCategories, update, requestKey]);
  return (
    <div ref={root} className="flex flex-col gap-6">
      <PageHeader
        title={categoriesPage.heading}
        subtitle={categoriesPage.subtitle}
        actions={
          <>
            {viewer.canManageCategories ? (
              <>
                <Link href="/financial-records/categories/rules" className={cn(buttonVariants({ variant: "outline" }), "h-10 gap-2 px-4")}>
                  <ListChecksIcon aria-hidden="true" className="size-4" />
                  {categoriesPage.manageRules}
                </Link>
                <Button type="button" className="h-10 gap-2 px-4" onClick={() => setAdd(true)}>
                  <PlusIcon aria-hidden="true" className="size-4" />
                  {categoriesPage.add.replace("+ ", "")}
                </Button>
              </>
            ) : null}
          </>
        }
      />
      <ScreenLoad
        state={!viewer.ready || loadedKey !== requestKey ? "loading" : loadState}
        skeleton={<ListSkeleton cards={3} rows={4} />}
        errorText={answers.loadFailed}
        errorHint={loadFailure
          ? `Categories API request failed (${loadFailure.code}${loadFailure.status > 0 ? `, HTTP ${loadFailure.status}` : ""}): ${loadFailure.message}. ${answers.loadFailedText}`
          : answers.loadFailedText}
        retryLabel={labels.tryAgain}
        onRetry={() => {
          setAttempt((value) => value + 1);
        }}
      >
        {viewer.user ? (
          <Panel
            categories={rows.categories.map((category): CategoryItem => {
              const stats = categoryStats[category.category_id];
              return {
                ...category,
                used_in_month: stats?.used_in_month ?? null,
                used_all_time: stats?.used_all_time ?? null,
                used_by: stats?.used_all_time ?? null,
                rule_count: stats?.rule_count ?? null,
              };
            })}
            statsUnavailable={statsUnavailable}
            statsFailure={statsFailure}
            q={view.params.get("q") ?? ""}
            onSearch={view.setSearch}
            canManage={viewer.canManageCategories}
          />
        ) : null}
      </ScreenLoad>
      {add ? <CreateCategoryDialog open mode="page" onClose={() => setAdd(false)} onCreated={() => setAttempt((value) => value + 1)} /> : null}
    </div>
  );
}

type Dialog = { kind: "off"; id: string } | { kind: "detail"; id: string } | null;

function Panel({ categories, statsUnavailable, statsFailure, q, onSearch, canManage }: { categories: CategoryItem[]; statsUnavailable: boolean; statsFailure: string | null; q: string; onSearch: (text: string) => void; canManage: boolean }) {
  const call = useFinanceCall();
  const [dialog, setDialog] = useTransientDialog<Dialog>(null);
  const needle = q.trim().toLocaleLowerCase();
  const items = categories.filter((category) => needle === "" || category.category_name.toLocaleLowerCase().includes(needle));
  const month = formatMonthShort(THIS_MONTH).split(" ")[0];
  const range = formatDateRange(`${THIS_MONTH}-01T12:00:00+07:00`, `${lastDayOf(THIS_MONTH)}T12:00:00+07:00`);
  const groups = [
    { type: "INCOME" as const, copy: categoriesPage.income },
    { type: "EXPENSE" as const, copy: categoriesPage.expense },
    { type: "SYSTEM" as const, copy: categoriesPage.system },
  ];
  const monthCount = (type: "INCOME" | "EXPENSE") => {
    const group = categories.filter((category) => category.category_type === type);
    if (group.some((category) => category.used_in_month === null)) return null;
    return group.reduce((sum, category) => sum + (category.used_in_month ?? 0), 0);
  };
  const current = dialog && "id" in dialog ? items.find((item) => item.category_id === dialog.id) : undefined;
  const toggle = (item: CategoryItem, on: boolean) => {
    if (!on) setDialog({ kind: "off", id: item.category_id });
    else call.run(`toggle-${item.category_id}`, (current_rows, caller) => updateCategory(current_rows, caller, item.category_id, { is_active: true }), { refreshBanking: false });
  };

  const present = new Set(items.map((item) => item.category_type));
  const two = (present.has("INCOME") || present.has("SYSTEM")) && present.has("EXPENSE");
  const placement: Record<"INCOME" | "EXPENSE" | "SYSTEM", string> = {
    INCOME: two ? "xl:col-start-1" : "xl:col-span-2",
    EXPENSE: two ? "xl:col-start-2 xl:row-span-2 xl:row-start-1" : "xl:col-span-2",
    SYSTEM: two ? "xl:col-start-1" : "xl:col-span-2",
  };

  return (
    <>
      <SearchBox label={categoriesPage.search} q={q} onSearch={onSearch} />
      {items.length === 0 ? (
        <section className="rounded-xl border bg-card">
          <EmptyState title={categoriesPage.noMatch.title} text={fill(categoriesPage.noMatch.text, { search: q.trim() })}>
            <Button type="button" variant="outline" className="h-10 px-4" onClick={() => onSearch("")}>
              {labels.clearSearch}
            </Button>
          </EmptyState>
        </section>
      ) : (
        <div className="grid items-start gap-6 xl:grid-cols-2 xl:grid-rows-[auto_1fr]">
          {groups.map(({ type, copy }) => {
            const groupItems = items.filter((item) => item.category_type === type);
            if (groupItems.length === 0) return null;
            const groupCount = monthCount(type === "SYSTEM" ? "INCOME" : type);
            return (
              <section key={type} data-slot="category-card" data-type={type} className={cn("min-w-0 rounded-xl border bg-card", placement[type])}>
                <div className="flex flex-wrap items-start justify-between gap-3 p-5 pb-4">
                  <div>
                    <h2 className="text-base font-semibold">{copy.title}</h2>
                    <p className="text-sm text-muted-foreground">{type === "SYSTEM" ? copy.sub : (groupCount === null ? categoriesPage.metricsUnavailableShort : fill(copy.sub, { n: groupCount, month: formatMonth(THIS_MONTH).split(" ")[0] }))}</p>
                  </div>
                </div>
                <div className="relative overflow-x-auto">
                  <table className="w-full sm:min-w-[26rem] text-sm">
                    <thead>
                      <tr className="border-y bg-muted/40 text-left text-xs text-muted-foreground sm:whitespace-nowrap">
                        <th scope="col" className="px-3 py-2.5 font-medium sm:px-5">{categoriesPage.columnCategory}</th>
                        <th scope="col" className="px-1 sm:px-3 py-2.5 text-right font-medium">{fill(categoriesPage.columnUsed, { month })}</th>
                        <th scope="col" className="px-1 sm:px-3 py-2.5 text-right font-medium">{categoriesPage.columnRules}</th>
                        <th scope="col" className="px-1 sm:px-3 py-2.5 font-medium">{categoriesPage.columnActive}</th>
                        <th scope="col" className="w-14 px-1 sm:px-3 py-2.5"><span className="sr-only">{categoriesPage.sheet.edit}</span></th>
                      </tr>
                    </thead>
                    <tbody>
                      {groupItems.map((item) => (
                        <tr key={item.category_id} data-row={item.category_id} className="border-b last:border-b-0">
                          <td className="px-3 py-2 sm:px-5">
                            <span className="flex items-start gap-2 break-words">
                              <span aria-hidden="true" className={cn("mt-1.5 size-2.5 shrink-0 rounded-full", dotOf(item.color))} />
                              <span className="flex flex-col">
                                <span className="font-medium">{item.category_name}</span>
                                {item.is_system ? <span className="text-xs text-muted-foreground">{categoriesPage.systemSubs[item.category_name as keyof typeof categoriesPage.systemSubs]}</span> : null}
                              </span>
                            </span>
                          </td>
                          <td className="px-1 sm:px-3 py-2 text-right font-numeric tabular-nums">{item.used_in_month ?? "—"}</td>
                          <td className="px-1 sm:px-3 py-2 text-right font-numeric tabular-nums">{item.rule_count ?? "—"}</td>
                          <td className="px-1 sm:px-3 py-2">
                            {item.is_system ? (
                              <Switch checked disabled aria-label={fill(categoriesPage.toggleLabel, { name: item.category_name })} />
                            ) : (
                              <Switch checked={item.is_active} disabled={!canManage || call.isPending(`toggle-${item.category_id}`)} aria-label={fill(categoriesPage.toggleLabel, { name: item.category_name })} onCheckedChange={(on) => toggle(item, on)} />
                            )}
                          </td>
                          <td className="px-1 sm:px-3 py-2">
                            {item.is_system || !canManage ? (
                              canManage ? (
                              <Button type="button" variant="ghost" size="icon" data-slot="locked" className="size-10 text-muted-foreground" aria-label={fill(categoriesPage.sheet.lockedLabel, { name: item.category_name })} onClick={() => setDialog({ kind: "detail", id: item.category_id })}>
                                <LockIcon aria-hidden="true" className="size-3.5" />
                              </Button>
                              ) : <span aria-hidden="true" className="inline-block size-10" />
                            ) : (
                              <Button type="button" variant="ghost" size="icon" className="size-10" aria-label={fill(categoriesPage.editLabel, { name: item.category_name })} onClick={() => setDialog({ kind: "detail", id: item.category_id })}>
                                <PencilIcon aria-hidden="true" />
                              </Button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            );
          })}
        </div>
      )}
      {statsUnavailable ? <p role="status" className="text-sm text-muted-foreground">{categoriesPage.metricsUnavailable}{statsFailure ? ` ${statsFailure}` : ""}</p> : null}
      {!statsUnavailable && categories.length > 0 ? <TableFootnote>{fill(categoriesPage.footnote, { month, n: categories.reduce((sum, item) => sum + (item.used_in_month ?? 0), 0), range, a: categories.filter((item) => item.category_type !== "SYSTEM").reduce((sum, item) => sum + (item.used_in_month ?? 0), 0), b: categories.filter((item) => item.category_name.toLocaleLowerCase() === "transfer").reduce((sum, item) => sum + (item.used_in_month ?? 0), 0), c: categories.filter((item) => ["uncategorised", "uncategorized"].includes(item.category_name.toLocaleLowerCase())).reduce((sum, item) => sum + (item.used_in_month ?? 0), 0) })}</TableFootnote> : null}

      {dialog?.kind === "off" && current ? <TurnOffCategoryDialog category={current} onClose={() => setDialog(null)} /> : null}
      {dialog?.kind === "detail" && current ? <CategoryDetailDialog category={current} onClose={() => setDialog(null)} /> : null}
    </>
  );
}

export function CategoriesFallback() {
  return (
    <div className="flex flex-col gap-6">
      <h1 tabIndex={-1} className="text-2xl font-semibold outline-none">
        {categoriesPage.heading}
      </h1>
      <ListSkeleton cards={3} rows={4} />
    </div>
  );
}
