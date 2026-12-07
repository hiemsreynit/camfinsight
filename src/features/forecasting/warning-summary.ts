/**
 * The What-if service reports each finding once per case ("Conservative (P10): cash runs out after 14 day(s).",
 * the same for Expected and Optimistic, …). Here identical findings are said once, naming the cases they apply to.
 * Anything not recognised is kept word for word, so no warning is ever lost.
 * No React and no server calls, so it is unit-tested in e2e/forecasting/logic.spec.ts.
 */

const CASES = { Conservative: "conservative", Expected: "expected", Optimistic: "optimistic" } as const;
type Case = keyof typeof CASES;
const ORDER: Case[] = ["Conservative", "Expected", "Optimistic"];

type Finding = { key: string; text: (cases: string) => string };

export type WarningFormat = { money: (amount: number) => string; day: (isoDate: string) => string };

const amount = (raw: string) => Number(raw.replace(/[^0-9.-]/g, ""));

function findingOf(detail: string, format: WarningFormat): Finding | null {
  const runsOut = detail.match(/^cash runs out after (\d+) day\(s\)\.?$/i);
  if (runsOut) {
    const days = Number(runsOut[1]);
    return { key: `out:${days}`, text: (cases) => `${cases}: cash runs out after ${days} ${days === 1 ? "day" : "days"}.` };
  }
  const dips = detail.match(/^cash dips below the safety buffer on (\d{4}-\d{2}-\d{2}) before recovering\.?$/i);
  if (dips) {
    const date = format.day(dips[1]);
    return { key: `dip:${dips[1]}`, text: (cases) => `${cases}: cash dips below the safety buffer on ${date}, then recovers.` };
  }
  const closing = detail.match(/^closing cash (.+?) is below the safety buffer (.+?)\.?$/i);
  if (closing) {
    const cash = amount(closing[1]);
    const buffer = amount(closing[2]);
    if (!Number.isFinite(cash) || !Number.isFinite(buffer)) return null;
    return {
      key: `close:${cash}:${buffer}`,
      text: (cases) => (buffer === 0 ? `${cases}: closing cash goes negative (${format.money(cash)}).` : `${cases}: closing cash ${format.money(cash)} is below the ${format.money(buffer)} safety buffer.`),
    };
  }
  return null;
}

/** "Conservative", "Expected and optimistic", "All three cases" */
function caseList(cases: Case[]): string {
  if (cases.length === ORDER.length) return "All three cases";
  const names = ORDER.filter((c) => cases.includes(c)).map((c, i) => (i === 0 ? c : CASES[c]));
  return names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

export function summariseWarnings(warnings: readonly string[], format: WarningFormat): string[] {
  const grouped = new Map<string, { finding: Finding; cases: Case[] }>();
  const other: string[] = [];
  for (const warning of warnings) {
    const match = warning.match(/^(Conservative|Expected|Optimistic) \(P\d+\): (.+)$/);
    const finding = match ? findingOf(match[2].trim(), format) : null;
    if (!match || !finding) {
      if (!other.includes(warning)) other.push(warning);
      continue;
    }
    const entry = grouped.get(finding.key) ?? { finding, cases: [] };
    if (!entry.cases.includes(match[1] as Case)) entry.cases.push(match[1] as Case);
    grouped.set(finding.key, entry);
  }
  // Findings for more cases first: what is true in every case matters most
  const lines = [...grouped.values()].sort((a, b) => b.cases.length - a.cases.length).map(({ finding, cases }) => finding.text(caseList(cases)));
  return [...lines, ...other];
}
