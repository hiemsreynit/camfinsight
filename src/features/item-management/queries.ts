import { phnomPenhDay } from "@/lib/format";
import { paginate, type Page } from "@/lib/page-size";
import type { AdjustmentType, Item, ItemCategory, StockAdjustment, StockMovement, Unit } from "@/lib/types/inventory";
import type { SaleSource } from "@/lib/types/sales";
import type { ItemRows, SaleRow } from "./item-rows";
import { isLow, isNegative, round2, round3, stockQuantity, stockRowsIn } from "./rules";

type Params = { get(name: string): string | null };

// Code-unit order of the lowercased text, so the server render and the browser agree
export const byText = (a: string, b: string) => {
  const [x, y] = [a.toLowerCase(), b.toLowerCase()];
  return x < y ? -1 : x > y ? 1 : 0;
};

export function newestFirst<T>(rows: T[], time: (row: T) => string): T[] {
  return [...rows].reverse().sort((a, b) => Date.parse(time(b)) - Date.parse(time(a)));
}

export const withoutRows = (rows: ItemRows): ItemRows => ({ ...rows, items: [], item_stocks: [], stock_movements: [], stock_adjustments: [], sales: [] });

const matchesBranch = (row_branch: string, scopeBranch: string | null) => scopeBranch === null || row_branch === scopeBranch;

export type ActiveFilter = "all" | "active" | "inactive";
export const ACTIVE_FILTERS: readonly ActiveFilter[] = ["all", "active", "inactive"];
const activeFilter = (value: string | null): ActiveFilter => ACTIVE_FILTERS.find((v) => v === value) ?? "all";

export type SourceFilter = "all" | "SHOPIFY" | "MANUAL";
export const SOURCE_FILTERS: readonly SourceFilter[] = ["all", "SHOPIFY", "MANUAL"];
const sourceFilter = (value: string | null): SourceFilter => SOURCE_FILTERS.find((v) => v === value) ?? "all";

export type ItemView = { q: string; branch: string | null; category: string | null; status: ActiveFilter; source: SourceFilter; page: string | null; page_size: string | null };

export function itemView(params: Params): ItemView {
  return {
    q: params.get("q") ?? "",
    branch: params.get("branch") || null,
    category: params.get("category") || null,
    status: activeFilter(params.get("status")),
    source: sourceFilter(params.get("source")),
    page: params.get("page"),
    page_size: params.get("page_size"),
  };
}

export type ItemListRow = {
  item: Item;
  category_name: string;
  unit_name: string;
  stock: number;
  low: boolean;
  negative: boolean;
};

export function queryItems(rows: ItemRows, view: ItemView, scopeBranch: string | null): Page<ItemListRow> {
  const needle = view.q.trim().toLowerCase();
  const kept = [...rows.items]
    .sort((a, b) => byText(a.item_name, b.item_name))
    .filter(
      (item) =>
        (view.category === null || item.item_category_id === view.category) &&
        (view.status === "all" || item.is_active === (view.status === "active")) &&
        (view.source === "all" || (item.source ?? "MANUAL") === view.source) &&
        (needle === "" || item.item_name.toLowerCase().includes(needle) || (item.sku ?? "").toLowerCase().includes(needle)),
    )
    .map((item) => {
      const inScope = stockRowsIn(rows.item_stocks, item.item_id, scopeBranch);
      return {
        item,
        category_name: rows.item_categories.find((c) => c.item_category_id === item.item_category_id)?.item_category_name ?? "",
        unit_name: rows.units.find((u) => u.unit_id === item.unit_id)?.unit_name ?? "",
        stock: stockQuantity(rows.item_stocks, item.item_id, scopeBranch),
        low: isLow(item, inScope),
        negative: isNegative(inScope),
      };
    });
  return paginate(kept, view.page, view.page_size);
}

export type ItemCardFigures = { active: number; inactive: number; low: number; out: number; stock_value: number };

export function itemCardFigures(rows: ItemRows, scopeBranch: string | null): ItemCardFigures {
  let low = 0;
  let out = 0;
  let sum = 0;
  for (const item of rows.items) {
    const inScope = stockRowsIn(rows.item_stocks, item.item_id, scopeBranch);
    if (isLow(item, inScope)) low += 1;
    if (inScope.some((stock) => stock.quantity <= 0)) out += 1;
    for (const stock of inScope) sum += Math.round(stock.quantity * 1000) * Math.round(item.cost_price * 100);
  }
  const active = rows.items.filter((item) => item.is_active).length;
  return { active, inactive: rows.items.length - active, low, out, stock_value: Math.floor((sum + 500) / 1000) / 100 };
}

export type NameView = { q: string; status: ActiveFilter; page: string | null; page_size: string | null };

export function nameView(params: Params): NameView {
  return { q: params.get("q") ?? "", status: activeFilter(params.get("status")), page: params.get("page"), page_size: params.get("page_size") };
}

export type NameRow = { id: string; name: string; is_active: boolean; count: number };

/** Search on the name and Status, ordered by name; `count` is every item that uses it, inactive ones included */
export function queryNames(kind: "categories" | "units", rows: ItemRows, view: NameView): Page<NameRow> {
  const needle = view.q.trim().toLowerCase();
  const all: NameRow[] =
    kind === "categories"
      ? rows.item_categories.map((c: ItemCategory) => ({ id: c.item_category_id, name: c.item_category_name, is_active: c.is_active, count: rows.items.filter((i) => i.item_category_id === c.item_category_id).length }))
      : rows.units.map((u: Unit) => ({ id: u.unit_id, name: u.unit_name, is_active: u.is_active, count: rows.items.filter((i) => i.unit_id === u.unit_id).length }));
  const kept = all
    .sort((a, b) => byText(a.name, b.name))
    .filter((row) => (view.status === "all" || row.is_active === (view.status === "active")) && (needle === "" || row.name.toLowerCase().includes(needle)));
  return paginate(kept, view.page, view.page_size);
}

export type MovementView = { branch: string | null; page: string | null; page_size: string | null };

export function movementView(params: Params): MovementView {
  return { branch: params.get("branch") || null, page: params.get("page"), page_size: params.get("page_size") };
}

/** The item's movements in scope, newest first */
export function queryMovements(rows: ItemRows, item_id: string, scopeBranch: string | null, view: MovementView): Page<StockMovement> {
  const kept = newestFirst(
    rows.stock_movements.filter((m) => m.item_id === item_id && matchesBranch(m.branch_id, scopeBranch)),
    (m) => m.created_at,
  );
  return paginate(kept, view.page, view.page_size);
}

export const ADJUSTMENT_TYPES: readonly AdjustmentType[] = ["INITIAL_STOCK", "STOCK_INCREASE", "STOCK_DECREASE", "STOCK_CORRECTION"];

export type AdjustmentView = { q: string; branch: string | null; type: AdjustmentType | null; page: string | null; page_size: string | null };

export function adjustmentView(params: Params): AdjustmentView {
  return {
    q: params.get("q") ?? "",
    branch: params.get("branch") || null,
    type: ADJUSTMENT_TYPES.find((t) => t === params.get("type")) ?? null,
    page: params.get("page"),
    page_size: params.get("page_size"),
  };
}

export type AdjustmentListRow = { adjustment: StockAdjustment; item: Item | undefined; movement: StockMovement | undefined; written_off: number | null };

export function queryAdjustments(rows: ItemRows, view: AdjustmentView, scopeBranch: string | null): Page<AdjustmentListRow> {
  const needle = view.q.trim().toLowerCase();
  const kept = newestFirst(
    rows.stock_adjustments.filter((a) => matchesBranch(a.branch_id, scopeBranch)),
    (a) => a.adjusted_at,
  )
    .filter((a) => view.type === null || a.adjustment_type === view.type)
    .map((adjustment): AdjustmentListRow => {
      const item = rows.items.find((i) => i.item_id === adjustment.item_id);
      return {
        adjustment,
        item,
        movement: rows.stock_movements.find((m) => m.reference_id === adjustment.stock_adjustment_id),
        written_off: adjustment.adjustment_type === "STOCK_DECREASE" && item ? round2(Math.round(adjustment.quantity * 1000) * Math.round(item.cost_price * 100) / 1e5) : null,
      };
    })
    .filter((row) => needle === "" || (row.item?.item_name ?? "").toLowerCase().includes(needle) || (row.adjustment.reason ?? "").toLowerCase().includes(needle));
  return paginate(kept, view.page, view.page_size);
}

export const SALE_SOURCES: readonly SaleSource[] = ["WALK_IN", "POS", "SHOPIFY", "WEBILL365", "FILE_IMPORT"];

export type SaleView = { q: string; branch: string | null; source: SaleSource | null; date: string | null; page: string | null; page_size: string | null };

export function dateParam(value: string | null): string | null {
  if (value === null || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [y, m, d] = value.split("-").map(Number);
  const probe = new Date(Date.UTC(y, m - 1, d));
  return probe.getUTCFullYear() === y && probe.getUTCMonth() === m - 1 && probe.getUTCDate() === d ? value : null;
}

export function saleView(params: Params): SaleView {
  return {
    q: params.get("q") ?? "",
    branch: params.get("branch") || null,
    source: SALE_SOURCES.find((s) => s === params.get("source")) ?? null,
    date: dateParam(params.get("date")),
    page: params.get("page"),
    page_size: params.get("page_size"),
  };
}

export function querySales(rows: ItemRows, view: SaleView, scopeBranch: string | null): Page<SaleRow> {
  const needle = view.q.trim().toLowerCase();
  const names = (row: SaleRow) => row.lines.map((line) => rows.items.find((i) => i.item_id === line.item_id)?.item_name ?? "");
  const kept = newestFirst(
    rows.sales.filter((row) => matchesBranch(row.sale.branch_id, scopeBranch)),
    (row) => row.sale.sale_date,
  ).filter(
    (row) =>
      (view.source === null || row.sale.source === view.source) &&
      (view.date === null || phnomPenhDay(row.sale.sale_date) === view.date) &&
      (needle === "" || (row.sale.sale_reference ?? "").toLowerCase().includes(needle) || names(row).some((name) => name.toLowerCase().includes(needle))),
  );
  return paginate(kept, view.page, view.page_size);
}

export type SaleCardFigures = { units: number; revenue: number; top_item_id: string | null; online: number };

export function saleCardFigures(rows: ItemRows, scopeBranch: string | null): SaleCardFigures {
  const completed = rows.sales.filter((row) => row.sale.status === "COMPLETED" && matchesBranch(row.sale.branch_id, scopeBranch));
  const perItem = new Map<string, number>();
  let units = 0;
  for (const row of completed) {
    for (const line of row.lines) {
      units += line.quantity_sold;
      perItem.set(line.item_id, (perItem.get(line.item_id) ?? 0) + line.quantity_sold);
    }
  }
  const name = (id: string) => rows.items.find((i) => i.item_id === id)?.item_name ?? "";
  const top = [...perItem.entries()].sort((a, b) => b[1] - a[1] || byText(name(a[0]), name(b[0])))[0];
  const usd = (list: SaleRow[]) => round2(list.reduce((sum, row) => sum + row.usd_equivalent, 0));
  return {
    units: round3(units),
    revenue: usd(completed),
    top_item_id: top?.[0] ?? null,
    online: usd(completed.filter((row) => row.sale.source === "SHOPIFY")),
  };
}

export { branchChoices } from "@/lib/branch-helpers";
