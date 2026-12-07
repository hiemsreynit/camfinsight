import "server-only";

import { conflict, forbidden, invalid, notFound } from "../../core/http";
import type { Ctx, Router } from "../../core/router";
import { isoNow, monthKey, newId, stableId } from "../../core/util";
import { BUSINESS_ID, type DemoFinancialCategory } from "../../seed/core";
import { bankingState, categoryKind } from "./state";
import { categoryView } from "./views";

/** Financial categories (kept in `db.core.financialCategories`) and requests for new ones (`/financial-records/categories`). */

const COLORS = ["#2563eb", "#16a34a", "#d97706", "#9333ea", "#dc2626", "#0891b2", "#4f46e5", "#ea580c", "#0d9488", "#db2777"];
const norm = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();

function findCat(ctx: Ctx): DemoFinancialCategory {
  const category = ctx.db.core.financialCategories.find((c) => c.category_id === ctx.params.id);
  if (!category) throw notFound("Category");
  return category;
}

const ownerOnly = (ctx: Ctx) => {
  if (ctx.user.role_name !== "BUSINESS_OWNER") throw forbidden("Only the business owner can change categories. Ask the owner for a new one.");
};

function nameOf(ctx: Ctx, type: "INCOME" | "EXPENSE", self?: DemoFinancialCategory): string {
  const name = String(ctx.body?.category_name ?? "").trim().replace(/\s+/g, " ");
  if (!name) throw invalid("Enter a name.", { category_name: "REQUIRED" });
  if (name.length > 100) throw invalid("Keep the name under 100 characters.", { category_name: "TOO_LONG" });
  const taken = ctx.db.core.financialCategories.some((c) => c !== self && norm(c.category_name) === norm(name) && (c.category_type === type || c.is_system));
  if (taken) throw conflict("CATEGORY_NAME_TAKEN", `There is already a category called "${name}".`);
  return name;
}

export function registerCategories(r: Router) {
  r.get("/financial-records/categories", (ctx) => {
    const state = bankingState(ctx.db);
    const type = ctx.query.get("type");
    const status = ctx.query.get("status");
    return ctx.db.core.financialCategories
      .filter((c) => !type || categoryKind(c) === type)
      .filter((c) => (status === "ACTIVE" ? c.is_active : status === "INACTIVE" ? !c.is_active : true))
      .map((c) => categoryView(state, c));
  });

  r.post("/financial-records/categories/request", (ctx) => {
    const state = bankingState(ctx.db);
    const name = String(ctx.body?.category_name ?? ctx.body?.requested_name ?? "").trim();
    if (!name) throw invalid("Enter the category you need.", { category_name: "REQUIRED" });
    state.categoryRequests.push({
      category_request_id: newId(),
      category_name: name,
      category_type: String(ctx.body?.category_type ?? "EXPENSE"),
      reason: ctx.body?.reason ?? ctx.body?.note ?? null,
      requested_by: ctx.user.user_id,
      created_at: isoNow(),
    });
    return null;
  });

  r.get("/financial-records/categories/:id", (ctx) => {
    const state = bankingState(ctx.db);
    const category = findCat(ctx);
    const month = /^\d{4}-\d{2}$/.test(ctx.query.get("month") ?? "") ? ctx.query.get("month")! : monthKey(0);
    const used = state.transactions.filter((t) => t.business_category_id === category.category_id && t.status !== "REVERSED");
    return {
      category: categoryView(state, category),
      month,
      used_in_month: used.filter((t) => t.transaction_date.startsWith(month)).length,
      used_all_time: used.length,
      rule_count: state.rules.filter((rule) => rule.business_category_id === category.category_id).length,
    };
  });

  r.post("/financial-records/categories", (ctx) => {
    ownerOnly(ctx);
    const state = bankingState(ctx.db);
    const type = String(ctx.body?.category_type ?? "");
    if (type !== "INCOME" && type !== "EXPENSE") throw invalid("Choose income or expense.", { category_type: "REQUIRED" });
    const name = nameOf(ctx, type);
    const all = ctx.db.core.financialCategories;
    const category: DemoFinancialCategory = {
      category_id: stableId(`fin-category:${name}:${newId()}`),
      business_id: BUSINESS_ID,
      category_name: name,
      category_type: type,
      color: COLORS[all.length % COLORS.length],
      is_active: true,
      is_system: false,
      created_at: isoNow(),
    };
    all.push(category);
    const description = ctx.body?.description ? String(ctx.body.description).trim().slice(0, 255) : null;
    state.categoryMeta[category.category_id] = { description, updated_at: category.created_at };
    return categoryView(state, category);
  });

  r.put("/financial-records/categories/:id", (ctx) => {
    ownerOnly(ctx);
    const state = bankingState(ctx.db);
    const category = findCat(ctx);
    if (category.is_system) throw conflict("SYSTEM_CATEGORY", "Transfer and Uncategorised can't be changed.");
    category.category_name = nameOf(ctx, category.category_type as "INCOME" | "EXPENSE", category);
    // The type locks once a record uses the category
    const type = ctx.body?.category_type;
    const used = state.transactions.some((t) => t.business_category_id === category.category_id);
    if ((type === "INCOME" || type === "EXPENSE") && type !== category.category_type && !used) category.category_type = type;
    const meta = state.categoryMeta[category.category_id] ?? { description: null, updated_at: category.created_at };
    if (ctx.body && "description" in ctx.body) meta.description = ctx.body.description ? String(ctx.body.description).trim().slice(0, 255) : null;
    meta.updated_at = isoNow();
    state.categoryMeta[category.category_id] = meta;
    return categoryView(state, category);
  });

  r.delete("/financial-records/categories/:id", (ctx) => {
    ownerOnly(ctx);
    const state = bankingState(ctx.db);
    const category = findCat(ctx);
    if (category.is_system) throw conflict("SYSTEM_CATEGORY", "Transfer and Uncategorised can't be deleted.");
    const used = state.transactions.some((t) => t.business_category_id === category.category_id) || state.rules.some((rule) => rule.business_category_id === category.category_id);
    if (used) throw conflict("CATEGORY_IN_USE", "Records or rules use this category. Turn it off instead.");
    ctx.db.core.financialCategories = ctx.db.core.financialCategories.filter((c) => c !== category);
    delete state.categoryMeta[category.category_id];
    return null;
  });

  const setActive = (active: boolean) => (ctx: Ctx) => {
    ownerOnly(ctx);
    const state = bankingState(ctx.db);
    const category = findCat(ctx);
    if (category.is_system) throw conflict("SYSTEM_CATEGORY", "Transfer and Uncategorised are always on.");
    category.is_active = active;
    const meta = state.categoryMeta[category.category_id] ?? { description: null, updated_at: category.created_at };
    meta.updated_at = isoNow();
    state.categoryMeta[category.category_id] = meta;
    return categoryView(state, category);
  };
  r.patch("/financial-records/categories/:id/activate", setActive(true));
  r.patch("/financial-records/categories/:id/deactivate", setActive(false));
}
