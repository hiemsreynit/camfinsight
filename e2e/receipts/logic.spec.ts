import { expect, test } from "@playwright/test";
import { receiptDetails, receiptMessages } from "../../src/features/financial-records/content";
import { counterpartyOf, historyEntries, isReceiptId, pageToShow, refusedField, updatedDetail } from "../../src/features/financial-records/receipt-state";
import { EXTRACTION_MAX_BYTES, extractionToSend, hasReadValues, readDay, receiptFromReading } from "../../src/features/financial-records/receipt-reading";
import { blankValues, formErrors, incompleteMessage, inputOf, isEmptyReceipt, problemMessage, reasonProblem, saveProblems, sentRows, valuesOf, type ReceiptValues } from "../../src/features/financial-records/receipt-values";
import { uploadWithReading } from "../../src/features/financial-records/receipt-upload-flow";
import { fileKind } from "../../src/features/financial-records/file-signature";
import { RECEIPT_LIMITS, amountReason, billErrors, isReadableByAi, receiptAmount, receiptFileProblem, type BillValues } from "../../src/features/financial-records/rules";
import { formatMoney } from "../../src/lib/money";
import type { ReceiptExtraction } from "../../src/lib/types/documents";
import type { ReceiptWithLines } from "../../src/lib/types/receipts";

// Receipts (spec RCT): the logic of the screens that needs no backend and no browser. The shapes are those of the AI
// service's `POST /ai/receipts/extract` (jsonb-shapes.md) and of the receipt endpoints (plan §3).

const reading = (overrides: Partial<ReceiptExtraction> = {}): ReceiptExtraction => ({
  review_status: "NEEDS_REVIEW",
  engine: "ocr",
  overall_confidence: 0.87,
  vendor_name: { value: "Lucky Market", confidence: 0.95, source_text: "LUCKY MARKET" },
  receipt_number: { value: "A-1029", confidence: 0.8, source_text: "No: A-1029" },
  receipt_date: { value: "2026-11-14", confidence: 0.9, source_text: "14/11/2026" },
  currency: { value: "USD", confidence: 0.99, source_text: "$" },
  subtotal: { value: "10.00", confidence: 0.9, source_text: "Sub total 10.00" },
  tax_amount: { value: "1.00", confidence: 0.9, source_text: "VAT 1.00" },
  total_amount: { value: "11.00", confidence: 0.9, source_text: "TOTAL 11.00" },
  payment_method: { value: "CASH", confidence: 0.6, source_text: "Cash" },
  line_items: [
    {
      description: { value: "Rice 5kg", confidence: 0.9, source_text: "Rice 5kg" },
      quantity: { value: "1", confidence: 0.9, source_text: "1" },
      unit_price: { value: "10.00", confidence: 0.9, source_text: "10.00" },
      line_total: { value: "10.00", confidence: 0.9, source_text: "10.00" },
    },
  ],
  issues: [],
  raw_lines: [],
  ...overrides,
});

const values = (overrides: Partial<ReceiptValues> = {}): ReceiptValues => ({ ...blankValues("br-1"), ...overrides });
const fieldsOf = (input: ReceiptValues) => saveProblems(input).map((problem) => `${problem.field}:${problem.problem}`);

// A file made of bytes: the name and the declared type are only what the browser says, and are never believed
const JPEG_BYTES = [0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01];
const PNG_BYTES = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d];
const WEBP_BYTES = [0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50];
const PDF_BYTES = [0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a];
const file = (bytes: number[] | string, name: string, type = "", padTo = 0) => {
  const body = typeof bytes === "string" ? new TextEncoder().encode(bytes) : Uint8Array.from(bytes);
  const padded = padTo > body.length ? Uint8Array.from([...body, ...new Uint8Array(padTo - body.length)]) : body;
  return new File([padded], name, { type });
};

test.describe("upload file rules", () => {
  test("RCT-R61 each real type is known by its bytes, whatever its name and declared type say", async () => {
    expect(await fileKind(file(JPEG_BYTES, "r.jpg", "image/jpeg"))).toBe("jpeg");
    expect(await fileKind(file(PNG_BYTES, "r.png", "image/png"))).toBe("png");
    expect(await fileKind(file(WEBP_BYTES, "r.webp", "image/webp"))).toBe("webp");
    expect(await fileKind(file(PDF_BYTES, "r.pdf", "application/pdf"))).toBe("pdf");
    expect(await fileKind(file(JPEG_BYTES, "no-extension", "application/octet-stream"))).toBe("jpeg");
  });

  test("RCT-R61 a file that isn't a JPG, PNG, WebP or PDF by its bytes is refused as RCT-M01, however it is named", async () => {
    expect(await fileKind(file("hello, not a receipt", "r.jpg", "image/jpeg"))).toBeNull();
    expect(await fileKind(file("GIF89a", "r.png", "image/png"))).toBeNull();
    expect(await fileKind(file([], "r.pdf", "application/pdf"))).toBeNull();
    // A RIFF file that isn't WebP (a WAV)
    expect(await fileKind(file([0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x41, 0x56, 0x45], "r.webp", "image/webp"))).toBeNull();
    expect(await receiptFileProblem(file("not a receipt", "r.jpg", "image/jpeg", 1000))).toBe("TYPE");
    expect(await receiptFileProblem(file([], "r.jpg", "image/jpeg"))).toBe("TYPE");
    expect(receiptMessages.unsupportedType).toBe("This file type can't be read. Upload a JPG, PNG, WebP or PDF of one receipt.");
  });

  test("RCT-E40 a PDF named .jpg is a PDF and skips AI; a JPG named .pdf is an image and goes to AI", async () => {
    const pdf = file(PDF_BYTES, "scan.jpg", "image/jpeg");
    const jpg = file(JPEG_BYTES, "scan.pdf", "application/pdf");
    expect(await fileKind(pdf)).toBe("pdf");
    expect(isReadableByAi(await fileKind(pdf))).toBe(false);
    expect(await fileKind(jpg)).toBe("jpeg");
    expect(isReadableByAi(await fileKind(jpg))).toBe(true);
    expect(isReadableByAi(null)).toBe(false);
    expect(await receiptFileProblem(pdf)).toBeNull();
  });

  test("RCT-R02 a file up to 10 MB can be sent, and one byte over is refused as RCT-M02", async () => {
    expect(await receiptFileProblem(file(PDF_BYTES, "r.pdf", "application/pdf", 10_485_760))).toBeNull();
    expect(await receiptFileProblem(file(PDF_BYTES, "r.pdf", "application/pdf", 10_485_761))).toBe("TOO_LARGE");
    expect(RECEIPT_LIMITS.maxBytes).toBe(10_485_760);
    expect(receiptMessages.fileTooLarge).toBe("The file is larger than 10 MB.");
  });

  test("RCT-R02 a file name over 255 characters is refused, counted in characters", async () => {
    expect(await receiptFileProblem(file(JPEG_BYTES, `${"a".repeat(252)}.jpg`, "image/jpeg"))).toBe("NAME_TOO_LONG");
    expect(await receiptFileProblem(file(JPEG_BYTES, `${"🙂".repeat(251)}.jpg`, "image/jpeg"))).toBeNull();
  });
});

test.describe("the AI reading as the receipt's fields", () => {
  test("RCT-R60 what AI read becomes the receipt's fields, with amounts as numbers", () => {
    expect(receiptFromReading(reading())).toEqual({
      vendor_name: "Lucky Market",
      receipt_number: "A-1029",
      receipt_date: "2026-11-14",
      original_currency: "USD",
      original_amount: 11,
      subtotal: 10,
      tax_amount: 1,
      lines: [{ description: "Rice 5kg", quantity: 1, unit_price: 10, amount: 10 }],
    });
    expect(receiptFromReading(reading({ total_amount: { value: "1,250.50" } })).original_amount).toBe(1250.5);
  });

  test("RCT-R60 a value that breaks a field rule is left out, so the save is never refused for it", () => {
    const out = receiptFromReading(
      reading({
        vendor_name: { value: "v".repeat(101) },
        receipt_number: { value: "n".repeat(51) },
        receipt_date: { value: "14/11/2026" },
        currency: { value: "EUR" },
        subtotal: { value: "-3.00" },
        tax_amount: { value: "12345678901234.00" },
        total_amount: { value: "abc" },
      }),
    );
    expect(out).toMatchObject({ vendor_name: null, receipt_number: null, receipt_date: null, original_currency: null, subtotal: null, tax_amount: null, original_amount: null });
  });

  test("RCT-R60 a date that isn't a real day is not read; a future date is kept until posting", () => {
    expect(readDay({ value: "2026-02-30" })).toBeNull();
    expect(readDay({ value: "2031-01-02" })).toBe("2031-01-02");
    expect(readDay({ value: "2026-11-14T09:30:00" })).toBe("2026-11-14");
  });

  test("RCT-R60 the confidence is never part of the fields", () => {
    expect(JSON.stringify(receiptFromReading(reading()))).not.toContain("confidence");
  });

  test("RCT-R42 at most 100 lines are taken from the reading, and a negative quantity or price is left out", () => {
    const many = Array.from({ length: 130 }, (_, index) => ({ description: { value: `Item ${index}` }, quantity: { value: "1" }, unit_price: { value: "1.00" }, line_total: { value: "1.00" } }));
    expect(receiptFromReading(reading({ line_items: many })).lines).toHaveLength(RECEIPT_LIMITS.maxLines);
    const odd = receiptFromReading(reading({ line_items: [{ description: { value: "Tape" }, quantity: { value: "-2" }, unit_price: { value: "-1.00" }, line_total: { value: "-2.00" } }] })).lines;
    expect(odd).toEqual([{ description: "Tape", quantity: null, unit_price: null, amount: -2 }]);
  });

  test("RCT-R42 a line with 101 lines typed in is refused before it is sent, and a negative quantity or price on a line", () => {
    expect(fieldsOf(values({ lines: Array.from({ length: 101 }, () => ({ description: "x", quantity: "1", unit_price: "1", amount: "1" })) }))).toContain("lines:TOO_MANY");
    expect(fieldsOf(values({ lines: [{ description: "x", quantity: "-1", unit_price: "-0.5", amount: "-1" }] }))).toEqual(["lines[0].quantity:NEGATIVE", "lines[0].unit_price:NEGATIVE"]);
    expect(fieldsOf(values({ lines: Array.from({ length: 100 }, () => ({ description: "x", quantity: "1", unit_price: "1", amount: "1" })) }))).toEqual([]);
  });

  test("RCT-R43 subtotal and tax amount are 0 or more, the tax rate from 0 to 100 with two decimals, and nothing is computed from it", () => {
    expect(fieldsOf(values({ subtotal: "-1", tax_amount: "-0.01" }))).toEqual(["subtotal:NEGATIVE", "tax_amount:NEGATIVE"]);
    expect(fieldsOf(values({ tax_rate: "100" }))).toEqual([]);
    expect(fieldsOf(values({ tax_rate: "0" }))).toEqual([]);
    expect(fieldsOf(values({ tax_rate: "100.01" }))).toEqual(["tax_rate:OUT_OF_RANGE"]);
    expect(fieldsOf(values({ tax_rate: "-1" }))).toEqual(["tax_rate:OUT_OF_RANGE"]);
    expect(fieldsOf(values({ tax_rate: "10.123" }))).toEqual(["tax_rate:TOO_MANY_DIGITS"]);
    expect(receiptFromReading(reading())).not.toHaveProperty("tax_rate");
    expect(inputOf(values({ subtotal: "10", tax_rate: "10", tax_amount: "5" })).tax_amount).toBe(5);
  });

  test("RCT-E08 a KHR total with decimals is not read, and typed in it is refused with the KHR text", () => {
    expect(receiptFromReading(reading({ currency: { value: "KHR" }, total_amount: { value: "45000.50" } })).original_amount).toBeNull();
    expect(receiptFromReading(reading({ currency: { value: "KHR" }, total_amount: { value: "45000" } })).original_amount).toBe(45000);
    const problems = saveProblems(values({ original_currency: "KHR", original_amount: "45000.5" }));
    expect(problems.map((problem) => problem.problem)).toEqual(["KHR_DECIMALS"]);
    expect(problems[0].message).toBe("original_amount has no decimals for KHR");
    expect(fieldsOf(values({ original_currency: "USD", original_amount: "45000.5" }))).toEqual([]);
  });

  test("RCT-E18 the 101st line is refused with the lines text", () => {
    const problems = saveProblems(values({ lines: Array.from({ length: 101 }, () => ({ description: "x", quantity: "1", unit_price: "1", amount: "1" })) }));
    expect(problems.find((problem) => problem.field === "lines")?.message).toBe("lines has at most 100 items");
  });

  test("RCT-R60 the typed fields keep their lengths in characters, and each problem gets the contract's text", () => {
    const problems = saveProblems(values({ vendor_name: "🙂".repeat(100), receipt_number: "n".repeat(51), receipt_date: "2026-13-01", subtotal: "x" }));
    expect(problems.map((problem) => problem.field)).toEqual(["receipt_number", "receipt_date", "subtotal"]);
    expect(problems.map((problem) => problem.message)).toEqual(["receipt_number is at most 50 characters", "receipt_date isn't a valid date", "subtotal isn't a valid number"]);
    expect(problemMessage({ field: "vendor_name", problem: "TOO_LONG", message: "the server's text" })).toBe("the server's text");
  });

  test("RCT-R42 a blank line is not sent, so a problem's index is the position among the sent lines", () => {
    const typed = values({ lines: [{ description: "", quantity: "", unit_price: "", amount: "" }, { description: "x", quantity: "-1", unit_price: "1", amount: "1" }] });
    expect(sentRows(typed)).toEqual([1]);
    expect(inputOf(typed).lines).toHaveLength(1);
    expect(fieldsOf(typed)).toEqual(["lines[0].quantity:NEGATIVE"]);
  });

  test("RCT-R60 a saved receipt fills the form and goes back unchanged", () => {
    const saved = {
      receipt_id: "r", receipt_code: "RCP-2026-0001", business_id: "b", branch_id: "br-1", branch_name: "Central", receipt_number: "A-1", vendor_name: "Lucky", receipt_date: "2026-11-14",
      business_category_id: "c", category_name: "Supplies", financial_account_id: "a", account_name: "Till", subtotal: 10, tax_rate: 10, tax_amount: 1, original_amount: 11.5, original_currency: "USD",
      exchange_rate: null, usd_equivalent: null, status: "NEEDS_REVIEW", duplicate_of_transaction_id: null, duplicate_of_receipt_id: null, transaction_id: null, reversal_reason: null, document_id: null,
      created_by_user_id: "u", created_at: "2026-11-15T00:00:00", updated_at: "2026-11-15T00:00:00",
      lines: [{ receipt_line_id: "l", description: "Rice", quantity: 1.5, unit_price: 10, amount: 15, line_order: 1 }],
    } satisfies ReceiptWithLines;
    const form = valuesOf(saved);
    expect(form).toMatchObject({ vendor_name: "Lucky", original_amount: "11.5", tax_rate: "10", branch_id: "br-1" });
    expect(inputOf(form)).toEqual({
      receipt_number: "A-1", vendor_name: "Lucky", receipt_date: "2026-11-14", business_category_id: "c", financial_account_id: "a", branch_id: "br-1", subtotal: 10, tax_rate: 10, tax_amount: 1,
      original_amount: 11.5, original_currency: "USD", lines: [{ description: "Rice", quantity: 1.5, unit_price: 10, amount: 15 }],
    });
  });
});

test.describe("a file AI could not read", () => {
  test("RCT-E10 a reading with no values gives no fields, and the screen then shows 'We couldn't read this receipt'", () => {
    const empty = reading({ vendor_name: { value: null }, receipt_number: null, receipt_date: { value: "" }, currency: undefined, subtotal: { value: null }, tax_amount: { value: null }, total_amount: { value: null }, line_items: [] });
    expect(hasReadValues(empty)).toBe(false);
    expect(hasReadValues(null)).toBe(false);
    expect(hasReadValues({})).toBe(false);
    expect(receiptFromReading(empty)).toEqual({ vendor_name: null, receipt_number: null, receipt_date: null, original_currency: null, original_amount: null, subtotal: null, tax_amount: null, lines: [] });
    expect(receiptFromReading(null)).toEqual({});
  });

  test("RCT-E10 one value is enough to count as read", () => {
    expect(hasReadValues(reading())).toBe(true);
    expect(hasReadValues({ total_amount: { value: "5.00" } })).toBe(true);
    expect(hasReadValues({ line_items: [{ description: { value: "Tape" } }] })).toBe(true);
  });
});

test.describe("the reading sent with the file", () => {
  test("RCT-R03 a reading within 256 KB is sent as received", () => {
    const received = reading();
    expect(extractionToSend(received)).toBe(received);
  });

  test("RCT-R41 a reading over 256 KB loses its OCR lines first, and is not sent at all when it is still too large", () => {
    const bulky = reading({ raw_lines: Array.from({ length: 4000 }, (_, index) => `line ${index} ${"x".repeat(80)}`) });
    expect(new TextEncoder().encode(JSON.stringify(bulky)).length).toBeGreaterThan(EXTRACTION_MAX_BYTES);
    const sent = extractionToSend(bulky);
    expect(sent).not.toBeNull();
    expect(sent).not.toHaveProperty("raw_lines");
    expect(sent?.vendor_name?.value).toBe("Lucky Market");
    expect(extractionToSend(reading({ issues: ["x".repeat(EXTRACTION_MAX_BYTES)] }))).toBeNull();
  });

  test("RCT-R41 what isn't a JSON object is not sent", () => {
    expect(extractionToSend(null)).toBeNull();
    expect(extractionToSend(undefined)).toBeNull();
    expect(extractionToSend([] as unknown as ReceiptExtraction)).toBeNull();
    expect(extractionToSend("text" as unknown as ReceiptExtraction)).toBeNull();
  });
});

test.describe("the texts of the spec", () => {
  test("RCT-R20 the incomplete-receipt banner counts the fields, and says 'field' when there is one", () => {
    expect(receiptMessages.fix.replace("{n}", "3")).toBe("Fix 3 fields to save this receipt");
    expect(receiptMessages.fixOne).toBe("Fix 1 field to save this receipt");
  });

  test("RCT-R20 each missing field of a refused post is marked on its own field, and a total of 0 or less is named", () => {
    const typed = values({ lines: [] });
    const found = formErrors(
      [
        { field: "vendor_name", problem: "REQUIRED" },
        { field: "financial_account_id", problem: "REQUIRED" },
        { field: "original_amount", problem: "NOT_POSITIVE" },
      ],
      typed,
      incompleteMessage,
    );
    expect(Object.keys(found.fields)).toEqual(["vendor_name", "financial_account_id", "original_amount"]);
    expect(found.fields.vendor_name).toBe("Vendor is required");
    expect(found.fields.original_amount).toBe("Total is more than 0");
    expect(found.other).toEqual([]);
  });

  test("RCT-R60 the REQUIRED problem code reads '{field} is required'", () => {
    expect(problemMessage({ field: "lines[0].description", problem: "REQUIRED" })).toBe("lines[0].description is required");
  });

  test("RCT-R25 'Not a duplicate' says what the server says", () => {
    expect(receiptMessages.markedNotDuplicate).toBe("Marked as not a duplicate");
  });

  test("RCT-R54 reversing a receipt that isn't posted says so, apart from RCT-M28's text for the banking screens", () => {
    expect(receiptMessages.onlyPostedReversible).toBe("Only a posted receipt can be reversed.");
    expect(receiptMessages.changeFromReceipt).toBe("Change this from its receipt");
  });

  test("RCT-R38 a reason is trimmed: only spaces is M13, 501 characters is M21, 500 is fine", () => {
    expect(reasonProblem("   ")).toBe("Enter a reason for reversing.");
    expect(reasonProblem("")).toBe("Enter a reason for reversing.");
    expect(reasonProblem(`  ${"r".repeat(500)}  `)).toBeNull();
    expect(reasonProblem("r".repeat(501))).toBe("The reason is at most 500 characters.");
    expect(reasonProblem("🙂".repeat(500))).toBeNull();
  });

  test("RCT-R55 the history says what an edit changed, 'Duplicate match changed' instead of ids, and the reason of a reversal", () => {
    expect(updatedDetail('{"vendor_name":"Lucky"}', '{"vendor_name":"Lucky Market","original_amount":11}')).toBe("Changed: Vendor, Total");
    const detail = updatedDetail('{"status":"NEEDS_REVIEW","duplicate_of_transaction_id":null}', '{"status":"POSSIBLE_DUPLICATE","duplicate_of_transaction_id":"7f1c0000-0000-4000-8000-000000000009"}');
    expect(detail).toBe("Duplicate match changed · Status: Possible Duplicate");
    expect(detail).not.toContain("7f1c");
    expect(updatedDetail(null, null)).toBeNull();
    const entries = historyEntries(
      [
        { change_log_id: "h3", action: "REVERSED", previous_value: null, new_value: "Entered twice", change_at: "2026-11-16T04:00:00", user_id: "u" },
        { change_log_id: "h2", action: "NOT_DUPLICATE", previous_value: null, new_value: '{"vendor_name":"Lucky"}', change_at: "2026-11-15T05:00:00", user_id: "u" },
        { change_log_id: "h1", action: "CREATED", previous_value: null, new_value: "{}", change_at: "2026-11-15T03:00:00", user_id: null },
      ],
      (id) => (id ? "Sophea" : null),
    );
    expect(entries.map((entry) => entry.title)).toEqual(["Expense reversed", "Marked as not a duplicate", "Receipt saved"]);
    expect(entries[0]).toMatchObject({ by: "Sophea", detail: "Reason: Entered twice" });
    expect(entries[1].detail).toBeNull();
    expect(receiptDetails.historyDuplicate).toBe("Duplicate match changed");
  });
});

test.describe("a receipt with no currency", () => {
  test("RCT-R60 a new form has no currency chosen, and a save without one sends none", () => {
    expect(blankValues("br-1").original_currency).toBe("");
    expect(inputOf(values({ vendor_name: "Lucky", original_amount: "5" })).original_currency).toBeNull();
    expect(saveProblems(values({ original_amount: "5" }))).toEqual([]);
  });

  test("RCT-R32 an amount with no currency is shown as a plain number, never in a currency made up for it", () => {
    expect(receiptAmount(1250.5, null)).toBe("1,250.5");
    expect(receiptAmount(41000, undefined)).toBe("41,000");
    expect(receiptAmount(1250.5, "USD")).toBe("$1,250.50");
    expect(receiptAmount(null, null)).toBe("—");
    expect(receiptAmount(null, "KHR", "-")).toBe("-");
  });
});

test.describe("QA fixes", () => {
  test("RCT-R24 the vendor of a matching transaction is finance-service's counterparty_name", () => {
    expect(counterpartyOf({ counterparty_name: "Lucky Market" })).toBe("Lucky Market");
    expect(counterpartyOf({ counterparty_name: "  Lucky Market " })).toBe("Lucky Market");
    expect(counterpartyOf({ counterparty_name: null })).toBeNull();
    expect(counterpartyOf({ counterparty_name: "   " })).toBeNull();
    expect(counterpartyOf({})).toBeNull();
  });

  test("RCT-R33 a card total always shows two decimals", () => {
    expect(formatMoney(72656.5, "USD")).toBe("$72,656.50");
    expect(formatMoney(72656.52, "USD")).toBe("$72,656.52");
    expect(formatMoney(0, "USD")).toBe("$0.00");
  });
});

test.describe("v6: pages, ids, dates and text", () => {
  test("RCT-E37 a page past the end moves to the last page (total_pages - 1); a page with rows or no pages stays", () => {
    expect(pageToShow(999, 6)).toBe(5);
    expect(pageToShow(6, 6)).toBe(5);
    expect(pageToShow(5, 6)).toBe(5);
    expect(pageToShow(0, 6)).toBe(0);
    expect(pageToShow(3, 0)).toBe(3);
    expect(pageToShow(0, 0)).toBe(0);
  });

  test("RCT-E36 only a UUID is asked of the API: anything else is not a receipt", () => {
    expect(isReceiptId("3f1c2b9e-0000-4000-8000-000000000001")).toBe(true);
    expect(isReceiptId("3F1C2B9E-0000-4000-8000-000000000001")).toBe(true);
    for (const id of ["not-a-uuid", "", "123", "3f1c2b9e-0000-4000-8000-00000000000", "3f1c2b9e-0000-4000-8000-0000000000012", "../review", "3f1c2b9e-0000-4000-8000-00000000000g"]) expect(isReceiptId(id)).toBe(false);
  });

  test("RCT-R62 a receipt date before 2000-01-01 is refused client-side with the TOO_EARLY text, and 2000-01-01 is fine", () => {
    const early = saveProblems(values({ receipt_date: "1999-12-31" }));
    expect(early.map((problem) => `${problem.field}:${problem.problem}`)).toEqual(["receipt_date:TOO_EARLY"]);
    expect(early[0].message).toBe("receipt_date is 2000-01-01 or later");
    expect(saveProblems(values({ receipt_date: "2000-01-01" }))).toEqual([]);
    expect(saveProblems(values({ receipt_date: "2999-01-01" }))).toEqual([]);
    expect(RECEIPT_LIMITS.earliestDate).toBe("2000-01-01");
  });

  test("RCT-R62 a date AI read from before 2000-01-01 is left out of the fields", () => {
    expect(readDay({ value: "1999-12-31" })).toBeNull();
    expect(readDay({ value: "2000-01-01" })).toBe("2000-01-01");
  });

  test("RCT-R60 vendor and receipt number are sent trimmed, only spaces is sent as null, and the length counts after trimming", () => {
    const sent = inputOf(values({ vendor_name: "  Lucky Market  ", receipt_number: "   " }));
    expect(sent.vendor_name).toBe("Lucky Market");
    expect(sent.receipt_number).toBeNull();
    // 100 characters plus outer spaces fits; 101 does not
    expect(fieldsOf(values({ vendor_name: ` ${"v".repeat(100)} ` }))).toEqual([]);
    expect(fieldsOf(values({ vendor_name: `${"v".repeat(101)}` }))).toEqual(["vendor_name:TOO_LONG"]);
    expect(fieldsOf(values({ receipt_number: ` ${"n".repeat(50)}  ` }))).toEqual([]);
  });

  test("RCT-R59 a turned-off branch is shown on the branch field, or on 'Paid from' when the account gave the branch", () => {
    expect(refusedField("BRANCH_INACTIVE", { branchFromAccount: false })).toBe("branch_id");
    expect(refusedField("BRANCH_INACTIVE", { branchFromAccount: true })).toBe("financial_account_id");
    expect(refusedField("VALIDATION_FAILED", { branchFromAccount: true })).toBeNull();
    expect(receiptMessages.branchOff.replace("{branch}", "Kampot Branch")).toBe("'Kampot Branch' is turned off. Pick another branch or account.");
    expect(receiptMessages.branchOffManager).toBe("Your branch is turned off. Ask the owner to turn it on.");
  });
});

test.describe("a retried upload", () => {
  const counted = (kind: "image" | "pdf", outcomes: Array<ReceiptExtraction | "fails">) => {
    const calls = { extract: 0, sent: [] as Array<unknown> };
    const upload = (picked: File) =>
      uploadWithReading(picked, "br-1", {
        extract: async () => {
          const outcome = outcomes[calls.extract];
          calls.extract += 1;
          if (outcome === "fails" || outcome === undefined) throw new Error("AI is down");
          return outcome;
        },
        create: async (_picked, receipt) => {
          calls.sent.push(receipt);
          return receipt;
        },
      });
    return { calls, upload, picked: kind === "image" ? file(JPEG_BYTES, "r.jpg", "image/jpeg") : file(PDF_BYTES, "r.pdf", "application/pdf") };
  };

  test("RCT-R66 a retried upload sends the file to AI extract again, and keeps no reading between tries", async () => {
    // Try 1: AI is down, so the receipt goes with no reading and no fields; try 2 (the retry): AI answers, and its reading is used
    const { calls, upload, picked } = counted("image", ["fails", reading()]);
    const first = (await upload(picked)) as Record<string, unknown>;
    expect(calls.extract).toBe(1);
    expect(first.extraction).toBeNull();
    expect(first.vendor_name).toBeUndefined();
    const second = (await upload(picked)) as Record<string, unknown>;
    expect(calls.extract).toBe(2);
    expect(second.vendor_name).toBe("Lucky Market");
    expect(second.extraction).not.toBeNull();
    // Try 3: the reading of try 2 is not reused when AI is down again
    const third = (await upload(picked)) as Record<string, unknown>;
    expect(calls.extract).toBe(3);
    expect(third.extraction).toBeNull();
    expect(third.vendor_name).toBeUndefined();
  });

  test("RCT-R66 RCT-E35 a PDF never calls AI extract, on a first try or a retry, and is sent with no reading", async () => {
    const { calls, upload, picked } = counted("pdf", [reading(), reading()]);
    const first = (await upload(picked)) as Record<string, unknown>;
    const second = (await upload(picked)) as Record<string, unknown>;
    expect(calls.extract).toBe(0);
    expect(first.extraction).toBeNull();
    expect(second.extraction).toBeNull();
    expect(calls.sent).toHaveLength(2);
  });

  test("RCT-R04 the owner's picked branch goes with the upload, and no branch when there is none", async () => {
    const sent: unknown[] = [];
    const upload = (branch: string | null) => uploadWithReading(file(PDF_BYTES, "r.pdf"), branch, { extract: async () => null, create: async (_picked, receipt) => void sent.push(receipt) });
    await upload("br-9");
    await upload(null);
    expect(sent[0]).toMatchObject({ branch_id: "br-9" });
    expect(sent[1]).not.toHaveProperty("branch_id");
  });
});

test("RCT-E01 a typed-in draft can be partial but not empty: nothing typed is refused, any one field is enough", () => {
  const empty = blankValues("branch-1");
  expect(isEmptyReceipt(empty)).toBe(true);
  expect(isEmptyReceipt({ ...empty, vendor_name: "   " })).toBe(true);
  expect(isEmptyReceipt({ ...empty, vendor_name: "Lucky Mart" })).toBe(false);
  expect(isEmptyReceipt({ ...empty, original_amount: "12.50" })).toBe(false);
  expect(isEmptyReceipt({ ...empty, lines: [{ description: "Rice", quantity: "", unit_price: "", amount: "" }] })).toBe(false);
});

test("BIL-V1 a bill draft is refused when nothing is typed, and each bad field says why", () => {
  const blank: BillValues = { supplier_name: "", bill_number: "", bill_date: "", due_date: "", branch_id: "", category_id: "", currency: "USD", tax_rate: "", lines: [{ description: "", quantity: "", unit_price: "" }] };
  expect(billErrors(blank, "DRAFT")).toEqual({ supplier_name: "REQUIRED", bill_number: "REQUIRED", bill_date: "REQUIRED", due_date: "REQUIRED", category_id: "REQUIRED", lines: "NO_LINES" });

  const good: BillValues = { ...blank, supplier_name: "Lucky Market", bill_number: "INV-1", bill_date: "2026-11-01", due_date: "2026-11-30", category_id: "cat-1", tax_rate: "10", lines: [{ description: "Rice", quantity: "2", unit_price: "12.50" }] };
  expect(billErrors(good, "DRAFT")).toEqual({});
  expect(billErrors({ ...good, tax_rate: "120" }, "DRAFT")).toEqual({ tax_rate: "BAD_RATE" });
  expect(billErrors({ ...good, bill_date: "2026-02-31" }, "DRAFT")).toEqual({ bill_date: "BAD_DATE" });
  // One good line no longer lets a bad one through
  expect(billErrors({ ...good, lines: [...good.lines, { description: "Oil", quantity: "-1", unit_price: "3" }] }, "DRAFT")).toEqual({ lines: "BAD_LINE" });
  expect(billErrors({ ...good, currency: "KHR", lines: [{ description: "Rice", quantity: "1", unit_price: "1000.5" }] }, "DRAFT")).toEqual({ lines: "BAD_LINE_KHR" });

  expect(amountReason("12.345", "USD")).toBe("TWO_DECIMALS");
  expect(amountReason("1000.5", "KHR")).toBe("WHOLE_RIEL");
  expect(amountReason("", "USD")).toBe("REQUIRED");
  expect(amountReason("12.34", "USD")).toBeNull();
});
