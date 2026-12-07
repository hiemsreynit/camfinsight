import type { ReceiptExtraction, ReceiptExtractionField } from "@/lib/types/documents";
import type { ReceiptInput, ReceiptLineInput } from "@/lib/types/receipts";
import { decimal } from "./ai-drafts";
import { RECEIPT_LIMITS, characters, fitsDigits } from "./rules";

// The AI reading of a receipt (`POST /ai/receipts/extract`, stored as received) as the receipt's own fields.
// The reading is only a first draft for the user to check, so a value that breaks a field rule is left out: sending it
// would make the whole save fail with a field problem and lose the file. The confidence is kept in the stored reading and
// never used here or shown: its scale is not confirmed (jsonb-shapes.md).

const present = (field: ReceiptExtractionField<string | number> | null | undefined) => field?.value !== null && field?.value !== undefined && String(field.value).trim() !== "";

const readText = (field: ReceiptExtractionField<string | number> | null | undefined, max: number): string | null => {
  if (!present(field)) return null;
  const value = String(field!.value).trim();
  return characters(value) <= max ? value : null;
};

/** A calendar day as `YYYY-MM-DD`; any other shape is not read (a future date is allowed until posting) */
export function readDay(field: ReceiptExtractionField<string | number> | null | undefined): string | null {
  if (!present(field)) return null;
  const value = String(field!.value).trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:$|[T\s])/.exec(value);
  if (!match) return null;
  const day = `${match[1]}-${match[2]}-${match[3]}`;
  const parsed = new Date(`${day}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === day && day >= RECEIPT_LIMITS.earliestDate ? day : null;
}

const readCurrency = (field: ReceiptExtractionField<string | number> | null | undefined): "USD" | "KHR" | null => {
  const value = present(field) ? String(field!.value).trim().toUpperCase() : "";
  return value === "USD" || value === "KHR" ? value : null;
};

/** An amount as printed ("1,250.00"); `signed` lets a line amount be a discount */
const readAmount = (field: ReceiptExtractionField<string | number> | null | undefined, size: { int: number; dec: number }, { signed = false }: { signed?: boolean } = {}): number | null => {
  if (!present(field)) return null;
  const value = typeof field!.value === "number" ? field!.value : decimal(String(field!.value));
  if (value === null || !Number.isFinite(value) || (!signed && value < 0) || !fitsDigits(value, size)) return null;
  return value;
};

/** The lines the reading holds, at most 100; a line with nothing readable is left out */
function readLines(reading: ReceiptExtraction): ReceiptLineInput[] {
  const out: ReceiptLineInput[] = [];
  for (const line of reading.line_items ?? []) {
    if (!line || typeof line !== "object") continue;
    const quantity = readAmount(line.quantity, RECEIPT_LIMITS.quantity);
    const unit_price = readAmount(line.unit_price, RECEIPT_LIMITS.money);
    const amount = readAmount(line.line_total, RECEIPT_LIMITS.money, { signed: true });
    const description = readText(line.description, RECEIPT_LIMITS.description);
    if (description === null && quantity === null && unit_price === null && amount === null) continue;
    out.push({ description, quantity, unit_price, amount });
    if (out.length === RECEIPT_LIMITS.maxLines) break;
  }
  return out;
}

/** Whether the reading holds any value at all */
export function hasReadValues(reading: ReceiptExtraction | null | undefined): boolean {
  if (!reading || typeof reading !== "object") return false;
  const fields = [reading.vendor_name, reading.receipt_number, reading.receipt_date, reading.currency, reading.subtotal, reading.tax_amount, reading.total_amount];
  if (fields.some((field) => present(field))) return true;
  return (reading.line_items ?? []).some((line) => !!line && (present(line.description) || present(line.line_total) || present(line.unit_price)));
}

/**
 * The receipt fields the reading gives. Money and dates are never computed or guessed: what AI didn't read stays null
 *, and the tax rate is not read at all. A KHR total with decimals is left out.
 */
export function receiptFromReading(reading: ReceiptExtraction | null | undefined): ReceiptInput {
  if (!reading || typeof reading !== "object") return {};
  const original_currency = readCurrency(reading.currency);
  let original_amount = readAmount(reading.total_amount, RECEIPT_LIMITS.money);
  if (original_amount !== null && original_currency === "KHR" && !Number.isInteger(original_amount)) original_amount = null;
  return {
    vendor_name: readText(reading.vendor_name, RECEIPT_LIMITS.vendor),
    receipt_number: readText(reading.receipt_number, RECEIPT_LIMITS.receiptNumber),
    receipt_date: readDay(reading.receipt_date),
    original_currency,
    original_amount,
    subtotal: readAmount(reading.subtotal, RECEIPT_LIMITS.money),
    tax_amount: readAmount(reading.tax_amount, RECEIPT_LIMITS.money),
    lines: readLines(reading),
  };
}

/** At most 256 KB of compact JSON, as the server counts it */
export const EXTRACTION_MAX_BYTES = 262_144;

const sizeOf = (value: unknown) => new TextEncoder().encode(JSON.stringify(value)).length;

/**
 * The reading as sent with the receipt: as received, unless it is over the limit, which would refuse the whole save.
 * Then its `raw_lines` (the OCR text, the bulk of it) go first; if it is still too large nothing is sent.
 */
export function extractionToSend(reading: ReceiptExtraction | null | undefined): ReceiptExtraction | null {
  if (!reading || typeof reading !== "object" || Array.isArray(reading)) return null;
  if (sizeOf(reading) <= EXTRACTION_MAX_BYTES) return reading;
  const { raw_lines: dropped, ...rest } = reading;
  void dropped;
  return sizeOf(rest) <= EXTRACTION_MAX_BYTES ? rest : null;
}
