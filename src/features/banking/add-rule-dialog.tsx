"use client";

import { ListFilterIcon } from "lucide-react";
import { useState } from "react";
import { AppDialog } from "@/components/shared/app-dialog";
import { PendingButton } from "@/components/shared/pending-button";
import { notify } from "@/components/shared/toaster";
import { TextField } from "@/components/shared/text-field";
import { Button } from "@/components/ui/button";
import type { TransactionCategory } from "@/lib/types/banking";
import { SelectField } from "./banking-ui";
import { categoriesTab, common, fill, m, type MessageId } from "./content";
import { postRule } from "./banking-service";
import { characterCount, cutToCharacters, MAX_RULE_TEXT } from "./rules";
import { useBankingMutation } from "./use-banking-api";

export function AddRuleDialog({ open, onOpenChange, account_id, categories }: { open: boolean; onOpenChange: (open: boolean) => void; account_id: string; categories: TransactionCategory[] }) {
  const mutation = useBankingMutation();
  return (
    <AppDialog
      icon={<ListFilterIcon />}
      open={open}
      onOpenChange={onOpenChange}
      pending={mutation.pending}
      closeLabel={common.close}
      title={categoriesTab.dialogTitle}
      footer={
        <>
          <Button type="button" variant="outline" className="h-10 px-4" disabled={mutation.pending} onClick={() => onOpenChange(false)}>
            {common.cancel}
          </Button>
          <PendingButton compact form="rule-form" pending={mutation.pending}>
            {categoriesTab.save}
          </PendingButton>
        </>
      }
    >
      {open ? <RuleForm account_id={account_id} categories={categories} mutation={mutation} onClose={() => onOpenChange(false)} /> : null}
    </AppDialog>
  );
}

function RuleForm({ account_id, categories, mutation, onClose }: { account_id: string; categories: TransactionCategory[]; mutation: ReturnType<typeof useBankingMutation>; onClose: () => void }) {
  const [text, setText] = useState("");
  const [category, setCategory] = useState("");
  const [errors, setErrors] = useState<{ match_text?: string; transaction_category_id?: string }>({});
  function submit(event: React.FormEvent) {
    event.preventDefault();
    const found: typeof errors = {};
    if (text.trim() === "") found.match_text = m.M68;
    if (category === "") found.transaction_category_id = m.M70;
    if (found.match_text || found.transaction_category_id) {
      setErrors(found);
      return;
    }
    mutation.call((env) => postRule(env, { financial_account_id: account_id, match_text: text, transaction_category_id: category }), {
      onOk: (result) => {
        notify({ title: result.body.message });
        onClose();
      },
      onError: (result) => {
        const data = result.body.data as Record<string, MessageId> | null;
        if (result.body.code === "VALIDATION_FAILED" && data) setErrors({ match_text: data.match_text ? m[data.match_text] : undefined, transaction_category_id: data.transaction_category_id ? m[data.transaction_category_id] : undefined });
        else if (result.body.code === "RULE_EXISTS") setErrors({ match_text: result.body.message });
        else notify({ title: result.body.message, tone: "error" });
      },
    });
  }
  return (
    <form id="rule-form" noValidate onSubmit={submit} className="flex flex-col gap-4">
      <TextField
        name="match_text"
        label={categoriesTab.matchText}
        compact
        aria-required="true"
        value={text}
        error={errors.match_text}
        hint={fill(common.counter, { count: characterCount(text), limit: MAX_RULE_TEXT })}
        disabled={mutation.pending}
        placeholder={categoriesTab.matchPlaceholder}
        onChange={(e) => {
          setText(cutToCharacters(e.target.value, MAX_RULE_TEXT));
          setErrors((current) => ({ ...current, match_text: undefined }));
        }}
      />
      <SelectField
        field="transaction_category_id"
        label={categoriesTab.category}
        placeholder={categoriesTab.categoryPlaceholder}
        value={category}
        options={categories.map((c) => ({ value: c.transaction_category_id, label: c.category_name }))}
        error={errors.transaction_category_id}
        disabled={mutation.pending}
        onChange={(next) => {
          setCategory(next);
          setErrors((current) => ({ ...current, transaction_category_id: undefined }));
        }}
      />
    </form>
  );
}
