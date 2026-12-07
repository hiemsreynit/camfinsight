import { formatMoney } from "@/lib/money";
import type { Currency } from "@/lib/types/financial-accounts";
import { convert } from "../figures";

export function ChartTable({
  caption,
  columns,
  points,
  currency,
  rate,
  dayLabel,
  none,
}: {
  caption: string;
  columns: { date: string; october: string; september: string };
  points: { day: number; october: number; september: number | null }[];
  currency: Currency;
  rate: number;
  dayLabel: (day: number) => string;
  none: string;
}) {
  const shown = (usd: number) => formatMoney(convert(usd, currency, rate), currency, { symbol: false });
  return (
    <div className="sr-only">
      <table>
        <caption>{caption}</caption>
        <thead>
          <tr>
            <th scope="col">{columns.date}</th>
            <th scope="col">{columns.october}</th>
            <th scope="col">{columns.september}</th>
          </tr>
        </thead>
        <tbody>
          {points.map((point) => (
            <tr key={point.day}>
              <th scope="row">{dayLabel(point.day)}</th>
              <td>{shown(point.october)}</td>
              <td>{point.september === null ? none : shown(point.september)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
