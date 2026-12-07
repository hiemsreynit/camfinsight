"use client";

import Link from "next/link";
import { MessageSquareIcon, SparklesIcon } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { textFor, type Insight } from "./ai-text";
import { fill, insights as t } from "./content";
import { monthName, previousMonth } from "./figures";
import { InsightCard } from "./insight-card";
import type { Version } from "./report-rows";
import { scopeName } from "./report-data";
import { ALL_SCOPE } from "./types";
import type { Reports } from "./use-reports";

export function InsightsTab({ reports, version, onReview }: { reports: Reports; version: Version; onReview: () => void }) {
  const { month, scope } = version;
  const text = textFor(scope, month, version.variant)!;
  const all = scope === ALL_SCOPE;
  const monthText = monthName(month);
  const branch = scopeName(scope);
  const incomplete = version.status === "INCOMPLETE";
  const lead = fill(all ? t.introAll : t.introBranch, { count: text.insights.length, month: monthText, branch });
  const ending = incomplete ? ` ${t.tailIncomplete}` : !all ? ` ${fill(t.tailBranch, { branch })}` : "";
  const before = previousMonth(month);
  const groups: { id: string; title: string; sub: string; items: Insight[] }[] = [
    { id: "key", title: t.keyChanges, sub: all ? t.keyChangesSub : fill(t.keyChangesSubBranch, { month: before ? monthName(before) : "" }), items: text.insights.filter((insight) => insight.group === "key") },
    { id: "issue", title: t.issues, sub: t.issuesSub, items: text.insights.filter((insight) => insight.group === "issue") },
    { id: "action", title: t.actions, sub: t.actionsSub, items: text.insights.filter((insight) => insight.group === "action") },
  ];
  return (
    <div data-slot="insights-tab" className="flex flex-col gap-6">
      <div data-slot="insights-intro" className="flex flex-col gap-3 rounded-xl border border-primary/20 bg-accent/50 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <SparklesIcon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-primary" />
          <div className="flex flex-col gap-0.5 text-sm">
            <p className="font-semibold">{lead}</p>
            <p>
              {t.tail}
              {ending}
            </p>
          </div>
        </div>
        <Link href="/advisor" className={cn(buttonVariants({ variant: "outline" }), "h-10 shrink-0 px-3")}>
          <MessageSquareIcon aria-hidden="true" />
          {t.askAdvisor}
        </Link>
      </div>
      {groups.map((group) => (
        <section key={group.id} data-group={group.id} aria-label={group.title} className="flex flex-col gap-3">
          <div>
            <h2 className="text-base font-semibold">{group.title}</h2>
            <p className="text-sm text-muted-foreground">{group.sub}</p>
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            {group.items.map((insight) => (
              <InsightCard key={insight.id} insight={insight} reports={reports} month={month} onReview={onReview} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
