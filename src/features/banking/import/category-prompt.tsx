"use client";

import { TagIcon } from "lucide-react";
import { useState } from "react";
import { AppDialog } from "@/components/shared/app-dialog";
import { Button } from "@/components/ui/button";
import type { TransactionCategory } from "@/lib/types/banking";
import { SelectField } from "../banking-ui";
import { common, flow, importFlow, m } from "../content";

export function CategoryPrompt({ open, onCancel, onChoose, categories, pending = false }: { open: boolean; onCancel: () => void; onChoose: (category_id: string) => void; categories: TransactionCategory[]; pending?: boolean }) {
  return (
    <AppDialog
      icon={<TagIcon />}
      open={open}
      onOpenChange={(next) => !next && onCancel()}
      pending={pending}
      closeLabel={common.close}
      title={importFlow.categoryPromptTitle}
      description={importFlow.categoryPromptText}
      footer={
        <>
          <Button type="button" variant="outline" className="h-10 px-4" disabled={pending} onClick={onCancel}>
            {common.cancel}
          </Button>
          <Button type="submit" form="category-prompt-form" className="h-10 px-4" disabled={pending}>
            {importFlow.categoryPromptConfirm}
          </Button>
        </>
      }
    >
      {open ? <PromptForm categories={categories} pending={pending} onChoose={onChoose} /> : null}
    </AppDialog>
  );
}

function PromptForm({ categories, pending, onChoose }: { categories: TransactionCategory[]; pending: boolean; onChoose: (category_id: string) => void }) {
  const [category, setCategory] = useState("");
  const [error, setError] = useState<string | null>(null);
  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (category === "") {
      setError(m.M70);
      return;
    }
    onChoose(category);
  }
  return (
    <form id="category-prompt-form" noValidate onSubmit={submit}>
      <SelectField
        field="transaction_category_id"
        label={flow.categoryLabel}
        placeholder={importFlow.chooseCategory}
        value={category}
        options={categories.map((c) => ({ value: c.transaction_category_id, label: c.category_name }))}
        error={error ?? undefined}
        disabled={pending}
        onChange={(next) => {
          setCategory(next);
          setError(null);
        }}
      />
    </form>
  );
}
