"use client";

import { Field } from "@base-ui/react/field";
import { Form } from "@base-ui/react/form";
import { useState } from "react";
import { BanknoteIcon, PackageIcon, ShieldCheckIcon, Undo2Icon } from "lucide-react";
import { useBusinessRows } from "@/components/layout/business-rows-provider";
import { useFinanceRows } from "@/components/layout/finance-rows-provider";
import { AppDialog, Point } from "@/components/shared/app-dialog";
import { PendingButton } from "@/components/shared/pending-button";
import { RequiredMark } from "@/components/shared/text-field";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { formatList } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { notify } from "@/components/shared/toaster";
import { reverseSaleAction } from "@/features/sales-management/actions";
import { fieldErrors, fill, labels, reverseDialog } from "./content";
import { methodText } from "./sale-labels";
import { useItemRows } from "./item-rows-provider";
import type { ReverseController } from "./use-reverse-sale";

const iconTile = "flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground [&_svg]:size-4";
const FORM_ID = "reverse-sale";

function finalFocusOf(opener: HTMLElement | null | undefined) {
  return () => {
    if (opener && opener.isConnected && opener.offsetParent !== null) return opener;
    return Array.from(document.querySelectorAll<HTMLElement>("h1")).find((heading) => heading.offsetParent !== null) ?? true;
  };
}

export function ReverseSaleDialog({ controller }: { controller: ReverseController }) {
  const [last, setLast] = useState(controller.state);
  if (controller.state && controller.state !== last) setLast(controller.state);
  const shown = controller.state ?? last;
  const { rows, update, reload, reloadActivity } = useItemRows();
  const { rows: people } = useBusinessRows();
  const [pending, setPending] = useState(false);
  const { rows: finance } = useFinanceRows();
  const found = shown ? rows.sales.find((row) => row.sale.sale_id === shown.sale_id) : undefined;
  if (!shown || !found) return null;
  const { sale } = found;
  const branch = people.branches.find((b) => b.branch_id === sale.branch_id)?.branch_name ?? "";
  const total = formatMoney(sale.total_amount, sale.currency);
  const account = finance.accounts.find((a) => a.financial_account_id === sale.financial_account_id)?.account_name ?? "";
  const names = found.lines.map((line) => rows.items.find((item) => item.item_id === line.item_id)?.item_name ?? "");
  return (
    <AppDialog
      icon={<Undo2Icon />}
      iconTone="destructive"
      closeLabel={labels.close}
      open={controller.state !== null}
      onOpenChange={(open) => !open && controller.close()}
      pending={pending}
      finalFocus={finalFocusOf(shown.opener)}
      title={sale.sale_reference ? fill(reverseDialog.title, { sale_reference: sale.sale_reference }) : reverseDialog.titleNoReference}
      description={fill(reverseDialog.summary, { branch_name: branch, total, payment_method: methodText[sale.payment_method] })}
      footer={
        <>
          <Button type="button" variant="outline" className="h-10 px-4" disabled={pending} onClick={controller.close}>
            {reverseDialog.keep}
          </Button>
          <PendingButton compact variant="destructive" form={FORM_ID} pending={pending}>
            {reverseDialog.confirm}
          </PendingButton>
        </>
      }
    >
      <ul className="flex flex-col gap-3">
        <li className="flex gap-3">
          <span aria-hidden="true" className={iconTile}>
            <PackageIcon />
          </span>
          <Point title={reverseDialog.stockTitle}>{fill(reverseDialog.stockText, { items: formatList(names), branch_name: branch })}</Point>
        </li>
        <li className="flex gap-3">
          <span aria-hidden="true" className={iconTile}>
            <BanknoteIcon />
          </span>
          <Point title={reverseDialog.moneyTitle}>{fill(reverseDialog.moneyText, { total, account_name: account })}</Point>
        </li>
        <li className="flex gap-3">
          <span aria-hidden="true" className={iconTile}>
            <ShieldCheckIcon />
          </span>
          <Point title={reverseDialog.keptTitle}>{reverseDialog.keptText}</Point>
        </li>
      </ul>
      <ReasonForm
        key={`${shown.sale_id}-${controller.state === null ? "closed" : "open"}`}
        sale_id={shown.sale_id}
        onPending={setPending}
        onReversed={(reversed) => {
          // The sale stays on record as Reversed (with when, by whom and why); stock and sales are read again
          const patch = {
            status: "REVERSED" as const,
            reversed_at: reversed.reversed_at ?? new Date().toISOString(),
            reverse_reason: reversed.reverse_reason ?? null,
            reversed_by_user_id: reversed.reversed_by_user_id ?? null,
          };
          update((current) => ({ ...current, sales: current.sales.map((row) => (row.sale.sale_id === shown.sale_id ? { ...row, sale: { ...row.sale, ...patch } } : row)) }));
          notify({ title: sale.sale_reference ? fill(reverseDialog.done, { sale_reference: sale.sale_reference }) : reverseDialog.doneNoReference });
          controller.close();
          void reload();
          reloadActivity();
        }}
      />
    </AppDialog>
  );
}

type Reversed = { reversed_at?: string | null; reverse_reason?: string | null; reversed_by_user_id?: string | null };

function ReasonForm({ sale_id, onPending, onReversed }: { sale_id: string; onPending: (pending: boolean) => void; onReversed: (reversed: Reversed) => void }) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | undefined>();
  const [refused, setRefused] = useState<string | undefined>();

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (reason.trim() === "") {
      setError(fieldErrors.reasonRequired);
      form.querySelector<HTMLElement>("textarea")?.focus();
      return;
    }
    onPending(true);
    const result = await reverseSaleAction(sale_id, { reason: reason.trim() }).catch(() => null);
    onPending(false);
    if (result && result.ok) onReversed(result.data as Reversed);
    else setRefused(result && !result.ok && result.message ? result.message : reverseDialog.failed);
  }

  return (
    <Form id={FORM_ID} onSubmit={(event) => void submit(event)} className="flex flex-col gap-3">
      <Field.Root name="reverse_reason" className="flex flex-col items-stretch gap-1.5">
        <div className="flex items-baseline gap-2">
          <Field.Label className="text-sm font-medium">{reverseDialog.reason}</Field.Label>
          <RequiredMark />
        </div>
        <Field.Control
          render={
            <Textarea
              name="reverse_reason"
              rows={2}
              value={reason}
              aria-required="true"
              aria-invalid={error ? true : undefined}
              onChange={(event) => {
                setReason(event.target.value);
                setError(undefined);
                setRefused(undefined);
              }}
              className="min-h-16 text-sm"
            />
          }
        />
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
      </Field.Root>
      {refused ? (
        <p role="alert" data-slot="refused" className="text-sm text-destructive">
          {refused}
        </p>
      ) : null}
    </Form>
  );
}
