"use client";

import { InfoIcon, SparklesIcon, TriangleAlertIcon } from "lucide-react";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { TransactionCategory } from "@/lib/types/banking";
import { cn } from "@/lib/utils";
import { common, importFlow } from "./content";
import { suggestionKind, suggestionLabel, type SuggestionKind } from "./rules";
import type { LineDto } from "./banking-env";

const GROUPS = [
  ["INCOME", common.categoryGroupIncome],
  ["EXPENSE", common.categoryGroupExpense],
  ["TRANSFER", common.categoryGroupTransfer],
] as const;

export function CategoryPicker({
  categories,
  value,
  onChange,
  label,
  placeholder = importFlow.chooseCategory,
  disabled = false,
  readOnly = false,
  suggested = false,
  emptyText = common.noFigure,
  className,
}: {
  categories: TransactionCategory[];
  value: string | null;
  onChange: (id: string) => void;
  label: string;
  placeholder?: string;
  disabled?: boolean;
  readOnly?: boolean;
  /** The value is a suggestion not yet accepted: the sparkle marks it */
  suggested?: boolean;
  emptyText?: string;
  className?: string;
}) {
  const current = categories.find((c) => c.transaction_category_id === value);
  if (readOnly) return <span className={cn("text-sm", !current && "text-muted-foreground")}>{current?.category_name ?? emptyText}</span>;
  return (
    <Select value={value} items={categories.map((c) => ({ value: c.transaction_category_id, label: c.category_name }))} onValueChange={(next) => next && onChange(String(next))} disabled={disabled}>
      <SelectTrigger aria-label={label} data-size="field" className={cn("h-10 w-full min-w-40 max-w-56 gap-2", value && suggested && "border-primary/40 bg-accent text-accent-foreground", value && !suggested && "bg-accent/50", className)}>
        {value && suggested ? <SparklesIcon aria-hidden="true" className="size-3.5 shrink-0" /> : null}
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent alignItemWithTrigger={false}>
        {GROUPS.map(([type, heading]) => (
          <SelectGroup key={type}>
            <SelectLabel>{heading}</SelectLabel>
            {categories
              .filter((c) => c.category_type === type)
              .map((c) => (
                <SelectItem key={c.transaction_category_id} value={c.transaction_category_id} className="min-h-10">
                  {c.category_name}
                </SelectItem>
              ))}
          </SelectGroup>
        ))}
      </SelectContent>
    </Select>
  );
}

const KIND_CLASS: Record<SuggestionKind, string> = {
  RULE: "bg-accent font-medium text-accent-foreground",
  PERCENT: "bg-success/10",
  CHECK: "bg-chart-3/20",
  NONE: "bg-destructive/10",
};

const KIND_ICON: Partial<Record<SuggestionKind, React.ReactNode>> = {
  CHECK: <InfoIcon aria-hidden="true" className="size-3.5 shrink-0 text-chart-3" />,
  NONE: <TriangleAlertIcon aria-hidden="true" className="size-3.5 shrink-0 text-destructive" />,
};

export function SuggestionLabel({ line }: { line: Pick<LineDto, "applied_rule_id" | "suggested_category_id" | "suggestion_confidence" | "transaction_category_id"> }) {
  if (line.transaction_category_id !== null) return null;
  const kind = suggestionKind(line);
  return (
    <span className={cn("inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs", KIND_CLASS[kind])}>
      {KIND_ICON[kind]}
      {suggestionLabel(line)}
    </span>
  );
}
