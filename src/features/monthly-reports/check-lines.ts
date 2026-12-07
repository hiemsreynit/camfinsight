import type { Check } from "./checks";
import { dialog as d, completeness as t, fill } from "./content";
import { monthName } from "./figures";
import { lastDayLong, scopeName } from "./report-data";
import type { ReportMonth } from "./types";

export type Line = { id: string; title: string; text: string };

export function lineOf(check: Check, month: ReportMonth, scope: string, owner: string): Line {
  const monthText = monthName(month);
  if (check.id === "sales") return { id: check.id, title: "Sales synchronized", text: fill(t.salesPassed, { date: check.date, time: check.time }) };
  if (check.id === "bank") {
    return {
      id: check.id,
      title: d.bank,
      text: check.passed
        ? fill(d.bankPassed, { total: check.total ?? 0, month: monthText })
        : fill(d.bankFailed, { signed: check.signed ?? 0, total: check.total ?? 0, month: monthText, account: check.account ?? "" }),
    };
  }
  if (check.id === "reconciliation") {
    return {
      id: check.id,
      title: d.reconciliation,
      text: check.passed
        ? fill(d.reconciliationPassed, { account: check.account ?? "", month: monthText, date: check.date, time: check.time })
        : fill(d.reconciliationFailed, { account: check.account ?? "", month: monthText, owner }),
    };
  }
  return { id: check.id, title: d.till, text: fill(d.tillPassed, { date: lastDayLong(month), branch: scopeName(scope) }) };
}

