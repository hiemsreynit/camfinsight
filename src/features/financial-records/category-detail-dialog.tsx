"use client";

import Link from "next/link";
import { useState } from "react";
import { CornerUpLeftIcon, LockIcon, PencilIcon, TagIcon, ToggleLeftIcon, ToggleRightIcon, Trash2Icon } from "lucide-react";
import { useFinanceRows } from "@/components/layout/finance-rows-provider";
import { AppDialog } from "@/components/shared/app-dialog";
import { Button, buttonVariants } from "@/components/ui/button";
import { THIS_MONTH } from "@/lib/finance-figures";
import { formatMonthShort, lastDayOf } from "@/lib/format";
import { cn } from "@/lib/utils";
import { DeleteCategoryDialog, EditCategoryDialog, TurnOffCategoryDialog } from "./category-dialogs";
import { categoriesPage, fill, labels } from "./content";
import { updateCategory, type CategoryItem } from "./financial-service";
import { useFinanceCall } from "./use-finance-call";

const plural = (n: number, one: string, many: string) => (n === 1 ? one : fill(many, { n }));

export function CategoryDetailDialog({ category, onClose }: { category: CategoryItem; onClose: () => void }) {
  const { rows } = useFinanceRows();
  const call = useFinanceCall();
  const [dialog, setDialog] = useState<"edit" | "off" | "delete" | null>(null);

  const live = category;
  const copy = categoriesPage.sheet;
  const month = formatMonthShort(THIS_MONTH).split(" ")[0];

  if (live.is_system) {
    const used = live.used_in_month === null ? categoriesPage.metricsUnavailableShort : fill(copy.systemUsed[live.category_name as keyof typeof copy.systemUsed] ?? copy.transactions, { n: live.used_in_month });
    const href = `/financial-records/transactions?category=${live.category_id}&from=${THIS_MONTH}-01&to=${lastDayOf(THIS_MONTH)}`;
    return (
      <AppDialog
        open
        onOpenChange={(next) => !next && onClose()}
        closeLabel={labels.close}
        icon={<LockIcon />}
        title={live.category_name}
        description={copy.systemSubtitle}
        className="sm:max-w-lg"
        footer={
          <>
            <Button type="button" variant="outline" className="h-10 px-4" onClick={onClose}>
              {copy.close}
            </Button>
            <Link href={href} className={cn(buttonVariants(), "h-10 gap-2 px-4")}>
              <CornerUpLeftIcon aria-hidden="true" />
              {copy.viewTransactions}
            </Link>
          </>
        }
      >
        <div role="note" data-slot="locked-note" className="flex flex-col gap-0.5 rounded-lg border bg-muted/50 p-3 text-sm">
          <p className="font-medium">{categoriesPage.systemLocked.title}</p>
          <p className="text-muted-foreground">{categoriesPage.systemLocked.text}</p>
        </div>
        <dl data-slot="category-detail" className="grid grid-cols-[6rem_1fr] gap-x-4 gap-y-3 text-sm">
          <dt className="text-muted-foreground">{copy.type}</dt>
          <dd>{live.category_name}</dd>
          <dt className="text-muted-foreground">{copy.status}</dt>
          <dd>{copy.alwaysOn}</dd>
          <dt className="text-muted-foreground">{fill(copy.usedThisMonth, { month })}</dt>
          <dd>{used}</dd>
          <dt className="text-muted-foreground">{copy.rules}</dt>
          <dd>{categoriesPage.systemLocked.rules}</dd>
        </dl>
      </AppDialog>
    );
  }

  const rulesText = live.rule_count === null ? categoriesPage.metricsUnavailableShort : live.rule_count === 0 ? copy.noRules : fill(categoriesPage.rulesCount, { n: live.rule_count });
  return (
    <>
      <AppDialog
        open
        onOpenChange={(open) => !open && onClose()}
        closeLabel={labels.close}
        icon={<TagIcon />}
        title={live.category_name}
        description={fill(copy.subtitle, { type: categoriesPage.types[live.category_type] })}
        className="sm:max-w-lg"
        footer={
          <>
            <Button type="button" variant="ghost" className="h-10 gap-2 px-4 text-destructive hover:text-destructive sm:mr-auto" onClick={() => setDialog("delete")}>
              <Trash2Icon aria-hidden="true" />
              {copy.delete}
            </Button>
            {live.is_active ? (
              <Button type="button" variant="outline" className="h-10 gap-2 px-4" onClick={() => setDialog("off")}>
                <ToggleLeftIcon aria-hidden="true" />
                {copy.turnOffButton}
              </Button>
            ) : (
              <Button type="button" variant="outline" className="h-10 gap-2 px-4" disabled={call.isPending("turn-on")} onClick={() => call.run("turn-on", (current, caller) => updateCategory(current, caller, live.category_id, { is_active: true }), { refreshBanking: false })}>
                <ToggleRightIcon aria-hidden="true" />
                {copy.turnOnButton}
              </Button>
            )}
            <Button type="button" className="h-10 gap-2 px-4" onClick={() => setDialog("edit")}>
              <PencilIcon aria-hidden="true" />
              {copy.edit}
            </Button>
          </>
        }
      >
        <dl data-slot="category-detail" className="grid grid-cols-[6rem_1fr] gap-x-4 gap-y-3 text-sm">
          <dt className="text-muted-foreground">{copy.type}</dt>
          <dd>{categoriesPage.types[live.category_type]}</dd>
          <dt className="text-muted-foreground">{copy.status}</dt>
          <dd>{live.is_active ? copy.on : copy.off}</dd>
          <dt className="text-muted-foreground">{fill(copy.usedThisMonth, { month })}</dt>
          <dd className="font-numeric tabular-nums">{live.used_in_month === null ? categoriesPage.metricsUnavailableShort : plural(live.used_in_month, copy.transactionsOne, copy.transactions)}</dd>
          <dt className="text-muted-foreground">{copy.allTime}</dt>
          <dd className="font-numeric tabular-nums">{live.used_all_time === null ? categoriesPage.metricsUnavailableShort : plural(live.used_all_time, copy.transactionsOne, copy.transactions)}</dd>
          <dt className="text-muted-foreground">{copy.rules}</dt>
          <dd>{rulesText}</dd>
        </dl>
      </AppDialog>
      {dialog === "edit" ? <EditCategoryDialog category={live} onClose={() => setDialog(null)} /> : null}
      {dialog === "off" ? <TurnOffCategoryDialog category={live} onClose={() => setDialog(null)} /> : null}
      {dialog === "delete" ? (
        <DeleteCategoryDialog
          category={live}
          onClose={() => {
            setDialog(null);
            // A deleted category has no detail left to show
            if (!rows.categories.some((row) => row.category_id === live.category_id)) onClose();
          }}
          onTurnOff={() => setDialog("off")}
        />
      ) : null}
    </>
  );
}
