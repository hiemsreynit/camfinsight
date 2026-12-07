"use server";

import { ApiError } from "@/lib/api/client";
import {
  changeItemCategoryStatus,
  changeItemStatus,
  changeUnitStatus,
  checkItemSku,
  createAdjustment,
  createItem,
  createItemCategory,
  importItems,
  createUnit,
  deleteItem,
  getBranchStockSummary,
  getItem,
  getItemCategory,
  getItemHistory,
  getItemSalesTrend,
  getItemsSummary,
  getStockMatrix,
  getUnit,
  listAdjustments,
  listItemCategories,
  listItemMovements,
  listItems,
  listItemUnits,
  listMovements,
  previewAdjustment,
  updateItem,
  updateItemCategory,
  updateUnit,
  type AdjustmentPreviewParams,
  type AdjustmentRequest,
  type ItemCategoryRequest,
  type ItemImportRow,
  type ItemRequest,
  type ItemSalesTrendParams,
  type ListAdjustmentsParams,
  type ListItemCategoriesParams,
  type ListItemMovementsParams,
  type ListItemsParams,
  type ListMovementsParams,
  type ListUnitsParams,
  type StatusAction,
  type StockMatrixParams,
  type UnitRequest,
  type PageResponse,
} from "@/lib/api/items";
import { getSale, listSales } from "@/lib/api/sales";
import { fetchRemainingPages } from "@/lib/api/paging";
import { getBusinessForViewer } from "@/lib/api/viewer-business";
import type { ItemStock, StockAdjustment, StockMovement } from "@/lib/types/inventory";
import { IMPORT_MAX_BYTES, ImportFileError, readImportFile, type ImportSheet } from "./import-file";
import type { SaleItem } from "@/lib/types/sales";
import type { SaleRow } from "./item-rows";
import { answers } from "./content";

export type ActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; code: string; message: string; data?: unknown };

async function answer<T>(call: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await call() };
  } catch (error) {
    if (error instanceof ApiError && error.status >= 400 && error.status < 500) {
      return { ok: false, code: error.code, message: error.message, data: error.data };
    }
    if (error instanceof ApiError && error.code === "DEPENDENCY_UNAVAILABLE") {
      return { ok: false, code: error.code, message: error.message };
    }
    return { ok: false, code: "UNAVAILABLE", message: answers.loadFailed };
  }
}

// ---- Stock Adjustments (3 operations) -------------------------------------------------------------------

export async function listAdjustmentsAction(params?: ListAdjustmentsParams) {
  return answer(() => listAdjustments(params));
}

export async function createAdjustmentAction(body: AdjustmentRequest) {
  return answer(() => createAdjustment(body));
}

export async function previewAdjustmentAction(params: AdjustmentPreviewParams) {
  return answer(() => previewAdjustment(params));
}

// ---- Item Categories (5 operations) ---------------------------------------------------------------------

export async function getItemCategoryAction(itemCategoryId: string) {
  return answer(() => getItemCategory(itemCategoryId));
}

export async function updateItemCategoryAction(itemCategoryId: string, body: ItemCategoryRequest) {
  return answer(() => updateItemCategory(itemCategoryId, body));
}

export async function listItemCategoriesAction(params?: ListItemCategoriesParams) {
  return answer(() => listItemCategories(params));
}

export async function createItemCategoryAction(body: ItemCategoryRequest) {
  return answer(() => createItemCategory(body));
}

export async function changeItemCategoryStatusAction(itemCategoryId: string, action: StatusAction) {
  return answer(() => changeItemCategoryStatus(itemCategoryId, action));
}

// ---- Items (10 FRONTEND operations) ---------------------------------------------------------------------

export async function getItemAction(itemId: string) {
  return answer(() => getItem(itemId));
}

export async function updateItemAction(itemId: string, body: ItemRequest) {
  return answer(() => updateItem(itemId, body));
}

export async function deleteItemAction(itemId: string) {
  return answer(() => deleteItem(itemId));
}

export async function listItemsAction(params?: ListItemsParams) {
  return answer(() => listItems(params));
}

export async function createItemAction(body: ItemRequest) {
  return answer(() => createItem(body));
}

export async function changeItemStatusAction(itemId: string, action: StatusAction) {
  return answer(() => changeItemStatus(itemId, action));
}

export async function getItemSalesTrendAction(itemId: string, params?: ItemSalesTrendParams) {
  return answer(() => getItemSalesTrend(itemId, params));
}

export async function getItemHistoryAction(itemId: string) {
  return answer(() => getItemHistory(itemId));
}

export async function getItemsSummaryAction(branchId?: string | null) {
  return answer(() => getItemsSummary(branchId));
}

export async function checkItemSkuAction(sku: string, itemId?: string | null) {
  return answer(() => checkItemSku(sku, itemId));
}

// ---- Stock Movements and Stock by Branch (4 operations) -------------------------------------------------

export async function listItemMovementsAction(itemId: string, params?: ListItemMovementsParams) {
  return answer(() => listItemMovements(itemId, params));
}

export async function listMovementsAction(params?: ListMovementsParams) {
  return answer(() => listMovements(params));
}

export async function getStockMatrixAction(params?: StockMatrixParams) {
  return answer(() => getStockMatrix(params));
}

export async function getBranchStockSummaryAction(branchId?: string | null) {
  return answer(() => getBranchStockSummary(branchId));
}

// ---- Units (5 operations) -------------------------------------------------------------------------------

export async function getUnitAction(unitId: string) {
  return answer(() => getUnit(unitId));
}

export async function updateUnitAction(unitId: string, body: UnitRequest) {
  return answer(() => updateUnit(unitId, body));
}

export async function listItemUnitsAction(params?: ListUnitsParams) {
  return answer(() => listItemUnits(params));
}

export async function createUnitAction(body: UnitRequest) {
  return answer(() => createUnit(body));
}

export async function changeUnitStatusAction(unitId: string, action: StatusAction) {
  return answer(() => changeUnitStatus(unitId, action));
}

// ---- Loading the Item Management rows -----------------------------------------------------------------
// The item screens compute their lists and cards from rows held in ItemRowsProvider. These two actions read
// every page on the server, a few at a time (a browser runs its server actions one after another), and return
// the rows in the provider's shape.

/** Reads every page of a paged list; `size` is a request, the service may answer with fewer rows per page */
async function everyPage<T>(fetchPage: (page: number) => Promise<PageResponse<T>>): Promise<T[]> {
  const first = await fetchPage(0);
  if (!first || !Array.isArray(first.items) || typeof first.total_pages !== "number") throw new Error("The inventory API returned an invalid page.");
  if (first.total_pages > 1000) throw new Error("The inventory API returned too many pages; refusing to display a partial list.");
  const rest = await fetchRemainingPages(first.total_pages, fetchPage);
  return [first, ...rest].flatMap((page) => page.items);
}

/** Stock per branch and item, and the stock adjustments: small lists, needed by the items list and its cards */
export async function loadItemStockAction(): Promise<ActionResult<{ item_stocks: ItemStock[]; stock_adjustments: StockAdjustment[] }>> {
  return answer(async () => {
    const [matrixRows, adjustments] = await Promise.all([
      everyPage(async (page) => (await getStockMatrix({ page, size: 100 })).rows),
      everyPage((page) => listAdjustments({ page, size: 100 })),
    ]);
    const item_stocks: ItemStock[] = matrixRows.flatMap((row) => {
      const quantities = (row.quantities ?? {}) as Record<string, number | string | null>;
      return Object.entries(quantities).map(([branch_id, quantity]) => ({
        item_stock_id: `${row.item_id}:${branch_id}`,
        item_id: String(row.item_id),
        branch_id,
        quantity: Number(quantity ?? 0),
      }));
    });
    const stock_adjustments: StockAdjustment[] = adjustments.map((a) => ({
      stock_adjustment_id: a.stock_adjustment_id,
      adjustment_type: a.adjustment_type,
      quantity: Number(a.quantity),
      reason: a.reason,
      adjusted_at: a.adjusted_at,
      user_id: a.user_id,
      item_id: a.item_id,
      branch_id: a.branch_id,
    }));
    return { item_stocks, stock_adjustments };
  });
}

/** "Angkor Beer Can 330ml ×9, Coca-Cola Can 330ml ×4" → [["Angkor Beer Can 330ml", 9], ["Coca-Cola Can 330ml", 4]] */
function summaryLines(summary: string | null | undefined): [string, number][] {
  const lines: [string, number][] = [];
  for (const match of (summary ?? "").matchAll(/(.+?) ×(\d+(?:\.\d+)?)(?:, |$)/g)) lines.push([match[1], Number(match[2])]);
  return lines;
}

/**
 * Every sale, with the item and quantity of each line: behind Item sales and its cards. The lines come from the
 * list's `items_summary` (sales-service joins every line into it), not one `/sales/{id}` per sale; their prices are
 * the items' prices, and a sale's own page reads the exact lines (`getSaleLinesAction`).
 */
export async function loadItemActivityAction(): Promise<ActionResult<{ sales: SaleRow[] }>> {
  return answer(async () => {
    const [saleRows, items, business] = await Promise.all([
      everyPage((page) => listSales({ page, size: 100 })),
      everyPage((page) => listItems({ page, size: 100 })),
      getBusinessForViewer(),
    ]);
    const rate = business.exchange_rate > 0 ? business.exchange_rate : 4100;
    const byName = new Map(items.map((item) => [item.item_name, item]));
    const sales: SaleRow[] = saleRows.map((row) => {
      const total = Number(row.total_amount);
      const lines: SaleItem[] = summaryLines(row.items_summary).flatMap(([name, quantity], index) => {
        const item = byName.get(name);
        if (!item) return [];
        const price = row.currency === "KHR" ? Math.round((Number(item.selling_price) * rate) / 100) * 100 : Number(item.selling_price);
        return [{ sale_item_id: `${row.sale_id}:${index}`, sale_id: row.sale_id, item_id: item.item_id, quantity_sold: quantity, unit_price: price, unit_cost: Number(item.cost_price), line_total: Math.round(quantity * price * 100) / 100 }];
      });
      return {
        sale: {
          sale_id: row.sale_id,
          sale_reference: row.sale_reference,
          source: row.source,
          sale_date: row.sale_date,
          subtotal: total,
          discount_amount: 0,
          tax_amount: 0,
          total_amount: total,
          currency: row.currency,
          payment_method: row.payment_method,
          status: row.status,
          created_at: row.sale_date,
          financial_account_id: row.financial_account_id,
          transaction_id: "",
          branch_id: row.branch_id,
        },
        lines,
        exchange_rate: rate,
        usd_equivalent: row.currency === "KHR" ? Math.round((total / rate) * 100) / 100 : total,
      };
    });
    return { sales };
  });
}

/** One sale's exact figures and lines, for its own page */
export async function getSaleLinesAction(saleId: string): Promise<ActionResult<{ subtotal: number; discount_amount: number; tax_amount: number; transaction_id: string; recorded_by_user_id: string | null; reversed_at: string | null; reverse_reason: string | null; reversed_by_user_id: string | null; lines: SaleItem[] }>> {
  return answer(async () => {
    const detail = await getSale(saleId);
    const raw = (detail.items ?? []) as unknown as Record<string, unknown>[];
    return {
      subtotal: Number(detail.subtotal),
      discount_amount: Number(detail.discount_amount),
      tax_amount: Number(detail.tax_amount),
      transaction_id: detail.transaction_id ?? "",
      recorded_by_user_id: detail.recorded_by_user_id ?? null,
      reversed_at: detail.reversed_at ?? null,
      reverse_reason: detail.reverse_reason ?? null,
      reversed_by_user_id: detail.reversed_by_user_id ?? null,
      lines: raw.map((line, index) => ({
        sale_item_id: String(line.sale_item_id ?? `${saleId}:${index}`),
        sale_id: saleId,
        item_id: String(line.item_id),
        quantity_sold: Number(line.quantity_sold ?? line.quantity ?? 0),
        unit_price: Number(line.unit_price ?? 0),
        unit_cost: Number(line.unit_cost ?? 0),
        line_total: Number(line.line_total ?? line.total ?? 0),
      })),
    };
  });
}

/** One item's stock movements, for its own page */
export async function loadItemMovementsAction(itemId: string): Promise<ActionResult<StockMovement[]>> {
  return answer(async () => {
    // sales-service answers at most 100 (a higher limit is a 400 and the item page fails to load)
    const rows = await listItemMovements(itemId, { limit: 100 });
    return (rows ?? []).map((m) => ({
      movement_id: m.movement_id,
      movement_type: m.movement_type,
      quantity_change: Number(m.quantity_change),
      quantity_after: Number(m.quantity_after),
      reference_id: m.reference_id,
      created_at: m.created_at,
      branch_id: m.branch_id,
      item_id: m.item_id,
      reference_label: m.reference_label,
      by_name: m.by_user_name,
    }));
  });
}

// ---- Item file import ---------------------------------------------------------------------------------

/** Reads the owner's .xlsx or .csv on the server. Codes: no_file, too_large, unsupported, unreadable, too_many_rows. */
export async function readImportFileAction(form: FormData): Promise<ActionResult<{ file_name: string; sheets: ImportSheet[] }>> {
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return { ok: false, code: "no_file", message: "no_file" };
  if (file.size > IMPORT_MAX_BYTES) return { ok: false, code: "too_large", message: "too_large" };
  try {
    const sheets = readImportFile(file.name, Buffer.from(await file.arrayBuffer()));
    return { ok: true, data: { file_name: file.name, sheets } };
  } catch (error) {
    const code = error instanceof ImportFileError ? error.message : "unreadable";
    return { ok: false, code, message: code };
  }
}

/** One batch of checked rows (at most 1000); each is created or failed on its own. */
export async function importItemsAction(rows: ItemImportRow[]) {
  return answer(() => importItems(rows));
}
