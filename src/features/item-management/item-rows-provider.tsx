"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useSessionUser } from "@/lib/session/session-user";
import type { LoadState } from "@/components/shared/screen-load";
import type { ItemRows } from "./item-rows";
import type { ItemCategoryResponse, ItemListRow, PageResponse, UnitResponse } from "@/lib/api/items";
import {
  listItemCategoriesAction,
  listItemsAction,
  listItemUnitsAction,
  getItemAction,
  getSaleLinesAction,
  loadItemActivityAction,
  loadItemMovementsAction,
  loadItemStockAction,
} from "./actions";

type Value = {
  rows: ItemRows;
  /** Applies one of the pure actions of item-rows.ts */
  update: (change: (rows: ItemRows) => ItemRows) => void;
  reload: () => Promise<void>;
  load: LoadState;
  /**
   * The sales (with their lines): a larger list, read only when a screen needs it (Item sales, a sale). Such a
   * screen calls `ensureActivity` and waits for `activity`. An item's page reads its own stock movements.
   */
  activity: LoadState;
  ensureActivity: () => void;
  reloadActivity: () => void;
};

const EMPTY_ROWS: ItemRows = {
  items: [],
  item_stocks: [],
  stock_movements: [],
  stock_adjustments: [],
  sales: [],
  item_categories: [],
  units: [],
};

const Context = createContext<Value | null>(null);

/**
 * The freshly listed rows, keeping what screens read meanwhile: the sales and movements, and the fields only an
 * item's own record has (its dates and decimals rule), which the list rows lack.
 */
function keepRead(prev: ItemRows, next: ItemRows): ItemRows {
  return {
    ...next,
    sales: prev.sales,
    stock_movements: prev.stock_movements,
    items: next.items.map((item) => {
      const old = prev.items.find((row) => row.item_id === item.item_id);
      return old ? { ...item, created_at: old.created_at ?? item.created_at, updated_at: old.updated_at ?? item.updated_at, allows_decimals: old.allows_decimals ?? item.allows_decimals } : item;
    }),
  };
}

export function ItemRowsProvider({ children }: { children: React.ReactNode }) {
  const session = useSessionUser();
  const [rows, setRows] = useState<ItemRows>(EMPTY_ROWS);
  const [load, setLoad] = useState<LoadState>(session ? "loading" : "ready");

  const fetchRows = useCallback(async (): Promise<ItemRows> => {
    const businessId = session?.user.business_id;
    if (!businessId) throw new Error("The active business is unavailable.");
    const pageAll = async <T,>(fetchPage: (page: number) => Promise<{ ok: true; data: PageResponse<T> } | { ok: false; message: string }>): Promise<T[]> => {
      const all: T[] = [];
      for (let page = 0; page < 1000; page += 1) {
        const result = await fetchPage(page);
        if (!result.ok) throw new Error(result.message);
        const data = result.data;
        if (!data || !Array.isArray(data.items) || typeof data.total_pages !== "number") throw new Error("The inventory API returned an invalid page.");
        all.push(...data.items);
        if (page + 1 >= data.total_pages) return all;
      }
      throw new Error("The inventory API returned too many pages; refusing to display a partial list.");
    };
    const [items, categories, rawUnits, stock] = await Promise.all([
      pageAll((page) => listItemsAction({ page, size: 100 })),
      pageAll((page) => listItemCategoriesAction({ page, size: 100 })),
      pageAll((page) => listItemUnitsAction({ page, size: 100 })),
      loadItemStockAction(),
    ]);
    if (!stock.ok) throw new Error(stock.message);
    const item_categories = categories.map((c: ItemCategoryResponse) => ({
      item_category_id: c.item_category_id,
      item_category_name: c.item_category_name,
      is_active: c.is_active,
      created_at: c.created_at,
      updated_at: c.updated_at,
      business_id: businessId,
    }));
    const units = rawUnits.map((u: UnitResponse) => ({
      unit_id: u.unit_id,
      unit_name: u.unit_name,
      is_active: u.is_active,
      created_at: u.created_at,
      updated_at: u.updated_at,
      business_id: businessId,
    }));
    const itemRows = items.map((row: ItemListRow) => ({
      item_id: row.item_id,
      item_name: row.item_name,
      sku: row.sku,
      selling_price: row.selling_price,
      cost_price: row.cost_price,
      minimum_stock: row.minimum_stock,
      is_active: row.is_active,
      item_category_id: row.item_category_id,
      unit_id: row.unit_id,
      business_id: businessId,
      source: row.source,
    }));
    return { ...EMPTY_ROWS, item_categories, units, items: itemRows, item_stocks: stock.data.item_stocks, stock_adjustments: stock.data.stock_adjustments };
  }, [session]);

  useEffect(() => {
    if (!session?.user.business_id) return;
    let active = true;
    void fetchRows().then(
      (nextRows) => {
        if (!active) return;
        // Keep the sales and movements a screen may already have read
        setRows((prev) => keepRead(prev, nextRows));
        setLoad("ready");
      },
      () => {
        if (active) setLoad("error");
      },
    );
    return () => {
      active = false;
    };
  }, [session?.user.business_id, fetchRows]);

  const [activity, setActivity] = useState<LoadState>("loading");
  const activityAsked = useRef(false);
  const readActivity = useCallback(async () => {
    setActivity("loading");
    const result = await loadItemActivityAction().catch(() => null);
    if (!result || !result.ok) {
      setActivity("error");
      return;
    }
    // A sale already read on its own page keeps its exact lines and reversal details (the list carries neither)
    setRows((prev) => ({
      ...prev,
      sales: result.data.sales.map((row) => {
        const old = prev.sales.find((known) => known.sale.sale_id === row.sale.sale_id);
        if (!old) return row;
        return {
          ...row,
          lines: old.lines.length > 0 ? old.lines : row.lines,
          sale: {
            ...old.sale,
            ...row.sale,
            transaction_id: row.sale.transaction_id || old.sale.transaction_id,
            reversed_at: old.sale.reversed_at ?? row.sale.reversed_at,
            reverse_reason: old.sale.reverse_reason ?? row.sale.reverse_reason,
            reversed_by_user_id: old.sale.reversed_by_user_id ?? row.sale.reversed_by_user_id,
          },
        };
      }),
    }));
    setActivity("ready");
  }, []);
  const ensureActivity = useCallback(() => {
    if (activityAsked.current || !session?.user.business_id) return;
    activityAsked.current = true;
    void readActivity();
  }, [readActivity, session?.user.business_id]);
  const reloadActivity = useCallback(() => {
    activityAsked.current = true;
    void readActivity();
  }, [readActivity]);

  const reload = useCallback(async () => {
    if (!session?.user.business_id) return;
    setLoad("loading");
    try {
      const nextRows = await fetchRows();
      setRows((prev) => keepRead(prev, nextRows));
      setLoad("ready");
      // Sales and movements change with stock: read them again when a screen has asked for them
      if (activityAsked.current) void readActivity();
    } catch {
      setLoad("error");
    }
  }, [session?.user.business_id, fetchRows, readActivity]);
  const update = useCallback((change: (rows: ItemRows) => ItemRows) => setRows(change), []);
  const loadState = session && !session.user.business_id ? "error" : load;
  const value = useMemo(
    () => ({ rows, update, reload, load: loadState, activity, ensureActivity, reloadActivity }),
    [rows, update, reload, loadState, activity, ensureActivity, reloadActivity],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useItemRows(): Value {
  const value = useContext(Context);
  if (!value) throw new Error("useItemRows needs the ItemRowsProvider of the (app) layout");
  return value;
}

/**
 * The load state of an item screen: the item rows, and also the sales when the screen shows them.
 * Asking starts their read once; `retry` reads again whatever failed.
 */
export function useItemLoad(needsActivity: boolean): { state: LoadState; retry: () => void } {
  const { load, activity, ensureActivity, reload, reloadActivity } = useItemRows();
  useEffect(() => {
    if (needsActivity) ensureActivity();
  }, [needsActivity, ensureActivity]);
  const state: LoadState = load !== "ready" ? load : needsActivity ? activity : "ready";
  const retry = useCallback(() => {
    if (load === "error") void reload();
    else if (needsActivity) reloadActivity();
  }, [load, needsActivity, reload, reloadActivity]);
  return { state, retry };
}

type ItemRecord = { created_at?: string; updated_at?: string; allows_decimals?: boolean };

/** Reads one item's stock movements for its page and keeps them with the rows; answers their load state */
export function useItemMovements(item_id: string): LoadState {
  const { rows, update } = useItemRows();
  const [state, setState] = useState<LoadState>("loading");
  // The list rows carry no dates or decimals rule: the item's own record does
  const [record, setRecord] = useState<ItemRecord | null>(null);
  useEffect(() => {
    let active = true;
    void Promise.all([loadItemMovementsAction(item_id), getItemAction(item_id).catch(() => null)]).then(
      ([result, detail]) => {
        if (!active) return;
        if (!result.ok) return setState("error");
        if (detail && detail.ok) setRecord((detail.data as { item?: ItemRecord }).item ?? null);
        update((current) => ({ ...current, stock_movements: [...current.stock_movements.filter((m) => m.item_id !== item_id), ...result.data] }));
        setState("ready");
      },
      () => active && setState("error"),
    );
    return () => {
      active = false;
    };
  }, [item_id, update]);

  // Applied once the item is in the list (the list may still be loading when the record arrives)
  const listed = rows.items.find((row) => row.item_id === item_id);
  // Only what the record has and the row lacks (so this runs once, not again and again)
  const missing = Boolean(
    record && listed && ((listed.created_at === undefined && record.created_at) || (listed.allows_decimals === undefined && record.allows_decimals !== undefined)),
  );
  useEffect(() => {
    if (!missing || !record) return;
    queueMicrotask(() =>
      update((current) => ({
        ...current,
        items: current.items.map((row) =>
          row.item_id === item_id
            ? { ...row, created_at: record.created_at ?? row.created_at, updated_at: record.updated_at ?? row.updated_at, allows_decimals: record.allows_decimals ?? row.allows_decimals }
            : row,
        ),
      })),
    );
  }, [missing, record, item_id, update]);
  return state;
}

/** Reads one sale's exact lines and figures for its page (the list's lines carry the items' prices) */
export function useSaleLines(sale_id: string): void {
  const { rows, update } = useItemRows();
  // Patched only once the sale is in the rows: the sales list may still be loading
  const present = rows.sales.some((row) => row.sale.sale_id === sale_id);
  useEffect(() => {
    if (!present) return;
    let active = true;
    void getSaleLinesAction(sale_id).then((result) => {
      if (!active || !result.ok) return;
      const { lines, ...figures } = result.data;
      update((rows) => ({
        ...rows,
        sales: rows.sales.map((row) => (row.sale.sale_id === sale_id ? { ...row, lines, sale: { ...row.sale, ...figures } } : row)),
      }));
    }, () => undefined);
    return () => {
      active = false;
    };
  }, [sale_id, update, present]);
}
