import type { Currency } from "@/lib/types/financial-accounts";

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 });
const usdPlain = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const khrPlain = new Intl.NumberFormat("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 0 });

export const NO_FIGURE = "—";

export function formatMoney(
  amount: number | null | undefined,
  currency: Currency = "USD",
  { symbol = true }: { symbol?: boolean } = {},
): string {
  if (amount === null || amount === undefined) return NO_FIGURE;
  // The sign goes before the symbol, as for USD (-$5.83): -៛23,320, not ៛-23,320
  if (currency === "KHR") return `${amount < 0 ? "-" : ""}${symbol ? "៛" : ""}${khrPlain.format(Math.abs(amount))}`;
  return symbol ? usd.format(amount) : usdPlain.format(amount);
}

export function usdToKhr(usd: number, rate: number): number {
  const cents = Math.round(Math.abs(usd) * 100);
  // `cents * rate / 100` riel, half-up on the magnitude: add half of the divisor before dividing
  const riel = Math.floor((cents * rate + 50) / 100);
  return usd < 0 && riel !== 0 ? -riel : riel;
}

/** An amount in the chosen currency from the stored USD figure */
export function formatConverted(usd: number, currency: Currency, rate: number | null): string {
  if (currency === "KHR") return formatMoney(usdToKhr(usd, rate ?? 1), "KHR");
  return formatMoney(usd, "USD");
}

export const MAX_MONEY = 9_999_999_999_999.99;

export function parseNumber(text: string, decimals: number, max: number): number | null {
  const value = text.trim();
  const pattern = decimals === 0 ? /^\d+$/ : new RegExp(`^(\\d+(\\.\\d{0,${decimals}})?|\\.\\d{1,${decimals}})$`);
  if (!pattern.test(value)) return null;
  const number = Number(value);
  return number <= max ? number : null;
}

export const parseMoney = (text: string, decimals = 2) => parseNumber(text, decimals, MAX_MONEY);

export function roundHalfUp(value: number, decimals = 2): number {
  if (!Number.isFinite(value)) return value;
  const sign = value < 0 ? -1 : 1;
  const [mantissa, exponent = "0"] = Math.abs(value).toString().split("e");
  const shifted = Math.round(Number(`${mantissa}e${Number(exponent) + decimals}`));
  return sign * Number(`${shifted}e-${decimals}`);
}

/** The currency's decimals: 2 for USD, none for riel */
export const decimalsOf = (currency: Currency) => (currency === "KHR" ? 0 : 2);

export function toUsd(amount: number, currency: Currency, exchange_rate: number): number {
  return currency === "USD" ? roundHalfUp(amount, 2) : roundHalfUp(amount / exchange_rate, 2);
}

export const toKhr = (usd: number, exchange_rate: number) => roundHalfUp(usd * exchange_rate, 0);

export function convert(amount: number, from: Currency, to: Currency, exchange_rate: number): number {
  if (from === to) return roundHalfUp(amount, decimalsOf(to));
  return from === "USD" ? toKhr(amount, exchange_rate) : toUsd(amount, "KHR", exchange_rate);
}

/**
 * A short chart-axis label: 1,500 → $1.5k (not a rounded $2k), 250 → $250, 2,500,000 → $2.5M, -800 → -$800.
 * `symbol` is the currency sign, e.g. "$", "US$" or "៛".
 */
export function shortMoney(value: number, symbol = "$"): string {
  const sign = value < 0 ? "-" : "";
  const abs = Math.abs(value);
  const one = (n: number) => String(Number(n.toFixed(1)));
  if (abs >= 1_000_000) return `${sign}${symbol}${one(abs / 1_000_000)}M`;
  if (abs >= 1000) return `${sign}${symbol}${one(abs / 1000)}k`;
  return `${sign}${symbol}${Math.round(abs)}`;
}
