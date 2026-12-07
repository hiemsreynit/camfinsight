import type { Item, ItemCategory, ItemStock, StockAdjustment, StockMovement, Unit } from "@/lib/types/inventory";
import type { Sale, SaleItem } from "@/lib/types/sales";

export type SaleRow = { sale: Sale; lines: SaleItem[]; exchange_rate: number; usd_equivalent: number };

/** API-backed rows consumed by item and sales views. */
export type ItemRows = {
  item_categories: ItemCategory[];
  units: Unit[];
  items: Item[];
  item_stocks: ItemStock[];
  stock_movements: StockMovement[];
  stock_adjustments: StockAdjustment[];
  sales: SaleRow[];
};

/** Values submitted when an item is created or edited. */
export type ItemFields = {
  item_name: string;
  sku: string;
  item_category_id: string;
  unit_id: string;
  selling_price: number;
  cost_price: number;
  minimum_stock: number | null;
  allows_decimals: boolean;
};
