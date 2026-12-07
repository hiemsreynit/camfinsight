"use client";

import { useState } from "react";
import { CheckIcon, ReceiptTextIcon } from "lucide-react";
import { useFinanceRows } from "@/components/layout/finance-rows-provider";
import { AppDialog } from "@/components/shared/app-dialog";
import { PendingButton } from "@/components/shared/pending-button";
import { notify } from "@/components/shared/toaster";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { formatDay, formatDayMonth } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import type { FinancialAccount } from "@/lib/types/financial-accounts";
import type { StatementLine } from "@/lib/types/reconciliations";
import { ChoiceField } from "./choice-field";
import { fill, labels, receiptForm, rulesPage, workspace } from "./content";
import { signed } from "./line-table";
import { suggestionFor } from "./line-suggestions";
import { LIMITS, ruleTextFrom } from "./rules";
import { lineAction, lineRequest } from "./financial-service";
import { useLineCall } from "./use-line-call";
import { useViewer } from "./use-viewer";

const day = (value: string) => formatDayMonth(`${value}T12:00:00+07:00`);

export function CategorisingDialog({ mode, reconciliation_id, line, account, file, onClose }: { mode: "post" | "categorise"; reconciliation_id: string; line: StatementLine; account: FinancialAccount; file: string; onClose: () => void }) {
  const { rows } = useFinanceRows();
  const viewer = useViewer(null);
  const call = useLineCall();
  const suggestion = suggestionFor(rows, line);
  const waiting = rows.transactions.find((t) => t.transaction_id === line.suggested_transaction_id);
  const own = waiting && !(rows.categories.find((row) => row.category_id === waiting.category_id)?.is_system ?? true) ? waiting.category_id : "";
  const [category, setCategory] = useState(suggestion.category_id ?? (mode === "categorise" ? own : ""));
  const [branch, setBranch] = useState("");
  const [rule, setRule] = useState(false);
  const [ruleText, setRuleText] = useState(suggestion.text || ruleTextFrom(line.description));
  const [touched, setTouched] = useState(false);
  const pending = call.isPending(mode);
  const type = line.amount >= 0 ? "INCOME" : "EXPENSE";
  const options = rows.categories.filter((row) => row.is_active && !row.is_system && row.category_type === type).map((row) => ({ value: row.category_id, label: row.category_name }));
  const name = (id: string) => rows.categories.find((row) => row.category_id === id)?.category_name ?? labels.dash;
  const needsBranch = account.is_business_wide;
  const record = rows.transactions.find((t) => t.transaction_id === line.suggested_transaction_id);
  const recordText = record?.reference_number ?? record?.description ?? "";
  const branchName = viewer.branches.find((row) => row.branch_id === account.branch_id)?.branch_name ?? "";
  const errors = { category: category === "" ? workspace.postFields.categoryRequired : null, branch: needsBranch && branch === "" ? receiptForm.pickBranch.title : null, rule: rule && ruleText.trim() === "" ? rulesPage.textRequired : null };
  const invalid = Object.values(errors).some(Boolean);
  const helper =
    suggestion.category_id !== null && category === suggestion.category_id && suggestion.confidence !== null
      ? fill(workspace.postTitle.suggested, { n: suggestion.confidence, m: suggestion.earlier, name: suggestion.text || line.description })
      : undefined;

  const submit = () => {
    setTouched(true);
    if (invalid) return;
    const body = { category_id: category, rule_id: category === suggestion.category_id ? suggestion.rule_id : null, add_rule: rule ? { match_type: "CONTAINS" as const, match_text: ruleText.trim() } : null, branch_id: needsBranch ? branch : account.branch_id };
    call.run(mode, (current, caller) => lineAction(current, caller, reconciliation_id, line.statement_line_id, mode, lineRequest(caller, line, body)), {
      onOk: (answer) => {
        if (mode === "post") notify({ title: workspace.postedNew.title, text: fill(workspace.postedNew.text, { category: name(category), amount: formatMoney(Math.abs(line.amount), account.currency), date: day(line.line_date), difference: formatMoney(answer.data!.totals.difference, account.currency) }) });
        else notify({ title: workspace.categorised.title, text: fill(workspace.categorised.text, { line: line.description, record: recordText, category: name(category) }) });
        onClose();
      },
      onError: (answer) => {
        if (answer.code === "VALIDATION_FAILED") {
          setTouched(true);
          return true;
        }
      },
    });
  };

  return (
    <AppDialog
      icon={<ReceiptTextIcon />}
      open
      onOpenChange={(next) => !next && onClose()}
      pending={pending}
      closeLabel={labels.close}
      title={mode === "post" ? workspace.postTitle.title : workspace.categoriseTitle.title}
      description={fill(workspace.categoriseTitle.sub, { line: line.description, date: day(line.line_date), amount: signed(line.amount, account.currency) })}
      footer={
        <>
          <Button type="button" variant="outline" className="h-10 px-4" disabled={pending} onClick={onClose}>
            {labels.cancel}
          </Button>
          <PendingButton type="button" compact pending={pending} onClick={submit}>
            <CheckIcon aria-hidden="true" />
            {mode === "post" ? workspace.postFields.create : workspace.categoriseAndMatch}
          </PendingButton>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {mode === "categorise" ? <p className="text-sm text-muted-foreground">{fill(workspace.categoriseTitle.text, { record: recordText })}</p> : null}
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
          <dt className="text-muted-foreground">{workspace.postFields.date}</dt>
          <dd>{formatDay(line.line_date)}</dd>
          <dt className="text-muted-foreground">{workspace.postFields.amount}</dt>
          <dd className="font-numeric tabular-nums">{signed(line.amount, account.currency)}</dd>
          {mode === "post" ? (
            <>
              <dt className="text-muted-foreground">{workspace.postFields.source}</dt>
              <dd className="wrap-anywhere">{fill(workspace.postFields.sourceValue, { file })}</dd>
            </>
          ) : null}
        </dl>
        <ChoiceField field="category_id" label={workspace.postFields.category} placeholder={workspace.postFields.chooseCategory} value={category} options={options} hint={helper} error={touched ? (errors.category ?? undefined) : undefined} onChange={setCategory} />
        {needsBranch ? (
          <ChoiceField
            field="branch_id"
            label={workspace.postFields.branch}
            placeholder={workspace.postFields.chooseBranch}
            value={branch}
            options={viewer.branches.filter((row) => row.is_active).map((row) => ({ value: row.branch_id, label: row.branch_name }))}
            hint={fill(receiptForm.pickBranch.text, { account: account.account_name })}
            error={touched ? (errors.branch ?? undefined) : undefined}
            onChange={setBranch}
          />
        ) : null}
        <div className="flex flex-col gap-2">
          <label className="flex items-start gap-3 text-sm">
            <Checkbox checked={rule} onCheckedChange={(checked) => setRule(checked === true)} disabled={pending} className="mt-0.5" />
            <span>{fill(workspace.postTitle.rule, { text: ruleText.trim() || "…", category: category ? name(category) : "…" })}</span>
          </label>
          {rule ? (
            <div className="flex flex-col gap-1.5 pl-7">
              <label htmlFor="rule-text" className="text-sm font-medium">
                {workspace.postFields.ruleText}
              </label>
              <Input id="rule-text" value={ruleText} maxLength={LIMITS.matchText} aria-invalid={touched && errors.rule ? true : undefined} className="h-10" onChange={(event) => setRuleText(event.target.value)} />
              {touched && errors.rule ? <p className="text-sm text-destructive">{errors.rule}</p> : null}
            </div>
          ) : null}
        </div>
        <p className="text-sm text-muted-foreground">{viewer.scope.locked && branchName ? fill(workspace.postNoteBranch, { branch: branchName }) : workspace.postTitle.note}</p>
      </div>
    </AppDialog>
  );
}
