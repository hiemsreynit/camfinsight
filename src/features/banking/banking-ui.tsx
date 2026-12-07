"use client";

import Link from "next/link";
import { BanknoteIcon, BuildingIcon } from "lucide-react";
import { Field } from "@base-ui/react/field";
import { StatusBadge, type StatusTone } from "@/components/shared/status-badge";
import { RequiredMark } from "@/components/shared/text-field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { buttonVariants } from "@/components/ui/button";
import { formatDate } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import type { Currency } from "@/lib/types/financial-accounts";
import type { ReconciliationLabel } from "@/lib/types/banking";
import { cn } from "@/lib/utils";
import { common, fill, overview, reconLabels } from "./content";
import type { AccountDto } from "./banking-env";
import { convert } from "./rules";

export function PageHeader({ title, subtitle, children }: { title: string; subtitle?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0">
        <h1 tabIndex={-1} className="text-2xl font-semibold outline-none">
          {title}
        </h1>
        {subtitle ? <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p> : null}
      </div>
      {children ? <div className="flex flex-wrap items-center gap-2">{children}</div> : null}
    </div>
  );
}

const LOGO: Record<string, { text: string; className: string }> = {
  ABA: { text: "ABA", className: "bg-chart-2 text-white" },
  ACLEDA: { text: "AC", className: "bg-chart-1 text-white" },
  WING: { text: "W", className: "bg-success text-background" },
};

/** The account's logo or initials: the provider's mark, or a note icon for a till */
export function AccountLogo({ account, className }: { account: Pick<AccountDto, "provider" | "account_type">; className?: string }) {
  const mark = account.provider ? LOGO[account.provider] : null;
  return (
    <span aria-hidden="true" className={cn("flex size-10 shrink-0 items-center justify-center rounded-lg text-xs font-semibold", mark ? mark.className : "bg-muted text-muted-foreground", className)}>
      {mark ? mark.text : <BanknoteIcon className="size-5" />}
    </span>
  );
}

const TONES: Record<ReconciliationLabel["kind"], StatusTone> = {
  DEACTIVATED: "neutral",
  RETURNED: "danger",
  SUBMITTED: "info",
  NEEDS_REVIEW: "warning",
  RECONCILED: "success",
  TILL_BALANCED: "success",
  TILL_NOT_BALANCED: "warning",
  NONE: "neutral",
};

export function labelText(label: ReconciliationLabel): string {
  if (label.kind === "NEEDS_REVIEW") return fill(label.count === 1 ? reconLabels.NEEDS_REVIEW_ONE : reconLabels.NEEDS_REVIEW, { count: label.count ?? 0 });
  if (label.kind === "RECONCILED") return fill(reconLabels.RECONCILED, { date: label.date ? formatDate(label.date).replace(/ \d{4}$/, "") : "date unavailable" });
  return reconLabels[label.kind];
}

export function ReconciliationBadge({ label, className }: { label: ReconciliationLabel; className?: string }) {
  return (
    <StatusBadge tone={TONES[label.kind]} className={className}>
      <span className="truncate">{labelText(label)}</span>
    </StatusBadge>
  );
}

/** An amount with its currency as a small suffix */
export function Balance({ amount, currency, className }: { amount: number; currency: Currency; className?: string }) {
  return (
    <span className={cn("inline-flex items-baseline gap-1.5 whitespace-nowrap", className)}>
      <span className="font-numeric font-semibold tabular-nums">{formatMoney(amount, currency)}</span>
      <span className="text-xs font-medium text-muted-foreground">{currency}</span>
    </span>
  );
}

export function BalanceLines({ account, rate, align = "start", size = "md" }: { account: AccountDto; rate: number | null; align?: "start" | "end"; size?: "md" | "sm" }) {
  const [first, second] = account.balances;
  const amountClass = size === "md" ? "text-2xl" : "text-sm";
  let line: string;
  if (account.account_type === "CASH_TILL" && second) line = fill(second.currency === "KHR" ? overview.plusKhr : overview.plusUsd, { amount: formatMoney(second.current_balance, second.currency) });
  else {
    const other: Currency = first.currency === "USD" ? "KHR" : "USD";
    const converted = convert(first.current_balance, first.currency, other, rate);
    line = fill(overview.approx, { amount: converted === null ? common.noFigure : formatMoney(converted, other) });
  }
  return (
    <div className={cn("flex min-w-0 flex-col gap-0.5", align === "end" && "items-end text-right")}>
      <Balance amount={first.current_balance} currency={first.currency} className={cn(amountClass)} />
      <span className="font-numeric text-xs whitespace-nowrap tabular-nums text-muted-foreground">{line}</span>
    </div>
  );
}

export function BranchLine({ account, owner }: { account: Pick<AccountDto, "branch_name" | "branch_is_active">; owner: boolean }) {
  return (
    <span className="flex min-w-0 items-center gap-2 text-sm text-muted-foreground">
      <BuildingIcon aria-hidden="true" className="size-4 shrink-0" />
      <span className="truncate" title={account.branch_name ?? common.businessWide}>
        {account.branch_name ?? common.businessWide}
      </span>
      {owner && account.branch_is_active === false ? <span className="shrink-0 rounded-md bg-muted px-1.5 py-0.5 text-xs text-foreground">{common.branchInactive}</span> : null}
    </span>
  );
}

export function Truncated({ text, full, className }: { text: string; /** Shown on hover when `text` is a shortened form */ full?: string; className?: string }) {
  return (
    <span title={full ?? text} tabIndex={0} className={cn("block min-w-0 truncate rounded-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50", className)}>
      {text}
    </span>
  );
}

export function LinkButton({ href, children, variant = "outline", className }: { href: string; children: React.ReactNode; variant?: "outline" | "default"; className?: string }) {
  return (
    <Link href={href} className={cn(buttonVariants({ variant }), "h-10 px-4", className)}>
      {children}
    </Link>
  );
}

/** A required or optional choice: a labelled select with its error under it; the trigger carries `data-field` so a failed submit can focus it */
export function SelectField({
  field,
  label,
  placeholder,
  value,
  options,
  error,
  hint,
  disabled,
  required = true,
  shown,
  onChange,
}: {
  field: string;
  label: string;
  placeholder?: string;
  value: string;
  options: { value: string; label: string }[];
  error?: string;
  hint?: string;
  disabled?: boolean;
  required?: boolean;
  shown?: { value: string; label: string };
  onChange: (value: string) => void;
}) {
  return (
    <Field.Root name={field} disabled={disabled} className="flex min-w-0 flex-col items-stretch gap-1.5">
      <div className="flex items-baseline gap-2">
        <Field.Label className="text-sm font-medium">{label}</Field.Label>
        {required ? <RequiredMark /> : null}
      </div>
      <Select value={value === "" ? null : value} items={shown ? [...options, shown] : options} onValueChange={(next) => onChange(String(next ?? ""))}>
        <SelectTrigger data-size="field" data-field={field} className="h-10 w-full" aria-invalid={error ? true : undefined} aria-required={required ? "true" : undefined}>
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent alignItemWithTrigger={false}>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value} className="min-h-10">
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {hint ? <p className="text-sm text-muted-foreground">{hint}</p> : null}
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
    </Field.Root>
  );
}
