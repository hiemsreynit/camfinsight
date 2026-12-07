import { Money } from "@/components/shared/money";
import { formatMoney } from "@/lib/money";
import type { Currency } from "@/lib/types/financial-accounts";
import { cn } from "@/lib/utils";
import { billsPage, fill } from "./content";

export function MoneyCell({ amount, currency, usd, className, align = "right" }: { amount: number; currency: Currency; usd?: number; className?: string; align?: "left" | "right" }) {
  return (
    <span className={cn("flex flex-col wrap-anywhere", align === "right" ? "items-end text-right" : "items-start text-left", className)}>
      <Money amount={amount} currency={currency} />
      {currency === "KHR" && usd !== undefined ? <span className="text-xs text-muted-foreground">{fill(billsPage.approx, { amount: formatMoney(usd, "USD") })}</span> : null}
    </span>
  );
}
