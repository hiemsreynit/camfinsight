"use client";

import { useMemo } from "react";
import type { FinancialCategory } from "@/lib/types/financial-categories";
import { billForm } from "./content";
import { ChoiceField } from "./choice-field";

export const CREATE_CATEGORY = "__create__";
export const ASK_OWNER = "__ask__";

export function CategoryPicker({
  categories,
  value,
  canCreate,
  error,
  hint,
  badge,
  tone,
  onChange,
  onAction,
}: {
  categories: FinancialCategory[];
  value: string;
  /** The Owner: "+ Create category"; otherwise Uncategorised and "Ask the Business Owner" */
  canCreate: boolean;
  error?: string;
  hint?: React.ReactNode;
  badge?: React.ReactNode;
  tone?: "warning";
  onChange: (value: string) => void;
  onAction: (action: typeof CREATE_CATEGORY | typeof ASK_OWNER) => void;
}) {
  const options = useMemo(() => {
    const expense = categories.filter((category) => category.category_type === "EXPENSE" && (category.is_active || category.category_id === value));
    const named = [...expense].sort((a, b) => a.category_name.toLowerCase().localeCompare(b.category_name.toLowerCase()));
    const list = named.map((category) => ({ value: category.category_id, label: category.category_name }));
    if (!canCreate) {
      const uncategorised = categories.find((category) => category.is_system && category.category_name.trim().toLowerCase() === "uncategorised");
      list.push({ value: uncategorised?.category_id ?? "", label: billForm.uncategorised });
    }
    return list;
  }, [categories, canCreate, value]);
  const actions = canCreate ? [{ value: CREATE_CATEGORY, label: billForm.createCategory }] : [{ value: ASK_OWNER, label: billForm.askOwner }];
  return (
    <ChoiceField
      field="category_id"
      label={billForm.category}
      placeholder={billForm.chooseCategory}
      value={value}
      options={options}
      actions={actions}
      error={error}
      hint={hint}
      badge={badge}
      tone={tone}
      onChange={onChange}
      onAction={(action) => onAction(action as typeof CREATE_CATEGORY | typeof ASK_OWNER)}
    />
  );
}
