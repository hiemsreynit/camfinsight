import "server-only";

import { api } from "./client";

export type ItemChoice = { item_id: string; item_name: string; sku?: string | null };
export type CategoryChoice = { item_category_id: string; item_category_name: string; is_active: boolean };
export type UnitChoice = { unit_id: string; unit_name: string; is_active: boolean };

export type NewItem = { item_name: string; sku?: string; item_category_id: string; unit_id: string; cost_price: number; selling_price: number };

export type ItemRecordStatus = "ACTIVE" | "INACTIVE";
export type StatusAction = "ACTIVATE" | "DEACTIVATE";
export type StockStatus = "IN_STOCK" | "LOW" | "OUT";
export type AdjustmentType = "INITIAL_STOCK" | "STOCK_INCREASE" | "STOCK_DECREASE" | "STOCK_CORRECTION";
export type MovementType = "INITIAL" | "SALE" | "INVOICE_SENT" | "INVOICE_CANCELLED" | "REFUND" | "ADJUSTMENT" | "TRANSFER";
export type SalesTrendPeriod = "WEEKLY" | "MONTHLY";
export type StockMatrixShow = "ALL" | "LOW_OR_OUT";

export type PageResponse<T> = {
  items: T[];
  page: number;
  size: number;
  total_elements: number;
  total_pages: number;
};

export type OpeningStock = {
  branch_id: string;
  quantity: number;
};

export type ItemRequest = {
  item_name: string;
  sku?: string | null;
  item_category_id: string;
  unit_id: string;
  minimum_stock?: number | null;
  allows_decimals?: boolean;
  cost_price: number;
  selling_price: number;
  opening_stocks?: OpeningStock[];
};

export type ItemResponse = {
  item_id: string;
  item_name: string;
  sku: string | null;
  item_category_id: string;
  item_category_name: string;
  unit_id: string;
  unit_name: string;
  cost_price: number;
  selling_price: number;
  margin_percent: number;
  minimum_stock: number | null;
  allows_decimals: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export type ItemListRow = {
  item_id: string;
  item_name: string;
  sku: string | null;
  item_category_id: string;
  item_category_name: string;
  unit_id: string;
  unit_name: string;
  cost_price: number;
  selling_price: number;
  margin_percent: number;
  minimum_stock: number | null;
  total_stock: number;
  stock_status: StockStatus;
  stock_status_label: string;
  low_branch_count: number;
  out_branch_count: number;
  is_active: boolean;
  /** SHOPIFY: linked to a Shopify product; MANUAL: made here or by file import */
  source?: "SHOPIFY" | "MANUAL";
};

export type BranchStock = {
  branch_id: string;
  branch_name: string;
  quantity: number;
  stock_status: StockStatus;
};

export type ItemDetailKpis = {
  total_stock?: number;
  stock_value_at_cost?: number;
  units_sold_this_month?: number;
  revenue_this_month?: number;
  [key: string]: unknown;
};

export type ItemDetail = {
  item: ItemResponse;
  kpis: ItemDetailKpis;
  stock_by_branch: BranchStock[];
};

export type SalesTrendPoint = {
  period_start: string;
  units_sold: number;
};

export type ItemChangeLogEntry = {
  change_log_id: string;
  record_type: string;
  record_id: string;
  action: string;
  previous_value: string | null;
  new_value: string | null;
  change_at: string;
  user_id: string | null;
};

export type ItemSummary = {
  active_count: number;
  inactive_count: number;
  low_stock_count: number;
  low_stock_change_vs_last_week: number;
  out_of_stock_count: number;
  stock_value_at_cost: number;
  stock_value_change_percent: number | null;
};

export type UnitRequest = {
  unit_name: string;
};

export type UnitResponse = {
  unit_id: string;
  unit_name: string;
  is_active: boolean;
  item_count: number;
  created_at: string;
  updated_at: string;
};

export type ItemCategoryRequest = {
  item_category_name: string;
};

export type ItemCategoryResponse = {
  item_category_id: string;
  item_category_name: string;
  is_active: boolean;
  item_count: number;
  created_at: string;
  updated_at: string;
};

export type AdjustmentRequest = {
  branch_id: string;
  item_id: string;
  adjustment_type: AdjustmentType;
  quantity: number;
  reason?: string | null;
};

export type AdjustmentResponse = {
  stock_adjustment_id: string;
  adjusted_at: string;
  item_id: string;
  item_name: string;
  adjustment_type: AdjustmentType;
  quantity: number;
  quantity_change: number;
  quantity_after: number;
  reason: string | null;
  branch_id: string;
  branch_name: string;
  user_id: string;
  adjusted_by_name: string;
};

export type AdjustmentPreview = {
  current: number;
  change: number;
  after: number;
  sufficient: boolean;
};

export type MovementRow = {
  movement_id: string;
  created_at: string;
  movement_type: MovementType;
  item_id: string;
  item_name: string;
  quantity_change: number;
  quantity_after: number;
  branch_id: string;
  branch_name: string;
  reference_id: string | null;
  reference_type: string | null;
  reference_label: string | null;
  by_user_id: string | null;
  by_user_name: string | null;
};

export type BranchColumn = {
  branch_id: string;
  branch_name: string;
};

export type StockMatrixRow = {
  item_id?: string;
  item_name?: string;
  sku?: string | null;
  item_category_id?: string;
  item_category_name?: string;
  unit_id?: string;
  unit_name?: string;
  minimum_stock?: number | null;
  total_stock?: number;
  stock_status?: StockStatus;
  stocks_by_branch?: Record<string, BranchStock | number>;
  [key: string]: unknown;
};

export type StockMatrix = {
  branches: BranchColumn[];
  rows: PageResponse<StockMatrixRow>;
};

export type BranchStockSummary = {
  branch_id: string;
  branch_name: string;
  item_count: number;
  low_count: number;
  out_count: number;
  all_in_stock: boolean;
};

export type ListItemsParams = {
  search?: string;
  categoryId?: string | null;
  stockStatus?: StockStatus | null;
  status?: ItemRecordStatus | null;
  branchId?: string | null;
  page?: number;
  size?: number;
  sort?: string[];
};

export type ListItemCategoriesParams = {
  search?: string;
  status?: ItemRecordStatus | null;
  page?: number;
  size?: number;
  sort?: string[];
};

export type ListUnitsParams = {
  search?: string;
  status?: ItemRecordStatus | null;
  page?: number;
  size?: number;
  sort?: string[];
};

export type ListAdjustmentsParams = {
  search?: string;
  type?: AdjustmentType | null;
  branchId?: string | null;
  itemId?: string | null;
  from?: string;
  to?: string;
  page?: number;
  size?: number;
  sort?: string[];
};

export type AdjustmentPreviewParams = {
  branchId: string;
  itemId: string;
  type: AdjustmentType;
  quantity: number;
};

export type ItemSalesTrendParams = {
  period?: SalesTrendPeriod;
  branchId?: string | null;
};

export type ListItemMovementsParams = {
  branchId?: string | null;
  limit?: number;
};

export type ListMovementsParams = {
  search?: string;
  itemId?: string | null;
  movementType?: MovementType | null;
  branchId?: string | null;
  from?: string;
  to?: string;
  page?: number;
  size?: number;
  sort?: string[];
};

export type StockMatrixParams = {
  search?: string;
  categoryId?: string | null;
  show?: StockMatrixShow;
  branchId?: string | null;
  page?: number;
  size?: number;
  sort?: string[];
};

function buildQuery(
  params: Record<string, string | number | boolean | string[] | null | undefined>,
): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") continue;
    if (Array.isArray(value)) {
      for (const item of value) {
        if (item !== "") search.append(key, item);
      }
    } else {
      search.set(key, String(value));
    }
  }
  const qs = search.toString();
  return qs ? `?${qs}` : "";
}

/** A list answers a page `{ items }`; an array is accepted too */
const rowsOf = <T>(data: T[] | { items: T[] }): T[] => (Array.isArray(data) ? data : data.items);

/** The most a picker or a choice list reads */
const PICKER_SIZE = 20;
const CHOICES_SIZE = 100;

export const searchActiveItems = async (search: string) =>
  rowsOf(await api<ItemChoice[] | { items: ItemChoice[] }>(`/items?status=ACTIVE&search=${encodeURIComponent(search)}&size=${PICKER_SIZE}`));

export const listCategories = async () =>
  rowsOf(await api<CategoryChoice[] | { items: CategoryChoice[] }>(`/items/categories?status=ACTIVE&size=${CHOICES_SIZE}`)).filter((row) => row.is_active);

export const listUnits = async () => rowsOf(await api<UnitChoice[] | { items: UnitChoice[] }>(`/items/units?status=ACTIVE&size=${CHOICES_SIZE}`)).filter((row) => row.is_active);

export const createItem = (body: ItemRequest) => api<ItemResponse>("/items", { method: "POST", body });

/** One row of the owner's file import: category and unit by name (found, or created when missing), prices in USD. */
export type ItemImportRow = {
  row_ref: string;
  item_name: string;
  sku?: string | null;
  item_category_name: string;
  unit_name: string;
  minimum_stock?: number | null;
  allows_decimals?: boolean;
  cost_price: number;
  selling_price: number;
  opening_stocks?: OpeningStock[];
};

export type ItemImportResult = {
  created: { row_ref: string; item_id: string; sku: string | null }[];
  linked: { row_ref: string; item_id: string }[];
  failed: { row_ref: string; code: string; reason: string }[];
};

/** At most 1000 rows per call; each row is created or failed on its own. */
export const importItems = (rows: ItemImportRow[]) =>
  api<ItemImportResult>("/items/import", { method: "POST", body: { rows } });

// ---- Stock Adjustments (3 operations) -------------------------------------------------------------------
export const listAdjustments = (params: ListAdjustmentsParams = {}) =>
  api<PageResponse<AdjustmentResponse>>(`/items/adjustments${buildQuery(params)}`);

export const createAdjustment = (body: AdjustmentRequest) =>
  api<AdjustmentResponse>("/items/adjustments", { method: "POST", body });

export const previewAdjustment = (params: AdjustmentPreviewParams) =>
  api<AdjustmentPreview>(`/items/adjustments/preview${buildQuery(params)}`);

// ---- Item Categories (5 operations) ---------------------------------------------------------------------
export const getItemCategory = (itemCategoryId: string) =>
  api<ItemCategoryResponse>(`/items/categories/${encodeURIComponent(itemCategoryId)}`);

export const updateItemCategory = (itemCategoryId: string, body: ItemCategoryRequest) =>
  api<ItemCategoryResponse>(`/items/categories/${encodeURIComponent(itemCategoryId)}`, { method: "PUT", body });

export const listItemCategories = (params: ListItemCategoriesParams = {}) =>
  api<PageResponse<ItemCategoryResponse>>(`/items/categories${buildQuery(params)}`);

export const createItemCategory = (body: ItemCategoryRequest) =>
  api<ItemCategoryResponse>("/items/categories", { method: "POST", body });

export const changeItemCategoryStatus = (itemCategoryId: string, action: StatusAction) =>
  api<ItemCategoryResponse>(
    `/items/categories/${encodeURIComponent(itemCategoryId)}/status${buildQuery({ action })}`,
    { method: "PATCH" },
  );

// ---- Items (10 FRONTEND operations) ---------------------------------------------------------------------
export const getItem = (itemId: string) =>
  api<ItemDetail>(`/items/${encodeURIComponent(itemId)}`);

export const updateItem = (itemId: string, body: ItemRequest) =>
  api<ItemResponse>(`/items/${encodeURIComponent(itemId)}`, { method: "PUT", body });

export const deleteItem = (itemId: string) =>
  api<void>(`/items/${encodeURIComponent(itemId)}`, { method: "DELETE" });

export const listItems = (params: ListItemsParams = {}) =>
  api<PageResponse<ItemListRow>>(`/items${buildQuery(params)}`);

export const changeItemStatus = (itemId: string, action: StatusAction) =>
  api<ItemResponse>(
    `/items/${encodeURIComponent(itemId)}/status${buildQuery({ action })}`,
    { method: "PATCH" },
  );

export const getItemSalesTrend = (itemId: string, params: ItemSalesTrendParams = {}) =>
  api<SalesTrendPoint[]>(`/items/${encodeURIComponent(itemId)}/sales-trend${buildQuery(params)}`);

export const getItemHistory = (itemId: string) =>
  api<ItemChangeLogEntry[]>(`/items/${encodeURIComponent(itemId)}/history`);

export const getItemsSummary = (branchId?: string | null) =>
  api<ItemSummary>(`/items/summary${buildQuery({ branchId })}`);

export const checkItemSku = (sku: string, itemId?: string | null) =>
  api<Record<string, boolean>>(`/items/check-sku${buildQuery({ sku, itemId })}`);

// ---- Stock Movements and Stock by Branch (4 operations) -------------------------------------------------
export const listItemMovements = (itemId: string, params: ListItemMovementsParams = {}) =>
  api<MovementRow[]>(`/items/${encodeURIComponent(itemId)}/movements${buildQuery(params)}`);

export const listMovements = (params: ListMovementsParams = {}) =>
  api<PageResponse<MovementRow>>(`/items/movements${buildQuery(params)}`);

export const getStockMatrix = (params: StockMatrixParams = {}) =>
  api<StockMatrix>(`/items/stocks${buildQuery(params)}`);

export const getBranchStockSummary = (branchId?: string | null) =>
  api<BranchStockSummary[]>(`/items/stocks/branch-summary${buildQuery({ branchId })}`);

// ---- Units (5 operations) -------------------------------------------------------------------------------
export const getUnit = (unitId: string) =>
  api<UnitResponse>(`/items/units/${encodeURIComponent(unitId)}`);

export const updateUnit = (unitId: string, body: UnitRequest) =>
  api<UnitResponse>(`/items/units/${encodeURIComponent(unitId)}`, { method: "PUT", body });

export const listItemUnits = (params: ListUnitsParams = {}) =>
  api<PageResponse<UnitResponse>>(`/items/units${buildQuery(params)}`);

export const createUnit = (body: UnitRequest) =>
  api<UnitResponse>("/items/units", { method: "POST", body });

export const changeUnitStatus = (unitId: string, action: StatusAction) =>
  api<UnitResponse>(
    `/items/units/${encodeURIComponent(unitId)}/status${buildQuery({ action })}`,
    { method: "PATCH" },
  );

