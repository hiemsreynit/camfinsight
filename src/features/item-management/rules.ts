import { formatQuantity } from "@/lib/format";
import { MAX_MONEY, parseMoney, parseNumber } from "@/lib/money";
import type { AccountType, Currency, FinancialAccount } from "@/lib/types/financial-accounts";
import type { PaymentMethod } from "@/lib/types/sales";
import type { AdjustmentType, Item, ItemCategory, ItemStock, StockMovement } from "@/lib/types/inventory";
import type { SaleSource } from "@/lib/types/sales";
import type { ItemRows, SaleRow } from "./item-rows";
import { fieldErrors, fill } from "./content";

export const LIMITS = {
  itemName: 100, // items.item_name
  sku: 50, // items.sku
  categoryName: 50, // item_categories.item_category_name
  unitName: 20, // units.unit_name
  saleReference: 100, // sales.sale_reference
} as const;

// ---- Numbers, in integers ---------------------------------------------------------------------------------

/** A quantity to 3 decimals, so a sum of movements prints without noise */
export const round3 = (value: number) => Math.round(value * 1000) / 1000;
/** An amount to 2 decimals */
export const round2 = (value: number) => Math.round(value * 100) / 100;

export function lineTotal(quantity: number, unit_price: number): number {
  const product = Math.round(quantity * 1000) * Math.round(unit_price * 100);
  return Math.floor((product + 500) / 1000) / 100;
}

export function khrUnitPrice(selling_price: number, exchange_rate: number): number {
  return Math.floor((Math.round(selling_price * 100) * exchange_rate + 50) / 100);
}

export function usdEquivalent(total: number, currency: Currency, exchange_rate: number): number {
  if (currency === "USD") return round2(total);
  const hundredths = Math.round(total * 100);
  return Math.floor((2 * hundredths + exchange_rate) / (2 * exchange_rate)) / 100;
}

/** The other currency's figure of a total, for the line under it: USD × rate in riel, KHR ÷ rate in dollars */
export function otherCurrencyTotal(total: number, currency: Currency, exchange_rate: number): { amount: number; currency: Currency } {
  if (currency === "USD") return { amount: Math.floor((Math.round(total * 100) * exchange_rate + 50) / 100), currency: "KHR" };
  return { amount: usdEquivalent(total, "KHR", exchange_rate), currency: "USD" };
}

export function marginOf(selling_price: number, cost_price: number): { amount: number; percent: number | null } {
  const amount = round2(selling_price - cost_price);
  if (!(selling_price > 0)) return { amount, percent: null };
  return { amount, percent: Math.round(((selling_price - cost_price) / selling_price) * 1000) / 10 };
}

/** `22.8%`, with a real minus sign below 0 */
export function formatPercent(percent: number): string {
  return `${percent < 0 ? "−" : ""}${Math.abs(percent).toFixed(1)}%`;
}

export { MAX_MONEY, parseMoney, parseNumber };

export const MAX_QUANTITY = 999_999_999.999;

/** A quantity: up to 3 decimals, held to `numeric(12,3)` */
export const parseQuantity = (text: string) => parseNumber(text, 3, MAX_QUANTITY);

/** Whether a typed value has a fraction: more than whole units */
export const hasFraction = (value: number) => !Number.isInteger(round3(value));

export const itemNameError = (value: string) => (value.trim() === "" ? fieldErrors.itemNameRequired : undefined);

export function priceError(text: string, required: string): string | undefined {
  if (text.trim() === "") return required;
  return parseMoney(text) === null ? fieldErrors.priceInvalid : undefined;
}

export function minimumStockError(text: string): string | undefined {
  if (text.trim() === "") return undefined;
  return parseQuantity(text) === null ? fieldErrors.numberInvalid : undefined;
}

export function openingStockError(text: string, allows_decimals: boolean): string | undefined {
  if (text.trim() === "") return undefined;
  const value = parseQuantity(text);
  if (value === null) return fieldErrors.numberInvalid;
  return !allows_decimals && hasFraction(value) ? fieldErrors.wholeNumber : undefined;
}

export const categoryChoiceError = (id: string) => (id === "" ? fieldErrors.categoryRequired : undefined);
export const unitChoiceError = (id: string) => (id === "" ? fieldErrors.unitRequired : undefined);

export const categoryNameError = (value: string) => (value.trim() === "" ? fieldErrors.categoryNameRequired : undefined);
export const unitNameError = (value: string) => (value.trim() === "" ? fieldErrors.unitNameRequired : undefined);

export const normalize = (value: string) => value.trim().toLowerCase();

export function isSkuTaken(items: Item[], sku: string, exceptItemId?: string): boolean {
  const wanted = normalize(sku);
  if (wanted === "") return false;
  return items.some((item) => item.item_id !== exceptItemId && item.sku != null && normalize(item.sku) === wanted);
}

export function isCategoryNameTaken(categories: ItemCategory[], name: string, exceptId?: string): boolean {
  const wanted = normalize(name);
  return categories.some((category) => category.item_category_id !== exceptId && normalize(category.item_category_name) === wanted);
}

/** The `item_stocks` rows of an item in scope: one branch's, or every branch's when `branch_id` is null */
export function stockRowsIn(stocks: ItemStock[], item_id: string, branch_id: string | null): ItemStock[] {
  return stocks.filter((stock) => stock.item_id === item_id && (branch_id === null || stock.branch_id === branch_id));
}

export function stockQuantity(stocks: ItemStock[], item_id: string, branch_id: string | null): number {
  return round3(stockRowsIn(stocks, item_id, branch_id).reduce((sum, stock) => sum + stock.quantity, 0));
}

export function isLow(item: Pick<Item, "minimum_stock">, rows: ItemStock[]): boolean {
  return item.minimum_stock != null && rows.some((stock) => stock.quantity <= item.minimum_stock!);
}

export const isNegative = (rows: ItemStock[]) => rows.some((stock) => stock.quantity < 0);

export function stockUsesDecimals(stocks: ItemStock[], movements: StockMovement[], item_id: string): boolean {
  return (
    stocks.some((stock) => stock.item_id === item_id && hasFraction(stock.quantity)) ||
    movements.some((movement) => movement.item_id === item_id && (hasFraction(movement.quantity_change) || hasFraction(movement.quantity_after)))
  );
}

export const hasMovementAt = (movements: StockMovement[], item_id: string, branch_id: string) =>
  movements.some((movement) => movement.item_id === item_id && movement.branch_id === branch_id);

export type AdjustmentErrors = { type?: string; quantity?: string; reason?: string };

export type AdjustmentCheck = { errors: AdjustmentErrors; quantity?: number; change?: number };

export function checkAdjustment(input: {
  type: AdjustmentType;
  quantityText: string;
  reason: string;
  allows_decimals: boolean;
  current: number;
  hasMovement: boolean;
  branch_name: string;
  unit_name: string;
}): AdjustmentCheck {
  const errors: AdjustmentErrors = {};
  const { type, current } = input;
  if (type === "INITIAL_STOCK" && input.hasMovement) errors.type = fieldErrors.initialStockLate;

  const entered = parseQuantity(input.quantityText);
  let quantity: number | undefined;
  let change: number | undefined;
  if (type === "STOCK_CORRECTION") {
    if (input.quantityText.trim() === "") errors.quantity = fieldErrors.countRequired;
    else if (entered === null) errors.quantity = fieldErrors.numberInvalid;
    else if (!input.allows_decimals && hasFraction(entered)) errors.quantity = fieldErrors.wholeNumber;
    else if (round3(entered) === round3(current)) errors.quantity = fieldErrors.countMatches;
    else {
      change = round3(entered - current);
      quantity = Math.abs(change);
    }
  } else if (entered === null || !(entered > 0)) {
    errors.quantity = fieldErrors.quantityAboveZero;
  } else if (!input.allows_decimals && hasFraction(entered)) {
    errors.quantity = fieldErrors.wholeNumber;
  } else if (type === "STOCK_DECREASE" && entered > current) {
    errors.quantity = fill(fieldErrors.onlyHas, { branch_name: input.branch_name, quantity: formatQuantity(current), unit_name: input.unit_name });
  } else {
    quantity = entered;
    change = type === "STOCK_DECREASE" ? -entered : entered;
  }
  if ((type === "STOCK_DECREASE" || type === "STOCK_CORRECTION") && input.reason.trim() === "") errors.reason = fieldErrors.reasonRequired;
  if (errors.type || errors.quantity || errors.reason) return { errors };
  return { errors, quantity, change };
}

export function accountsFor(accounts: FinancialAccount[], branch_id: string, currency: Currency): FinancialAccount[] {
  const usable = accounts.filter((a) => a.is_active && a.currency === currency && (a.is_business_wide || a.branch_id === branch_id));
  const byName = (a: FinancialAccount, b: FinancialAccount) => (a.account_name < b.account_name ? -1 : a.account_name > b.account_name ? 1 : 0);
  return [...usable.filter((a) => !a.is_business_wide).sort(byName), ...usable.filter((a) => a.is_business_wide).sort(byName)];
}

export function suggestAccount(accounts: FinancialAccount[], method: PaymentMethod): string {
  const wanted: AccountType[] | null = method === "CASH" ? ["CASH_TILL"] : method === "KHQR" || method === "ABA" || method === "WING" ? ["BANK_ACCOUNT", "MOBILE_WALLET"] : null;
  if (wanted === null) return "";
  return accounts.find((account) => wanted.includes(account.account_type))?.financial_account_id ?? "";
}

export function isFileReadable(name: string | null): boolean {
  if (name === null || name.trim() === "") return false;
  return /\.(csv|xlsx)$/i.test(name.toLowerCase());
}

export function isReferenceTaken(sales: SaleRow[], reference: string, source: SaleSource = "WALK_IN"): boolean {
  const wanted = normalize(reference);
  if (wanted === "") return false;
  return sales.some((row) => row.sale.source === source && row.sale.sale_reference != null && normalize(row.sale.sale_reference) === wanted);
}

export function shortItemIds(rows: ItemRows, branch_id: string, lines: { item_id: string; quantity_sold: number }[]): string[] {
  return lines
    .filter((line) => {
      const stock = rows.item_stocks.find((row) => row.item_id === line.item_id && row.branch_id === branch_id);
      return line.quantity_sold > (stock?.quantity ?? 0);
    })
    .map((line) => line.item_id);
}
