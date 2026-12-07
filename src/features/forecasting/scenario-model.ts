/**
 * The what-if form as data: defaults per preset, checks, and the AI service's `scenarios` built from it.
 * No React, so it is unit-tested in e2e/forecasting/logic.spec.ts.
 */
import { addDays, daysFromToday, round2 } from "./forecast-math";

export const PRESETS = ["new-branch", "supplier", "sales-drop"] as const;
export type Preset = (typeof PRESETS)[number];
export const PERIODS = [30, 60, 90] as const;
export const RAMPS = ["0", "30", "60", "90"] as const;
export const DURATIONS = ["30", "60", "90", "0"] as const;

export type ScenarioForm = {
  name: string;
  /** "all" or a branch id */
  branch: string;
  horizon: (typeof PERIODS)[number];
  newBranch: { on: boolean; setup: string; opening: string; rent: string; other: string; sales: string; ramp: (typeof RAMPS)[number] };
  supplier: { on: boolean; pct: string; category: string; starts: string };
  drop: { on: boolean; pct: string; starts: string; duration: (typeof DURATIONS)[number] };
};

export type FormDefaults = { today: string; goods_category_id: string | null; branch_monthly_revenue: number; branch: string; name: string };

export function initialForm(preset: Preset | null, d: FormDefaults): ScenarioForm {
  const soon = addDays(d.today, 14);
  return {
    name: d.name,
    branch: d.branch,
    horizon: 90,
    newBranch: { on: preset === "new-branch", setup: "5000", opening: soon, rent: "400", other: "300", sales: String(d.branch_monthly_revenue || 3000), ramp: "30" },
    supplier: { on: preset === "supplier", pct: "5", category: d.goods_category_id ?? "", starts: soon },
    drop: { on: preset === "sales-drop", pct: "10", starts: soon, duration: "60" },
  };
}

export const isPreset = (value: string | null): value is Preset => PRESETS.includes(value as Preset);

export type FormErrors = Partial<Record<"setup" | "opening" | "rent" | "other" | "sales" | "supplierPct" | "category" | "supplierStarts" | "dropPct" | "dropStarts", "amount" | "pct" | "date" | "category">>;

const amount = (raw: string): number | null => {
  const text = raw.replace(/,/g, "").trim();
  if (text === "" || !/^\d{1,13}(\.\d{1,2})?$/.test(text)) return null;
  return Number(text);
};
const pct = (raw: string, max: number): number | null => {
  const text = raw.replace(/%/g, "").trim();
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return null;
  const n = Number(text);
  return n >= 0.1 && n <= max ? n : null;
};
const inPeriod = (day: string, today: string, horizon: number) => /^\d{4}-\d{2}-\d{2}$/.test(day) && day >= today && day <= addDays(today, horizon - 1);

export const SUPPLIER_MAX_PCT = 500;
export const DROP_MAX_PCT = 100;

/** The changes that are on, as the AI service's `scenarios`, or the fields to fix */
export function buildScenarios(form: ScenarioForm, today: string): { errors: FormErrors; scenarios: Record<string, unknown> | null } {
  const errors: FormErrors = {};
  const scenarios: Record<string, unknown> = {};
  const { newBranch: nb, supplier: sp, drop } = form;
  if (nb.on) {
    const [setup, rent, other, sales] = [amount(nb.setup), amount(nb.rent), amount(nb.other), amount(nb.sales)];
    if (setup === null) errors.setup = "amount";
    if (rent === null) errors.rent = "amount";
    if (other === null) errors.other = "amount";
    if (sales === null) errors.sales = "amount";
    if (!inPeriod(nb.opening, today, form.horizon)) errors.opening = "date";
    if (setup !== null && rent !== null && other !== null && sales !== null && !errors.opening) {
      scenarios.new_branch = {
        start_in_days: daysFromToday(today, nb.opening),
        expected_monthly_revenue: sales,
        monthly_fixed_costs: round2(rent + other),
        setup_cost: setup,
        ramp_up_days: Number(nb.ramp),
      };
    }
  }
  if (sp.on) {
    const p = pct(sp.pct, SUPPLIER_MAX_PCT);
    if (p === null) errors.supplierPct = "pct";
    if (!sp.category) errors.category = "category";
    if (!inPeriod(sp.starts, today, form.horizon)) errors.supplierStarts = "date";
    if (p !== null && sp.category && !errors.supplierStarts) scenarios.supplier_price_rise = { pct: p, start_in_days: daysFromToday(today, sp.starts) };
  }
  if (drop.on) {
    const p = pct(drop.pct.replace(/^-/, ""), DROP_MAX_PCT);
    if (p === null) errors.dropPct = "pct";
    if (!inPeriod(drop.starts, today, form.horizon)) errors.dropStarts = "date";
    if (p !== null && !errors.dropStarts) scenarios.sales_drop = { pct: p, start_in_days: daysFromToday(today, drop.starts), duration_days: drop.duration === "0" ? null : Number(drop.duration) };
  }
  const anyOn = nb.on || sp.on || drop.on;
  return { errors, scenarios: anyOn && Object.keys(errors).length === 0 ? scenarios : null };
}
