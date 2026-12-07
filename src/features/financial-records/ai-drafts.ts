import type { BillDraftResponse, PaymentSlipData } from "@/lib/api/financial-records";
import type { ExtractedField, Extraction } from "@/lib/types/documents";

/** A decimal string from the AI service ("1,250.00") as a number; null when absent or not a number */
export function decimal(value: string | null | undefined): number | null {
  if (value === null || value === undefined) return null;
  const n = Number(String(value).replace(/[,\s]/g, ""));
  return Number.isFinite(n) ? n : null;
}

type DraftLine = { description: string; quantity: number; unit_price: number; amount: number };

const cents = (n: number) => Math.round(n * 100);
const MAX_FIXED_LINES = 6; // 4^6 combinations at most

/**
 * The AI sometimes drops a decimal point ("292.50" read as "29250", "27.00" as "2700"). A line whose
 * quantity × unit price is not its amount gets the readings that agree with themselves (amount from the price,
 * price from the amount, each with the point put back), and the combination is kept whose lines add up to the
 * bill's subtotal (total − tax). Without a total to check against, or when nothing adds up, the lines stay as read.
 */
export function checkLines(lines: DraftLine[], subtotal: number | null): DraftLine[] {
  const wrong = lines.map((line, index) => (cents(line.quantity * line.unit_price) !== cents(line.amount) ? index : -1)).filter((index) => index >= 0);
  if (wrong.length === 0 || subtotal === null || wrong.length > MAX_FIXED_LINES) return lines;
  const options = (line: DraftLine): DraftLine[] => {
    const q = line.quantity || 1;
    return [
      { ...line, amount: line.quantity * line.unit_price },
      { ...line, unit_price: line.amount / q },
      { ...line, unit_price: line.unit_price / 100, amount: (line.quantity * line.unit_price) / 100 },
      { ...line, unit_price: line.amount / 100 / q, amount: line.amount / 100 },
    ].map((option) => ({ ...option, unit_price: Math.round(option.unit_price * 10000) / 10000, amount: Math.round(option.amount * 100) / 100 }));
  };
  const fixedSum = lines.reduce((sum, line, index) => (wrong.includes(index) ? sum : sum + cents(line.amount)), 0);
  const target = cents(subtotal);
  const search = (at: number, sum: number, picked: DraftLine[]): DraftLine[] | null => {
    if (at === wrong.length) return sum === target ? picked : null;
    for (const option of options(lines[wrong[at]])) {
      const found = search(at + 1, sum + cents(option.amount), [...picked, option]);
      if (found) return found;
    }
    return null;
  };
  const picked = search(0, fixedSum, []);
  if (!picked) return lines;
  return lines.map((line, index) => (wrong.includes(index) ? picked[wrong.indexOf(index)] : line));
}

/** The AI's 0–1 confidence on the form's 0–100 scale */
const percent = (value: number | null | undefined): number => (typeof value === "number" && Number.isFinite(value) ? Math.round((value <= 1 ? value * 100 : value) * 10) / 10 : 0);

/**
 * POST /ai/bills/draft → the bill form's extraction. The service returns the `bills` columns under
 * `extracted_data` (amounts as strings, `tax` as an amount) and confidence under `ai_suggestions`; the form
 * wants one field per column, number lines and a tax percent.
 */
export function billExtraction(draft: BillDraftResponse | null | undefined, ownBranchId: string): Extraction {
  const data = draft?.extracted_data ?? {};
  const overall = draft?.ai_suggestions?.confidence_score;
  const field = (name: string, value: string | number | null | undefined): ExtractedField => {
    const confidence = percent(draft?.ai_suggestions?.fields?.[name]?.confidence ?? overall);
    const present = value !== null && value !== undefined && value !== "";
    return { value: present ? value : null, confidence: present ? confidence : 0, flag: present ? null : "NOT_FOUND" };
  };

  const tax = decimal(data.tax) ?? 0;
  const total = decimal(data.total_amount);
  const read = (data.line_items ?? [])
    .map((line) => {
      const quantity = decimal(line.quantity) ?? 1;
      const lineTotal = decimal(line.line_total);
      const unit_price = decimal(line.unit_price) ?? (lineTotal !== null && quantity ? lineTotal / quantity : 0);
      return { description: (line.description ?? "").trim(), quantity, unit_price, amount: lineTotal ?? quantity * unit_price };
    })
    .filter((line) => line.description !== "" || line.amount !== 0);
  const lines = checkLines(read, total !== null ? total - tax : null);
  const linesSum = lines.reduce((sum, line) => sum + line.amount, 0);
  const subtotal = linesSum > 0 ? linesSum : total !== null ? total - tax : 0;
  const tax_rate = tax > 0 && subtotal > 0 ? Math.round((tax / subtotal) * 10000) / 100 : 0;

  return {
    read_status: "READ",
    lines,
    tax_rate,
    fields: {
      supplier_name: field("supplier_name", data.supplier_name),
      bill_number: field("bill_number", data.bill_number),
      bill_date: field("bill_date", data.bill_date),
      due_date: field("due_date", data.due_date),
      currency: field("currency", data.currency),
      total_amount: field("total_amount", total),
      tax_rate: field("tax", tax_rate || null),
      branch_id: { value: ownBranchId || null, confidence: 0, flag: null },
    },
  };
}

/** POST /ai/ocr/payment-slip → the payment form's values that the slip had; absent ones are left out */
export function slipValues(slip: PaymentSlipData | null | undefined): { amount?: string; currency?: "USD" | "KHR"; payment_date?: string; reference_number?: string } {
  const out: { amount?: string; currency?: "USD" | "KHR"; payment_date?: string; reference_number?: string } = {};
  const amount = decimal(slip?.amount);
  if (amount !== null && amount > 0) out.amount = String(amount);
  if (slip?.currency === "USD" || slip?.currency === "KHR") out.currency = slip.currency;
  if (slip?.payment_date && /^\d{4}-\d{2}-\d{2}/.test(slip.payment_date)) out.payment_date = slip.payment_date.slice(0, 10);
  if (slip?.reference_number?.trim()) out.reference_number = slip.reference_number.trim();
  return out;
}
