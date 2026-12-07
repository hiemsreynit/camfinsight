type Params = { get(name: string): string | null };

export type AccountsView = { q: string; type: string | null; status: "active" | "all"; branch: string | null; view: "cards" | "list" };

export function accountsView(params: Params): AccountsView {
  const type = params.get("type");
  return {
    q: params.get("q") ?? "",
    type: type === "BANK_ACCOUNT" || type === "MOBILE_WALLET" || type === "CASH_TILL" ? type : null,
    status: params.get("status") === "all" ? "all" : "active",
    branch: params.get("branch") || null,
    view: params.get("view") === "list" ? "list" : "cards",
  };
}

export type AccountTab = "overview" | "transactions" | "categories" | "statements";
const TABS: readonly AccountTab[] = ["overview", "transactions", "categories", "statements"];
export const tabOf = (value: string | null): AccountTab => TABS.find((tab) => tab === value) ?? "overview";

export type TransactionsView = { q: string; date: string | null | undefined; type: "IN" | "OUT" | null; category: string | null; reconciliation: string | null; page: string | null; size: string };

export function transactionsView(params: Params): TransactionsView {
  const date = params.get("date");
  const type = params.get("type");
  const size = params.get("size");
  return {
    q: params.get("q") ?? "",
    date: date === "all" ? null : date && /^\d{4}-\d{2}-01$/.test(date) ? date : undefined,
    type: type === "IN" || type === "OUT" ? type : null,
    category: params.get("category") || null,
    reconciliation: params.get("recon") || null,
    page: params.get("page"),
    size: size === "25" || size === "50" ? size : (params.get("page_size") ?? "10"),
  };
}

export type ImportsView = { q: string; account: string | null; status: string | null; period: "last3" | "all"; page: string | null; page_size: string | null };

export function importsView(params: Params): ImportsView {
  const status = params.get("status");
  return {
    q: params.get("q") ?? "",
    account: params.get("account") || null,
    status: status === "UPLOADING" || status === "NEEDS_REVIEW" || status === "COMPLETED" || status === "FAILED" ? status : null,
    period: params.get("period") === "all" ? "all" : "last3",
    page: params.get("page"),
    page_size: params.get("page_size"),
  };
}

export type ImportStepName = "categorise" | "review" | "reconcile";
export const importStepOf = (value: string | null): ImportStepName => (value === "review" || value === "reconcile" ? value : "categorise");

export const retryHref = (imp: { account_id: string; period_month: string; statement_import_id: string }) =>
  `/banking/import?account=${imp.account_id}&period=${imp.period_month}&failed=${imp.statement_import_id}&from=/banking?tab=imports`;

export function importHref(imp: { statement_import_id: string; current_step: "UPLOAD" | "CATEGORISE" | "REVIEW" | "RECONCILE" }): string {
  const step = imp.current_step === "REVIEW" ? "review" : imp.current_step === "RECONCILE" ? "reconcile" : "categorise";
  return `/banking/import/${imp.statement_import_id}?step=${step}`;
}
