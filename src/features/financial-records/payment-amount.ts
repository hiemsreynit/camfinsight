import { convert, formatMoney } from "@/lib/money";
import type { Currency } from "@/lib/types/financial-accounts";

export function paymentAmount(amount: number, currency: Currency, rate: number, others: (Currency | null | undefined)[]) {
  const own = formatMoney(amount, currency);
  const other = others.find((candidate): candidate is Currency => !!candidate && candidate !== currency) ?? null;
  const approx = other ? formatMoney(convert(amount, currency, other, rate), other) : null;
  return { own, approx, text: approx ? `${own} (≈ ${approx})` : own };
}
