"use server";

import { revalidatePath } from "next/cache";
import { ApiError } from "@/lib/api/client";
import {
  listFinancialCategories,
  getFinancialCategory,
  createFinancialCategory,
  updateFinancialCategory,
  deleteFinancialCategory,
  activateFinancialCategory,
  deactivateFinancialCategory,
  requestFinancialCategory,
  normalizeCategory,
  normalizeCategoryDetail,
  uploadAttachment,
  getAttachmentUrl,
  listBills,
  getBill,
  createBill,
  updateBill,
  deleteBill,
  confirmBill,
  cancelBill,
  getBillHistory,
  getSuppliers,
  recordBillPayment,
  listPaymentCandidates,
  updateBillPayment,
  reverseBillPayment,
  listReconciliations,
  getReconciliation,
  createReconciliation,
  updateReconciliation,
  submitReconciliation,
  signOffReconciliation,
  returnReconciliation,
  normalizeReconciliation,
  ocrPaymentSlip,
  extractReceipt,
  draftBillFromAi,
  listReceipts,
  getReceiptSummary,
  getReceipt,
  getReceiptDocumentUrl,
  createReceipt,
  updateReceipt,
  postReceipt,
  markNotDuplicate,
  discardReceipt,
  reverseReceipt,
  type ListReceiptsParams,
  type ReceiptResult,
  type AttachmentUploadResponse,
  type AttachmentUrlQuery,
  type AttachmentUrlResponse,
  type CreateBillRequest,
  type UpdateBillRequest,
  type RecordBillPaymentRequest,
  type UpdateBillPaymentRequest,
  type ReverseBillPaymentRequest,
  type CancelBillRequest,
  type SupplierItem,
  type ListBillsParams,
  type CategoryRequest,
  type CategoryRenameRequest,
  type CategoryRequestNotification,
  type BackendCategoryType,
  type ListReconciliationsParams,
  type CreateReconciliationRequest,
  type UpdateReconciliationRequest,
  type ReturnReconciliationRequest,
  type ReconciliationResponse,
  type PaymentSlipOcrResponse,
  type ReceiptExtractionResponse,
  type BillDraftResponse,
} from "@/lib/api/financial-records";
import { listBankAccounts } from "@/lib/api/banking";
import type { FinancialCategory, FinancialCategoryDetail } from "@/lib/types/financial-categories";
import type { Bill, BillLine, BillListRow, BillPayment } from "@/lib/types/bills";
import type { RecordEvent } from "@/lib/types/record-events";
import type { Reconciliation } from "@/lib/types/reconciliations";
import type { ReceiptDetail, ReceiptInput, ReceiptPage, ReceiptSummary, ReceiptWithLines } from "@/lib/types/receipts";
import { receiptMessages } from "./content";
import { receiptFileProblem } from "./rules";
import { uploadWithReading } from "./receipt-upload-flow";

export type ActionResult<T> =
  | { ok: true; data: T; /** The server's own text of the result, for the toasts that show it word for word */ message?: string }
  | { ok: false; code: string; message: string; data?: unknown; status: number };

async function runAction<T>(call: () => Promise<T>, pathsToRevalidate: string[] = []): Promise<ActionResult<T>> {
  try {
    const data = await call();
    for (const p of pathsToRevalidate) revalidatePath(p);
    return { ok: true, data };
  } catch (error) {
    if (error instanceof ApiError) {
      return {
        ok: false,
        code: error.code,
        message: error.message,
        data: error.data,
        status: error.status ?? 400,
      };
    }
    return {
      ok: false,
      code: "UNEXPECTED_ERROR",
      // A non-API error is a programming or runtime fault: its text is not for the user
      message: "We couldn't complete this request. Please try again.",
      status: 500,
    };
  }
}

export async function listFinancialCategoriesAction(params?: {
  type?: BackendCategoryType;
  status?: "ACTIVE" | "INACTIVE";
}): Promise<ActionResult<FinancialCategory[]>> {
  return runAction(async () => {
    const rawList = await listFinancialCategories(params);
    return rawList.map((cat, index) => normalizeCategory(cat, index));
  });
}

export async function getFinancialCategoryAction(categoryId: string, month?: string): Promise<ActionResult<FinancialCategoryDetail>> {
  return runAction(async () => {
    const raw = await getFinancialCategory(categoryId, month);
    return normalizeCategoryDetail(raw);
  });
}

export async function createFinancialCategoryAction(
  body: CategoryRequest,
): Promise<ActionResult<FinancialCategory>> {
  return runAction(
    async () => {
      const raw = await createFinancialCategory(body);
      return normalizeCategory(raw);
    },
    ["/financial-records/categories", "/financial-records/bills", "/financial-records/transactions"],
  );
}

export async function updateFinancialCategoryAction(
  categoryId: string,
  body: CategoryRenameRequest,
): Promise<ActionResult<FinancialCategory>> {
  return runAction(
    async () => {
      const raw = await updateFinancialCategory(categoryId, body);
      return normalizeCategory(raw);
    },
    ["/financial-records/categories", "/financial-records/bills", "/financial-records/transactions"],
  );
}

export async function deleteFinancialCategoryAction(categoryId: string): Promise<ActionResult<void>> {
  return runAction(
    () => deleteFinancialCategory(categoryId),
    ["/financial-records/categories", "/financial-records/bills", "/financial-records/transactions"],
  );
}

export async function activateFinancialCategoryAction(
  categoryId: string,
): Promise<ActionResult<FinancialCategory>> {
  return runAction(
    async () => {
      const raw = await activateFinancialCategory(categoryId);
      return normalizeCategory(raw);
    },
    ["/financial-records/categories"],
  );
}

export async function deactivateFinancialCategoryAction(
  categoryId: string,
): Promise<ActionResult<FinancialCategory>> {
  return runAction(
    async () => {
      const raw = await deactivateFinancialCategory(categoryId);
      return normalizeCategory(raw);
    },
    ["/financial-records/categories"],
  );
}

export async function toggleFinancialCategoryAction(
  categoryId: string,
  isActive: boolean,
): Promise<ActionResult<FinancialCategory>> {
  return runAction(
    async () => {
      const raw = isActive
        ? await activateFinancialCategory(categoryId)
        : await deactivateFinancialCategory(categoryId);
      return normalizeCategory(raw);
    },
    ["/financial-records/categories"],
  );
}

export async function requestFinancialCategoryAction(
  body: CategoryRequestNotification,
): Promise<ActionResult<void>> {
  return runAction(() => requestFinancialCategory(body), ["/financial-records/categories"]);
}

export async function uploadAttachmentAction(
  formData: FormData,
): Promise<ActionResult<AttachmentUploadResponse>> {
  return runAction(() => uploadAttachment(formData));
}

export async function getAttachmentUrlAction(
  query: AttachmentUrlQuery,
): Promise<ActionResult<AttachmentUrlResponse>> {
  return runAction(() => getAttachmentUrl(query));
}

export async function listBillsAction(
  params: ListBillsParams = {},
): Promise<ActionResult<{ bills: BillListRow[]; total: number }>> {
  return runAction(() => listBills(params));
}

export async function getBillAction(
  billId: string,
): Promise<ActionResult<{ bill: Bill; lines: BillLine[]; payments: BillPayment[]; document: unknown | null }>> {
  return runAction(() => getBill(billId));
}

export async function createBillAction(
  body: CreateBillRequest,
): Promise<ActionResult<Bill>> {
  return runAction(
    () => createBill(body),
    ["/financial-records/bills", "/financial-records/transactions"],
  );
}

export async function updateBillAction(
  billId: string,
  body: UpdateBillRequest,
): Promise<ActionResult<Bill>> {
  return runAction(
    () => updateBill(billId, body),
    ["/financial-records/bills", `/financial-records/bills/${billId}`],
  );
}

export async function deleteBillAction(billId: string): Promise<ActionResult<void>> {
  return runAction(
    () => deleteBill(billId),
    ["/financial-records/bills"],
  );
}

export async function confirmBillAction(billId: string): Promise<ActionResult<Bill>> {
  return runAction(
    () => confirmBill(billId),
    ["/financial-records/bills", `/financial-records/bills/${billId}`],
  );
}

export async function cancelBillAction(
  billId: string,
  body: CancelBillRequest,
): Promise<ActionResult<Bill>> {
  return runAction(
    () => cancelBill(billId, body),
    ["/financial-records/bills", `/financial-records/bills/${billId}`],
  );
}

export async function getBillHistoryAction(billId: string): Promise<ActionResult<RecordEvent[]>> {
  return runAction(() => getBillHistory(billId));
}

export async function getSuppliersAction(search?: string | null): Promise<ActionResult<SupplierItem[]>> {
  return runAction(() => getSuppliers(search));
}

export async function listPaymentAccountsAction() {
  return runAction(() => listBankAccounts({ status: "ACTIVE" }));
}

/** Every account of the caller's scope, an inactive one too: a receipt keeps the account that paid after it is turned off */
export async function listAccountsAction() {
  return runAction(() => listBankAccounts());
}

export async function listPaymentCandidatesAction(billId: string, financialAccountId: string) {
  return runAction(() => listPaymentCandidates(billId, financialAccountId));
}

export async function recordBillPaymentAction(
  billId: string,
  body: RecordBillPaymentRequest,
): Promise<ActionResult<BillPayment>> {
  return runAction(
    () => recordBillPayment(billId, body),
    ["/financial-records/bills", `/financial-records/bills/${billId}`, "/financial-records/transactions"],
  );
}

export async function updateBillPaymentAction(
  paymentId: string,
  body: UpdateBillPaymentRequest,
): Promise<ActionResult<BillPayment>> {
  return runAction(
    () => updateBillPayment(paymentId, body),
    ["/financial-records/bills", "/financial-records/transactions"],
  );
}

export async function reverseBillPaymentAction(
  paymentId: string,
  body: ReverseBillPaymentRequest,
): Promise<ActionResult<BillPayment>> {
  return runAction(
    () => reverseBillPayment(paymentId, body),
    ["/financial-records/bills", "/financial-records/transactions"],
  );
}

export async function listReconciliationsAction(
  params: ListReconciliationsParams = {},
): Promise<ActionResult<{ reconciliations: Reconciliation[]; raw: ReconciliationResponse[]; total: number }>> {
  return runAction(async () => {
    const res = await listReconciliations(params);
    return {
      reconciliations: res.reconciliations.map(normalizeReconciliation),
      raw: res.reconciliations,
      total: res.total,
    };
  });
}

export async function getReconciliationAction(
  reconciliationId: string,
): Promise<ActionResult<{ reconciliation: Reconciliation; raw: ReconciliationResponse }>> {
  return runAction(async () => {
    const raw = await getReconciliation(reconciliationId);
    return {
      reconciliation: normalizeReconciliation(raw),
      raw,
    };
  });
}

export async function createReconciliationAction(
  body: CreateReconciliationRequest,
): Promise<ActionResult<Reconciliation>> {
  return runAction(
    async () => {
      const raw = await createReconciliation(body);
      return normalizeReconciliation(raw);
    },
    ["/financial-records/reconciliation"],
  );
}

export async function updateReconciliationAction(
  reconciliationId: string,
  body: UpdateReconciliationRequest,
): Promise<ActionResult<Reconciliation>> {
  return runAction(
    async () => {
      const raw = await updateReconciliation(reconciliationId, body);
      return normalizeReconciliation(raw);
    },
    ["/financial-records/reconciliation", `/financial-records/reconciliation/${reconciliationId}`],
  );
}

export async function submitReconciliationAction(
  reconciliationId: string,
): Promise<ActionResult<Reconciliation>> {
  return runAction(
    async () => {
      const raw = await submitReconciliation(reconciliationId);
      return normalizeReconciliation(raw);
    },
    ["/financial-records/reconciliation", `/financial-records/reconciliation/${reconciliationId}`],
  );
}

export async function signOffReconciliationAction(
  reconciliationId: string,
): Promise<ActionResult<Reconciliation>> {
  return runAction(
    async () => {
      const raw = await signOffReconciliation(reconciliationId);
      return normalizeReconciliation(raw);
    },
    ["/financial-records/reconciliation", `/financial-records/reconciliation/${reconciliationId}`],
  );
}

export async function returnReconciliationAction(
  reconciliationId: string,
  body: ReturnReconciliationRequest | string,
): Promise<ActionResult<Reconciliation>> {
  return runAction(
    async () => {
      const payload: ReturnReconciliationRequest =
        typeof body === "string" ? { return_note: body } : body;
      const raw = await returnReconciliation(reconciliationId, payload);
      return normalizeReconciliation(raw);
    },
    ["/financial-records/reconciliation", `/financial-records/reconciliation/${reconciliationId}`],
  );
}

export async function ocrPaymentSlipAction(
  body: FormData | Record<string, unknown>,
): Promise<ActionResult<PaymentSlipOcrResponse>> {
  return runAction(() => ocrPaymentSlip(body));
}

export async function extractReceiptAction(
  body: FormData | Record<string, unknown>,
): Promise<ActionResult<ReceiptExtractionResponse>> {
  return runAction(() => extractReceipt(body));
}

export async function draftBillFromAiAction(
  body: FormData | Record<string, unknown>,
): Promise<ActionResult<BillDraftResponse>> {
  return runAction(() => draftBillFromAi(body));
}


// ---- Receipts -----------------------------------------------------------------------------------------------

/** What a receipt's change touches: the receipt pages, and the figures a posted expense moves */
const RECEIPT_PATHS = ["/financial-records/receipts"];
const LEDGER_PATHS = ["/financial-records/receipts", "/financial-records/transactions", "/banking", "/dashboard"];

export async function listReceiptsAction(params: ListReceiptsParams = {}): Promise<ActionResult<ReceiptPage>> {
  return runAction(() => listReceipts(params));
}

export async function getReceiptSummaryAction(params: { branchId?: string | null } = {}): Promise<ActionResult<ReceiptSummary>> {
  return runAction(() => getReceiptSummary(params));
}

export async function getReceiptAction(receiptId: string): Promise<ActionResult<ReceiptDetail>> {
  return runAction(() => getReceipt(receiptId));
}

export async function getReceiptDocumentUrlAction(receiptId: string): Promise<ActionResult<{ url: string; expires_at: string | null }>> {
  return runAction(() => getReceiptDocumentUrl(receiptId));
}

/** A receipt change's result: the receipt, and the server's message ("Receipt saved") when it sent one */
async function runReceiptAction(call: () => Promise<ReceiptResult>, pathsToRevalidate: string[] = []): Promise<ActionResult<ReceiptWithLines>> {
  const result = await runAction(call, pathsToRevalidate);
  if (!result.ok) return result;
  return { ok: true, data: result.data.receipt, ...(result.data.message ? { message: result.data.message } : {}) };
}

/** A receipt typed in: no file, no reading */
export async function createReceiptAction(receipt: ReceiptInput): Promise<ActionResult<ReceiptWithLines>> {
  return runReceiptAction(() => createReceipt(null, { ...receipt, extraction: null }), RECEIPT_PATHS);
}

/**
 * A receipt from a file: an image goes to AI extract and its reading fills the fields; a PDF, or an image AI could not
 * read, is saved with no reading and no fields. The file, the fields and the reading are sent in one request.
 * `branch_id` is the owner's picked branch; a manager's own branch is used by the server.
 */
export async function uploadReceiptAction(formData: FormData): Promise<ActionResult<ReceiptWithLines>> {
  const file = formData.get("file");
  if (!(file instanceof File)) return { ok: false, code: "UNSUPPORTED_FILE_TYPE", message: receiptMessages.unsupportedType, status: 415 };
  const problem = await receiptFileProblem(file);
  if (problem === "TYPE") return { ok: false, code: "UNSUPPORTED_FILE_TYPE", message: receiptMessages.unsupportedType, status: 415 };
  if (problem === "TOO_LARGE") return { ok: false, code: "FILE_TOO_LARGE", message: receiptMessages.fileTooLarge, status: 413 };
  if (problem === "NAME_TOO_LONG") return { ok: false, code: "VALIDATION_FAILED", message: "file_name is at most 255 characters", data: [{ field: "file_name", problem: "TOO_LONG" }], status: 400 };
  const branch = formData.get("branch_id");
  return runReceiptAction(
    () =>
      uploadWithReading(file, typeof branch === "string" && branch !== "" ? branch : null, {
        extract: (picked) => {
          const form = new FormData();
          form.append("file", picked as File, picked.name);
          return extractReceipt(form);
        },
        create: (picked, receipt) => createReceipt(picked as File, receipt),
      }),
    RECEIPT_PATHS,
  );
}

export async function updateReceiptAction(receiptId: string, receipt: ReceiptInput): Promise<ActionResult<ReceiptWithLines>> {
  return runReceiptAction(() => updateReceipt(receiptId, receipt), [...RECEIPT_PATHS, `/financial-records/receipts/${receiptId}`]);
}

/** The receipt is posted as an expense; the message is the server's "{receipt} is posted as {transaction}." */
export async function postReceiptAction(receiptId: string): Promise<ActionResult<ReceiptWithLines>> {
  return runReceiptAction(() => postReceipt(receiptId), [...LEDGER_PATHS, `/financial-records/receipts/${receiptId}`]);
}

export async function markNotDuplicateAction(receiptId: string): Promise<ActionResult<ReceiptWithLines>> {
  return runReceiptAction(() => markNotDuplicate(receiptId), [...RECEIPT_PATHS, `/financial-records/receipts/${receiptId}`]);
}

/** Nothing is left of the receipt; the message is the server's M17 */
export async function discardReceiptAction(receiptId: string): Promise<ActionResult<void>> {
  const result = await runAction(() => discardReceipt(receiptId), RECEIPT_PATHS);
  if (!result.ok) return result;
  return { ok: true, data: undefined, ...(result.data.message ? { message: result.data.message } : {}) };
}

export async function reverseReceiptAction(receiptId: string, reason: string): Promise<ActionResult<ReceiptWithLines>> {
  return runReceiptAction(() => reverseReceipt(receiptId, reason), [...LEDGER_PATHS, `/financial-records/receipts/${receiptId}`]);
}
