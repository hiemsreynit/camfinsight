import { khrOf } from "./figures";
import type { Currency } from "@/lib/types/financial-accounts";

export type CsvRow = {
  period: string;
  scope: string;
  status: string;
  revenue: number;
  expenses: number;
  net_profit: number;
  /** "1 item", or "—" for none, as the table shows */
  missing: string;
  generated: string;
};

const escape = (value: string) => (/[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value);

export function reportsCsv(rows: CsvRow[], currency: Currency, rate: number, headings: { period: string; scope: string; status: string; revenue: string; expenses: string; net_profit: string; missing: string; generated: string }): string {
  const amount = (usd: number) => (currency === "KHR" ? String(khrOf(usd, rate)) : usd.toFixed(2));
  const lines = [
    [headings.period, headings.scope, headings.status, headings.revenue, headings.expenses, headings.net_profit, headings.missing, headings.generated],
    ...rows.map((row) => [row.period, row.scope, row.status, amount(row.revenue), amount(row.expenses), amount(row.net_profit), row.missing, row.generated]),
  ];
  return lines.map((line) => line.map(escape).join(",")).join("\r\n") + "\r\n";
}
