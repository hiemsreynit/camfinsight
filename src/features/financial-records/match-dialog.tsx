"use client";

import { LinkIcon } from "lucide-react";
import { useState } from "react";
import { Radio } from "@base-ui/react/radio";
import { useFinanceRows } from "@/components/layout/finance-rows-provider";
import { AppDialog } from "@/components/shared/app-dialog";
import { PendingButton } from "@/components/shared/pending-button";
import { notify } from "@/components/shared/toaster";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { RadioGroup } from "@/components/ui/radio-group";
import { displayedStatus } from "@/lib/finance-figures";
import { formatDayMonth } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import type { FinancialAccount } from "@/lib/types/financial-accounts";
import type { StatementLine } from "@/lib/types/reconciliations";
import { cn } from "@/lib/utils";
import { billName } from "./bill-row";
import { paymentAmount } from "./payment-amount";
import { fill, labels, review, statusLabels, workspace } from "./content";
import { signed } from "./line-table";
import { lineAction, lineCandidates, lineRequest, type Candidate } from "./financial-service";
import { useLineCall } from "./use-line-call";
import { useViewer } from "./use-viewer";

const day = (value: string) => formatDayMonth(`${value}T12:00:00+07:00`);
const candidateKey = (item: Candidate) => (item.kind === "TRANSACTION" ? `t:${item.transaction.transaction_id}` : `b:${item.bill.bill_id}`);

export function MatchDialog({ reconciliation_id, line, account, mode = "match", current, onClose }: { reconciliation_id: string; line: StatementLine; account: FinancialAccount; /** Rematch a discrepancy to another record. */ mode?: "match" | "rematch"; current?: string | null; onClose: () => void }) {
  const { rows } = useFinanceRows();
  const viewer = useViewer(null);
  const call = useLineCall();
  const [search, setSearch] = useState(formatMoney(Math.abs(line.amount), account.currency, { symbol: false }));
  const [picked, setPicked] = useState<string | null>(null);
  // A record that finance made from this very line (same text, same amount) is the line itself, not something to match it to
  const madeFromLine = (item: Candidate) =>
    item.kind === "TRANSACTION" && item.transaction.source === "BANK_IMPORT" && item.transaction.description === line.description.trim() && item.matched_line === null;
  const found = (lineCandidates(rows, { user: viewer.user! }, reconciliation_id, line.statement_line_id, { search }).data?.items ?? [])
    .filter((item) => mode === "match" || item.kind === "TRANSACTION")
    .filter((item) => !madeFromLine(item));
  // The record the line holds now always stays in the list of a rematch, whatever the search says
  const heldNow = mode === "rematch" && current ? rows.transactions.find((t) => t.transaction_id === current) : undefined;
  const items: Candidate[] = heldNow && !found.some((item) => item.kind === "TRANSACTION" && item.transaction.transaction_id === heldNow.transaction_id) ? [{ kind: "TRANSACTION", transaction: heldNow, matched_line: null, matched_period: null }, ...found] : found;
  const chosen = items.find((item) => candidateKey(item) === picked) ?? null;
  const pending = call.isPending("match");
  const categoryName = (id: string) => rows.categories.find((category) => category.category_id === id)?.category_name ?? labels.dash;

  // What the choice means: which panel shows and what the primary button says
  const view = (() => {
    if (!chosen) return null;
    if (chosen.kind === "TRANSACTION") {
      if (chosen.matched_line) {
        const record = chosen.transaction.reference_number ?? chosen.transaction.description ?? "";
        return { tone: "error" as const, title: fill(workspace.alreadyMatched.title, { record }), text: fill(workspace.alreadyMatched.text, { line: chosen.matched_line.description, date: day(chosen.matched_line.line_date) }), action: workspace.matchDialog.match, blocked: true };
      }
      return { tone: null, title: "", text: "", action: workspace.matchDialog.match, blocked: false };
    }
    const bill = chosen.bill;
    if (chosen.payment) {
      const payment = chosen.payment;
      return {
        tone: "success" as const,
        title: workspace.linkPaymentExists.title,
        text: ((shown) => fill(shown.approx ? workspace.linkPaymentExists.text : workspace.linkPaymentExists.textSame, { amount: shown.own, other: shown.approx ?? "", account: account.account_name, date: day(payment.payment_date) }))(paymentAmount(payment.original_amount, payment.original_currency, payment.exchange_rate, [bill.currency, account.currency])),
        action: workspace.linkToPayment,
        blocked: false,
      };
    }
    if (chosen.line_in_bill > bill.balance_due) return { tone: "error" as const, title: "", text: fill(workspace.lineAboveBalance, { amount: formatMoney(bill.balance_due, bill.currency), bill: billName(bill) }), action: workspace.linkAndRecord, blocked: true };
    const left = Math.max(0, bill.balance_due - chosen.line_in_bill);
    const settled = left < (bill.currency === "KHR" ? 1 : 0.01);
    const status = statusLabels[displayedStatus({ ...bill, status: settled ? "PAID" : "PARTIALLY_PAID", balance_due: settled ? 0 : left })];
    return {
      tone: "info" as const,
      title: fill(workspace.linkNoPayment.title, { bill: billName(bill) }),
      text: fill(workspace.linkNoPayment.text, { amount: formatMoney(Math.abs(line.amount), account.currency), usd: formatMoney(chosen.line_in_bill, bill.currency), account: account.account_name, balance: formatMoney(left, bill.currency), status }),
      action: workspace.linkAndRecord,
      blocked: false,
    };
  })();

  const submit = () => {
    if (!chosen || view?.blocked) return;
    const body = chosen.kind === "TRANSACTION" ? { transaction_id: chosen.transaction.transaction_id } : { bill_id: chosen.bill.bill_id, record_payment: chosen.payment === null };
    call.run("match", (rowsNow, caller) => lineAction(rowsNow, caller, reconciliation_id, line.statement_line_id, mode, lineRequest(caller, line, body)), {
      onOk: (answer) => {
        if (mode === "rematch") {
          notify({ title: review.resolved.title, text: review.resolved.text });
        } else if (chosen.kind === "BILL" && chosen.payment === null) {
          const after = answer.rows.bills.find((bill) => bill.bill_id === chosen.bill.bill_id);
          notify({ title: fill(workspace.linked.title, { bill: billName(chosen.bill) }), text: fill(workspace.linked.text, { amount: formatMoney(Math.abs(line.amount), account.currency), bill: billName(chosen.bill), status: after ? statusLabels[displayedStatus(after)] : "" }) });
        } else {
          const record = chosen.kind === "TRANSACTION" ? (chosen.transaction.description ?? chosen.transaction.reference_number ?? "") : billName(chosen.bill);
          notify({ title: workspace.confirmed.title, text: fill(workspace.confirmed.text, { line: line.description, record }) });
        }
        onClose();
      },
      onError: (answer) => {
        if (answer.code === "RECORD_ALREADY_MATCHED" || answer.code === "LINE_ABOVE_BALANCE") return true;
      },
    });
  };

  return (
    <AppDialog
      icon={<LinkIcon />}
      open
      onOpenChange={(next) => !next && onClose()}
      pending={pending}
      closeLabel={labels.close}
      title={mode === "rematch" ? review.rematch.title : workspace.matchDialog.title}
      description={fill(workspace.excludeDialog.sub, { line: line.description, date: day(line.line_date), amount: signed(line.amount, account.currency) })}
      className="sm:max-w-lg"
      footer={
        <>
          <Button type="button" variant="outline" className="h-10 px-4" disabled={pending} onClick={onClose}>
            {labels.cancel}
          </Button>
          <PendingButton type="button" compact pending={pending} disabled={!chosen || view?.blocked === true} onClick={submit}>
            {mode === "rematch" ? review.rematch.action : (view?.action ?? workspace.matchDialog.match)}
          </PendingButton>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="match-search" className="text-sm font-medium">
            {workspace.matchDialog.label}
          </label>
          <Input id="match-search" value={search} className="h-10" onChange={(event) => setSearch(event.target.value)} />
        </div>
        {items.length === 0 ? (
          <p className="text-sm text-muted-foreground">{workspace.matchDialog.empty}</p>
        ) : (
          <RadioGroup value={picked ?? ""} onValueChange={(next) => setPicked(String(next))} aria-label={workspace.matchDialog.list} className="flex max-h-64 flex-col gap-2 overflow-y-auto">
            {items.map((item) => {
              const key = candidateKey(item);
              const title = item.kind === "TRANSACTION" ? (item.transaction.reference_number ?? item.transaction.description ?? "") : `${billName(item.bill)} · ${workspace.matchDialog.bill}`;
              const detail =
                item.kind === "TRANSACTION"
                  ? `${fill(workspace.matchDialog.record, { source: workspace.matchDialog.sources[item.transaction.source], category: categoryName(item.transaction.category_id), date: day(item.transaction.transaction_date), amount: signed(-Math.abs(item.transaction.original_amount) * (item.transaction.transaction_type === "INCOME" ? -1 : 1), item.transaction.original_currency) })}${item.matched_line ? ` · ${workspace.matchDialog.matched}` : item.transaction.transaction_id === current ? ` · ${workspace.matchDialog.current}` : ""}`
                  : item.payment
                    ? fill(workspace.matchDialog.paidOn, { supplier: item.bill.supplier_name, amount: formatMoney(item.payment.original_amount, item.payment.original_currency), date: day(item.payment.payment_date) })
                    : fill(workspace.matchDialog.owes, { supplier: item.bill.supplier_name, status: statusLabels[displayedStatus(item.bill)], amount: formatMoney(item.bill.balance_due, item.bill.currency) });
              return (
                <label key={key} data-candidate={key} className={cn("flex min-h-12 cursor-pointer items-start gap-3 rounded-lg border p-3 text-sm", picked === key && "border-primary bg-accent")}>
                  <Radio.Root value={key} className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border border-input bg-background data-checked:border-primary">
                    <Radio.Indicator className="size-2.5 rounded-full bg-primary" />
                  </Radio.Root>
                  <span className="flex min-w-0 flex-col wrap-anywhere">
                    <span className="font-medium">{title}</span>
                    <span className="text-xs text-muted-foreground">{detail}</span>
                  </span>
                </label>
              );
            })}
          </RadioGroup>
        )}
        {view && (view.title || view.text) ? (
          <div role={view.tone === "error" ? "alert" : "status"} data-slot="match-panel" data-tone={view.tone ?? undefined} className={cn("flex flex-col gap-0.5 rounded-lg border p-3 text-sm", view.tone === "error" && "border-destructive/40 bg-destructive/5", view.tone === "success" && "border-success/30 bg-success/5", view.tone === "info" && "border-primary/20 bg-accent")}>
            {view.title ? <span className="font-medium">{view.title}</span> : null}
            <span className="text-muted-foreground">{view.text}</span>
          </div>
        ) : null}
      </div>
    </AppDialog>
  );
}

