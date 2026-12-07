import "server-only";

import type { Ctx, Router } from "../../core/router";
import { dateAgo, rng } from "../../core/util";
import { addDays, today } from "./state";

/** Canned AI readings of an uploaded payment slip, receipt or supplier bill, varied by the file so repeats differ. */

function uploaded(ctx: Ctx): { name: string; size: number } {
  const file = ctx.form?.get("file");
  if (file instanceof Blob) return { name: file instanceof File ? file.name : "upload", size: file.size };
  const body = (ctx.body ?? {}) as Record<string, unknown>;
  return { name: typeof body.file_name === "string" ? body.file_name : "document", size: 0 };
}

const seedOf = (file: { name: string; size: number }) => `${file.name}:${file.size}`;
const fixed = (n: number) => n.toFixed(2);

const RECEIPT_VENDORS = [
  { name: "Kim Hong Hardware", items: [["Padlock", 6.5], ["Extension cord 5m", 4.75], ["LED bulb 12W", 1.8]] },
  { name: "Mekong Stationery", items: [["Receipt book", 1.2], ["Packing tape", 0.9], ["Marker pens (box)", 3.5]] },
  { name: "Green Leaf Cleaning Supplies", items: [["Floor cleaner 5L", 6.2], ["Mop head", 2.5], ["Rubber gloves", 1.1]] },
  { name: "Sunny Print Shop", items: [["Price tags (pack)", 2.25], ["A3 promo poster", 1.5]] },
] as const;

const BILL_SUPPLIERS = [
  { name: "Angkor Beverage Distributors", prefix: "ABD", items: [["Drinking water 500ml", 0.18, 240], ["Iced coffee can 250ml", 0.45, 120], ["Orange juice 1L", 1.1, 24]] },
  { name: "Tonle Snack Wholesale", prefix: "TSW", items: [["Potato chips 70g", 0.55, 96], ["Chocolate bar", 0.5, 120], ["Rice crackers", 0.6, 48]] },
  { name: "Neat Pack Supplies", prefix: "NPS", items: [["Plastic shopping bags (carton)", 22, 2], ["Thermal receipt rolls", 0.6, 40]] },
] as const;

export function registerAi(r: Router) {
  r.post("/ai/ocr/payment-slip", (ctx) => {
    const file = uploaded(ctx);
    const g = rng(seedOf(file));
    const amount = fixed(g.int(40, 900) + (g.chance(0.5) ? 0.5 : 0));
    const reference = `FT${g.int(10_000_000, 99_999_999)}`;
    const date = today();
    return {
      extraction_type: "PAYMENT_SLIP",
      status: "COMPLETED",
      review_status: "NEEDS_REVIEW",
      confidence_score: 0.91,
      raw_ocr_or_transcript: `Transfer successful\n${amount} USD\nRef: ${reference}\n${date} 14:32\nFrom: RIVERSIDE MINI MART\n(${file.name})`,
      error_message: null,
      extracted_data: {
        payment_type: "TRANSFER",
        payment_date: date,
        payment_time: "14:32",
        amount: Number(amount).toLocaleString("en-US", { minimumFractionDigits: 2 }),
        currency: "USD",
        payment_method: "Bank transfer",
        reference_number: reference,
        payer_name: "RIVERSIDE MINI MART",
        receiver_name: null,
        payer_account: "*** *** 1024",
        receiver_account: null,
        remark: file.name,
      },
    };
  });

  r.post("/ai/receipts/extract", (ctx) => {
    const file = uploaded(ctx);
    const g = rng(seedOf(file));
    const vendor = RECEIPT_VENDORS[g.int(0, RECEIPT_VENDORS.length - 1)];
    const field = <T>(value: T | null, confidence: number, source: string | null = value === null ? null : String(value)) => ({ value, confidence, source_text: source });
    const lines = vendor.items.map(([description, price]) => {
      const qty = g.int(1, 6);
      return { description, qty, price, total: Math.round(qty * price * 100) / 100 };
    });
    const subtotal = Math.round(lines.reduce((s, l) => s + l.total, 0) * 100) / 100;
    const number = String(g.int(10_000, 99_999));
    const date = dateAgo(g.int(0, 3));
    return {
      review_status: "NEEDS_REVIEW",
      engine: "camfinsight-demo-ocr",
      vendor_name: field(vendor.name, 0.96, vendor.name.toUpperCase()),
      receipt_number: field(number, 0.89, `No. ${number}`),
      receipt_date: field(date, 0.84),
      currency: field("USD" as const, 0.97, "$"),
      subtotal: field(fixed(subtotal), 0.9),
      tax_amount: field(null, 0.4, null),
      total_amount: field(fixed(subtotal), 0.95, `TOTAL ${fixed(subtotal)}`),
      payment_method: field("CASH", 0.7),
      line_items: lines.map((l) => ({
        description: field(l.description, 0.9),
        quantity: field(l.qty, 0.92),
        unit_price: field(fixed(l.price), 0.9),
        line_total: field(fixed(l.total), 0.93),
        source_text: `${l.description} ${l.qty} x ${fixed(l.price)} ${fixed(l.total)}`,
      })),
      issues: [],
      raw_lines: [
        { text: vendor.name.toUpperCase(), confidence: 0.96 },
        { text: `No. ${number}   ${date}`, confidence: 0.88 },
        ...lines.map((l) => ({ text: `${l.description} ${l.qty} x ${fixed(l.price)} ${fixed(l.total)}`, confidence: 0.9 })),
        { text: `TOTAL ${fixed(subtotal)}`, confidence: 0.95 },
      ],
      overall_confidence: 0.91,
    };
  });

  r.post("/ai/bills/draft", (ctx) => {
    const file = uploaded(ctx);
    const g = rng(seedOf(file));
    const supplier = BILL_SUPPLIERS[g.int(0, BILL_SUPPLIERS.length - 1)];
    const lines = supplier.items.map(([description, price, qty]) => ({
      description,
      quantity: String(qty),
      unit_price: fixed(price),
      line_total: fixed(Math.round(qty * price * 100) / 100),
    }));
    const subtotal = Math.round(lines.reduce((s, l) => s + Number(l.line_total), 0) * 100) / 100;
    const tax = Math.round(subtotal * 10) / 100;
    const total = fixed(subtotal + tax);
    const billDate = dateAgo(g.int(0, 4));
    const field = (confidence: number, source_text: string | null) => ({ confidence, source_text });
    return {
      import_type: "BILL",
      validation_status: "NEEDS_REVIEW",
      extracted_data: {
        bill_number: `${supplier.prefix}-${billDate.slice(2, 4)}${billDate.slice(5, 7)}-${g.int(10, 99)}`,
        supplier_name: supplier.name,
        bill_date: billDate,
        due_date: addDays(billDate, 30),
        line_items: lines,
        tax: fixed(tax),
        currency: "USD",
        total_amount: total,
        balance_due: total,
      },
      ai_suggestions: {
        confidence_score: 0.88,
        fields: {
          supplier_name: field(0.95, supplier.name.toUpperCase()),
          bill_number: field(0.9, null),
          bill_date: field(0.86, billDate),
          due_date: field(0.62, "Payment terms: 30 days"),
          tax: field(0.8, `VAT 10% ${fixed(tax)}`),
          total_amount: field(0.94, `TOTAL ${total}`),
          currency: field(0.97, "USD"),
        },
        issues: [{ code: "DUE_DATE_INFERRED", message: "The due date was worked out from the payment terms. Check it.", field: "due_date" }],
      },
    };
  });
}
