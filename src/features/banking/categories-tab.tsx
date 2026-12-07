"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { PlusIcon } from "lucide-react";
import { FilterMenu } from "@/components/shared/filter-menu";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatMoney } from "@/lib/money";
import { useTransientDialog } from "@/lib/use-transient-dialog";
import { AddRuleDialog } from "./add-rule-dialog";
import { BankingLoad } from "./banking-load";
import { BankingSkeleton } from "./banking-skeleton";
import { categoriesTab, fill, m } from "./content";
import { getCategorySummary, getRules, patchRule } from "./banking-service";
import type { AccountDto } from "./banking-env";
import { currentMonth, monthLabel, monthStart, previousMonth } from "./rules";
import { useBankingMutation, useBankingRead } from "./use-banking-api";

const CategoryDonut = dynamic(() => import("./category-donut"), { ssr: false, loading: () => <Skeleton className="mx-auto h-56 w-56 rounded-full" /> });

export function CategoriesTab({ account }: { account: AccountDto }) {
  const id = account.financial_account_id;
  const currency = account.currency ?? "USD";
  const [direction, setDirection] = useState<"OUT" | "IN">("OUT");
  const months: string[] = [];
  for (let month = previousMonth(currentMonth()); month >= monthStart(account.opening_balance_date); month = previousMonth(month)) months.push(month);
  const [month, setMonth] = useState(months[0] ?? previousMonth(currentMonth()));
  const summary = useBankingRead((env) => getCategorySummary(env, id, { period_month: month, direction }));
  const rules = useBankingRead((env) => getRules(env, { financial_account_id: id }));
  const [adding, setAdding] = useTransientDialog(false);
  const { pending, call } = useBankingMutation();
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
      <section aria-labelledby="breakdown-title" className="flex min-w-0 flex-col gap-4 rounded-xl border bg-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="breakdown-title" className="text-lg font-semibold">
            {fill(categoriesTab.breakdown, { direction: direction === "OUT" ? categoriesTab.moneyOut : categoriesTab.moneyIn })}
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <div role="group" aria-label={categoriesTab.breakdown.replace("{direction} ", "")} className="flex items-center rounded-lg bg-muted p-0.5">
              {(["OUT", "IN"] as const).map((value) => (
                <Button key={value} type="button" variant="ghost" aria-pressed={direction === value} onClick={() => setDirection(value)} className={direction === value ? "h-10 bg-card px-3 shadow-xs" : "h-10 px-3"}>
                  {value === "OUT" ? categoriesTab.moneyOut : categoriesTab.moneyIn}
                </Button>
              ))}
            </div>
            <FilterMenu triggerLabel={monthLabel(month)} value={month} options={months.map((value) => ({ value, label: monthLabel(value) }))} onChange={setMonth} />
          </div>
        </div>
        <BankingLoad read={summary} skeleton={<BankingSkeleton cards={0} rows={4} />}>
          {(data) =>
            data.rows.length === 0 ? (
              <p className="text-sm text-muted-foreground">{categoriesTab.noRows}</p>
            ) : (
              <>
                <CategoryDonut rows={data.rows} total={data.total} currency={currency} />
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{categoriesTab.colCategory}</TableHead>
                      <TableHead className="text-right">{categoriesTab.colCount}</TableHead>
                      <TableHead className="text-right">{categoriesTab.colTotal}</TableHead>
                      <TableHead className="text-right">{categoriesTab.colShare}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.rows.map((row) => (
                      <TableRow key={row.transaction_category_id} data-row={row.transaction_category_id}>
                        <TableCell className="font-medium">{row.category_name}</TableCell>
                        <TableCell className="text-right font-numeric tabular-nums">{row.count}</TableCell>
                        <TableCell className="text-right font-numeric whitespace-nowrap tabular-nums">{formatMoney(row.total, currency)}</TableCell>
                        <TableCell className="text-right font-numeric tabular-nums">{row.share.toFixed(1)}%</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </>
            )
          }
        </BankingLoad>
      </section>
      <section aria-labelledby="rules-title" className="flex min-w-0 flex-col gap-4 rounded-xl border bg-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="rules-title" className="text-lg font-semibold">
            {categoriesTab.rules}
          </h2>
          <Button type="button" className="h-10 px-4" onClick={() => setAdding(true)}>
            <PlusIcon aria-hidden="true" />
            {categoriesTab.addRule}
          </Button>
        </div>
        <p className="text-sm text-muted-foreground">{m.M19}</p>
        <BankingLoad read={rules} skeleton={<BankingSkeleton cards={0} rows={3} />}>
          {(data) =>
            data.length === 0 ? (
              <p className="text-sm text-muted-foreground">{categoriesTab.noRules}</p>
            ) : (
              <ul className="flex flex-col divide-y">
                {data.map((rule) => (
                  <li key={rule.rule_id} data-row={rule.rule_id} className="flex min-h-14 items-center gap-3 py-2">
                    <span className="min-w-0 flex-1 text-sm">
                      {fill(categoriesTab.ruleText, { text: rule.match_text, category: rule.category_name })}
                      {rule.is_learned ? <span className="ml-2 rounded-md bg-accent px-1.5 py-0.5 text-xs font-medium text-accent-foreground">{categoriesTab.learned}</span> : null}
                    </span>
                    <Switch checked={rule.is_active} disabled={pending} aria-label={fill(categoriesTab.ruleSwitch, { text: rule.match_text })} onCheckedChange={(next) => call((env) => patchRule(env, rule.rule_id, { is_active: next }))} />
                  </li>
                ))}
              </ul>
            )
          }
        </BankingLoad>
      </section>
      <AddRuleDialog open={adding} onOpenChange={setAdding} account_id={id} categories={summary.env?.rows.categories ?? []} />
    </div>
  );
}
