"use client";

import { useState } from "react";
import { CheckIcon, PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { useFinanceRows } from "@/components/layout/finance-rows-provider";
import { AppDialog } from "@/components/shared/app-dialog";
import { PendingButton } from "@/components/shared/pending-button";
import { TextField } from "@/components/shared/text-field";
import { notify } from "@/components/shared/toaster";
import { Button } from "@/components/ui/button";
import type { MatchType } from "@/lib/types/financial-categories";
import { ChoiceField } from "./choice-field";
import { fill, labels, rulesPage } from "./content";
import { LIMITS } from "./rules";
import { createRule, deleteRule, updateRule, type RuleItem } from "./financial-service";
import { useFinanceCall } from "./use-finance-call";
import { THIS_MONTH } from "@/lib/finance-figures";

const TYPES: MatchType[] = ["CONTAINS", "STARTS_WITH", "EQUALS"];
/** The month `matches_in_month` counts, by name ("November") */
const MONTH_NAME = new Date(`${THIS_MONTH}-01T00:00:00Z`).toLocaleString("en-US", { month: "long", timeZone: "UTC" });
export const ruleLabel = (rule: { match_type: MatchType; match_text: string }) => fill(rulesPage.ruleText, { type: rulesPage.matchTypes[rule.match_type], text: rule.match_text });

export function RuleDialog({ rule, onClose }: { rule?: RuleItem; onClose: () => void }) {
  const { rows } = useFinanceRows();
  const call = useFinanceCall();
  const editing = rule !== undefined;
  const [type, setType] = useState<MatchType>(rule?.match_type ?? "CONTAINS");
  const [matchText, setMatchText] = useState(rule?.match_text ?? "");
  const [category, setCategory] = useState(rule?.category_id ?? "");
  const [touched, setTouched] = useState(false);
  const categories = rows.categories.filter((row) => !row.is_system && (row.is_active || row.category_id === rule?.category_id));
  const trimmed = matchText.trim();
  const error = (touched || editing) && trimmed === "" ? rulesPage.textRequired : undefined;
  const categoryError = touched && category === "" ? rulesPage.categoryRequired : undefined;
  const valid = trimmed !== "" && category !== "";
  const pending = call.isPending("rule");
  const categoryName = (id: string) => rows.categories.find((row) => row.category_id === id)?.category_name ?? "";

  const submit = () => {
    setTouched(true);
    if (!valid) {
      if (trimmed === "") document.querySelector<HTMLInputElement>('input[name="match_text"]')?.focus();
      return;
    }
    const body = { match_type: type, match_text: trimmed, category_id: category };
    call.run("rule", (current, caller) => (rule ? updateRule(current, caller, rule.rule_id, body) : createRule(current, caller, body)), {
      onOk: () => {
        const copy = rule ? rulesPage.updated : rulesPage.added;
        notify({ title: copy.title, text: fill(copy.text, { rule: ruleLabel(body), category: categoryName(category) }) });
        onClose();
      },
    });
  };

  return (
    <AppDialog
      open
      onOpenChange={(next) => !next && onClose()}
      pending={pending}
      closeLabel={labels.close}
      icon={editing ? <PencilIcon /> : <PlusIcon />}
      title={editing ? rulesPage.editDialog.title : rulesPage.addDialog.title}
      description={editing ? fill(rulesPage.editDialog.sub, { name: rule.created_by_name, n: rule.matches_in_month, month: MONTH_NAME }) : undefined}
      footer={
        <>
          <Button type="button" variant="outline" className="h-10 px-4" disabled={pending} onClick={onClose}>
            {labels.cancel}
          </Button>
          <PendingButton type="button" compact pending={pending} onClick={submit}>
            {pending ? null : <CheckIcon aria-hidden="true" />}
            {rulesPage.editDialog.save}
          </PendingButton>
        </>
      }
    >
      <form className="flex flex-col gap-4" onSubmit={(event) => { event.preventDefault(); submit(); }}>
        <ChoiceField field="match_type" label={rulesPage.editDialog.matchType} placeholder={rulesPage.editDialog.matchType} value={type} options={TYPES.map((value) => ({ value, label: rulesPage.matchTypes[value] }))} onChange={(next) => setType(next as MatchType)} />
        <TextField name="match_text" label={rulesPage.editDialog.text} compact aria-required="true" value={matchText} maxLength={LIMITS.matchText} error={error} onChange={(event) => { setMatchText(event.target.value); setTouched(true); }} />
        <ChoiceField field="category_id" label={rulesPage.editDialog.category} placeholder={rulesPage.editDialog.category} value={category} error={categoryError} options={categories.map((row) => ({ value: row.category_id, label: row.category_name }))} onChange={setCategory} />
        <p className="text-sm text-muted-foreground">{editing ? rulesPage.editDialog.note : rulesPage.addDialog.note}</p>
      </form>
    </AppDialog>
  );
}

export function DeleteRuleDialog({ rule, onClose }: { rule: RuleItem; onClose: () => void }) {
  const call = useFinanceCall();
  const pending = call.isPending("delete-rule");
  const copy = rulesPage.deleteDialog;
  return (
    <AppDialog
      open
      onOpenChange={(next) => !next && onClose()}
      pending={pending}
      closeLabel={labels.close}
      icon={<Trash2Icon />}
      iconTone="destructive"
      title={copy.title}
      description={fill(copy.subtitle, { rule: ruleLabel(rule), category: rule.category_name })}
      footer={
        <>
          <Button type="button" variant="outline" className="h-10 px-4" disabled={pending} onClick={onClose}>
            {copy.keep}
          </Button>
          <PendingButton
            type="button"
            compact
            variant="destructive"
            pending={pending}
            onClick={() =>
              call.run("delete-rule", (rows, caller) => deleteRule(rows, caller, rule.rule_id), {
                onOk: () => {
                  notify({ title: rulesPage.deleted.title, text: fill(rulesPage.deleted.text, { rule: ruleLabel(rule), category: rule.category_name }) });
                  onClose();
                },
              })
            }
          >
            {pending ? null : <Trash2Icon aria-hidden="true" />}
            {copy.confirm}
          </PendingButton>
        </>
      }
    >
      <p className="text-sm text-muted-foreground">{fill(copy.text, { text: rule.match_text, n: rule.matches_all_time, category: rule.category_name })}</p>
    </AppDialog>
  );
}
