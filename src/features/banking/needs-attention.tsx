"use client";

import Link from "next/link";
import { ArrowRightIcon, CalculatorIcon, ChevronRightIcon, TagsIcon, Undo2Icon, ScaleIcon } from "lucide-react";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { Skeleton } from "@/components/ui/skeleton";
import { fill } from "@/lib/fill";
import { useBankingRead } from "./use-banking-api";
import { useBankingRows } from "./banking-rows-provider";
import { attention, details, overview, states } from "./content";
import { getNeedsAttention, ok, type AttentionItem } from "./banking-service";
import { importHref } from "./queries";
import { Button } from "@/components/ui/button";
import { Truncated } from "./banking-ui";

const ICONS = { UNCATEGORISED: TagsIcon, AWAITING_SIGN_OFF: ScaleIcon, RETURNED: Undo2Icon, UNMATCHED_48H: CalculatorIcon, TILL_COUNT: CalculatorIcon } as const;
/** Items the Banking page shows; the rest are on their own page, so the card never grows past these */
const FIRST_SHOWN = 5;
export const ATTENTION_HREF = "/banking/attention";

type Steps = Record<string, "UPLOAD" | "CATEGORISE" | "REVIEW" | "RECONCILE">;

export function attentionHref(item: AttentionItem, steps: Steps): string {
  switch (item.kind) {
    case "UNCATEGORISED":
      return importHref({ statement_import_id: item.statement_import_id!, current_step: steps[item.statement_import_id!] ?? "CATEGORISE" });
    case "AWAITING_SIGN_OFF":
      return item.financial_account_id === null ? "/banking?tab=imports&status=NEEDS_REVIEW" : `/banking/import/${item.statement_import_id}?step=reconcile`;
    case "RETURNED":
    case "UNMATCHED_48H":
      return `/banking/import/${item.statement_import_id}?step=reconcile`;
    case "TILL_COUNT":
      return `/banking/accounts/${item.financial_account_id}`;
  }
}

/** What needs attention in the selected branch scope, and the step each import is at */
function useAttention() {
  const { branch } = useBankingRows();
  const read = useBankingRead((env) => {
    const answer = getNeedsAttention(env, { branch_id: branch });
    if (!answer.body.data) return answer as never;
    // The step each import is at, for the items that open an import where it stands
    return ok({ items: answer.body.data, steps: Object.fromEntries(env.rows.imports.map((imp) => [imp.statement_import_id, imp.current_step])) });
  });
  const items = read.result?.body.data?.items ?? [];
  const steps: Steps = read.result?.body.data?.steps ?? {};
  return { read, items, steps };
}

function CountBadge({ count }: { count: number }) {
  return <span className="rounded-full bg-chart-3/20 px-2 py-0.5 font-numeric text-xs font-medium tabular-nums text-warning-ink">{count}</span>;
}

function AttentionRows({ items, steps }: { items: AttentionItem[]; steps: Steps }) {
  return (
    <ul className="flex flex-col divide-y">
      {items.map((item, index) => {
        const Icon = ICONS[item.kind];
        return (
          <li key={`${item.kind}-${item.financial_account_id ?? "group"}-${item.period_month ?? ""}-${index}`}>
            <Link href={attentionHref(item, steps)} className="flex min-h-14 items-center gap-3 rounded-md py-3 outline-none hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50" data-kind={item.kind}>
              <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-chart-3/15 text-chart-3 [&_svg]:size-4">
                <Icon />
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-sm font-medium">{item.title}</span>
                <Truncated text={item.text} className="text-xs text-muted-foreground" />
              </span>
              <ChevronRightIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** Loading, failed or nothing to do; otherwise `children` */
function AttentionBody({ read, count, rows, children }: { read: ReturnType<typeof useAttention>["read"]; count: number; rows: number; children: React.ReactNode }) {
  if (read.state === "loading") {
    return (
      <div aria-busy="true" className="flex flex-col gap-2">
        {Array.from({ length: rows }, (_, i) => (
          <Skeleton key={i} className="h-12" />
        ))}
      </div>
    );
  }
  if (read.state === "error") {
    return (
      <div className="flex flex-col items-start gap-2">
        <p className="text-sm text-muted-foreground">{states.loadFailed}</p>
        <Button type="button" variant="outline" className="h-10 px-4" onClick={read.retry}>
          {states.tryAgain}
        </Button>
      </div>
    );
  }
  if (count === 0) return <p className="text-sm text-muted-foreground">{overview.allCaughtUp}</p>;
  return children;
}

/** The Banking page's card: the first few items, and a link to all of them */
export function NeedsAttention() {
  const { read, items, steps } = useAttention();
  return (
    <section aria-labelledby="needs-attention-title" className="flex min-w-0 flex-col gap-3 rounded-xl border bg-card p-5" data-slot="needs-attention">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 id="needs-attention-title" className="text-lg font-semibold">
            {attention.title}
          </h2>
          {read.state === "ready" && items.length > 0 ? <CountBadge count={items.length} /> : null}
        </div>
        {read.state === "ready" && items.length > 0 ? (
          <Link
            href={ATTENTION_HREF}
            aria-label={fill(attention.viewAllLabel, { count: items.length })}
            className="-my-2 inline-flex min-h-10 shrink-0 items-center gap-1 rounded-md px-1 text-sm font-medium text-primary outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            {attention.viewAll}
            <ArrowRightIcon aria-hidden="true" className="size-4" />
          </Link>
        ) : null}
      </div>
      <AttentionBody read={read} count={items.length} rows={2}>
        <AttentionRows items={items.slice(0, FIRST_SHOWN)} steps={steps} />
      </AttentionBody>
    </section>
  );
}

/** Its own page (/banking/attention): every item, like the notifications page */
export function AttentionScreen() {
  const { read, items, steps } = useAttention();
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <Breadcrumb aria-label={details.breadcrumbs}>
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbLink render={<Link href="/banking" className="inline-flex min-h-10 items-center" />}>{details.banking}</BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbPage>{attention.title}</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
        <div>
          <div className="flex items-center gap-2">
            <h1 tabIndex={-1} className="text-2xl font-semibold outline-none">
              {attention.title}
            </h1>
            {read.state === "ready" && items.length > 0 ? <CountBadge count={items.length} /> : null}
          </div>
          <p className="mt-1 text-sm text-muted-foreground">{attention.pageText}</p>
        </div>
      </div>
      <section aria-label={attention.title} className="flex min-w-0 flex-col gap-3 rounded-xl border bg-card p-5" data-slot="needs-attention-page">
        <AttentionBody read={read} count={items.length} rows={6}>
          <AttentionRows items={items} steps={steps} />
        </AttentionBody>
      </section>
    </div>
  );
}
