import { formatMoney } from "@/lib/money";
import type { ResultTable } from "@/lib/types/ai-chat";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

/** `2026-05` is May; anything else is the text as it is */
export function xLabel(value: string | number | null): string {
  const text = String(value ?? "");
  const month = /^\d{4}-(\d{2})$/.exec(text);
  return month ? MONTHS[Number(month[1]) - 1] : text;
}

/** `revenue_usd` is Revenue, `units_sold` Units sold, `amount_khr` Amount (KHR): the label derived from the column's name */
export function columnLabel(column: string): string {
  const base = column.replace(/_(usd|khr)$/, "").replace(/_/g, " ");
  const label = base.charAt(0).toUpperCase() + base.slice(1);
  if (column.endsWith("_khr")) return `${label} (KHR)`;
  return label;
}

/** A cell of a column: USD with its symbol, KHR with ៛, any other number as it is */
export function cellText(column: string, value: string | number | null): string {
  if (typeof value !== "number") return String(value ?? "");
  if (column.endsWith("_usd")) return formatMoney(value, "USD");
  if (column.endsWith("_khr")) return formatMoney(value, "KHR");
  return String(value);
}

export function HiddenTable({
  caption,
  table,
  x,
  columns,
  labelOf = columnLabel,
}: {
  caption: string;
  table: ResultTable;
  x: string;
  columns: string[];
  labelOf?: (column: string) => string;
}) {
  const xIndex = table.columns.indexOf(x);
  const indexes = columns.map((column) => table.columns.indexOf(column));
  return (
    <div className="sr-only">
      <table>
        <caption>{caption}</caption>
        <thead>
          <tr>
            <th scope="col">{labelOf(x)}</th>
            {columns.map((column) => (
              <th key={column} scope="col">
                {labelOf(column)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row, rowIndex) => (
            <tr key={`${String(row[xIndex])}-${rowIndex}`}>
              <th scope="row">{xLabel(row[xIndex])}</th>
              {indexes.map((index, position) => (
                <td key={columns[position]}>{cellText(columns[position], row[index])}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
