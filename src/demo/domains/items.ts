import "server-only";

import { conflict, DemoError, forbidden, invalid, notFound, paginate, search, sortRows } from "../core/http";
import type { Ctx, Router } from "../core/router";
import { type DemoDb, domainState } from "../core/store";
import { DAY_MS, daysAgo, inRange, isoNow, newId, rng, round2, stableId } from "../core/util";
import { BRANCH, type DemoBranch, type DemoItem, USER } from "../seed/core";

/**
 * Items, item categories, units, stock per branch, stock adjustments and stock movements (inventory-service).
 * Items, categories and units live in `db.core`; stock on hand is `db.core.items[i].stock[branchId]`.
 * This module keeps the adjustments, the movements and each item's change log.
 */

type StockStatus = "IN_STOCK" | "LOW" | "OUT";
type AdjustmentType = "INITIAL_STOCK" | "STOCK_INCREASE" | "STOCK_DECREASE" | "STOCK_CORRECTION";
type MovementType = "INITIAL" | "SALE" | "INVOICE_SENT" | "INVOICE_CANCELLED" | "REFUND" | "ADJUSTMENT" | "TRANSFER";

export type DemoAdjustment = {
  stock_adjustment_id: string;
  adjusted_at: string;
  item_id: string;
  branch_id: string;
  adjustment_type: AdjustmentType;
  quantity: number;
  quantity_change: number;
  quantity_after: number;
  reason: string | null;
  user_id: string;
};

export type DemoMovement = {
  movement_id: string;
  created_at: string;
  movement_type: MovementType;
  item_id: string;
  branch_id: string;
  quantity_change: number;
  quantity_after: number;
  reference_id: string | null;
  reference_type: string | null;
  reference_label: string | null;
  by_user_id: string | null;
};

export type DemoChangeLog = {
  change_log_id: string;
  record_type: string;
  record_id: string;
  action: string;
  previous_value: string | null;
  new_value: string | null;
  change_at: string;
  user_id: string | null;
};

export type ItemsState = {
  adjustments: DemoAdjustment[];
  movements: DemoMovement[];
  history: DemoChangeLog[];
};

const HISTORY_DAYS = 90;

const round3 = (n: number) => Math.round((n + Number.EPSILON) * 1000) / 1000;

/** Who usually records stock at a branch: its manager, or the owner at the main branch */
const branchPerson = (branchId: string) =>
  branchId === BRANCH.siemReap ? USER.siemReap : branchId === BRANCH.kampot ? USER.kampot : USER.owner;

const RESTOCK_REASONS = ["Supplier delivery", "Weekly restock from wholesaler", "Delivery from Phnom Penh warehouse", "Restock after stock count"];
const DECREASE_REASONS = ["Damaged in storage", "Expired, removed from shelf", "Broken during delivery", "Used for store display"];
const CORRECTION_REASONS = ["Monthly stock count", "Recount after delivery mix-up", "Shelf count did not match"];

/** Builds a believable 90-day history per item and branch that ends exactly at today's stock (walked backwards). */
function seedItems(db: DemoDb): ItemsState {
  const adjustments: DemoAdjustment[] = [];
  const movements: DemoMovement[] = [];
  const history: DemoChangeLog[] = [];

  for (const item of db.core.items) {
    const min = item.minimum_stock ?? 10;
    for (const [branchId, current] of Object.entries(item.stock)) {
      const r = rng(`stock:${item.item_id}:${branchId}`);
      const person = branchPerson(branchId);
      type Event = { day: number; hour: number; minute: number; kind: "SALE" | AdjustmentType; reason: string | null; qty: number };
      const events: Event[] = [];
      // From today back to the start: sales every few days, restocks, the odd write-off and recount
      for (let day = 0; day < HISTORY_DAYS - 1; day++) {
        if (r.chance(0.32)) events.push({ day, hour: r.int(9, 20), minute: r.int(0, 59), kind: "SALE", reason: null, qty: r.int(1, Math.max(2, Math.round(min * 0.45))) });
        if (r.chance(0.08)) events.push({ day, hour: 8, minute: r.int(0, 40), kind: "STOCK_INCREASE", reason: r.pick(RESTOCK_REASONS), qty: r.int(min, min * 3) });
        if (r.chance(0.015)) events.push({ day, hour: 18, minute: r.int(0, 59), kind: "STOCK_DECREASE", reason: r.pick(DECREASE_REASONS), qty: r.int(1, 3) });
        if (r.chance(0.008)) events.push({ day, hour: 19, minute: r.int(0, 59), kind: "STOCK_CORRECTION", reason: r.pick(CORRECTION_REASONS), qty: r.int(-2, 2) || 1 });
      }
      events.sort((a, b) => a.day - b.day || b.hour * 60 + b.minute - (a.hour * 60 + a.minute));

      const forward: DemoMovement[] = [];
      const forwardAdj: DemoAdjustment[] = [];
      let after = current;
      for (const event of events) {
        let change: number;
        if (event.kind === "SALE" || event.kind === "STOCK_DECREASE") change = -event.qty;
        else if (event.kind === "STOCK_CORRECTION") change = event.qty;
        else change = event.qty;
        const before = after - change;
        if (before < 0) continue; // the stock couldn't have been negative before it: drop this one
        const at = daysAgo(event.day, event.hour, event.minute);
        if (event.kind === "SALE") {
          forward.push(movement(at, "SALE", item.item_id, branchId, change, after, null, "SALE", "Walk-in sales", person));
        } else {
          const adj: DemoAdjustment = {
            stock_adjustment_id: stableId(`adj:${item.item_id}:${branchId}:${at}`),
            adjusted_at: at,
            item_id: item.item_id,
            branch_id: branchId,
            adjustment_type: event.kind,
            quantity: event.kind === "STOCK_CORRECTION" ? after : event.qty,
            quantity_change: change,
            quantity_after: after,
            reason: event.reason,
            user_id: person,
          };
          forwardAdj.push(adj);
          forward.push(movement(at, "ADJUSTMENT", item.item_id, branchId, change, after, adj.stock_adjustment_id, "STOCK_ADJUSTMENT", event.reason, person));
        }
        after = before;
      }
      // The opening count is whatever was left before the first recorded change; none counted means no opening entry
      const opening = after;
      const openAt = daysAgo(HISTORY_DAYS, 8, 0);
      const openAdj: DemoAdjustment = {
        stock_adjustment_id: stableId(`adj:initial:${item.item_id}:${branchId}`),
        adjusted_at: openAt,
        item_id: item.item_id,
        branch_id: branchId,
        adjustment_type: "INITIAL_STOCK",
        quantity: opening,
        quantity_change: opening,
        quantity_after: opening,
        reason: "Opening stock count",
        user_id: person,
      };
      if (opening > 0) {
        forwardAdj.push(openAdj);
        forward.push(movement(openAt, "INITIAL", item.item_id, branchId, opening, opening, openAdj.stock_adjustment_id, "STOCK_ADJUSTMENT", openAdj.reason, person));
      }
      adjustments.push(...forwardAdj);
      movements.push(...forward);
    }

    history.push(...seedHistory(item));
  }
  adjustments.sort((a, b) => b.adjusted_at.localeCompare(a.adjusted_at));
  movements.sort((a, b) => b.created_at.localeCompare(a.created_at));
  history.sort((a, b) => b.change_at.localeCompare(a.change_at));
  return { adjustments, movements, history };
}

function movement(
  at: string,
  type: MovementType,
  itemId: string,
  branchId: string,
  change: number,
  after: number,
  referenceId: string | null,
  referenceType: string | null,
  label: string | null,
  by: string | null,
): DemoMovement {
  return {
    movement_id: stableId(`mv:${itemId}:${branchId}:${at}:${type}`),
    created_at: at,
    movement_type: type,
    item_id: itemId,
    branch_id: branchId,
    quantity_change: round3(change),
    quantity_after: round3(after),
    reference_id: referenceId,
    reference_type: referenceType,
    reference_label: label,
    by_user_id: by,
  };
}

function seedHistory(item: DemoItem): DemoChangeLog[] {
  const r = rng(`history:${item.item_id}`);
  const log = (action: string, at: string, previous: unknown, next: unknown): DemoChangeLog => ({
    change_log_id: stableId(`log:${item.item_id}:${action}:${at}`),
    record_type: "ITEM",
    record_id: item.item_id,
    action,
    previous_value: previous === null ? null : JSON.stringify(previous),
    new_value: next === null ? null : JSON.stringify(next),
    change_at: at,
    user_id: USER.owner,
  });
  const out = [log("CREATE", item.created_at, null, { item_name: item.item_name, sku: item.sku, cost_price: item.cost_price, selling_price: item.selling_price })];
  if (r.chance(0.6)) {
    const old = round2(item.selling_price - r.pick([0.05, 0.1, 0.15, 0.2]));
    out.push(log("UPDATE", item.updated_at, { selling_price: old }, { selling_price: item.selling_price }));
  }
  if (!item.is_active) out.push(log("DEACTIVATE", daysAgo(15), { is_active: true }, { is_active: false }));
  return out;
}

export const itemsState = (db: DemoDb) => domainState<ItemsState>(db, "items", seedItems);

/**
 * Records a stock change made elsewhere (a sale, an invoice, a refund) on today's stock and as a movement, so the
 * item pages agree. `change` is negative for stock going out.
 */
export function recordStockMovement(
  db: DemoDb,
  input: { item_id: string; branch_id: string; change: number; type: MovementType; reference_id?: string | null; reference_type?: string | null; reference_label?: string | null; by_user_id?: string | null },
): DemoMovement | null {
  const state = itemsState(db);
  const item = db.core.items.find((i) => i.item_id === input.item_id);
  if (!item) return null;
  const after = round3((item.stock[input.branch_id] ?? 0) + input.change);
  item.stock[input.branch_id] = after;
  const row: DemoMovement = {
    movement_id: newId(),
    created_at: isoNow(),
    movement_type: input.type,
    item_id: item.item_id,
    branch_id: input.branch_id,
    quantity_change: round3(input.change),
    quantity_after: after,
    reference_id: input.reference_id ?? null,
    reference_type: input.reference_type ?? null,
    reference_label: input.reference_label ?? null,
    by_user_id: input.by_user_id ?? null,
  };
  state.movements.unshift(row);
  return row;
}

// ---- Lookups and derived fields ----

const ownerOnly = (ctx: Ctx) => {
  if (ctx.user.role_name !== "BUSINESS_OWNER") throw forbidden("Only the business owner can change the item catalog.");
};

const activeBranches = (db: DemoDb) => db.core.branches.filter((b) => b.is_active);

/** The branches a list or figure covers: the manager's own, the requested one, or every active branch */
function scopeBranches(ctx: Ctx, requested?: string | null): DemoBranch[] {
  const scope = ctx.branchScope(requested);
  return scope ? ctx.db.core.branches.filter((b) => b.branch_id === scope) : activeBranches(ctx.db);
}

const branchName = (db: DemoDb, id: string) => db.core.branches.find((b) => b.branch_id === id)?.branch_name ?? "";
const userName = (db: DemoDb, id: string | null) => (id ? (db.core.users.find((u) => u.user_id === id)?.user_name ?? null) : null);

function findItem(db: DemoDb, id: string): DemoItem {
  const item = db.core.items.find((i) => i.item_id === id);
  if (!item) throw notFound("Item");
  return item;
}

const statusOf = (quantity: number, min: number | null): StockStatus =>
  quantity <= 0 ? "OUT" : min !== null && quantity <= min ? "LOW" : "IN_STOCK";

const STATUS_LABEL: Record<StockStatus, string> = { IN_STOCK: "In stock", LOW: "Low stock", OUT: "Out of stock" };

/** Stock of one item over the branches in scope that carry it */
function stockIn(item: DemoItem, branches: DemoBranch[]) {
  const carried = branches.filter((b) => b.branch_id in item.stock);
  const quantities = carried.map((b) => item.stock[b.branch_id] ?? 0);
  const total = round3(quantities.reduce((s, q) => s + q, 0));
  const statuses = quantities.map((q) => statusOf(q, item.minimum_stock));
  const out = statuses.filter((s) => s === "OUT").length;
  const low = statuses.filter((s) => s === "LOW").length;
  const status: StockStatus = total <= 0 ? "OUT" : out + low > 0 ? "LOW" : "IN_STOCK";
  return { carried, total, status, low, out };
}

const margin = (item: DemoItem) => (item.selling_price > 0 ? round2(((item.selling_price - item.cost_price) / item.selling_price) * 100) : 0);

function itemResponse(db: DemoDb, item: DemoItem) {
  return {
    item_id: item.item_id,
    item_name: item.item_name,
    sku: item.sku,
    item_category_id: item.item_category_id,
    item_category_name: db.core.itemCategories.find((c) => c.item_category_id === item.item_category_id)?.item_category_name ?? "",
    unit_id: item.unit_id,
    unit_name: db.core.units.find((u) => u.unit_id === item.unit_id)?.unit_name ?? "",
    cost_price: item.cost_price,
    selling_price: item.selling_price,
    margin_percent: margin(item),
    minimum_stock: item.minimum_stock,
    allows_decimals: item.allows_decimals,
    is_active: item.is_active,
    created_at: item.created_at,
    updated_at: item.updated_at,
  };
}

function listRow(db: DemoDb, item: DemoItem, branches: DemoBranch[]) {
  const stock = stockIn(item, branches);
  const base = itemResponse(db, item);
  return {
    item_id: base.item_id,
    item_name: base.item_name,
    sku: base.sku,
    item_category_id: base.item_category_id,
    item_category_name: base.item_category_name,
    unit_id: base.unit_id,
    unit_name: base.unit_name,
    cost_price: base.cost_price,
    selling_price: base.selling_price,
    margin_percent: base.margin_percent,
    minimum_stock: base.minimum_stock,
    total_stock: stock.total,
    stock_status: stock.status,
    stock_status_label: STATUS_LABEL[stock.status],
    low_branch_count: stock.low,
    out_branch_count: stock.out,
    is_active: item.is_active,
    source: item.source,
    created_at: item.created_at,
    updated_at: item.updated_at,
  };
}

function movementRow(db: DemoDb, m: DemoMovement) {
  return {
    movement_id: m.movement_id,
    created_at: m.created_at,
    movement_type: m.movement_type,
    item_id: m.item_id,
    item_name: db.core.items.find((i) => i.item_id === m.item_id)?.item_name ?? "",
    quantity_change: m.quantity_change,
    quantity_after: m.quantity_after,
    branch_id: m.branch_id,
    branch_name: branchName(db, m.branch_id),
    reference_id: m.reference_id,
    reference_type: m.reference_type,
    reference_label: m.reference_label,
    by_user_id: m.by_user_id,
    by_user_name: userName(db, m.by_user_id),
  };
}

function adjustmentRow(db: DemoDb, a: DemoAdjustment) {
  return {
    stock_adjustment_id: a.stock_adjustment_id,
    adjusted_at: a.adjusted_at,
    item_id: a.item_id,
    item_name: db.core.items.find((i) => i.item_id === a.item_id)?.item_name ?? "",
    adjustment_type: a.adjustment_type,
    quantity: a.quantity,
    quantity_change: a.quantity_change,
    quantity_after: a.quantity_after,
    reason: a.reason,
    branch_id: a.branch_id,
    branch_name: branchName(db, a.branch_id),
    user_id: a.user_id,
    adjusted_by_name: userName(db, a.user_id) ?? "",
  };
}

/** Stock of an item at a branch as it was at `at` (today's stock minus every change since) */
function stockAt(state: ItemsState, item: DemoItem, branchId: string, at: string): number {
  let q = item.stock[branchId] ?? 0;
  for (const m of state.movements) {
    if (m.created_at <= at) break; // newest first
    if (m.item_id === item.item_id && m.branch_id === branchId) q -= m.quantity_change;
  }
  return Math.max(0, round3(q));
}

const isSold = (m: DemoMovement) => m.movement_type === "SALE" || m.movement_type === "INVOICE_SENT";

function log(state: ItemsState, ctx: Ctx, itemId: string, action: string, previous: unknown, next: unknown) {
  state.history.unshift({
    change_log_id: newId(),
    record_type: "ITEM",
    record_id: itemId,
    action,
    previous_value: previous === null ? null : JSON.stringify(previous),
    new_value: next === null ? null : JSON.stringify(next),
    change_at: isoNow(),
    user_id: ctx.user.user_id,
  });
}

const statusFilter = (raw: string | null) => (raw === "ACTIVE" ? true : raw === "INACTIVE" ? false : null);

// ---- Validation ----

type ItemBody = {
  item_name?: unknown;
  sku?: unknown;
  item_category_id?: unknown;
  unit_id?: unknown;
  minimum_stock?: unknown;
  allows_decimals?: unknown;
  cost_price?: unknown;
  selling_price?: unknown;
  opening_stocks?: unknown;
};

const skuTaken = (db: DemoDb, sku: string, exceptId?: string | null) =>
  db.core.items.some((i) => i.item_id !== exceptId && i.sku && i.sku.toLowerCase() === sku.toLowerCase());

function checkItem(db: DemoDb, body: ItemBody, exceptId?: string) {
  const name = typeof body.item_name === "string" ? body.item_name.trim() : "";
  const sku = typeof body.sku === "string" && body.sku.trim() ? body.sku.trim() : null;
  const cost = Number(body.cost_price);
  const price = Number(body.selling_price);
  const min = body.minimum_stock === null || body.minimum_stock === undefined || body.minimum_stock === "" ? null : Number(body.minimum_stock);
  const fields: Record<string, string> = {};
  if (!name) fields.item_name = "Enter the item name.";
  else if (name.length > 150) fields.item_name = "Item name is longer than 150 characters.";
  if (sku && sku.length > 50) fields.sku = "SKU is longer than 50 characters.";
  if (!db.core.itemCategories.some((c) => c.item_category_id === body.item_category_id)) fields.item_category_id = "Choose a category.";
  if (!db.core.units.some((u) => u.unit_id === body.unit_id)) fields.unit_id = "Choose a unit.";
  if (!Number.isFinite(cost) || cost < 0) fields.cost_price = "Enter a cost price of 0 or more.";
  if (!Number.isFinite(price) || price < 0) fields.selling_price = "Enter a selling price of 0 or more.";
  if (min !== null && (!Number.isFinite(min) || min < 0)) fields.minimum_stock = "Enter a minimum stock of 0 or more.";
  if (Object.keys(fields).length > 0) throw invalid(Object.values(fields)[0], fields);
  if (sku && skuTaken(db, sku, exceptId)) throw conflict("SKU_ALREADY_EXISTS", "SKU already exists");
  return {
    item_name: name,
    sku,
    item_category_id: String(body.item_category_id),
    unit_id: String(body.unit_id),
    minimum_stock: min,
    allows_decimals: body.allows_decimals === true,
    cost_price: round2(cost),
    selling_price: round2(price),
  };
}

/** Puts a new item's opening stock in place: a count per branch, recorded as its first movement */
function openStock(ctx: Ctx, state: ItemsState, item: DemoItem, openings: { branch_id: string; quantity: number }[]) {
  const at = isoNow();
  for (const { branch_id, quantity } of openings) {
    item.stock[branch_id] = round3(quantity);
    if (!(quantity > 0)) continue;
    const adj: DemoAdjustment = {
      stock_adjustment_id: newId(),
      adjusted_at: at,
      item_id: item.item_id,
      branch_id,
      adjustment_type: "INITIAL_STOCK",
      quantity,
      quantity_change: quantity,
      quantity_after: quantity,
      reason: "Opening stock",
      user_id: ctx.user.user_id,
    };
    state.adjustments.unshift(adj);
    state.movements.unshift({ ...movement(at, "INITIAL", item.item_id, branch_id, quantity, quantity, adj.stock_adjustment_id, "STOCK_ADJUSTMENT", adj.reason, ctx.user.user_id), movement_id: newId() });
  }
}

function readOpenings(ctx: Ctx, raw: unknown): { branch_id: string; quantity: number }[] {
  const active = activeBranches(ctx.db);
  if (!Array.isArray(raw)) return active.map((b) => ({ branch_id: b.branch_id, quantity: 0 }));
  return raw.map((row: { branch_id?: unknown; quantity?: unknown }) => {
    const branch = active.find((b) => b.branch_id === row?.branch_id);
    const quantity = Number(row?.quantity ?? 0);
    if (!branch) throw invalid("Opening stock names a branch that isn't active.", { opening_stocks: "Choose an active branch." });
    if (!Number.isFinite(quantity) || quantity < 0) throw invalid("Opening stock can't be negative.", { opening_stocks: "Enter 0 or more." });
    return { branch_id: branch.branch_id, quantity: round3(quantity) };
  });
}

// ---- Adjustments ----

function computeAdjustment(state: ItemsState, item: DemoItem, branchId: string, type: AdjustmentType, quantity: number) {
  const current = item.stock[branchId] ?? 0;
  let change: number;
  if (type === "STOCK_CORRECTION") change = round3(quantity - current);
  else if (type === "STOCK_DECREASE") change = -quantity;
  else change = quantity;
  const after = round3(current + change);
  const hasMovement = state.movements.some((m) => m.item_id === item.item_id && m.branch_id === branchId);
  return { current, change, after, sufficient: after >= 0, hasMovement };
}

function readAdjustmentInput(ctx: Ctx, src: { branch_id?: unknown; item_id?: unknown; adjustment_type?: unknown; quantity?: unknown }) {
  const branchId = String(src.branch_id ?? "");
  if (!activeBranches(ctx.db).some((b) => b.branch_id === branchId)) throw invalid("Choose a branch.", { branch_id: "Choose a branch." });
  if (ctx.user.role_name === "BRANCH_MANAGER" && ctx.user.branch_id !== branchId) throw forbidden("You can only adjust stock at your own branch.");
  const item = findItem(ctx.db, String(src.item_id ?? ""));
  const type = String(src.adjustment_type ?? "") as AdjustmentType;
  if (!["INITIAL_STOCK", "STOCK_INCREASE", "STOCK_DECREASE", "STOCK_CORRECTION"].includes(type)) throw invalid("Choose an adjustment type.", { adjustment_type: "Choose an adjustment type." });
  const quantity = Number(src.quantity);
  if (!Number.isFinite(quantity) || quantity < 0 || (type !== "STOCK_CORRECTION" && quantity === 0)) {
    throw invalid("Enter a quantity above 0.", { quantity: "Enter a quantity above 0." });
  }
  if (!item.allows_decimals && !Number.isInteger(quantity)) throw invalid("Enter a whole number.", { quantity: "Enter a whole number." });
  return { branchId, item, type, quantity: round3(quantity) };
}

// ---- Categories and units ----

function categoryRow(db: DemoDb, id: string) {
  const c = db.core.itemCategories.find((x) => x.item_category_id === id);
  if (!c) throw notFound("Category");
  return { ...c, item_count: db.core.items.filter((i) => i.item_category_id === id).length };
}

function unitRow(db: DemoDb, id: string) {
  const u = db.core.units.find((x) => x.unit_id === id);
  if (!u) throw notFound("Unit");
  return { ...u, item_count: db.core.items.filter((i) => i.unit_id === id).length };
}

function readName(body: unknown, field: "item_category_name" | "unit_name", what: string): string {
  const raw = (body as Record<string, unknown> | undefined)?.[field];
  const name = typeof raw === "string" ? raw.trim() : "";
  if (!name) throw invalid(`Enter the ${what} name.`, { [field]: `Enter the ${what} name.` });
  if (name.length > 100) throw invalid(`The ${what} name is longer than 100 characters.`, { [field]: "Too long." });
  return name;
}

function categoryNameTaken(db: DemoDb, name: string, exceptId?: string) {
  if (db.core.itemCategories.some((c) => c.item_category_id !== exceptId && c.item_category_name.toLowerCase() === name.toLowerCase())) {
    throw new DemoError(409, "CATEGORY_NAME_TAKEN", `${name} is already used. Choose a different name.`, { item_category_name: `${name} is already used.` });
  }
}

function unitNameTaken(db: DemoDb, name: string, exceptId?: string) {
  if (db.core.units.some((u) => u.unit_id !== exceptId && u.unit_name.toLowerCase() === name.toLowerCase())) {
    throw new DemoError(409, "UNIT_NAME_TAKEN", `${name} is already used. Choose a different name.`, { unit_name: `${name} is already used.` });
  }
}

function listNamed<T extends { is_active: boolean }>(rows: T[], ctx: Ctx, nameField: keyof T) {
  const active = statusFilter(ctx.query.get("status"));
  let out = active === null ? rows : rows.filter((r) => r.is_active === active);
  out = search(out, ctx.query.get("search"), [nameField]);
  return paginate(sortRows(out, ctx.query, `${String(nameField)},asc`), ctx.query, { defaultSize: 20 });
}

function statusAction(ctx: Ctx): boolean {
  const action = ctx.query.get("action");
  if (action !== "ACTIVATE" && action !== "DEACTIVATE") throw invalid("Choose ACTIVATE or DEACTIVATE.");
  return action === "ACTIVATE";
}

// ---- Routes ----

export function register(r: Router) {
  // Items list, picker and summary
  r.get("/items", (ctx) => {
    const branches = scopeBranches(ctx, ctx.query.get("branchId"));
    const active = statusFilter(ctx.query.get("status"));
    const categoryId = ctx.query.get("categoryId");
    const stockStatus = ctx.query.get("stockStatus");
    let rows = ctx.db.core.items
      .filter((i) => active === null || i.is_active === active)
      .filter((i) => !categoryId || i.item_category_id === categoryId)
      .map((i) => listRow(ctx.db, i, branches));
    if (stockStatus) rows = rows.filter((row) => row.stock_status === stockStatus);
    rows = search(rows, ctx.query.get("search"), ["item_name", "sku"]);
    return paginate(sortRows(rows, ctx.query, "item_name,asc"), ctx.query, { defaultSize: 20 });
  });

  r.get("/items/summary", (ctx) => {
    const state = itemsState(ctx.db);
    const branches = scopeBranches(ctx, ctx.query.get("branchId"));
    const items = ctx.db.core.items;
    const weekAgo = new Date(Date.now() - 7 * DAY_MS).toISOString();
    const monthAgo = new Date(Date.now() - 30 * DAY_MS).toISOString();
    let low = 0;
    let out = 0;
    let lowLastWeek = 0;
    let value = 0;
    let valueMonthAgo = 0;
    for (const item of items) {
      const carried = branches.filter((b) => b.branch_id in item.stock);
      value += carried.reduce((s, b) => s + (item.stock[b.branch_id] ?? 0) * item.cost_price, 0);
      valueMonthAgo += carried.reduce((s, b) => s + stockAt(state, item, b.branch_id, monthAgo) * item.cost_price, 0);
      if (!item.is_active) continue;
      const stock = stockIn(item, branches);
      if (stock.status === "LOW") low++;
      if (stock.status === "OUT") out++;
      const then = carried.map((b) => stockAt(state, item, b.branch_id, weekAgo));
      const thenTotal = then.reduce((s, q) => s + q, 0);
      if (thenTotal > 0 && then.some((q) => statusOf(q, item.minimum_stock) !== "IN_STOCK")) lowLastWeek++;
    }
    return {
      active_count: items.filter((i) => i.is_active).length,
      inactive_count: items.filter((i) => !i.is_active).length,
      low_stock_count: low,
      low_stock_change_vs_last_week: low - lowLastWeek,
      out_of_stock_count: out,
      stock_value_at_cost: round2(value),
      stock_value_change_percent: valueMonthAgo > 0 ? round2(((value - valueMonthAgo) / valueMonthAgo) * 100) : null,
    };
  });

  r.get("/items/check-sku", (ctx) => {
    const sku = (ctx.query.get("sku") ?? "").trim();
    const exists = !!sku && skuTaken(ctx.db, sku, ctx.query.get("itemId"));
    return { exists, available: !exists };
  });

  r.post("/items", (ctx) => {
    ownerOnly(ctx);
    const body = (ctx.body ?? {}) as ItemBody;
    const fields = checkItem(ctx.db, body);
    const openings = readOpenings(ctx, body.opening_stocks);
    const at = isoNow();
    const item: DemoItem = { item_id: newId(), ...fields, is_active: true, source: "MANUAL", stock: {}, created_at: at, updated_at: at };
    ctx.db.core.items.push(item);
    const state = itemsState(ctx.db);
    openStock(ctx, state, item, openings);
    log(state, ctx, item.item_id, "CREATE", null, fields);
    return itemResponse(ctx.db, item);
  });

  r.post("/items/import", (ctx) => {
    ownerOnly(ctx);
    const rows = (ctx.body as { rows?: unknown })?.rows;
    if (!Array.isArray(rows) || rows.length === 0) throw invalid("Send at least one row.");
    if (rows.length > 1000) throw invalid("At most 1000 rows per import.");
    const state = itemsState(ctx.db);
    const result = { created: [] as { row_ref: string; item_id: string; sku: string | null }[], linked: [] as { row_ref: string; item_id: string }[], failed: [] as { row_ref: string; code: string; reason: string }[] };
    for (const raw of rows as Record<string, unknown>[]) {
      const rowRef = String(raw?.row_ref ?? "");
      try {
        const categoryName = String(raw.item_category_name ?? "").trim();
        const unitName = String(raw.unit_name ?? "").trim();
        if (!categoryName) throw invalid("Category is missing.");
        if (!unitName) throw invalid("Unit is missing.");
        const at = isoNow();
        let category = ctx.db.core.itemCategories.find((c) => c.item_category_name.toLowerCase() === categoryName.toLowerCase());
        if (!category) {
          category = { item_category_id: newId(), item_category_name: categoryName, is_active: true, created_at: at, updated_at: at };
          ctx.db.core.itemCategories.push(category);
        }
        let unit = ctx.db.core.units.find((u) => u.unit_name.toLowerCase() === unitName.toLowerCase());
        if (!unit) {
          unit = { unit_id: newId(), unit_name: unitName, is_active: true, created_at: at, updated_at: at };
          ctx.db.core.units.push(unit);
        }
        const fields = checkItem(ctx.db, { ...raw, item_category_id: category.item_category_id, unit_id: unit.unit_id });
        const openings = readOpenings(ctx, raw.opening_stocks ?? []);
        const item: DemoItem = { item_id: newId(), ...fields, is_active: true, source: "MANUAL", stock: {}, created_at: at, updated_at: at };
        for (const b of activeBranches(ctx.db)) item.stock[b.branch_id] = 0;
        ctx.db.core.items.push(item);
        openStock(ctx, state, item, openings);
        log(state, ctx, item.item_id, "CREATE", null, { ...fields, source: "FILE_IMPORT" });
        result.created.push({ row_ref: rowRef, item_id: item.item_id, sku: item.sku });
      } catch (error) {
        if (!(error instanceof DemoError)) throw error;
        const reason = error.code === "SKU_ALREADY_EXISTS" ? "SKU already exists in your items." : error.message;
        result.failed.push({ row_ref: rowRef, code: error.code, reason });
      }
    }
    return result;
  });

  // Stock adjustments
  r.get("/items/adjustments", (ctx) => {
    const state = itemsState(ctx.db);
    const scope = ctx.branchScope(ctx.query.get("branchId"));
    const type = ctx.query.get("type");
    const itemId = ctx.query.get("itemId");
    const from = ctx.query.get("from");
    const to = ctx.query.get("to");
    let rows = state.adjustments
      .filter((a) => !scope || a.branch_id === scope)
      .filter((a) => !type || a.adjustment_type === type)
      .filter((a) => !itemId || a.item_id === itemId)
      .filter((a) => inRange(a.adjusted_at, from, to))
      .map((a) => adjustmentRow(ctx.db, a));
    rows = search(rows, ctx.query.get("search"), ["item_name", "reason", "adjusted_by_name"]);
    return paginate(sortRows(rows, ctx.query, "adjusted_at,desc"), ctx.query, { defaultSize: 20 });
  });

  r.get("/items/adjustments/preview", (ctx) => {
    const state = itemsState(ctx.db);
    const input = readAdjustmentInput(ctx, {
      branch_id: ctx.query.get("branchId"),
      item_id: ctx.query.get("itemId"),
      adjustment_type: ctx.query.get("type"),
      quantity: ctx.query.get("quantity"),
    });
    const { current, change, after, sufficient } = computeAdjustment(state, input.item, input.branchId, input.type, input.quantity);
    return { current, change, after, sufficient };
  });

  r.post("/items/adjustments", (ctx) => {
    const state = itemsState(ctx.db);
    const body = (ctx.body ?? {}) as Record<string, unknown>;
    const { branchId, item, type, quantity } = readAdjustmentInput(ctx, body);
    const reason = typeof body.reason === "string" && body.reason.trim() ? body.reason.trim() : null;
    const calc = computeAdjustment(state, item, branchId, type, quantity);
    if (type === "INITIAL_STOCK" && calc.hasMovement) {
      throw conflict("INITIAL_STOCK_NOT_ALLOWED", "Opening stock can only be set before any other stock movement at this branch. Use Stock increase instead.");
    }
    if (!calc.sufficient) {
      throw conflict("INSUFFICIENT_STOCK", `${branchName(ctx.db, branchId)} only has ${calc.current} in stock.`);
    }
    if (calc.change === 0) throw invalid("The counted quantity matches the current stock.", { quantity: "The count matches the stock." });
    if ((type === "STOCK_DECREASE" || type === "STOCK_CORRECTION") && !reason) throw invalid("Enter a reason.", { reason: "Enter a reason." });
    const at = isoNow();
    item.stock[branchId] = calc.after;
    const adj: DemoAdjustment = {
      stock_adjustment_id: newId(),
      adjusted_at: at,
      item_id: item.item_id,
      branch_id: branchId,
      adjustment_type: type,
      quantity,
      quantity_change: calc.change,
      quantity_after: calc.after,
      reason,
      user_id: ctx.user.user_id,
    };
    state.adjustments.unshift(adj);
    state.movements.unshift({
      ...movement(at, type === "INITIAL_STOCK" ? "INITIAL" : "ADJUSTMENT", item.item_id, branchId, calc.change, calc.after, adj.stock_adjustment_id, "STOCK_ADJUSTMENT", reason, ctx.user.user_id),
      movement_id: newId(),
    });
    return adjustmentRow(ctx.db, adj);
  });

  // Movements and stock by branch
  r.get("/items/movements", (ctx) => {
    const state = itemsState(ctx.db);
    const scope = ctx.branchScope(ctx.query.get("branchId"));
    const itemId = ctx.query.get("itemId");
    const type = ctx.query.get("movementType");
    const from = ctx.query.get("from");
    const to = ctx.query.get("to");
    let rows = state.movements
      .filter((m) => !scope || m.branch_id === scope)
      .filter((m) => !itemId || m.item_id === itemId)
      .filter((m) => !type || m.movement_type === type)
      .filter((m) => inRange(m.created_at, from, to))
      .map((m) => movementRow(ctx.db, m));
    rows = search(rows, ctx.query.get("search"), ["item_name", "reference_label", "by_user_name"]);
    return paginate(sortRows(rows, ctx.query, "created_at,desc"), ctx.query, { defaultSize: 20 });
  });

  r.get("/items/stocks", (ctx) => {
    const branches = scopeBranches(ctx, ctx.query.get("branchId"));
    const categoryId = ctx.query.get("categoryId");
    const show = ctx.query.get("show");
    let rows = ctx.db.core.items
      .filter((i) => !categoryId || i.item_category_id === categoryId)
      .map((item) => {
        const stock = stockIn(item, branches);
        const base = itemResponse(ctx.db, item);
        const quantities: Record<string, number> = {};
        const byBranch: Record<string, { branch_id: string; branch_name: string; quantity: number; stock_status: StockStatus }> = {};
        for (const b of stock.carried) {
          const q = item.stock[b.branch_id] ?? 0;
          quantities[b.branch_id] = q;
          byBranch[b.branch_id] = { branch_id: b.branch_id, branch_name: b.branch_name, quantity: q, stock_status: statusOf(q, item.minimum_stock) };
        }
        return {
          item_id: base.item_id,
          item_name: base.item_name,
          sku: base.sku,
          item_category_id: base.item_category_id,
          item_category_name: base.item_category_name,
          unit_id: base.unit_id,
          unit_name: base.unit_name,
          minimum_stock: base.minimum_stock,
          is_active: item.is_active,
          total_stock: stock.total,
          stock_status: stock.status,
          quantities,
          stocks_by_branch: byBranch,
        };
      });
    if (show === "LOW_OR_OUT") rows = rows.filter((row) => row.stock_status !== "IN_STOCK");
    rows = search(rows, ctx.query.get("search"), ["item_name", "sku"]);
    return {
      branches: branches.map((b) => ({ branch_id: b.branch_id, branch_name: b.branch_name })),
      rows: paginate(sortRows(rows, ctx.query, "item_name,asc"), ctx.query, { defaultSize: 20 }),
    };
  });

  r.get("/items/stocks/branch-summary", (ctx) =>
    scopeBranches(ctx, ctx.query.get("branchId")).map((b) => {
      const carried = ctx.db.core.items.filter((i) => i.is_active && b.branch_id in i.stock);
      const statuses = carried.map((i) => statusOf(i.stock[b.branch_id] ?? 0, i.minimum_stock));
      const low = statuses.filter((s) => s === "LOW").length;
      const out = statuses.filter((s) => s === "OUT").length;
      return { branch_id: b.branch_id, branch_name: b.branch_name, item_count: carried.length, low_count: low, out_count: out, all_in_stock: low + out === 0 };
    }),
  );

  // Item categories
  r.get("/items/categories", (ctx) => listNamed(ctx.db.core.itemCategories.map((c) => categoryRow(ctx.db, c.item_category_id)), ctx, "item_category_name"));
  r.get("/items/categories/:id", (ctx) => categoryRow(ctx.db, ctx.params.id));
  r.post("/items/categories", (ctx) => {
    ownerOnly(ctx);
    const name = readName(ctx.body, "item_category_name", "category");
    categoryNameTaken(ctx.db, name);
    const at = isoNow();
    const row = { item_category_id: newId(), item_category_name: name, is_active: true, created_at: at, updated_at: at };
    ctx.db.core.itemCategories.push(row);
    return categoryRow(ctx.db, row.item_category_id);
  });
  r.put("/items/categories/:id", (ctx) => {
    ownerOnly(ctx);
    const row = ctx.db.core.itemCategories.find((c) => c.item_category_id === ctx.params.id);
    if (!row) throw notFound("Category");
    const name = readName(ctx.body, "item_category_name", "category");
    categoryNameTaken(ctx.db, name, row.item_category_id);
    row.item_category_name = name;
    row.updated_at = isoNow();
    return categoryRow(ctx.db, row.item_category_id);
  });
  r.patch("/items/categories/:id/status", (ctx) => {
    ownerOnly(ctx);
    const row = ctx.db.core.itemCategories.find((c) => c.item_category_id === ctx.params.id);
    if (!row) throw notFound("Category");
    row.is_active = statusAction(ctx);
    row.updated_at = isoNow();
    return categoryRow(ctx.db, row.item_category_id);
  });

  // Units
  r.get("/items/units", (ctx) => listNamed(ctx.db.core.units.map((u) => unitRow(ctx.db, u.unit_id)), ctx, "unit_name"));
  r.get("/items/units/:id", (ctx) => unitRow(ctx.db, ctx.params.id));
  r.post("/items/units", (ctx) => {
    ownerOnly(ctx);
    const name = readName(ctx.body, "unit_name", "unit");
    unitNameTaken(ctx.db, name);
    const at = isoNow();
    const row = { unit_id: newId(), unit_name: name, is_active: true, created_at: at, updated_at: at };
    ctx.db.core.units.push(row);
    return unitRow(ctx.db, row.unit_id);
  });
  r.put("/items/units/:id", (ctx) => {
    ownerOnly(ctx);
    const row = ctx.db.core.units.find((u) => u.unit_id === ctx.params.id);
    if (!row) throw notFound("Unit");
    const name = readName(ctx.body, "unit_name", "unit");
    unitNameTaken(ctx.db, name, row.unit_id);
    row.unit_name = name;
    row.updated_at = isoNow();
    return unitRow(ctx.db, row.unit_id);
  });
  r.patch("/items/units/:id/status", (ctx) => {
    ownerOnly(ctx);
    const row = ctx.db.core.units.find((u) => u.unit_id === ctx.params.id);
    if (!row) throw notFound("Unit");
    row.is_active = statusAction(ctx);
    row.updated_at = isoNow();
    return unitRow(ctx.db, row.unit_id);
  });

  // One item
  r.get("/items/:id", (ctx) => {
    const state = itemsState(ctx.db);
    const item = findItem(ctx.db, ctx.params.id);
    const branches = scopeBranches(ctx, ctx.query.get("branchId"));
    const stock = stockIn(item, branches);
    const monthStart = `${daysAgo(0).slice(0, 7)}-01`;
    const branchIds = new Set(branches.map((b) => b.branch_id));
    const soldThisMonth = round3(
      state.movements
        .filter((m) => m.item_id === item.item_id && branchIds.has(m.branch_id) && isSold(m) && m.created_at.slice(0, 10) >= monthStart)
        .reduce((s, m) => s - m.quantity_change, 0),
    );
    return {
      item: itemResponse(ctx.db, item),
      kpis: {
        total_stock: stock.total,
        stock_value_at_cost: round2(stock.total * item.cost_price),
        units_sold_this_month: soldThisMonth,
        revenue_this_month: round2(soldThisMonth * item.selling_price),
      },
      stock_by_branch: stock.carried.map((b) => {
        const q = item.stock[b.branch_id] ?? 0;
        return { branch_id: b.branch_id, branch_name: b.branch_name, quantity: q, stock_status: statusOf(q, item.minimum_stock) };
      }),
    };
  });

  r.put("/items/:id", (ctx) => {
    ownerOnly(ctx);
    const item = findItem(ctx.db, ctx.params.id);
    const fields = checkItem(ctx.db, (ctx.body ?? {}) as ItemBody, item.item_id);
    const previous: Record<string, unknown> = {};
    const next: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(fields)) {
      const old = item[key as keyof typeof fields];
      if (old !== value) {
        previous[key] = old;
        next[key] = value;
      }
    }
    Object.assign(item, fields, { updated_at: isoNow() });
    if (Object.keys(next).length > 0) log(itemsState(ctx.db), ctx, item.item_id, "UPDATE", previous, next);
    return itemResponse(ctx.db, item);
  });

  r.delete("/items/:id", (ctx) => {
    ownerOnly(ctx);
    const state = itemsState(ctx.db);
    const item = findItem(ctx.db, ctx.params.id);
    if (state.movements.some((m) => m.item_id === item.item_id && m.movement_type !== "INITIAL")) {
      throw conflict("ITEM_IN_USE", "This item has stock activity, so it can't be deleted. Deactivate it instead.");
    }
    ctx.db.core.items.splice(ctx.db.core.items.indexOf(item), 1);
    state.movements = state.movements.filter((m) => m.item_id !== item.item_id);
    state.adjustments = state.adjustments.filter((a) => a.item_id !== item.item_id);
    return null;
  });

  r.patch("/items/:id/status", (ctx) => {
    ownerOnly(ctx);
    const item = findItem(ctx.db, ctx.params.id);
    const active = statusAction(ctx);
    if (item.is_active !== active) {
      log(itemsState(ctx.db), ctx, item.item_id, active ? "ACTIVATE" : "DEACTIVATE", { is_active: item.is_active }, { is_active: active });
      item.is_active = active;
      item.updated_at = isoNow();
    }
    return itemResponse(ctx.db, item);
  });

  r.get("/items/:id/sales-trend", (ctx) => {
    const state = itemsState(ctx.db);
    const item = findItem(ctx.db, ctx.params.id);
    const scope = ctx.branchScope(ctx.query.get("branchId"));
    const monthly = ctx.query.get("period") === "MONTHLY";
    const today = new Date(`${daysAgo(0).slice(0, 10)}T00:00:00Z`);
    const starts: string[] = [];
    if (monthly) {
      for (let i = 5; i >= 0; i--) starts.push(new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - i, 1)).toISOString().slice(0, 10));
    } else {
      const monday = new Date(today.getTime() - ((today.getUTCDay() + 6) % 7) * DAY_MS);
      for (let i = 11; i >= 0; i--) starts.push(new Date(monday.getTime() - i * 7 * DAY_MS).toISOString().slice(0, 10));
    }
    const points = starts.map((period_start) => ({ period_start, units_sold: 0 }));
    for (const m of state.movements) {
      if (m.item_id !== item.item_id || !isSold(m) || (scope && m.branch_id !== scope)) continue;
      const day = m.created_at.slice(0, 10);
      for (let i = points.length - 1; i >= 0; i--) {
        if (day >= points[i].period_start) {
          points[i].units_sold = round3(points[i].units_sold - m.quantity_change);
          break;
        }
      }
    }
    return points;
  });

  r.get("/items/:id/history", (ctx) => {
    const item = findItem(ctx.db, ctx.params.id);
    return itemsState(ctx.db).history.filter((h) => h.record_id === item.item_id);
  });

  r.get("/items/:id/movements", (ctx) => {
    const state = itemsState(ctx.db);
    const item = findItem(ctx.db, ctx.params.id);
    const scope = ctx.branchScope(ctx.query.get("branchId"));
    const limit = Number(ctx.query.get("limit") ?? 50) || 50;
    if (limit < 1 || limit > 100) throw invalid("limit must be between 1 and 100.");
    return state.movements
      .filter((m) => m.item_id === item.item_id && (!scope || m.branch_id === scope))
      .slice(0, limit)
      .map((m) => movementRow(ctx.db, m));
  });
}
