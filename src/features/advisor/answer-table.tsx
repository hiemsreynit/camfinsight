import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDate } from "@/lib/format";
import type { ModelResponse } from "@/lib/types/ai-chat";
import type { Currency } from "@/lib/types/financial-accounts";
import { tableLabels } from "./content";
import { withEquivalent } from "./rules";

// Seen live: account balances shown as "14714.08". A column named for money is shown as money (counts never are)
const MONEY = /(_usd|_khr)$|balance|amount|revenue|income|expense|profit|owed|price|cost|spent|paid|sales$|total$/i;
const COUNT = /count|number|qty|quantity|units|percent|pct|rate|days|^total_(branches|customers|items|invoices|bills|transactions)/i;
const isMoneyColumn = (column: string) => MONEY.test(column) && !COUNT.test(column);

/** A one-row table whose numbers are all already in the highlight cards says nothing new */
function repeatsHighlights(response: ModelResponse): boolean {
  const table = response.table;
  if (!table || table.rows.length !== 1 || response.highlights.length === 0) return false;
  const numbers = table.rows[0].filter((cell): cell is number => typeof cell === "number");
  return numbers.length > 0 && numbers.every((n) => response.highlights.some((h) => Math.abs(h.value - n) < 0.005));
}

export function AnswerTable({ response }: { response: ModelResponse }) {
  const table = response.table;
  if (!table || table.columns.length === 0 || repeatsHighlights(response)) return null;
  const at = (name: string) => table.columns.indexOf(name);
  const [bill, supplier, branch, due, amount, currency] = ["bill_number", "supplier_name", "branch_name", "due_date", "total_amount", "currency"].map(at);
  if ([bill, supplier, branch, due, amount, currency].every((index) => index >= 0)) {
    return (
      <div data-slot="answer-table" className="rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              {[tableLabels.bill, tableLabels.supplier, tableLabels.branch, tableLabels.due, tableLabels.amount].map((label, index) => (
                <TableHead key={label} scope="col" className={index === 4 ? "text-right" : undefined}>
                  {label}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {table.rows.map((row) => (
              <TableRow key={String(row[bill])}>
                <TableCell className="whitespace-nowrap font-medium">{String(row[bill])}</TableCell>
                <TableCell className="whitespace-nowrap">{String(row[supplier])}</TableCell>
                <TableCell className="whitespace-nowrap">{String(row[branch])}</TableCell>
                <TableCell className="whitespace-nowrap">{formatDate(String(row[due]))}</TableCell>
                <TableCell className="text-right font-numeric whitespace-nowrap tabular-nums">{withEquivalent(Number(row[amount]), row[currency] as Currency, response.exchange_rate)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    );
  }

  const formatHeader = (col: string) => {
    const clean = col.replace(/_(usd|khr)$/i, (_, c: string) => ` (${c.toUpperCase()})`).replace(/_/g, " ").trim();
    return clean.charAt(0).toUpperCase() + clean.slice(1);
  };

  return (
    <div data-slot="answer-table" className="rounded-lg border">
      <Table>
        <TableHeader>
          <TableRow>
            {table.columns.map((col, idx) => (
              <TableHead key={col} scope="col" className={idx === table.columns.length - 1 && table.columns.length > 1 ? "text-right" : undefined}>
                {formatHeader(col)}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {table.rows.map((row, rowIdx) => (
            <TableRow key={rowIdx}>
              {table.columns.map((col, colIdx) => {
                const cell = row[colIdx];
                const isRight = colIdx === table.columns.length - 1 && table.columns.length > 1;
                let display = cell === null || cell === undefined ? "—" : String(cell);
                if (typeof cell === "number" && isMoneyColumn(col)) {
                  const currCol = table.columns.indexOf("currency");
                  const curr = (currCol >= 0 && (row[currCol] === "USD" || row[currCol] === "KHR") ? row[currCol] : "USD") as Currency;
                  display = withEquivalent(cell, curr, response.exchange_rate);
                } else if (typeof cell === "number" && !Number.isInteger(cell)) {
                  // a computed figure arrives with all its digits; two are enough to read
                  display = cell.toLocaleString("en-US", { maximumFractionDigits: 2 });
                } else if (typeof cell === "string" && /^\d{4}-\d{2}-\d{2}$/.test(cell)) {
                  display = formatDate(cell);
                }
                return (
                  <TableCell key={col} className={isRight ? "text-right font-numeric whitespace-nowrap tabular-nums" : colIdx === 0 ? "whitespace-nowrap font-medium" : "whitespace-nowrap"}>
                    {display}
                  </TableCell>
                );
              })}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
