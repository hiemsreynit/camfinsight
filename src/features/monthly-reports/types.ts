export type ScopeKey = string;
export const ALL_SCOPE = "all";

export type ReportBranchId = string;
export type ReportMonth = string;
export type PriorMonth = ReportMonth;
export type PlMonth = ReportMonth;
export type CashMonth = ReportMonth;

export type Figures = { revenue: number; expenses: number; net_profit: number };
export type ReportStatus = "COMPLETE" | "INCOMPLETE";
export type Changes = { revenue: number | null; expenses: number | null; net_profit: number | null; margin: number | null };
export type CashPosition = { opening: number; inflows: number; outflows: number; closing: number };
export type OpenItems = { receivables: number; receivables_overdue: number; payables: number; payables_overdue: number };
export type CheckId = "bank" | "sales" | "reconciliation" | "till";

export type ReportCheck = {
  id: CheckId;
  passed: boolean;
  account: string | null;
  signed: number | null;
  total: number | null;
  date: string;
  time: string;
};

export type ReportDailyPoint = { day: number; revenue: number; expenses: number };
export type TopItem = { rank: number; item: string; sales: number; share: number };
