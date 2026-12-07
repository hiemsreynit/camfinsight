import "server-only";

import type { ReceiptExtraction } from "@/lib/types/documents";
import type { ReceiptHistoryEntry, ReceiptStatus } from "@/lib/types/receipts";
import { sampleDocumentUrl } from "../../core/files";
import { type DemoDb, domainState } from "../../core/store";
import { DAY_MS, dateAgo, monthKey, rng, round0, round2, stableId } from "../../core/util";
import { BRANCH, EXCHANGE_RATE, FIN_CATEGORY, USER } from "../../seed/core";
import { ACCOUNT as BANK } from "../banking/state";

/** Bills from suppliers, their payments, and receipts (finance-service's bills and receipts). */

export type Currency = "USD" | "KHR";

export type BillLineRec = { description: string; quantity: number; unit_price: number; amount: number };

export type BillRec = {
  bill_id: string;
  branch_id: string;
  bill_number: string | null;
  supplier_name: string;
  bill_date: string | null;
  due_date: string | null;
  business_category_id: string | null;
  currency: Currency;
  tax_amount: number;
  lines: BillLineRec[];
  confirmed: boolean;
  cancellation_reason: string | null;
  cancelled_by: string | null;
  cancelled_at: string | null;
  attachment: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
};

export type BillPaymentRec = {
  bill_payment_id: string;
  bill_id: string;
  financial_account_id: string;
  transaction_id: string;
  payment_date: string;
  amount: number;
  currency: Currency;
  exchange_rate: number;
  /** finance-service's method: CASH, KHQR, ABA, WING, CARD, OTHER */
  payment_method: string;
  reference_number: string | null;
  status: "ACTIVE" | "REVERSED";
  reversal_reason: string | null;
  reversed_by: string | null;
  reversed_at: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
};

export type BillLogRec = {
  change_log_id: string;
  bill_id: string;
  action: string;
  previous_value: string | null;
  new_value: string | null;
  change_at: string;
  user_id: string | null;
};

export type ReceiptLineRec = { receipt_line_id: string; description: string | null; quantity: number | null; unit_price: number | null; amount: number | null; line_order: number };

export type ReceiptDocumentRec = { document_id: string; file_name: string; content_type: string; size_bytes: number; url: string };

export type ReceiptRec = {
  receipt_id: string;
  receipt_code: string;
  branch_id: string | null;
  receipt_number: string | null;
  vendor_name: string | null;
  receipt_date: string | null;
  business_category_id: string | null;
  financial_account_id: string | null;
  subtotal: number | null;
  tax_rate: number | null;
  tax_amount: number | null;
  original_amount: number | null;
  original_currency: Currency | null;
  exchange_rate: number | null;
  usd_equivalent: number | null;
  status: ReceiptStatus;
  duplicate_of_transaction_id: string | null;
  duplicate_of_receipt_id: string | null;
  /** The branch of the record it may duplicate (decides whether a manager may see the match) */
  duplicate_branch_id: string | null;
  transaction_id: string | null;
  transaction_reference: string | null;
  reconciled: boolean;
  reversal_reason: string | null;
  lines: ReceiptLineRec[];
  document: ReceiptDocumentRec | null;
  extraction: ReceiptExtraction | null;
  /** Newest first */
  history: ReceiptHistoryEntry[];
  created_by_user_id: string;
  created_at: string;
  updated_at: string;
};

export type FinanceState = {
  bills: BillRec[];
  payments: BillPaymentRec[];
  billLog: BillLogRec[];
  receipts: ReceiptRec[];
  /** Attachment key -> file link */
  attachments: Record<string, string>;
  seq: { receipt: number; transaction: number; bill: number };
};

// ---- Accounts that pay (the banking domain's accounts) ----

export const ACCOUNT = {
  bankUsd: BANK.operating,
  bankKhr: BANK.riel,
  wallet: BANK.wallet,
  cashPhnomPenh: BANK.tillPpUsd,
  cashSiemReap: BANK.tillSrUsd,
  cashKampot: BANK.tillKpUsd,
} as const;

export type AccountRef = { id: string; name: string; branch_id: string; currency: Currency; cash: boolean };

export const ACCOUNTS: AccountRef[] = [
  { id: ACCOUNT.bankUsd, name: "Mekong Trade Bank · Operating", branch_id: BRANCH.phnomPenh, currency: "USD", cash: false },
  { id: ACCOUNT.bankKhr, name: "Mekong Trade Bank · Riel", branch_id: BRANCH.phnomPenh, currency: "KHR", cash: false },
  { id: ACCOUNT.wallet, name: "KHQR Wallet · Siem Reap", branch_id: BRANCH.siemReap, currency: "USD", cash: false },
  { id: ACCOUNT.cashPhnomPenh, name: "BKK1 till", branch_id: BRANCH.phnomPenh, currency: "USD", cash: true },
  { id: ACCOUNT.cashSiemReap, name: "Siem Reap till", branch_id: BRANCH.siemReap, currency: "USD", cash: true },
  { id: ACCOUNT.cashKampot, name: "Kampot till", branch_id: BRANCH.kampot, currency: "USD", cash: true },
];

export const accountOf = (id: string | null | undefined) => (id ? (ACCOUNTS.find((a) => a.id === id) ?? null) : null);

const CASH_OF: Record<string, string> = {
  [BRANCH.phnomPenh]: ACCOUNT.cashPhnomPenh,
  [BRANCH.siemReap]: ACCOUNT.cashSiemReap,
  [BRANCH.kampot]: ACCOUNT.cashKampot,
};

// ---- Dates and money ----

export const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
/** ISO timestamp of a `YYYY-MM-DD` day at this Cambodia hour */
export const at = (day: string, hour = 10, minute = 0) => new Date(Date.parse(`${day}T00:00:00+07:00`) + (hour * 60 + minute) * 60_000).toISOString();
export const today = () => dateAgo(0);
export const roundIn = (amount: number, currency: Currency) => (currency === "KHR" ? round0(amount) : round2(amount));
export const toUsdAmount = (amount: number, currency: Currency, rate: number) => (currency === "USD" ? amount : round2(amount / rate));

export const lineOf = (description: string, quantity: number, unit_price: number, currency: Currency): BillLineRec => ({
  description,
  quantity,
  unit_price,
  amount: roundIn(quantity * unit_price, currency),
});

export const subtotalOf = (lines: BillLineRec[], currency: Currency) => roundIn(lines.reduce((sum, l) => sum + l.amount, 0), currency);
export const totalOf = (bill: BillRec) => roundIn(subtotalOf(bill.lines, bill.currency) + bill.tax_amount, bill.currency);

const slug = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const monthName = (month: string) => new Date(`${month}-01T00:00:00Z`).toLocaleString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
const money = (amount: number, currency: Currency) =>
  currency === "KHR" ? `${Math.round(amount).toLocaleString("en-US")} KHR` : `$${amount.toFixed(2)}`;

export function billDocumentLines(bill: Pick<BillRec, "bill_number" | "bill_date" | "due_date" | "lines" | "currency" | "tax_amount">): string[] {
  const subtotal = subtotalOf(bill.lines, bill.currency);
  return [
    `Invoice no: ${bill.bill_number ?? "-"}`,
    `Date: ${bill.bill_date ?? "-"}    Due: ${bill.due_date ?? "-"}`,
    "Bill to: Riverside Mini Mart",
    "",
    ...bill.lines.map((l) => `${l.description}  ${l.quantity} x ${money(l.unit_price, bill.currency)} = ${money(l.amount, bill.currency)}`),
    "",
    `Subtotal: ${money(subtotal, bill.currency)}`,
    `Tax: ${money(bill.tax_amount, bill.currency)}`,
    `TOTAL: ${money(subtotal + bill.tax_amount, bill.currency)}`,
  ];
}

// ---- Bills seed ----

type Fate = "DRAFT" | "OPEN" | "PARTIAL" | "PAID" | "CANCELLED";

type BillSpec = {
  key: string;
  branch: string;
  supplier: string;
  prefix: string;
  category: string | null;
  currency: Currency;
  billDate: string;
  terms: number | null;
  lines: BillLineRec[];
  taxRate: number;
  fate: Fate;
  attach: boolean;
  method: "CASH" | "OTHER" | "WING";
  cancelReason?: string;
  /** Pay in two parts (deposit, then the rest) */
  split?: boolean;
  /** Record a payment that is later reversed, before the real one */
  reversedFirst?: string;
};

const BRANCHES = [BRANCH.phnomPenh, BRANCH.siemReap, BRANCH.kampot] as const;
const CREATOR: Record<string, string> = { [BRANCH.phnomPenh]: USER.owner, [BRANCH.siemReap]: USER.siemReap, [BRANCH.kampot]: USER.kampot };

const RENT: Record<string, [string, string, number]> = {
  [BRANCH.phnomPenh]: ["Sokha Property Rentals", "SPR", 1800],
  [BRANCH.siemReap]: ["Angkor Lane Properties", "ALP", 950],
  [BRANCH.kampot]: ["Old Market Lane Holdings", "OML", 600],
};
const POWER_KWH: Record<string, number> = { [BRANCH.phnomPenh]: 3900, [BRANCH.siemReap]: 2300, [BRANCH.kampot]: 1500 };

function billSpecs(): BillSpec[] {
  const r = rng("finance-bills");
  const now = today();
  const specs: BillSpec[] = [];
  for (let offset = 3; offset >= 0; offset--) {
    const month = monthKey(offset);
    BRANCHES.forEach((branch, bi) => {
      const [supplier, prefix, rent] = RENT[branch];
      const rentFate: Fate = offset > 0 ? (offset === 1 && bi === 2 ? "PARTIAL" : "PAID") : (["PAID", "OPEN", "PARTIAL"] as const)[bi];
      specs.push({
        key: `rent:${month}:${bi}`,
        branch,
        supplier,
        prefix,
        category: FIN_CATEGORY.rent,
        currency: "USD",
        billDate: `${month}-01`,
        terms: 5,
        lines: [lineOf(`Shop rent – ${monthName(month)}`, 1, rent, "USD")],
        taxRate: 0,
        fate: rentFate,
        attach: offset % 2 === 0,
        method: "OTHER",
      });
      const powerDate = `${month}-03`;
      if (powerDate > now) return;
      const kwh = Math.round(POWER_KWH[branch] * r.float(0.88, 1.12));
      const powerFate: Fate = offset > 1 ? "PAID" : offset === 1 ? (bi === 1 ? "PARTIAL" : bi === 2 ? "OPEN" : "PAID") : (["OPEN", "PAID", "OPEN"] as const)[bi];
      specs.push({
        key: `power:${month}:${bi}`,
        branch,
        supplier: "Mekong Power Supply",
        prefix: "MPS",
        category: FIN_CATEGORY.utilities,
        currency: "KHR",
        billDate: powerDate,
        terms: 14,
        lines: [lineOf(`Electricity ${monthName(month)} (kWh)`, kwh, 820, "KHR")],
        taxRate: 0,
        fate: powerFate,
        attach: true,
        method: "OTHER",
      });
    });
  }

  const usd = (d: string, q: number, p: number) => lineOf(d, q, p, "USD");
  const khr = (d: string, q: number, p: number) => lineOf(d, q, p, "KHR");
  const one = (key: string, branch: string, supplier: string, prefix: string, category: string | null, age: number, terms: number | null, lines: BillLineRec[], fate: Fate, extra: Partial<BillSpec> = {}): BillSpec => ({
    key,
    branch,
    supplier,
    prefix,
    category,
    currency: "USD",
    billDate: dateAgo(age),
    terms,
    lines,
    taxRate: 0,
    fate,
    attach: true,
    method: "CASH",
    ...extra,
  });
  specs.push(
    one("bev-1", BRANCH.phnomPenh, "Angkor Beverage Distributors", "ABD", FIN_CATEGORY.inventory, 95, 30, [usd("Drinking water 500ml (24 x 20 cases)", 480, 0.18), usd("Iced coffee can 250ml", 240, 0.45), usd("Energy drink 250ml", 240, 0.38)], "PAID", { taxRate: 10, split: true, method: "OTHER" }),
    one("snack-1", BRANCH.siemReap, "Tonle Snack Wholesale", "TSW", FIN_CATEGORY.inventory, 70, 30, [usd("Potato chips 70g", 120, 0.55), usd("Rice crackers", 96, 0.6)], "PAID"),
    one("rice-1", BRANCH.kampot, "Golden Grain Rice Trading", "GGR", FIN_CATEGORY.inventory, 52, 30, [usd("Jasmine rice 5kg", 40, 5.2)], "OPEN"),
    one("water-1", BRANCH.kampot, "Clearwater Supply", "CWS", FIN_CATEGORY.utilities, 45, 14, [khr("Water usage (m³)", 38, 2400), khr("Meter service fee", 1, 4000)], "PAID", { currency: "KHR", method: "OTHER" }),
    one("trans-1", BRANCH.phnomPenh, "Express Mekong Logistics", "EML", FIN_CATEGORY.transport, 40, 21, [usd("Delivery run Phnom Penh – Siem Reap", 6, 45), usd("Loading and unloading", 6, 8)], "PARTIAL", { method: "OTHER" }),
    one("cool-1", BRANCH.kampot, "CoolTech Refrigeration Services", "CRS", FIN_CATEGORY.maintenance, 33, 7, [usd("Chiller repair and gas refill", 1, 180), usd("Spare fan motor", 1, 65)], "PAID", { reversedFirst: "Entered twice by mistake" }),
    one("pepper-1", BRANCH.kampot, "Kampot Pepper Growers Co-op", "KPG", FIN_CATEGORY.inventory, 28, 21, [usd("Kampot pepper 100g", 60, 2.8)], "OPEN"),
    one("print-1", BRANCH.siemReap, "Lotus Print & Signage", "LPS", FIN_CATEGORY.marketing, 25, 14, [usd("Shop-front banner", 2, 38), usd("Flyers A5 (1,000)", 1, 55)], "CANCELLED", { cancelReason: "Supplier re-issued the invoice with the correct quantity." }),
    one("bev-2", BRANCH.kampot, "Angkor Beverage Distributors", "ABD", FIN_CATEGORY.inventory, 18, 30, [usd("Drinking water 1.5L", 240, 0.32), usd("Green tea 500ml", 144, 0.4), usd("Soy milk 250ml", 96, 0.3)], "PARTIAL", { taxRate: 10 }),
    one("pack-1", BRANCH.phnomPenh, "Neat Pack Supplies", "NPS", FIN_CATEGORY.supplies, 12, 30, [usd("Plastic shopping bags (carton)", 4, 22), usd("Thermal receipt rolls", 50, 0.6)], "OPEN"),
    one("net-1", BRANCH.phnomPenh, "NetLink Broadband", "NLB", FIN_CATEGORY.utilities, 8, 10, [usd("Fibre internet – monthly plan", 1, 45)], "PAID", { taxRate: 10, method: "OTHER" }),
    one("snack-2", BRANCH.phnomPenh, "Tonle Snack Wholesale", "TSW", FIN_CATEGORY.inventory, 6, 30, [usd("Chocolate bar", 200, 0.5), usd("Roasted cashews 200g", 30, 2.4), usd("Dried mango 100g", 40, 1.3)], "OPEN"),
    one("rice-2", BRANCH.siemReap, "Golden Grain Rice Trading", "GGR", null, 3, null, [khr("Jasmine rice 5kg", 30, 21300)], "DRAFT", { currency: "KHR", attach: false }),
    one("trans-2", BRANCH.kampot, "Express Mekong Logistics", "EML", FIN_CATEGORY.transport, 1, null, [usd("Delivery run Phnom Penh – Kampot", 2, 38)], "DRAFT", { attach: false }),
  );
  return specs;
}

function seedBills(state: FinanceState) {
  const r = rng("finance-bill-payments");
  const now = today();
  const counters: Record<string, number> = {};
  for (const spec of billSpecs()) {
    const bill_id = stableId(`bill:${spec.key}`);
    const yymm = spec.billDate.slice(2, 4) + spec.billDate.slice(5, 7);
    counters[spec.prefix] = (counters[spec.prefix] ?? 0) + 1;
    const bill_number = `${spec.prefix}-${yymm}-${String(counters[spec.prefix] + 100).slice(1)}`;
    const subtotal = subtotalOf(spec.lines, spec.currency);
    const tax_amount = roundIn((subtotal * spec.taxRate) / 100, spec.currency);
    const created_by = CREATOR[spec.branch];
    const created_at = at(spec.billDate, 9, 15);
    const due_date = spec.terms === null ? null : addDays(spec.billDate, spec.terms);
    const bill: BillRec = {
      bill_id,
      branch_id: spec.branch,
      bill_number,
      supplier_name: spec.supplier,
      bill_date: spec.billDate,
      due_date,
      business_category_id: spec.category,
      currency: spec.currency,
      tax_amount,
      lines: spec.lines,
      confirmed: spec.fate !== "DRAFT",
      cancellation_reason: null,
      cancelled_by: null,
      cancelled_at: null,
      attachment: null,
      created_by,
      created_at,
      updated_at: created_at,
    };
    if (spec.attach) {
      const key = `bills/${bill_id}/${slug(spec.supplier)}-${bill_number}.pdf`;
      bill.attachment = key;
      state.attachments[key] = sampleDocumentUrl(spec.supplier, billDocumentLines(bill), "pdf");
      log(state, bill_id, "BILL_READ", null, null, created_at, created_by);
    }
    log(state, bill_id, "CREATED", null, spec.fate === "DRAFT" ? "DRAFT" : "OPEN", created_at, created_by);
    const total = totalOf(bill);

    const pay = (amount: number, day: string, extra: Partial<BillPaymentRec> = {}) => {
      const payDay = day > now ? now : day;
      const id = stableId(`bill-payment:${spec.key}:${state.payments.length}`);
      const account = spec.currency === "KHR" ? ACCOUNT.bankKhr : spec.method === "CASH" ? CASH_OF[spec.branch] : spec.branch === BRANCH.siemReap ? ACCOUNT.wallet : ACCOUNT.bankUsd;
      const createdAt = at(payDay, 14, r.int(0, 59));
      const balanceBefore = balanceOf(state, bill_id, total);
      const payment: BillPaymentRec = {
        bill_payment_id: id,
        bill_id,
        financial_account_id: account,
        transaction_id: stableId(`transaction:bill-payment:${id}`),
        payment_date: payDay,
        amount,
        currency: spec.currency,
        exchange_rate: EXCHANGE_RATE,
        payment_method: account === ACCOUNT.wallet ? "WING" : spec.method,
        reference_number: spec.method === "CASH" ? null : `FT${String(r.int(10_000_000, 99_999_999))}`,
        status: "ACTIVE",
        reversal_reason: null,
        reversed_by: null,
        reversed_at: null,
        created_by,
        created_at: createdAt,
        updated_at: createdAt,
        ...extra,
      };
      state.payments.push(payment);
      log(state, bill_id, "PAYMENT_RECORDED", String(balanceBefore), String(roundIn(balanceBefore - amount, spec.currency)), createdAt, created_by);
      return payment;
    };

    const payBy = due_date ? addDays(spec.billDate, Math.max(1, Math.min(spec.terms ?? 1, r.int(1, (spec.terms ?? 1) + 2)))) : spec.billDate;
    if (spec.fate === "PAID") {
      if (spec.reversedFirst) {
        const wrong = pay(total, addDays(spec.billDate, 1));
        const reversedAt = at(addDays(spec.billDate, 2), 11);
        wrong.status = "REVERSED";
        wrong.reversal_reason = spec.reversedFirst;
        wrong.reversed_by = created_by;
        wrong.reversed_at = reversedAt;
        wrong.updated_at = reversedAt;
        log(state, bill_id, "PAYMENT_REVERSED", "0", String(total), reversedAt, created_by);
        pay(total, addDays(spec.billDate, 3));
      } else if (spec.split) {
        const deposit = roundIn(total * 0.4, spec.currency);
        pay(deposit, addDays(spec.billDate, 2));
        pay(roundIn(total - deposit, spec.currency), payBy);
      } else {
        pay(total, payBy);
      }
    } else if (spec.fate === "PARTIAL") {
      const part = spec.currency === "KHR" ? Math.round((total * 0.5) / 100) * 100 : round2(Math.round(total * 0.5));
      pay(part, addDays(spec.billDate, Math.min(3, Math.max(0, Math.floor((Date.parse(now) - Date.parse(spec.billDate)) / DAY_MS)))));
    } else if (spec.fate === "CANCELLED") {
      const cancelledAt = at(addDays(spec.billDate, 4), 16);
      bill.cancellation_reason = spec.cancelReason ?? "Cancelled";
      bill.cancelled_by = created_by;
      bill.cancelled_at = cancelledAt;
      bill.updated_at = cancelledAt;
      log(state, bill_id, "CANCELLED", "OPEN", bill.cancellation_reason, cancelledAt, created_by);
    }
    state.bills.push(bill);
  }
}

export function log(state: FinanceState, bill_id: string, action: string, previous_value: string | null, new_value: string | null, change_at: string, user_id: string | null) {
  state.billLog.push({ change_log_id: stableId(`bill-log:${bill_id}:${state.billLog.length}:${action}`), bill_id, action, previous_value, new_value, change_at, user_id });
}

export const paidOn = (state: FinanceState, bill_id: string) =>
  state.payments.filter((p) => p.bill_id === bill_id && p.status === "ACTIVE").reduce((sum, p) => sum + p.amount, 0);

export const balanceOf = (state: FinanceState, bill_id: string, total: number) => {
  const bill = state.bills.find((b) => b.bill_id === bill_id);
  return roundIn(Math.max(0, total - paidOn(state, bill_id)), bill?.currency ?? "USD");
};

// ---- Receipts seed ----

type VendorSpec = { name: string; category: string; currency: Currency; lines: [string, number, number][]; tax?: number };

const VENDORS: VendorSpec[] = [
  { name: "Kim Hong Hardware", category: FIN_CATEGORY.maintenance, currency: "USD", lines: [["Padlock", 1, 6.5], ["Extension cord 5m", 2, 4.75], ["LED bulb 12W", 6, 1.8]] },
  { name: "Bright Star Fuel", category: FIN_CATEGORY.transport, currency: "KHR", lines: [["Gasoline (litre)", 25, 4300]] },
  { name: "Mekong Stationery", category: FIN_CATEGORY.supplies, currency: "USD", lines: [["Receipt book", 5, 1.2], ["Marker pens (box)", 1, 3.5], ["Packing tape", 6, 0.9]], tax: 10 },
  { name: "Riverside Ice Factory", category: FIN_CATEGORY.inventory, currency: "KHR", lines: [["Ice block", 10, 4000]] },
  { name: "Green Leaf Cleaning Supplies", category: FIN_CATEGORY.supplies, currency: "USD", lines: [["Floor cleaner 5L", 2, 6.2], ["Mop head", 3, 2.5]] },
  { name: "Sophal Tuk-tuk Delivery", category: FIN_CATEGORY.transport, currency: "KHR", lines: [["Delivery trip", 4, 10000]] },
  { name: "Sunny Print Shop", category: FIN_CATEGORY.marketing, currency: "USD", lines: [["Price tags (pack)", 4, 2.25], ["A3 promo poster", 10, 1.5]], tax: 10 },
  { name: "Family Repair Shop", category: FIN_CATEGORY.maintenance, currency: "USD", lines: [["Freezer door seal", 1, 28], ["Labour", 1, 15]] },
  { name: "City Water Refill", category: FIN_CATEGORY.supplies, currency: "KHR", lines: [["Water jug 20L refill", 12, 2500]] },
  { name: "Lucky Mobile Top-up", category: FIN_CATEGORY.utilities, currency: "USD", lines: [["Mobile data top-up", 2, 5]] },
];

export function receiptDocumentLines(r: Pick<ReceiptRec, "receipt_number" | "receipt_date" | "lines" | "original_amount" | "original_currency" | "tax_amount">): string[] {
  const currency = r.original_currency ?? "USD";
  return [
    `No: ${r.receipt_number ?? "-"}    Date: ${r.receipt_date ?? "-"}`,
    "",
    ...r.lines.map((l) => `${l.description ?? ""}  ${l.quantity ?? ""} x ${money(l.unit_price ?? 0, currency)}  ${money(l.amount ?? 0, currency)}`),
    "",
    ...(r.tax_amount ? [`VAT: ${money(r.tax_amount, currency)}`] : []),
    `TOTAL: ${money(r.original_amount ?? 0, currency)}`,
    "Thank you!",
  ];
}

export function extractionOf(r: Pick<ReceiptRec, "vendor_name" | "receipt_number" | "receipt_date" | "lines" | "original_amount" | "original_currency" | "subtotal" | "tax_amount">, confidence = 0.92): ReceiptExtraction {
  const f = <T>(value: T | null, c = confidence) => ({ value, confidence: c, source_text: value === null ? null : String(value) });
  return {
    review_status: "NEEDS_REVIEW",
    engine: "camfinsight-demo-ocr",
    overall_confidence: confidence,
    vendor_name: f(r.vendor_name, 0.97),
    receipt_number: f(r.receipt_number, 0.9),
    receipt_date: f(r.receipt_date, 0.88),
    currency: f(r.original_currency, 0.95),
    subtotal: f(r.subtotal),
    tax_amount: f(r.tax_amount),
    total_amount: f(r.original_amount, 0.96),
    payment_method: f("CASH", 0.6),
    line_items: r.lines.map((l) => ({
      description: f(l.description),
      quantity: f(l.quantity),
      unit_price: f(l.unit_price),
      line_total: f(l.amount),
      source_text: l.description,
    })),
    issues: [],
    raw_lines: [],
  };
}

const historyEntry = (receipt_id: string, n: number, action: string, change_at: string, user_id: string, new_value: string | null = null, previous_value: string | null = null): ReceiptHistoryEntry => ({
  change_log_id: stableId(`receipt-log:${receipt_id}:${n}`),
  action,
  previous_value,
  new_value,
  change_at,
  user_id,
});

function seedReceipts(state: FinanceState) {
  const r = rng("finance-receipts");
  // The newest few are this week, so this month's cards have something to count
  const ages = [...Array.from({ length: 32 }, () => r.int(10, 118)), 9, 7, 5, 4, 3, 2, 1, 1].sort((a, b) => b - a);
  const reversedAt = new Set([7, 18, 26]);
  // The newest ten: some still to review, a few possible duplicates, two already posted
  const newest: (ReceiptStatus | "DUP")[] = ["POSTED", "NEEDS_REVIEW", "DUP", "POSTED", "POSTED", "DUP", "NEEDS_REVIEW", "NEEDS_REVIEW", "DUP", "NEEDS_REVIEW"];
  const branchCycle = [BRANCH.phnomPenh, BRANCH.kampot, BRANCH.siemReap, BRANCH.phnomPenh, BRANCH.kampot];
  const year = new Date().getUTCFullYear();

  ages.forEach((age, i) => {
    const receipt_id = stableId(`receipt:${i}`);
    const plan = i >= 30 ? newest[i - 30] : reversedAt.has(i) ? "REVERSED" : "POSTED";
    const branch = branchCycle[i % branchCycle.length];
    const creator = CREATOR[branch];
    let vendor = VENDORS[r.int(0, VENDORS.length - 1)];
    const date = dateAgo(age);
    const created_at = at(date, 17, r.int(0, 59));

    let target: ReceiptRec | undefined;
    if (plan === "DUP") {
      target = [...state.receipts].reverse().find((x) => x.status === "POSTED" && x.branch_id === branch && x.transaction_id);
    }
    let lines: ReceiptLineRec[];
    let subtotal: number;
    let tax_rate: number | null;
    let tax_amount: number | null;
    let total: number;
    let currency: Currency;
    if (target) {
      vendor = VENDORS.find((v) => v.name === target!.vendor_name) ?? vendor;
      lines = target.lines.map((l, n) => ({ ...l, receipt_line_id: stableId(`receipt-line:${receipt_id}:${n}`) }));
      subtotal = target.subtotal ?? 0;
      tax_rate = target.tax_rate;
      tax_amount = target.tax_amount;
      total = target.original_amount ?? 0;
      currency = target.original_currency ?? "USD";
    } else {
      currency = vendor.currency;
      lines = vendor.lines.map(([description, qty, price], n) => {
        const quantity = Math.max(1, Math.round(qty * r.float(0.6, 1.5)));
        return { receipt_line_id: stableId(`receipt-line:${receipt_id}:${n}`), description, quantity, unit_price: price, amount: roundIn(quantity * price, currency), line_order: n + 1 };
      });
      subtotal = roundIn(lines.reduce((s, l) => s + (l.amount ?? 0), 0), currency);
      tax_rate = vendor.tax ?? null;
      tax_amount = vendor.tax ? roundIn((subtotal * vendor.tax) / 100, currency) : null;
      total = roundIn(subtotal + (tax_amount ?? 0), currency);
    }

    const useCash = branch === BRANCH.kampot || i % 2 === 0;
    const account = currency === "KHR" && branch === BRANCH.phnomPenh && !useCash ? ACCOUNT.bankKhr : useCash ? CASH_OF[branch] : branch === BRANCH.siemReap ? ACCOUNT.wallet : ACCOUNT.bankUsd;
    const status: ReceiptStatus = plan === "DUP" ? (target ? "POSSIBLE_DUPLICATE" : "NEEDS_REVIEW") : plan;
    const unposted = status === "NEEDS_REVIEW" || status === "POSSIBLE_DUPLICATE";
    const hasDoc = i % 5 !== 3;
    const receipt_number = `${String(r.int(1000, 99999))}`;
    const rec: ReceiptRec = {
      receipt_id,
      receipt_code: `RCP-${year}-${String(i + 1).padStart(4, "0")}`,
      branch_id: branch,
      receipt_number: hasDoc || i % 2 === 0 ? receipt_number : null,
      vendor_name: vendor.name,
      receipt_date: date,
      // A few unposted ones still miss what AI couldn't tell
      business_category_id: unposted && i % 2 === 1 ? null : vendor.category,
      financial_account_id: unposted && i % 3 === 0 ? null : account,
      subtotal,
      tax_rate,
      tax_amount,
      original_amount: total,
      original_currency: currency,
      exchange_rate: unposted ? null : EXCHANGE_RATE,
      usd_equivalent: unposted ? null : toUsdAmount(total, currency, EXCHANGE_RATE),
      status,
      duplicate_of_transaction_id: target?.transaction_id ?? null,
      duplicate_of_receipt_id: null,
      duplicate_branch_id: target?.branch_id ?? null,
      transaction_id: unposted ? null : stableId(`transaction:receipt:${receipt_id}`),
      transaction_reference: unposted ? null : `TXN-${year}-${String(5000 + i)}`,
      reconciled: !unposted && !accountOf(account)?.cash && age > 30,
      reversal_reason: status === "REVERSED" ? (["Wrong branch – re-entered under Siem Reap.", "Vendor refunded the full amount.", "Personal purchase, not a business expense."] as const)[[7, 18, 26].indexOf(i)] : null,
      lines,
      document: null,
      extraction: null,
      history: [],
      created_by_user_id: creator,
      created_at,
      updated_at: created_at,
    };
    if (status === "REVERSED") rec.reconciled = false;
    if (hasDoc) {
      rec.document = {
        document_id: stableId(`receipt-document:${receipt_id}`),
        file_name: `${slug(vendor.name)}-${date}.jpg`,
        content_type: "image/jpeg",
        size_bytes: r.int(180_000, 950_000),
        url: sampleDocumentUrl(vendor.name, receiptDocumentLines(rec), "image"),
      };
      rec.extraction = extractionOf(rec, round2(r.float(0.82, 0.97)));
    }
    const history = [historyEntry(receipt_id, 0, "CREATED", created_at, creator)];
    if (!unposted) {
      const postedAt = at(date, 18, r.int(0, 59));
      history.push(historyEntry(receipt_id, 1, "POSTED", postedAt, creator, "POSTED", "NEEDS_REVIEW"));
      rec.updated_at = postedAt;
    }
    if (status === "REVERSED") {
      const revAt = at(addDays(date, 2), 10);
      history.push(historyEntry(receipt_id, 2, "REVERSED", revAt, USER.owner, rec.reversal_reason, "POSTED"));
      rec.updated_at = revAt;
    }
    rec.history = history.reverse();
    state.receipts.push(rec);
  });
  state.seq.receipt = ages.length;
}

function seed(): FinanceState {
  const state: FinanceState = { bills: [], payments: [], billLog: [], receipts: [], attachments: {}, seq: { receipt: 0, transaction: 6000, bill: 0 } };
  seedBills(state);
  seedReceipts(state);
  return state;
}

/** This sandbox's bills, bill payments and receipts. */
export const financeState = (db: DemoDb) => domainState<FinanceState>(db, "finance", seed);
