import { expect, test } from "@playwright/test";
import { billExtraction, checkLines, slipValues } from "../../src/features/financial-records/ai-drafts";
import { bestMatch } from "../../src/features/sales-management/voice-fill";
import { shortMoney } from "../../src/lib/money";
import { readableDetail } from "../../src/lib/api/error-detail";
import { storageProxyPath } from "../../src/lib/api/storage-url";
import { sessionCookies } from "../../src/lib/session/cookies";
import {
  normalizeDocumentLink,
  normalizeReceipt,
  normalizeReceiptDetail,
  normalizeReceiptPage,
  normalizeReceiptSummary,
  normalizeReceiptWithLines,
  readProblems,
} from "../../src/lib/api/receipt-normalizers";
import { receiptMessages } from "../../src/features/financial-records/content";
import { refusedField } from "../../src/features/financial-records/receipt-state";
import { blankValues, formErrors, problemMessage } from "../../src/features/financial-records/receipt-values";

// Contract tests: real response shapes of the deployed services (OpenAPI at /v3/api-docs/ai-import-service)
// mapped into what the screens use. No browser, no backend.

test.describe("FastAPI error detail", () => {
  test("a validation list gives its first message instead of [object Object]", () => {
    const detail = [
      { type: "value_error", loc: ["body", "title"], msg: "Value error, title must not be empty or blank", input: "" },
      { type: "string_too_long", loc: ["body", "note"], msg: "String should have at most 100 characters" },
    ];
    expect(readableDetail(detail)).toBe("title must not be empty or blank");
    expect(String(readableDetail(detail))).not.toContain("[object Object]");
  });

  test("a string passes through; anything else gives no message", () => {
    expect(readableDetail("Chat history is unavailable right now; please retry later")).toBe("Chat history is unavailable right now; please retry later");
    expect(readableDetail(undefined)).toBeUndefined();
    expect(readableDetail({ msg: "not a list" })).toBeUndefined();
    expect(readableDetail([{ loc: ["body"] }])).toBeUndefined();
  });
});

test.describe("POST /ai/ocr/payment-slip → payment form", () => {
  test("the fields under extracted_data fill the form", () => {
    expect(
      slipValues({ amount: "1,250.50", currency: "USD", payment_date: "2026-10-30", reference_number: " 100FT3348812 ", payer_name: "Sok Dara" }),
    ).toEqual({ amount: "1250.5", currency: "USD", payment_date: "2026-10-30", reference_number: "100FT3348812" });
  });

  test("a slip with nothing readable fills nothing, so the user is told to type it in", () => {
    expect(slipValues({ amount: null, currency: null, payment_date: null, reference_number: null })).toEqual({});
    expect(slipValues(null)).toEqual({});
    expect(slipValues({ amount: "abc", currency: "EUR" as never, payment_date: "30/10/2026" })).toEqual({});
  });
});

test.describe("POST /ai/bills/draft → bill form", () => {
  const draft = {
    import_type: "BILL",
    validation_status: "VALID",
    extracted_data: {
      bill_number: "INV-0042",
      supplier_name: "Lucky Supermarket",
      bill_date: "2026-10-28",
      due_date: "2026-11-27",
      line_items: [
        { description: "Rice 25kg", quantity: "2", unit_price: "30.00", line_total: "60.00" },
        { description: "Cooking oil", quantity: "4", unit_price: null, line_total: "40.00" },
      ],
      tax: "10.00",
      currency: "USD" as const,
      total_amount: "110.00",
      balance_due: "110.00",
    },
    ai_suggestions: { confidence_score: 0.9, fields: { supplier_name: { confidence: 0.97 } }, issues: [] },
  };

  test("the bills columns under extracted_data become the form's fields, lines and tax percent", () => {
    const extraction = billExtraction(draft, "");
    expect(extraction.read_status).toBe("READ");
    expect(extraction.fields.supplier_name).toEqual({ value: "Lucky Supermarket", confidence: 97, flag: null });
    expect(extraction.fields.bill_number.value).toBe("INV-0042");
    expect(extraction.fields.bill_date.value).toBe("2026-10-28");
    expect(extraction.fields.due_date.value).toBe("2026-11-27");
    expect(extraction.fields.currency.value).toBe("USD");
    expect(extraction.fields.total_amount.value).toBe(110);
    expect(extraction.fields.bill_number.confidence).toBe(90);
    expect(extraction.lines).toEqual([
      { description: "Rice 25kg", quantity: 2, unit_price: 30, amount: 60 },
      { description: "Cooking oil", quantity: 4, unit_price: 10, amount: 40 },
    ]);
    expect(extraction.tax_rate).toBe(10);
  });

  test("a manager's own branch is kept; missing fields are marked NOT_FOUND, never invented", () => {
    const extraction = billExtraction({ extracted_data: { supplier_name: null, line_items: [] } }, "branch-1");
    expect(extraction.fields.branch_id.value).toBe("branch-1");
    expect(extraction.fields.supplier_name).toEqual({ value: null, confidence: 0, flag: "NOT_FOUND" });
    expect(extraction.lines).toEqual([]);
    expect(extraction.tax_rate).toBe(0);
  });

  // Seen live with test-files/bills/01-lucky-wholesale-LW-5612.png: "292.50" came back "29250", "27.00" came back "2700"
  test("a line that lost its decimal point is repaired against the bill's total and tax", () => {
    const extraction = billExtraction(
      {
        extracted_data: {
          supplier_name: "LUCKY WHOLESALE CO., LTD.",
          line_items: [
            { description: "Angkor Beer can 330ml (24-pack)", quantity: "15", unit_price: "19.5", line_total: "29250" },
            { description: "Coca-Cola can 330ml (24-pack)", quantity: "12", unit_price: "11.5", line_total: "138" },
            { description: "Kulen drinking water 500ml (24-pack)", quantity: "20", unit_price: "7.25", line_total: "145" },
            { description: "Lay's Classic 75g (box of 30)", quantity: "4", unit_price: "2700", line_total: "108" },
          ],
          tax: "68.35",
          currency: "USD",
          total_amount: "751.85",
        },
      },
      "",
    );
    expect(extraction.lines.map((line) => [line.unit_price, line.amount])).toEqual([
      [19.5, 292.5],
      [11.5, 138],
      [7.25, 145],
      [27, 108],
    ]);
    expect(extraction.tax_rate).toBe(10);
  });

  test("lines that do not add up to the total in any reading are left as read", () => {
    const lines = [{ description: "Odd", quantity: 3, unit_price: 7, amount: 50 }];
    expect(checkLines(lines, 999)).toEqual(lines);
    expect(checkLines(lines, null)).toEqual(lines);
  });
});

test.describe("POST /ai/voice/invoice-draft → invoice form", () => {
  const customers = ["Sokha Coffee House", "Lucky Mini Market", "Riverside Guesthouse"];
  const items = ["Iced Coffee Bottle 250ml", "Pringles Original 107g", "Angkor Beer Can 330ml"];
  const same = (name: string) => name;

  test("a misheard customer and a short item name find the right records", () => {
    expect(bestMatch("Sokka Coffee House", customers, same)).toBe("Sokha Coffee House");
    expect(bestMatch("iced coffee", items, same)).toBe("Iced Coffee Bottle 250ml");
    expect(bestMatch("Pringles", items, same)).toBe("Pringles Original 107g");
  });

  test("a name like nothing on file matches nothing, so the user picks it", () => {
    expect(bestMatch("Golden Dragon Hotel", customers, same)).toBeUndefined();
    expect(bestMatch("", customers, same)).toBeUndefined();
  });
});

test.describe("chart axis labels", () => {
  test("ticks keep their first decimal instead of rounding 1,500 to $2k", () => {
    expect(shortMoney(0)).toBe("$0");
    expect(shortMoney(250)).toBe("$250");
    expect(shortMoney(1500)).toBe("$1.5k");
    expect(shortMoney(6000)).toBe("$6k");
    expect(shortMoney(-800)).toBe("-$800");
    expect(shortMoney(2_500_000, "៛")).toBe("៛2.5M");
  });
});

// Plan §3 of the receipts feature: the finance-service answers as the contract writes them (snake_case, the receipt
// object, money as JSON numbers), read into what the receipt screens use.
const receiptObject = {
  receipt_id: "3f1c2b9e-0000-4000-8000-000000000001",
  receipt_code: "RCP-2026-0007",
  business_id: "b1",
  branch_id: "br-1",
  branch_name: "Phnom Penh Central",
  receipt_number: "A-1029",
  vendor_name: "Lucky Market",
  receipt_date: "2026-11-14",
  business_category_id: "cat-1",
  category_name: "Supplies",
  financial_account_id: "acc-1",
  account_name: "Cash till USD",
  subtotal: 10,
  tax_rate: 10,
  tax_amount: 1,
  original_amount: 11,
  original_currency: "USD",
  exchange_rate: null,
  usd_equivalent: null,
  status: "NEEDS_REVIEW",
  duplicate_of_transaction_id: null,
  duplicate_of_receipt_id: null,
  transaction_id: null,
  reversal_reason: null,
  document_id: "doc-1",
  created_by_user_id: "u-1",
  created_at: "2026-11-15T03:00:00",
  updated_at: "2026-11-15T03:00:00",
};

const receiptDetailBody = {
  ...receiptObject,
  lines: [
    { receipt_line_id: "l-2", description: "Tape", quantity: 2, unit_price: 0.5, amount: 1, line_order: 2 },
    { receipt_line_id: "l-1", description: "Rice 5kg", quantity: 1, unit_price: 10, amount: 10, line_order: 1 },
  ],
  document: { document_id: "doc-1", file_name: "lucky.jpg", content_type: "image/jpeg", size_bytes: 120_000 },
  extraction: { review_status: "NEEDS_REVIEW", vendor_name: { value: "Lucky Market", confidence: 0.95, source_text: "LUCKY MARKET" } },
  transaction_reference: null,
  reconciliation_state: null,
  duplicate_match_scope: null,
  history: [
    { change_log_id: "h-2", action: "UPDATED", previous_value: '{"vendor_name":"Lucky"}', new_value: '{"vendor_name":"Lucky Market"}', change_at: "2026-11-15T04:00:00", user_id: "u-1" },
    { change_log_id: "h-1", action: "CREATED", previous_value: null, new_value: "{}", change_at: "2026-11-15T03:00:00", user_id: "u-1" },
  ],
};

test.describe("GET /financial-records/receipts → receipts list", () => {
  test("RCT-R30 the page keeps its paging and every row is read as a receipt", () => {
    const page = normalizeReceiptPage({ items: [receiptObject, { ...receiptObject, receipt_id: "r-2", receipt_code: "RCP-2026-0008" }], page: 0, size: 20, total_elements: 41, total_pages: 3 });
    expect(page).toMatchObject({ page: 0, size: 20, total_elements: 41, total_pages: 3 });
    expect(page.items.map((row) => row.receipt_code)).toEqual(["RCP-2026-0007", "RCP-2026-0008"]);
  });

  test("RCT-R30 a list answer with no items is refused rather than shown as empty", () => {
    expect(() => normalizeReceiptPage({ page: 0 })).toThrow();
    expect(normalizeReceiptPage({ items: [], page: 0, size: 20, total_elements: 0, total_pages: 0 }).items).toEqual([]);
  });

  test("RCT-R32 a row has the code, vendor, date, category, account, total with currency, USD and status; USD is null until posted", () => {
    const row = normalizeReceipt(receiptObject);
    expect(row).toMatchObject({
      receipt_code: "RCP-2026-0007",
      vendor_name: "Lucky Market",
      receipt_date: "2026-11-14",
      category_name: "Supplies",
      account_name: "Cash till USD",
      original_amount: 11,
      original_currency: "USD",
      usd_equivalent: null,
      exchange_rate: null,
      status: "NEEDS_REVIEW",
      branch_name: "Phnom Penh Central",
    });
    const posted = normalizeReceipt({ ...receiptObject, status: "POSTED", transaction_id: "t-1", exchange_rate: 4100, usd_equivalent: 11 });
    expect(posted).toMatchObject({ status: "POSTED", transaction_id: "t-1", exchange_rate: 4100, usd_equivalent: 11 });
  });

  test("RCT-R32 a receipt typed in with nothing but its code is still a row: every other field is null, not invented", () => {
    const bare = normalizeReceipt({ receipt_id: "r", receipt_code: "RCP-2026-0001", business_id: "b1", status: "NEEDS_REVIEW", created_by_user_id: "u", created_at: "2026-11-15T03:00:00", updated_at: "2026-11-15T03:00:00" });
    expect(bare).toMatchObject({ vendor_name: null, receipt_date: null, original_amount: null, original_currency: null, branch_id: null, usd_equivalent: null, document_id: null });
  });

  test("RCT-R32 a status or currency the contract does not have is refused", () => {
    expect(() => normalizeReceipt({ ...receiptObject, status: "DISCARDED" })).toThrow();
    expect(() => normalizeReceipt({ ...receiptObject, original_currency: "EUR" })).toThrow();
    expect(() => normalizeReceipt({ ...receiptObject, receipt_id: undefined })).toThrow();
  });
});

test.describe("GET /financial-records/receipts/summary → the four cards", () => {
  test("RCT-R33 the counts and the USD totals of the cards are read as sent", () => {
    expect(
      normalizeReceiptSummary({
        posted_this_month: { count: 12, usd_total: 842.5 },
        possible_duplicate: { count: 2, usd_total: 61 },
        needs_review: { count: 5 },
        waiting_to_reconcile: { count: 3 },
      }),
    ).toEqual({
      posted_this_month: { count: 12, usd_total: 842.5 },
      possible_duplicate: { count: 2, usd_total: 61 },
      needs_review: { count: 5 },
      waiting_to_reconcile: { count: 3 },
    });
  });

  test("RCT-E33 a null possible_duplicate usd_total stays null, with its count, and is never turned into 0", () => {
    const summary = normalizeReceiptSummary({
      posted_this_month: { count: 4, usd_total: 120.4 },
      possible_duplicate: { count: 2, usd_total: null },
      needs_review: { count: 1 },
      waiting_to_reconcile: { count: 0 },
    });
    expect(summary.possible_duplicate).toEqual({ count: 2, usd_total: null });
    expect(summary.posted_this_month).toEqual({ count: 4, usd_total: 120.4 });
    // A missing total is the same as null
    expect(normalizeReceiptSummary({ posted_this_month: { count: 0, usd_total: 0 }, possible_duplicate: { count: 1 }, needs_review: { count: 0 }, waiting_to_reconcile: { count: 0 } }).possible_duplicate.usd_total).toBeNull();
    // A real zero is still a zero
    expect(normalizeReceiptSummary({ posted_this_month: { count: 0, usd_total: 0 }, possible_duplicate: { count: 0, usd_total: 0 }, needs_review: { count: 0 }, waiting_to_reconcile: { count: 0 } }).possible_duplicate.usd_total).toBe(0);
  });

  test("RCT-R33 nothing in scope is all zeros (RCT-E16)", () => {
    const zero = normalizeReceiptSummary({ posted_this_month: { count: 0, usd_total: 0 }, possible_duplicate: { count: 0, usd_total: 0 }, needs_review: { count: 0 }, waiting_to_reconcile: { count: 0 } });
    expect(zero.posted_this_month).toEqual({ count: 0, usd_total: 0 });
    expect(zero.needs_review.count).toBe(0);
    expect(() => normalizeReceiptSummary({ posted_this_month: { count: 1 } })).toThrow();
  });
});

test.describe("GET /financial-records/receipts/{id} → receipt detail", () => {
  test("RCT-R55 the detail has the lines in order, the file's name, type and size, and the history newest first", () => {
    const detail = normalizeReceiptDetail(receiptDetailBody);
    expect(detail.lines.map((line) => line.line_order)).toEqual([1, 2]);
    expect(detail.lines[0]).toMatchObject({ description: "Rice 5kg", quantity: 1, unit_price: 10, amount: 10 });
    expect(detail.document).toEqual({ document_id: "doc-1", file_name: "lucky.jpg", content_type: "image/jpeg", size_bytes: 120_000 });
    expect(detail.history.map((entry) => entry.action)).toEqual(["UPDATED", "CREATED"]);
    expect(detail.extraction).toMatchObject({ vendor_name: { value: "Lucky Market" } });
    expect(detail.transaction_reference).toBeNull();
    expect(detail.reconciliation_state).toBeNull();
  });

  test("RCT-R55 a posted receipt has its transaction reference and RCT-R40 its reconciliation state", () => {
    const detail = normalizeReceiptDetail({ ...receiptDetailBody, status: "POSTED", transaction_id: "t-1", transaction_reference: "EXP-0042", reconciliation_state: "WAITING" });
    expect(detail.transaction_reference).toBe("EXP-0042");
    expect(detail.reconciliation_state).toBe("WAITING");
    expect(normalizeReceiptDetail({ ...receiptDetailBody, status: "POSTED", reconciliation_state: "NOTHING_TO_RECONCILE" }).reconciliation_state).toBe("NOTHING_TO_RECONCILE");
  });

  test("RCT-R55 a reversed receipt has its reason and its transaction reference, and no reconciliation state", () => {
    const detail = normalizeReceiptDetail({
      ...receiptDetailBody,
      status: "REVERSED",
      transaction_id: "t-1",
      reversal_reason: "Entered twice",
      transaction_reference: "EXP-0042",
      reconciliation_state: null,
      history: [
        { change_log_id: "h-3", action: "REVERSED", previous_value: null, new_value: "Entered twice", change_at: "2026-11-16T04:00:00", user_id: "u-1" },
        ...receiptDetailBody.history,
      ],
    });
    expect(detail).toMatchObject({ status: "REVERSED", transaction_id: "t-1", reversal_reason: "Entered twice", transaction_reference: "EXP-0042", reconciliation_state: null });
    expect(detail.history[0]).toMatchObject({ action: "REVERSED", new_value: "Entered twice" });
  });

  test("RCT-R55 a receipt typed in has no document and no extraction", () => {
    const detail = normalizeReceiptDetail({ ...receiptDetailBody, document_id: null, document: null, extraction: null, lines: [] });
    expect(detail.document).toBeNull();
    expect(detail.extraction).toBeNull();
    expect(detail.lines).toEqual([]);
  });

  test("RCT-R55 an extraction that is not an object is refused", () => {
    expect(() => normalizeReceiptDetail({ ...receiptDetailBody, extraction: "text" })).toThrow();
    expect(() => normalizeReceiptDetail({ ...receiptDetailBody, extraction: [] })).toThrow();
  });

  test("RCT-R46 a manager's detail keeps both match ids null and the scope OTHER_BRANCH, so nothing of the match can be shown", () => {
    const detail = normalizeReceiptDetail({ ...receiptDetailBody, status: "POSSIBLE_DUPLICATE", duplicate_of_transaction_id: null, duplicate_of_receipt_id: null, duplicate_match_scope: "OTHER_BRANCH" });
    expect(detail.status).toBe("POSSIBLE_DUPLICATE");
    expect(detail.duplicate_match_scope).toBe("OTHER_BRANCH");
    expect(detail.duplicate_of_transaction_id).toBeNull();
    expect(detail.duplicate_of_receipt_id).toBeNull();
  });

  test("RCT-R46 a manager's history rows keep a duplicate id the server redacted as null, and read as sent", () => {
    const detail = normalizeReceiptDetail({
      ...receiptDetailBody,
      history: [{ change_log_id: "h-4", action: "UPDATED", previous_value: '{"status":"NEEDS_REVIEW","duplicate_of_transaction_id":null}', new_value: '{"status":"POSSIBLE_DUPLICATE","duplicate_of_transaction_id":null}', change_at: "2026-11-15T05:00:00", user_id: "u-1" }],
    });
    expect(detail.history[0].new_value).toBe('{"status":"POSSIBLE_DUPLICATE","duplicate_of_transaction_id":null}');
  });

  test("RCT-R46 an owner's detail keeps the match id and the scope SAME_SCOPE", () => {
    const detail = normalizeReceiptDetail({ ...receiptDetailBody, status: "POSSIBLE_DUPLICATE", duplicate_of_transaction_id: "t-9", duplicate_match_scope: "SAME_SCOPE" });
    expect(detail.duplicate_of_transaction_id).toBe("t-9");
    expect(detail.duplicate_match_scope).toBe("SAME_SCOPE");
  });

  test("RCT-R55 the object a save answers with carries its lines, and a PUT or post answer is read the same way", () => {
    const saved = normalizeReceiptWithLines({ ...receiptObject, lines: [{ receipt_line_id: "l-1", description: "Rice", quantity: 1, unit_price: 10, amount: 10, line_order: 1 }] });
    expect(saved.lines).toHaveLength(1);
    expect(normalizeReceiptWithLines(receiptObject).lines).toEqual([]);
  });
});

test.describe("GET /financial-records/receipts/{id}/document and error data", () => {
  test("RCT-R35 the link has its url and when it stops working", () => {
    expect(normalizeDocumentLink({ url: "https://files.example/x?sig=1", expires_at: "2026-11-15T03:15:00Z" })).toEqual({ url: "https://files.example/x?sig=1", expires_at: "2026-11-15T03:15:00Z" });
    expect(() => normalizeDocumentLink({ expires_at: "x" })).toThrow();
  });

  test("RCT-R60 the problems of a VALIDATION_FAILED and a RECEIPT_INCOMPLETE answer are read per field, anything else gives none", () => {
    expect(readProblems([{ field: "lines[3].quantity", problem: "NEGATIVE", message: "lines[3].quantity is 0 or more" }, { field: "vendor_name", problem: "REQUIRED" }])).toEqual([
      { field: "lines[3].quantity", problem: "NEGATIVE", message: "lines[3].quantity is 0 or more" },
      { field: "vendor_name", problem: "REQUIRED" },
    ]);
    expect(readProblems(null)).toEqual([]);
    expect(readProblems({ field: "x" })).toEqual([]);
    expect(readProblems([{ field: 1 }, "x"])).toEqual([]);
  });
});

// v6: the answers a save can be refused with, as the plan's §3 writes them (the envelope's `code`, `message` and `data`)
const branchInactive = (message: string) => ({ success: false, code: "BRANCH_INACTIVE", message, data: null, timestamp: "2026-11-17T03:00:00" });

test.describe("a save refused for its branch, or for a malformed query", () => {
  test("RCT-R59 a turned-off branch is refused with M31 for an owner, and its text is the server's", () => {
    const answer = branchInactive("'Kampot Branch' is turned off. Pick another branch or account.");
    expect(answer.code).toBe("BRANCH_INACTIVE");
    expect(answer.message).toBe(receiptMessages.branchOff.replace("{branch}", "Kampot Branch"));
    // The owner's branch picker field, or "Paid from" when the account gave the branch
    expect(refusedField(answer.code, { branchFromAccount: false })).toBe("branch_id");
    expect(refusedField(answer.code, { branchFromAccount: true })).toBe("financial_account_id");
  });

  test("RCT-R59 a manager whose branch is turned off gets M32, on the branch field", () => {
    const answer = branchInactive("Your branch is turned off. Ask the owner to turn it on.");
    expect(answer.message).toBe(receiptMessages.branchOffManager);
    expect(refusedField(answer.code, { branchFromAccount: false })).toBe("branch_id");
    // No data to read problems from: the message is the whole answer
    expect(readProblems(answer.data)).toEqual([]);
  });

  test("RCT-R60 the stored text is trimmed by the server: a vendor of only spaces comes back null, and a trimmed one as it is", () => {
    expect(normalizeReceipt({ ...receiptObject, vendor_name: "Lucky Market", receipt_number: null }).vendor_name).toBe("Lucky Market");
    expect(normalizeReceipt({ ...receiptObject, vendor_name: null, receipt_number: null })).toMatchObject({ vendor_name: null, receipt_number: null });
  });

  test("RCT-R63 a 400 INVALID query error is read as a field problem with the server's text, and shows apart from the form's fields", () => {
    const data = [{ field: "status", problem: "INVALID", message: "status isn't a valid status" }];
    const problems = readProblems(data);
    expect(problems).toEqual([{ field: "status", problem: "INVALID", message: "status isn't a valid status" }]);
    expect(problemMessage(problems[0])).toBe("status isn't a valid status");
    // a query field is none of the form's fields: it is the list's own error
    expect(formErrors(problems, blankValues("br-1")).other).toEqual(["status isn't a valid status"]);
    // the server's own list is never map-shaped: a map gives no problems
    expect(readProblems({ status: "INVALID" })).toEqual([]);
  });
});

test.describe("Session cookies", () => {
  const accessSeconds = (expiresIn: number) =>
    sessionCookies({ access_token: "a", refresh_token: "r", expires_in: expiresIn, refresh_expires_in: 1800 })[0].maxAge;

  test("the access cookie ends while a two-minute voice note or Advisor answer can still finish", () => {
    // Seen live: "The access token has expired" after a 68-second transcription (5-minute tokens)
    expect(accessSeconds(300)).toBe(150);
    expect(accessSeconds(3600)).toBe(3450);
    expect(accessSeconds(60)).toBe(30);
    expect(accessSeconds(1)).toBe(1);
  });
});

test.describe("Stored file links", () => {
  const GATEWAY = "https://api.camfinsight.site";
  const STORAGE = "http://rustfs:9000";

  test("a link signed for the storage host is read through the proxy, whatever its scheme", () => {
    // Seen live: the business logo came back as https://rustfs:9000/... and the browser could not resolve rustfs
    const signed = "https://rustfs:9000/ledgervision/identity/logo.png?X-Amz-Signature=abc";
    expect(storageProxyPath(signed, GATEWAY, STORAGE)).toBe("/api/storage/ledgervision/identity/logo.png?X-Amz-Signature=abc");
    expect(storageProxyPath(signed, GATEWAY, "")).toBe("/api/storage/ledgervision/identity/logo.png?X-Amz-Signature=abc");
    expect(storageProxyPath(`${GATEWAY}/files/a.pdf`, GATEWAY, STORAGE)).toBe("/api/storage/files/a.pdf");
  });

  test("public links, keys and nothing are left alone", () => {
    expect(storageProxyPath("https://cdn.shopify.com/a.png", GATEWAY, STORAGE)).toBe("https://cdn.shopify.com/a.png");
    expect(storageProxyPath("http://localhost:9000/a.png", GATEWAY, STORAGE)).toBe("http://localhost:9000/a.png");
    expect(storageProxyPath("identity/logo.png", GATEWAY, STORAGE)).toBe("identity/logo.png");
    expect(storageProxyPath("  ", GATEWAY, STORAGE)).toBeNull();
    expect(storageProxyPath(null, GATEWAY, STORAGE)).toBeNull();
  });
});
