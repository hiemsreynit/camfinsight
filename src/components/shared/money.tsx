import { formatMoney } from "@/lib/money";
import type { Currency } from "@/lib/types/financial-accounts";
import { cn } from "@/lib/utils";

export function Money({
  amount,
  currency = "USD",
  symbol = true,
  className,
}: {
  amount: number | null | undefined;
  currency?: Currency;
  symbol?: boolean;
  className?: string;
}) {
  return <span className={cn("font-numeric tabular-nums", className)}>{formatMoney(amount, currency, { symbol })}</span>;
}
