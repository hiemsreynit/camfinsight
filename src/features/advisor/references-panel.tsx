"use client";

import Link from "next/link";
import { Button, buttonVariants } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useFinanceRows } from "@/components/layout/finance-rows-provider";
import { useBusinessRows } from "@/components/layout/business-rows-provider";
import { Money } from "@/components/shared/money";
import { formatDate, formatTime } from "@/lib/format";
import type { ChatMessage, Reference } from "@/lib/types/ai-chat";
import { cn } from "@/lib/utils";
import { fill, panel } from "./content";
import { REFERENCE_ICONS } from "./references";
import { pageFor, withEquivalent } from "./rules";

export type PanelState = { message_id: string; index: number; opener: HTMLElement | null } | null;

function Rows({ children }: { children: React.ReactNode }) {
  return <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-sm">{children}</dl>;
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-right wrap-anywhere">{children}</dd>
    </>
  );
}

function Preview({ reference, rate }: { reference: Reference; rate: number }) {
  const { rows } = useFinanceRows();
  const { rows: sharedRows } = useBusinessRows();
  const branchNameOf = (branch_id: string | null | undefined) =>
    sharedRows.branches.find((b) => b.branch_id === branch_id)?.branch_name ?? "";
  if (reference.record_id === null) return null;
  const id = reference.record_id;
  if (reference.type === "bill") {
    const bill = rows.bills.find((row) => row.bill_id === id);
    if (bill)
      return (
        <Rows>
          <Row label={panel.reference}>{bill.bill_number}</Row>
          <Row label={panel.supplier}>{bill.supplier_name}</Row>
          <Row label={panel.billDate}>{bill.bill_date ? formatDate(bill.bill_date) : "—"}</Row>
          <Row label={panel.due}>{bill.due_date ? formatDate(bill.due_date) : "—"}</Row>
          <Row label={panel.branch}>{branchNameOf(bill.branch_id)}</Row>
          <Row label={panel.total}>{withEquivalent(bill.total_amount, bill.currency, rate)}</Row>
          <Row label={panel.balanceDue}>{withEquivalent(bill.balance_due, bill.currency, rate)}</Row>
        </Rows>
      );
  }
  if (reference.type === "transaction") {
    const transaction = rows.transactions.find((row) => row.transaction_id === id);
    if (transaction)
      return (
        <Rows>
          <Row label={panel.reference}>{transaction.reference_number ?? transaction.transaction_id}</Row>
          <Row label={panel.date}>{formatDate(transaction.transaction_date)}</Row>
          <Row label={panel.description}>{transaction.description}</Row>
          <Row label={panel.branch}>{branchNameOf(transaction.branch_id)}</Row>
          <Row label={panel.amount}>
            <Money amount={transaction.original_amount} currency={transaction.original_currency} />
          </Row>
          <Row label={panel.usdEquivalent}>
            <Money amount={transaction.usd_equivalent} currency="USD" />
          </Row>
        </Rows>
      );
  }
  // Any other type: only its label and amount
  return (
    <Rows>
      <Row label={panel.reference}>{reference.label}</Row>
      {reference.amount ? (
        <Row label={panel.amount}>
          <Money amount={reference.amount.value} currency={reference.amount.currency} />
        </Row>
      ) : null}
    </Rows>
  );
}

export function ReferencesPanel({
  state,
  message,
  onChoose,
  onClose,
}: {
  state: PanelState;
  /** The turn the panel was opened from */
  message: ChatMessage | undefined;
  onChoose: (index: number) => void;
  onClose: () => void;
}) {
  const response = message?.model_response;
  const open = state !== null && message !== undefined && response != null;
  const references = response?.references ?? [];
  const chosen = state ? references[state.index] : undefined;
  const href = chosen ? pageFor(chosen) : null;
  const opener = state?.opener;
  return (
    <Sheet open={open} onOpenChange={(next) => !next && onClose()}>
      <SheetContent
        side="right"
        showCloseButton={false}
        finalFocus={() => (opener && opener.isConnected && opener.offsetParent !== null ? opener : true)}
        className="gap-0 data-[side=right]:w-full! data-[side=right]:sm:max-w-md!"
        data-slot="references-panel"
      >
        <SheetHeader className="gap-1 border-b p-4 pr-4">
          <SheetTitle className="text-base font-semibold">
            {panel.title}{" "}
            <span data-slot="panel-count" className="ml-1 rounded-full bg-muted px-2 py-0.5 font-numeric text-xs tabular-nums">
              {references.length}
            </span>
          </SheetTitle>
          {message ? (
            <SheetDescription className="wrap-anywhere">
              {fill(panel.used, { question: message.user_prompt, date: formatDate(message.created_at), time: formatTime(message.created_at) })}
            </SheetDescription>
          ) : null}
        </SheetHeader>
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
          <ul className="flex flex-col gap-2">
            {references.map((reference, index) => {
              const Icon = REFERENCE_ICONS[reference.type];
              return (
              <li key={`${reference.type}-${reference.label}`}>
                <button
                  type="button"
                  aria-current={state?.index === index ? "true" : undefined}
                  onClick={() => onChoose(index)}
                  className={cn(
                    "flex min-h-14 w-full items-center gap-3 rounded-lg border px-3 py-2.5 text-left text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                    state?.index === index ? "border-primary bg-accent/60" : "hover:bg-muted",
                  )}
                >
                  <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground [&_svg]:size-4">
                    <Icon />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className={cn("font-medium wrap-anywhere", reference.record_id !== null && "text-primary")}>{reference.label}</span>
                    <span className="text-xs text-muted-foreground capitalize">{reference.type.replace("_", " ")}</span>
                  </span>
                  {reference.amount ? <Money amount={reference.amount.value} currency={reference.amount.currency} className="shrink-0 font-medium" /> : null}
                </button>
              </li>
              );
            })}
          </ul>
          {chosen && chosen.record_id !== null ? (
            <section data-slot="panel-preview" aria-label={panel.preview} className="flex flex-col gap-2 rounded-lg border bg-muted/40 p-3">
              <h3 className="text-xs font-medium text-muted-foreground">{panel.preview}</h3>
              <Preview reference={chosen} rate={response?.exchange_rate ?? 1} />
            </section>
          ) : null}
        </div>
        <SheetFooter className="flex-row flex-wrap justify-end gap-2 border-t p-4">
          {href && chosen ? (
            <Link href={href} className={cn(buttonVariants(), "h-10 px-4")}>
              {fill(panel.open, { record: chosen.label })}
            </Link>
          ) : null}
          <Button type="button" variant="outline" className="h-10 px-4" onClick={onClose}>
            {panel.close}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

