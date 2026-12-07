import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { columnLabel } from "@/components/shared/charts/hidden-table";
import { formatMoney, NO_FIGURE } from "@/lib/money";
import type { ModelResponse, ResultTable } from "@/lib/types/ai-chat";
import { cn } from "@/lib/utils";
import { comparison } from "./content";

/** A "why did it change" table: a name, the earlier period, the later one and the change (all USD) */
export function isComparisonTable(table: ResultTable | null | undefined): table is ResultTable {
  if (!table || table.columns.length !== 4) return false;
  const [, earlier, later, change] = table.columns;
  return change === "change_usd" && earlier.endsWith("_usd") && later.endsWith("_usd");
}

const KIND = /\s*\((income|expense)\)$/i;

const signed = (value: number) => (value > 0 ? `+${formatMoney(value)}` : value < 0 ? `−${formatMoney(Math.abs(value))}` : formatMoney(0));
const percent = (change: number, earlier: number) =>
  earlier ? `${change > 0 ? "+" : change < 0 ? "−" : ""}${Math.abs((change / Math.abs(earlier)) * 100).toFixed(1)}%` : NO_FIGURE;

/** Red when the move is bad news (a cost going up, income going down), green when good */
function tone(change: number, riseIsBad: boolean) {
  if (!change) return "text-muted-foreground";
  return change > 0 === riseIsBad ? "text-destructive" : "text-success";
}

export function ComparisonTable({ response }: { response: ModelResponse }) {
  const table = response.table;
  if (!isComparisonTable(table)) return null;
  const [nameColumn, earlierColumn, laterColumn] = table.columns;
  // Profit splits into income and expense rows, marked "(income)" / "(expense)": no single total
  const mixed = table.rows.some((row) => KIND.test(String(row[0])));
  const riseIsBadByDefault = response.highlights[0]?.rise_is_bad ?? false;
  const rows = table.rows.map((row) => {
    const name = String(row[0] ?? "");
    const kind = KIND.exec(name)?.[1]?.toLowerCase();
    return {
      name: name.replace(KIND, ""),
      kind,
      earlier: Number(row[1] ?? 0),
      later: Number(row[2] ?? 0),
      change: Number(row[3] ?? 0),
      riseIsBad: kind ? kind === "expense" : riseIsBadByDefault,
    };
  });
  const total = rows.reduce((sum, row) => ({ earlier: sum.earlier + row.earlier, later: sum.later + row.later }), { earlier: 0, later: 0 });
  const totalChange = Math.round((total.later - total.earlier) * 100) / 100;
  return (
    <div data-slot="comparison-table" className="overflow-x-auto rounded-lg border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead scope="col">{columnLabel(nameColumn)}</TableHead>
            <TableHead scope="col" className="text-right">{columnLabel(earlierColumn)}</TableHead>
            <TableHead scope="col" className="text-right">{columnLabel(laterColumn)}</TableHead>
            <TableHead scope="col" className="text-right">{comparison.change}</TableHead>
            <TableHead scope="col" className="text-right">{comparison.percentChange}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={`${row.name}-${row.kind ?? ""}`}>
              <TableCell className="font-medium">
                {row.name}
                {row.kind ? <span className="ml-1.5 text-xs font-normal text-muted-foreground">{row.kind === "income" ? comparison.income : comparison.expense}</span> : null}
              </TableCell>
              <TableCell className="text-right font-numeric whitespace-nowrap tabular-nums">{formatMoney(row.earlier)}</TableCell>
              <TableCell className="text-right font-numeric whitespace-nowrap tabular-nums">{formatMoney(row.later)}</TableCell>
              <TableCell className={cn("text-right font-numeric whitespace-nowrap tabular-nums", tone(row.change, row.riseIsBad))}>{signed(row.change)}</TableCell>
              <TableCell className={cn("text-right font-numeric whitespace-nowrap tabular-nums", tone(row.change, row.riseIsBad))}>{percent(row.change, row.earlier)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
        {mixed || rows.length < 2 ? null : (
          <TableFooter>
            <TableRow className="font-semibold">
              <TableCell>{fillTotal(response)}</TableCell>
              <TableCell className="text-right font-numeric whitespace-nowrap tabular-nums">{formatMoney(total.earlier)}</TableCell>
              <TableCell className="text-right font-numeric whitespace-nowrap tabular-nums">{formatMoney(total.later)}</TableCell>
              <TableCell className={cn("text-right font-numeric whitespace-nowrap tabular-nums", tone(totalChange, riseIsBadByDefault))}>{signed(totalChange)}</TableCell>
              <TableCell className={cn("text-right font-numeric whitespace-nowrap tabular-nums", tone(totalChange, riseIsBadByDefault))}>{percent(totalChange, total.earlier)}</TableCell>
            </TableRow>
          </TableFooter>
        )}
      </Table>
    </div>
  );
}

/** "Total expenses", from the first headline ("Expenses · 1–18 Nov 2026") when there is one */
function fillTotal(response: ModelResponse): string {
  const measure = response.highlights[0]?.label.split(" · ")[0]?.trim();
  return measure ? `${comparison.total} ${measure.toLowerCase()}` : comparison.total;
}
