import "server-only";

import { DEMO_ACCOUNTS, DEMO_PASSWORD } from "@/lib/demo-mode";
import type { RoleName } from "@/lib/types/authentication";
import { daysAgo, monthKey, rng, round2, stableId } from "../core/util";

/**
 * The shared sample data every demo domain builds on: one fictional mini-mart chain in Cambodia with four branches.
 * Ids are stable (derived from labels), so links and bookmarks keep working after a restart.
 * Domain modules keep their own records (sales, bills, transactions...) and reference these ids.
 */

export { DEMO_PASSWORD };
export const OWNER_EMAIL = DEMO_ACCOUNTS.owner.email;
export const MANAGER_EMAIL = DEMO_ACCOUNTS.manager.email;

export const BUSINESS_ID = stableId("business:riverside");
export const EXCHANGE_RATE = 4100;

export type DemoBusiness = {
  business_id: string;
  business_name: string;
  email: string;
  phone_number: string | null;
  address: string | null;
  country: string | null;
  exchange_rate: number;
  logo: string | null;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
};

export type DemoBranch = {
  branch_id: string;
  branch_name: string;
  address: string | null;
  contact_information: string | null;
  is_active: boolean;
  is_main_branch: boolean;
  created_at: string;
};

export type ManagerStatus = "PENDING_ACTIVATION" | "INVITATION_EXPIRED" | "AWAITING_PASSWORD_CHANGE" | "ACTIVE" | "DEACTIVATED";

export type DemoUser = {
  user_id: string;
  user_name: string;
  email: string;
  password: string;
  role_name: RoleName;
  branch_id: string | null;
  business_id: string;
  profile_picture: string | null;
  language: "English" | "Khmer";
  is_active: boolean;
  manager_status: ManagerStatus | null;
  invited_at: string | null;
  activated_at: string | null;
  google_linked: boolean;
  telegram_linked: boolean;
  deleted_at: string | null;
};

export type DemoFinancialCategory = {
  category_id: string;
  business_id: string | null;
  category_name: string;
  category_type: "INCOME" | "EXPENSE" | "SYSTEM";
  color: string;
  is_active: boolean;
  is_system: boolean;
  created_at: string;
};

export type DemoItemCategory = { item_category_id: string; item_category_name: string; is_active: boolean; created_at: string; updated_at: string };
export type DemoUnit = { unit_id: string; unit_name: string; is_active: boolean; created_at: string; updated_at: string };

export type DemoItem = {
  item_id: string;
  item_name: string;
  sku: string | null;
  item_category_id: string;
  unit_id: string;
  cost_price: number;
  selling_price: number;
  minimum_stock: number | null;
  allows_decimals: boolean;
  is_active: boolean;
  source: "SHOPIFY" | "MANUAL";
  /** branch_id -> quantity on hand */
  stock: Record<string, number>;
  created_at: string;
  updated_at: string;
};

export type DemoCustomer = {
  customer_id: string;
  customer_name: string;
  phone_number: string | null;
  email: string | null;
  address: string | null;
  is_active: boolean;
  webill_account_no: string | null;
  business_id: string;
  anonymized_at: string | null;
  created_at: string;
  updated_at: string;
};

/** Income and spending (USD) of one branch in one month: the figures the dashboard, forecasts and reports agree on. */
export type MonthlyFigure = { month: string; branch_id: string; income: number; expense: number };

export type CoreData = {
  business: DemoBusiness;
  branches: DemoBranch[];
  users: DemoUser[];
  financialCategories: DemoFinancialCategory[];
  itemCategories: DemoItemCategory[];
  units: DemoUnit[];
  items: DemoItem[];
  customers: DemoCustomer[];
  /** The last 13 months, oldest first, every active branch */
  monthly: MonthlyFigure[];
};

export const BRANCH = {
  phnomPenh: stableId("branch:phnom-penh"),
  siemReap: stableId("branch:siem-reap"),
  kampot: stableId("branch:kampot"),
  takeo: stableId("branch:takeo"),
} as const;

export const USER = {
  owner: stableId("user:owner"),
  kampot: stableId("user:manager-kampot"),
  siemReap: stableId("user:manager-siem-reap"),
  takeo: stableId("user:manager-takeo"),
} as const;

const cat = (name: string, type: DemoFinancialCategory["category_type"], color: string, system = false): DemoFinancialCategory => ({
  category_id: stableId(`fin-category:${name}`),
  business_id: system ? null : BUSINESS_ID,
  category_name: name,
  category_type: type,
  color,
  is_active: true,
  is_system: system,
  created_at: daysAgo(400),
});

export const FIN_CATEGORY = {
  sales: stableId("fin-category:Sales"),
  otherIncome: stableId("fin-category:Other income"),
  delivery: stableId("fin-category:Delivery fees"),
  rent: stableId("fin-category:Rent"),
  utilities: stableId("fin-category:Utilities"),
  salaries: stableId("fin-category:Salaries"),
  inventory: stableId("fin-category:Inventory purchases"),
  transport: stableId("fin-category:Transport"),
  marketing: stableId("fin-category:Marketing"),
  bankFees: stableId("fin-category:Bank fees"),
  maintenance: stableId("fin-category:Maintenance"),
  supplies: stableId("fin-category:Store supplies"),
  transfer: stableId("fin-category:Transfer"),
  uncategorised: stableId("fin-category:Uncategorised"),
} as const;

function financialCategories(): DemoFinancialCategory[] {
  return [
    cat("Sales", "INCOME", "#16a34a"),
    cat("Other income", "INCOME", "#0d9488"),
    cat("Delivery fees", "INCOME", "#0891b2"),
    cat("Rent", "EXPENSE", "#dc2626"),
    cat("Utilities", "EXPENSE", "#ea580c"),
    cat("Salaries", "EXPENSE", "#9333ea"),
    cat("Inventory purchases", "EXPENSE", "#2563eb"),
    cat("Transport", "EXPENSE", "#ca8a04"),
    cat("Marketing", "EXPENSE", "#db2777"),
    cat("Bank fees", "EXPENSE", "#64748b"),
    cat("Maintenance", "EXPENSE", "#78716c"),
    cat("Store supplies", "EXPENSE", "#4f46e5"),
    cat("Transfer", "SYSTEM", "#94a3b8", true),
    cat("Uncategorised", "SYSTEM", "#a1a1aa", true),
  ];
}

const ITEM_CATEGORIES = ["Beverages", "Snacks", "Rice & dry goods", "Household", "Personal care"] as const;
const UNITS = ["Piece", "Bottle", "Can", "Pack", "Bag", "Box"] as const;

export const itemCategoryId = (name: (typeof ITEM_CATEGORIES)[number]) => stableId(`item-category:${name}`);
export const unitId = (name: (typeof UNITS)[number]) => stableId(`unit:${name}`);

type ItemSeed = [name: string, sku: string, category: (typeof ITEM_CATEGORIES)[number], unit: (typeof UNITS)[number], cost: number, price: number, min: number];

const ITEMS: ItemSeed[] = [
  ["Drinking water 500ml", "BEV-001", "Beverages", "Bottle", 0.18, 0.35, 48],
  ["Drinking water 1.5L", "BEV-002", "Beverages", "Bottle", 0.32, 0.6, 24],
  ["Iced coffee can 250ml", "BEV-003", "Beverages", "Can", 0.45, 0.85, 24],
  ["Orange juice 1L", "BEV-004", "Beverages", "Bottle", 1.1, 1.9, 12],
  ["Green tea 500ml", "BEV-005", "Beverages", "Bottle", 0.4, 0.75, 24],
  ["Energy drink 250ml", "BEV-006", "Beverages", "Can", 0.38, 0.7, 24],
  ["Soy milk 250ml", "BEV-007", "Beverages", "Pack", 0.3, 0.55, 24],
  ["Potato chips 70g", "SNK-001", "Snacks", "Bag", 0.55, 1.0, 20],
  ["Rice crackers", "SNK-002", "Snacks", "Pack", 0.6, 1.1, 15],
  ["Chocolate bar", "SNK-003", "Snacks", "Piece", 0.5, 0.95, 20],
  ["Roasted cashews 200g", "SNK-004", "Snacks", "Bag", 2.4, 3.9, 10],
  ["Dried mango 100g", "SNK-005", "Snacks", "Pack", 1.3, 2.2, 10],
  ["Jasmine rice 5kg", "DRY-001", "Rice & dry goods", "Bag", 5.2, 7.5, 8],
  ["Instant noodles (5 pack)", "DRY-002", "Rice & dry goods", "Pack", 1.0, 1.6, 20],
  ["Fish sauce 700ml", "DRY-003", "Rice & dry goods", "Bottle", 0.9, 1.5, 12],
  ["Palm sugar 500g", "DRY-004", "Rice & dry goods", "Pack", 0.8, 1.35, 10],
  ["Cooking oil 1L", "DRY-005", "Rice & dry goods", "Bottle", 1.6, 2.4, 12],
  ["Kampot pepper 100g", "DRY-006", "Rice & dry goods", "Pack", 2.8, 4.5, 6],
  ["Dish soap 750ml", "HSE-001", "Household", "Bottle", 0.95, 1.6, 10],
  ["Laundry powder 1kg", "HSE-002", "Household", "Bag", 1.8, 2.9, 8],
  ["Tissue box", "HSE-003", "Household", "Box", 0.7, 1.2, 12],
  ["Mosquito coils", "HSE-004", "Household", "Box", 0.6, 1.1, 10],
  ["Shampoo 400ml", "PRC-001", "Personal care", "Bottle", 2.1, 3.4, 8],
  ["Toothpaste 150g", "PRC-002", "Personal care", "Piece", 0.9, 1.5, 12],
  ["Sunscreen SPF50", "PRC-003", "Personal care", "Bottle", 4.5, 7.2, 5],
  ["Bath soap", "PRC-004", "Personal care", "Piece", 0.35, 0.65, 20],
];

export const itemIdBySku = (sku: string) => stableId(`item:${sku}`);

function items(branches: DemoBranch[]): DemoItem[] {
  const r = rng("items");
  return ITEMS.map(([name, sku, category, unit, cost, price, min], index) => {
    const stock: Record<string, number> = {};
    for (const branch of branches) {
      if (!branch.is_active) continue;
      // A few items are low or out somewhere, so the stock screens have something to flag
      const roll = r.next();
      stock[branch.branch_id] = roll < 0.07 ? 0 : roll < 0.18 ? r.int(1, Math.max(1, min - 1)) : r.int(min, min * 4);
    }
    return {
      item_id: itemIdBySku(sku),
      item_name: name,
      sku,
      item_category_id: itemCategoryId(category),
      unit_id: unitId(unit),
      cost_price: cost,
      selling_price: price,
      minimum_stock: min,
      allows_decimals: false,
      is_active: index !== ITEMS.length - 3, // one inactive item
      source: index % 9 === 4 ? "SHOPIFY" : "MANUAL",
      stock,
      created_at: daysAgo(380 - index * 3),
      updated_at: daysAgo(20 + (index % 15)),
    };
  });
}

const CUSTOMERS: [name: string, phone: string | null, email: string | null, address: string | null][] = [
  ["Golden Lotus Café", "+855 12 345 678", "orders@goldenlotus.example", "St. 240, Daun Penh, Phnom Penh"],
  ["Angkor Guesthouse", "+855 17 222 410", "frontdesk@angkorgh.example", "Wat Bo Rd, Siem Reap"],
  ["Mekong Office Supplies", "+855 23 998 120", "accounts@mekongoffice.example", "Norodom Blvd, Phnom Penh"],
  ["Kampot River Lodge", "+855 92 410 551", "stay@kampotriver.example", "Riverside Rd, Kampot"],
  ["Sokha Catering", "+855 77 600 300", "sokha.catering@example.com", "Toul Kork, Phnom Penh"],
  ["Bayon Tour Co.", "+855 63 963 112", "ops@bayontour.example", "Sivatha Blvd, Siem Reap"],
  ["Chan Dara", "+855 10 555 019", null, "Kampot town"],
  ["Lina Kim", "+855 11 778 220", "lina.kim@example.com", null],
  ["Pepper Farm Shop", "+855 88 431 007", "hello@pepperfarm.example", "Kep Rd, Kampot"],
  ["Sunrise Fitness", "+855 16 330 909", "admin@sunrisefit.example", "BKK1, Phnom Penh"],
  ["Rithy Sambath", "+855 96 222 314", null, null],
  ["Blue Pumpkin Bakery", "+855 12 909 660", "orders@bluepumpkin.example", "Pub St, Siem Reap"],
];

function customers(): DemoCustomer[] {
  return CUSTOMERS.map(([name, phone, email, address], index) => ({
    customer_id: stableId(`customer:${name}`),
    customer_name: name,
    phone_number: phone,
    email,
    address,
    is_active: index !== 10,
    webill_account_no: index % 4 === 0 ? `WB${String(100200 + index * 37)}` : null,
    business_id: BUSINESS_ID,
    anonymized_at: null,
    created_at: daysAgo(360 - index * 20),
    updated_at: daysAgo(30 + index),
  }));
}

/** Income grows a little each month with a seasonal bump; spending tracks it at 70-85%. */
function monthly(branches: DemoBranch[]): MonthlyFigure[] {
  const r = rng("monthly");
  const scale: Record<string, number> = { [BRANCH.phnomPenh]: 1, [BRANCH.siemReap]: 0.62, [BRANCH.kampot]: 0.41 };
  const out: MonthlyFigure[] = [];
  for (let offset = 12; offset >= 0; offset--) {
    const month = monthKey(offset);
    const monthIndex = Number(month.slice(5, 7));
    const season = [12, 1, 2, 4].includes(monthIndex) ? 1.14 : [6, 7, 8, 9].includes(monthIndex) ? 0.9 : 1;
    const growth = 1 + (12 - offset) * 0.012;
    for (const branch of branches) {
      if (!branch.is_active) continue;
      const base = 21_500 * (scale[branch.branch_id] ?? 0.3) * season * growth * r.float(0.94, 1.06);
      // The current month is only part-way through
      const partial = offset === 0 ? Math.min(1, new Date().getUTCDate() / 30) : 1;
      const income = round2(base * partial);
      out.push({ month, branch_id: branch.branch_id, income, expense: round2(income * r.float(0.7, 0.85)) });
    }
  }
  return out;
}

export function seedCore(): CoreData {
  const branches: DemoBranch[] = [
    { branch_id: BRANCH.phnomPenh, branch_name: "Phnom Penh – BKK1", address: "St. 278, Boeng Keng Kang 1, Phnom Penh", contact_information: "+855 23 900 100", is_active: true, is_main_branch: true, created_at: daysAgo(420) },
    { branch_id: BRANCH.siemReap, branch_name: "Siem Reap", address: "Sivatha Blvd, Siem Reap", contact_information: "+855 63 900 200", is_active: true, is_main_branch: false, created_at: daysAgo(300) },
    { branch_id: BRANCH.kampot, branch_name: "Kampot", address: "Old Market Rd, Kampot", contact_information: "+855 33 900 300", is_active: true, is_main_branch: false, created_at: daysAgo(210) },
    { branch_id: BRANCH.takeo, branch_name: "Takeo", address: "National Rd 2, Takeo", contact_information: null, is_active: false, is_main_branch: false, created_at: daysAgo(90) },
  ];
  const user = (u: Partial<DemoUser> & Pick<DemoUser, "user_id" | "user_name" | "email" | "role_name">): DemoUser => ({
    password: DEMO_PASSWORD,
    branch_id: null,
    business_id: BUSINESS_ID,
    profile_picture: null,
    language: "English",
    is_active: true,
    manager_status: null,
    invited_at: null,
    activated_at: null,
    google_linked: false,
    telegram_linked: false,
    deleted_at: null,
    ...u,
  });
  return {
    business: {
      business_id: BUSINESS_ID,
      business_name: "Riverside Mini Mart",
      email: "hello@riverside-mart.example",
      phone_number: "+855 23 900 100",
      address: "St. 278, Boeng Keng Kang 1, Phnom Penh",
      country: "Cambodia",
      exchange_rate: EXCHANGE_RATE,
      logo: null,
      deleted_at: null,
      created_at: daysAgo(420),
      updated_at: daysAgo(12),
    },
    branches,
    users: [
      user({ user_id: USER.owner, user_name: DEMO_ACCOUNTS.owner.name, email: OWNER_EMAIL, role_name: "BUSINESS_OWNER", telegram_linked: true }),
      user({ user_id: USER.kampot, user_name: DEMO_ACCOUNTS.manager.name, email: MANAGER_EMAIL, role_name: "BRANCH_MANAGER", branch_id: BRANCH.kampot, manager_status: "ACTIVE", invited_at: daysAgo(205), activated_at: daysAgo(204) }),
      user({ user_id: USER.siemReap, user_name: "Srey Pich Long", email: "sreypich@demo.camfinsight.app", role_name: "BRANCH_MANAGER", branch_id: BRANCH.siemReap, manager_status: "ACTIVE", invited_at: daysAgo(295), activated_at: daysAgo(294) }),
      user({ user_id: USER.takeo, user_name: "Bora Meas", email: "bora@demo.camfinsight.app", role_name: "BRANCH_MANAGER", branch_id: BRANCH.takeo, manager_status: "PENDING_ACTIVATION", invited_at: daysAgo(2), is_active: false }),
    ],
    financialCategories: financialCategories(),
    itemCategories: ITEM_CATEGORIES.map((name) => ({ item_category_id: itemCategoryId(name), item_category_name: name, is_active: true, created_at: daysAgo(400), updated_at: daysAgo(400) })),
    units: UNITS.map((name) => ({ unit_id: unitId(name), unit_name: name, is_active: true, created_at: daysAgo(400), updated_at: daysAgo(400) })),
    items: items(branches),
    customers: customers(),
    monthly: monthly(branches),
  };
}
