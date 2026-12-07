"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowRightIcon, ClipboardCheckIcon, UploadIcon } from "lucide-react";
import { useFinanceRows } from "@/components/layout/finance-rows-provider";
import { AppDialog } from "@/components/shared/app-dialog";
import { PendingButton } from "@/components/shared/pending-button";
import { Button, buttonVariants } from "@/components/ui/button";
import { THIS_MONTH, accountOf } from "@/lib/finance-figures";
import { formatDateRange, formatMonth } from "@/lib/format";
import { cn } from "@/lib/utils";
import { AccountPicker } from "./account-picker";
import { ChoiceField } from "./choice-field";
import { fill, labels, reconciliationPage, statusLabels } from "./content";
import { accountsOn } from "./queries";
import { startReconciliation } from "./financial-service";
import { useFinanceCall } from "./use-finance-call";
import { useViewer } from "./use-viewer";

const monthsBack = (count: number) => {
  const [year, month] = THIS_MONTH.split("-").map(Number);
  return Array.from({ length: count }, (_, i) => {
    const index = year * 12 + (month - 1) - i;
    return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}-01`;
  });
};

export function StartDialog({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const viewer = useViewer(null);
  const { rows } = useFinanceRows();
  const call = useFinanceCall();
  const accounts = accountsOn(rows, viewer.scope, { reconcilable: true }).filter((account) => viewer.scope.locked || account.is_business_wide);
  const [accountId, setAccountId] = useState(accounts[0]?.financial_account_id ?? "");
  const [period, setPeriod] = useState(`${THIS_MONTH}-01`);
  const account = accountOf(rows, accountId);
  const found = viewer.user && accountId ? startReconciliation(rows, { user: viewer.user }, { financial_account_id: accountId, period_month: period }) : null;
  const refused = found?.status === 409 ? found.data : null;
  const data = found?.data ?? refused;
  const lines = data?.lines_found ?? 0;
  const rec = data?.reconciliation ?? null;
  const pending = call.isPending("start");
  const periodText = formatMonth(period);

  const start = () =>
    call.run("start", (current, caller) => startReconciliation(current, caller, { financial_account_id: accountId, period_month: period }), {
      onOk: (answer) => {
        const target = answer.data?.reconciliation;
        if (target) router.push(`/financial-records/reconciliation/${target.reconciliation_id}`);
      },
    });

  return (
    <AppDialog
      icon={<ClipboardCheckIcon />}
      open
      onOpenChange={(next) => !next && onClose()}
      pending={pending}
      closeLabel={labels.close}
      title={reconciliationPage.startDialog.title}
      description={reconciliationPage.startDialog.text}
      footer={
        <>
          <Button type="button" variant="outline" className="h-10 px-4" disabled={pending} onClick={onClose}>
            {reconciliationPage.startDialog.cancel}
          </Button>
          {refused ? null : lines > 0 && rec ? (
            <PendingButton type="button" compact pending={pending} onClick={start}>
              {reconciliationPage.startDialog.start}
              <ArrowRightIcon aria-hidden="true" />
            </PendingButton>
          ) : (
            <Link href="/financial-records/reconciliation/import" className={cn(buttonVariants(), "h-10 gap-2 px-4")}>
              <UploadIcon aria-hidden="true" />
              {reconciliationPage.startDialog.import}
            </Link>
          )}
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <AccountPicker accounts={accounts} branches={viewer.branches} value={accountId} label={reconciliationPage.startDialog.account} onChange={setAccountId} />
        {viewer.scope.locked ? <p className="-mt-2 text-sm text-muted-foreground">{fill(reconciliationPage.onlyAccounts, { branch: viewer.ownBranch?.branch_name ?? "" })}</p> : null}
        <ChoiceField field="period_month" label={reconciliationPage.startDialog.period} placeholder={reconciliationPage.startDialog.period} value={period} options={monthsBack(12).map((month) => ({ value: month, label: formatMonth(month) }))} onChange={setPeriod} />
        {refused && rec ? (
          <div role="alert" className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm">
            {fill(reconciliationPage.exists, { account: account?.account_name ?? "", period: periodText, status: statusLabels[rec.status] })}
          </div>
        ) : lines > 0 ? (
          <div data-slot="lines-found" className="flex flex-col gap-0.5 rounded-lg border border-success/30 bg-success/5 p-3 text-sm">
            <span className="font-medium">{fill(reconciliationPage.linesFound.title, { n: lines })}</span>
            <span className="text-muted-foreground">{fill(reconciliationPage.linesFound.text, { file: data?.file_name ?? "", range: data ? formatDateRange(`${data.range.from}T12:00:00+07:00`, `${data.range.to}T12:00:00+07:00`) : "" })}</span>
          </div>
        ) : (
          <div data-slot="no-lines" className="flex flex-col gap-0.5 rounded-lg border border-chart-3/40 bg-chart-3/10 p-3 text-sm">
            <span className="font-medium">{account ? reconciliationPage.noLines.title : reconciliationPage.noAccount.title}</span>
            <span className="text-muted-foreground">{account ? fill(reconciliationPage.noLines.text, { account: account.account_name, period: periodText }) : reconciliationPage.noAccount.text}</span>
          </div>
        )}
      </div>
    </AppDialog>
  );
}
