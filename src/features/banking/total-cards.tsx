import { BanknoteIcon, LandmarkIcon } from "lucide-react";
import { formatList, formatTime } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import type { Currency } from "@/lib/types/financial-accounts";
import { cn } from "@/lib/utils";
import { common, fill, overview } from "./content";
import type { OverviewData, Total } from "./banking-service";

function recorded(total: Total): string {
  const { USD, KHR } = total.per_currency;
  if (USD !== 0 && KHR !== 0) return fill(overview.recorded, { usd: formatMoney(USD, "USD"), khr: formatMoney(KHR, "KHR") });
  return fill(overview.recordedOne, { amount: KHR !== 0 ? formatMoney(KHR, "KHR") : formatMoney(USD, "USD") });
}

function Card({ title, total, display, icon, lines, primary = false, testId }: { title: string; total: Total; display: Currency; icon?: React.ReactNode; lines: string[]; primary?: boolean; testId: string }) {
  return (
    <div data-slot="total-card" data-card={testId} className={cn("flex min-w-0 flex-col gap-3 rounded-xl border p-5", primary ? "border-transparent bg-primary text-primary-foreground" : "bg-card text-card-foreground")}>
      <div className="flex items-start justify-between gap-3">
        <p className={cn("text-sm", primary ? "text-primary-foreground/80" : "text-muted-foreground")}>{title}</p>
        {icon ? (
          <span aria-hidden="true" className={cn("flex size-8 shrink-0 items-center justify-center rounded-lg [&_svg]:size-4", primary ? "bg-primary-foreground/15" : "bg-accent text-accent-foreground")}>
            {icon}
          </span>
        ) : null}
      </div>
      <p className="flex items-baseline gap-1.5 whitespace-nowrap">
        <span className="font-numeric text-3xl font-semibold tabular-nums">{total.amount === null ? common.noFigure : formatMoney(total.amount, display)}</span>
        <span className={cn("text-xs font-medium", primary ? "text-primary-foreground/80" : "text-muted-foreground")}>{display}</span>
      </p>
      {lines.map((line) => (
        <p key={line} className={cn("font-numeric text-xs tabular-nums", primary ? "text-primary-foreground/80" : "text-muted-foreground")}>
          {line}
        </p>
      ))}
    </div>
  );
}

export function TotalCards({ data, display }: { data: OverviewData; display: Currency }) {
  const totals = data.totals!;
  const other: Currency = display === "USD" ? "KHR" : "USD";
  const conversion = totals.total.other_currency_amount === null ? common.noFigure : formatMoney(totals.total.other_currency_amount, other);
  const providers = (total: Total) => formatList(total.providers);
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
      <Card
        testId="total"
        primary
        display={display}
        title={overview.totalCash}
        total={totals.total}
        lines={[fill(overview.displayConversion, { amount: conversion }), fill(overview.activeUpdated, { count: data.active_accounts, time: formatTime(data.updated_at) })]}
      />
      <Card
        testId="bank"
        display={display}
        title={overview.bankAccounts}
        total={totals.bank}
        icon={<LandmarkIcon />}
        lines={[recorded(totals.bank), fill(totals.bank.account_count === 1 ? overview.accountsCountOne : overview.accountsCount, { count: totals.bank.account_count, providers: providers(totals.bank) }).replace(/ · $/, "")]}
      />
      <Card
        testId="till"
        display={display}
        title={overview.cashTills}
        total={totals.till}
        icon={<BanknoteIcon />}
        lines={[recorded(totals.till), fill(totals.till.account_count === 1 ? overview.tillsCountOne : overview.tillsCount, { count: totals.till.account_count })]}
      />
    </div>
  );
}
