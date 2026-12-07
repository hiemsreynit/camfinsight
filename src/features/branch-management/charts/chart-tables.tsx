import { formatMoney } from "@/lib/money";
import type { DailyPoint } from "../branch-figures-data";

export function CompareTable({
  caption,
  columns,
  rows,
}: {
  caption: string;
  columns: { branch: string; revenue: string; expenses: string };
  rows: { branch_name: string; revenue: number; expenses: number }[];
}) {
  return (
    <div className="sr-only">
      <table>
        <caption>{caption}</caption>
        <thead>
          <tr>
            <th scope="col">{columns.branch}</th>
            <th scope="col">{columns.revenue}</th>
            <th scope="col">{columns.expenses}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.branch_name}>
              <th scope="row">{row.branch_name}</th>
              <td>{formatMoney(row.revenue, "USD", { symbol: false })}</td>
              <td>{formatMoney(row.expenses, "USD", { symbol: false })}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function DailyTable({
  caption,
  column,
  points,
  value,
  dayLabel,
}: {
  caption: string;
  /** The chosen series' name: Revenue, Expenses or Net profit */
  column: string;
  points: DailyPoint[];
  value: (point: DailyPoint) => number;
  dayLabel: (date: string) => string;
}) {
  return (
    <div className="sr-only">
      <table>
        <caption>{caption}</caption>
        <thead>
          <tr>
            <td />
            <th scope="col">{column}</th>
          </tr>
        </thead>
        <tbody>
          {points.map((point) => (
            <tr key={point.date}>
              <th scope="row">{dayLabel(point.date)}</th>
              <td>{formatMoney(value(point))}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
