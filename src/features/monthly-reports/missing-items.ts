/**
 * The reports API lists what a report is missing as separate sentences, one per account ("No bank statement imported
 * for "ABA Business Account" (November 2026)", the same for each account, …). Here they are said once and plainly:
 * the accounts without a statement in one line, the grammar fixed. Anything not recognised is kept word for word.
 * No React and no server calls, so it is unit-tested in e2e/monthly-reports/logic.spec.ts.
 */

const STATEMENT = /^No bank statement imported for "(.+)" \([^)]*\)\.?$/i;
const UNCATEGORISED = /^(\d+) transactions? (?:are|is) uncategori[sz]ed\.?$/i;
const NO_AI = /^AI summary is not available\b/i;
const NOT_FINAL = /^Month to date, not final\.?$/i;

/** "A", "A and B", "A, B and C" */
const listOf = (names: string[]) => (names.length <= 1 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);

export function tidyMissingItems(items: readonly string[]): string[] {
  const lines: string[] = [];
  const accounts: string[] = [];
  let statementLine = -1;
  for (const raw of items) {
    const item = raw.trim();
    if (item === "") continue;
    const statement = item.match(STATEMENT);
    if (statement) {
      if (statementLine === -1) {
        statementLine = lines.length;
        lines.push("");
      }
      if (!accounts.includes(statement[1])) accounts.push(statement[1]);
      continue;
    }
    const uncategorised = item.match(UNCATEGORISED);
    if (uncategorised) {
      const n = Number(uncategorised[1]);
      lines.push(n === 1 ? "1 transaction has no category" : `${n} transactions have no category`);
    } else if (NO_AI.test(item)) {
      lines.push("No AI summary: regenerate the report to try again");
    } else if (NOT_FINAL.test(item)) {
      lines.push("Month to date: the month isn't over yet");
    } else if (!lines.includes(item)) {
      lines.push(item);
    }
  }
  if (statementLine !== -1) lines[statementLine] = `No bank statement for ${listOf(accounts)}`;
  return lines;
}
