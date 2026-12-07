"use client";

import Link from "next/link";
import { AlertCircleIcon, AlertTriangleIcon, LightbulbIcon, SparklesIcon, TrendingDownIcon, TrendingUpIcon } from "lucide-react";
import { DisabledControl } from "@/components/layout/disabled-control";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { renderText, type Insight, type InsightDirection } from "./ai-text";
import { insights as t, summary as s } from "./content";
import { previousMonth } from "./figures";
import type { ReportMonth } from "./types";
import type { Reports } from "./use-reports";

const ICONS: Record<InsightDirection, { Icon: typeof TrendingUpIcon; tone: string }> = {
  up: { Icon: TrendingUpIcon, tone: "bg-success/10 text-success-ink" },
  down: { Icon: TrendingDownIcon, tone: "bg-destructive/10 text-danger-ink" },
  alert: { Icon: AlertCircleIcon, tone: "bg-destructive/10 text-danger-ink" },
  warning: { Icon: AlertTriangleIcon, tone: "bg-chart-3/20 text-warning-ink" },
  idea: { Icon: LightbulbIcon, tone: "bg-accent text-accent-foreground" },
};

const linkStyle = cn(buttonVariants({ variant: "link" }), "h-10 px-0 text-sm");

export function InsightCard({
  insight,
  reports,
  month,
  compact = false,
  onReview,
}: {
  insight: Insight;
  reports: Reports;
  month: ReportMonth;
  compact?: boolean;
  onReview?: () => void;
}) {
  const { currency, rate } = reports;
  const { Icon, tone } = ICONS[insight.direction];
  const title = renderText(compact && insight.shortTitle ? insight.shortTitle : insight.title, insight.values, currency, rate);
  const text = renderText(compact && insight.shortText ? insight.shortText : insight.text, insight.values, currency, rate);
  const before = previousMonth(month);
  const label = (full: string) => (compact ? s.view : full);
  let link: React.ReactNode = null;
  switch (insight.link) {
    case "stock":
      link = <Link href="/items" className={linkStyle}>{label(t.viewStock)}</Link>;
      break;
    case "report":
      link = before ? <Link href={`/monthly-reports/${before}`} className={linkStyle}>{label(t.viewReport)}</Link> : null;
      break;
    case "walkin":
      link = <Link href="/items/sales" className={linkStyle}>{label(t.view)}</Link>;
      break;
    case "invoices":
      link = <DisabledControl className={cn(linkStyle, "text-primary/60")}>{label(t.viewInvoices)}</DisabledControl>;
      break;
    case "bills":
      link = <DisabledControl className={cn(linkStyle, "text-primary/60")}>{label(t.viewBills)}</DisabledControl>;
      break;
    case "review":
      link = (
        <button type="button" className={linkStyle} onClick={onReview}>
          {t.review}
        </button>
      );
      break;
    case "reviewDisabled":
      link = <DisabledControl className={cn(linkStyle, "text-primary/60")}>{t.review}</DisabledControl>;
      break;
    default:
      link = null;
  }
  return (
    <article data-slot="insight-card" data-direction={insight.direction} className="flex flex-col gap-3 rounded-xl border bg-card p-4">
      <div className="flex items-start gap-3">
        <span aria-hidden="true" className={cn("flex size-9 shrink-0 items-center justify-center rounded-lg", tone)}>
          <Icon className="size-5" />
        </span>
        <div className="flex min-w-0 flex-col gap-1 text-sm">
          <h3 className="font-semibold">{title}</h3>
          <p>{text}</p>
          <p className="text-xs text-muted-foreground">{insight.source}</p>
        </div>
      </div>
      <div className="flex items-center justify-between gap-3">
        <span className="inline-flex items-center gap-1 rounded-full bg-accent px-2 py-0.5 text-xs font-medium text-accent-foreground">
          <SparklesIcon aria-hidden="true" className="size-3" />
          {t.chip}
        </span>
        {link}
      </div>
    </article>
  );
}
