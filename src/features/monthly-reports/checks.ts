import { ALL_SCOPE, type CheckId, type ReportCheck, type ReportMonth, type ReportStatus, type ScopeKey } from "./types";

export const reportKey = (month: ReportMonth, scope: ScopeKey) => `${month}|${scope}`;
/** A flip's key: its month, scope and check */
export const flipKey = (month: ReportMonth, scope: ScopeKey, check_id: CheckId) => `${month}|${scope}|${check_id}`;

export type Check = ReportCheck & {
  passed: boolean;
  reviewable: boolean;
};

export type CheckSet = {
  month: ReportMonth;
  scope: ScopeKey;
  checks: Check[];
  total: number;
  passed: number;
  failed: number;
  willBe: ReportStatus;
};

export function checksFor(month: ReportMonth, scope: ScopeKey, flips: ReadonlySet<string> | readonly string[]): CheckSet {
  void flips;
  return { month, scope, checks: [], total: 0, passed: 0, failed: 0, willBe: "INCOMPLETE" };
}

/** The checks before any user flips are applied. */
export const emptyCheckSet = (month: ReportMonth, scope: ScopeKey) => checksFor(month, scope, []);

export const checkOrder = (scope: ScopeKey): CheckId[] => (scope === ALL_SCOPE ? ["bank", "sales"] : ["reconciliation", "till", "sales"]);

/** The checks in display order */
export const orderedChecks = (set: CheckSet): Check[] => checkOrder(set.scope).flatMap((id) => {
  const check = set.checks.find((entry) => entry.id === id);
  return check ? [check] : [];
});
