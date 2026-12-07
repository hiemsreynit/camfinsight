"use server";

import { revalidatePath } from "next/cache";
import { ApiError } from "@/lib/api/client";
import { getAiJob, type AiJob, type VoiceInvoiceDraft, type VoiceLanguage, type VoiceTranscription } from "@/lib/api/voice";
import {
  checkCustomerDuplicate,
  createCustomer,
  deleteCustomer,
  getCustomer,
  getCustomerActivity,
  getCustomerInvoices,
  getCustomerPayments,
  listCustomers,
  setCustomerStatus,
  updateCustomer,
  type CheckDuplicateQuery,
  type CreateCustomerRequest,
  type Customer,
  type CustomerActivityItem,
  type DuplicateMatchResult,
  type ListCustomersQuery,
  type UpdateCustomerRequest,
} from "@/lib/api/customers";
import type { Invoice } from "@/lib/types/invoices";
import type { Payment } from "@/lib/types/payments";
import {
  cancelInvoice,
  createInvoice,
  deleteInvoice,
  getInvoice,
  getInvoiceHistory,
  getInvoiceSendCheck,
  getInvoiceTemplate,
  getInvoicesSummary,
  getItemSalesSummary,
  getNextInvoiceNumber,
  getSale,
  getSalesOverview,
  getSalesSummary,
  listInvoices,
  listItemSales,
  listSales,
  listSalesPayments,
  recordInvoicePayment,
  recordSale,
  downloadInvoicePdf,
  remindInvoice,
  resendInvoice,
  reverseInvoicePayment,
  refundInvoiceOverpayment,
  reverseSale,
  sendInvoice,
  sendInvoiceReceipt,
  setInvoiceTemplate,
  updateInvoice,
  type CancelInvoiceRequest,
  type InvoiceListResponse,
  type InvoiceRequest,
  type InvoiceTemplateName,
  type ItemSalesSummaryParams,
  type ListInvoicesParams,
  type ListItemSalesParams,
  type ListSalesParams,
  type ListSalesPaymentsParams,
  type PaymentRow,
  type PageResponse as SalesPageResponse,
  type PaymentRequest,
  type ReversePaymentRequest,
  type ReverseSaleRequest,
  type SaleRequest,
  type SalesOverviewParams,
  type SalesSummaryParams,
  type SendInvoiceRequest,
  type SendReceiptRequest,
} from "@/lib/api/sales";
import {
  draftInvoiceFromVoiceText,
  transcribeVoiceNote,
  type VoiceTextDraftRequest,
} from "@/lib/api/voice";
import { messages } from "./content";

export type ActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; code: string; message: string; data?: unknown };

async function answer<T>(call: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await call() };
  } catch (error) {
    if (error instanceof ApiError && error.status >= 400 && error.status < 500) {
      return { ok: false, code: error.code, message: error.message, data: error.data };
    }
    if (error instanceof ApiError && error.code === "DEPENDENCY_UNAVAILABLE") {
      return { ok: false, code: error.code, message: error.message };
    }
    return { ok: false, code: "UNAVAILABLE", message: messages.loadFailed };
  }
}

// ---- Sales Management — Invoices (15 FRONTEND operations) -----------------------------------------------

export async function getInvoiceAction(invoiceId: string) {
  return answer(() => getInvoice(invoiceId));
}

export async function updateInvoiceAction(invoiceId: string, body: InvoiceRequest) {
  return answer(() => updateInvoice(invoiceId, body));
}

export async function deleteInvoiceAction(invoiceId: string) {
  return answer(() => deleteInvoice(invoiceId));
}

export async function listInvoicesAction(params?: ListInvoicesParams): Promise<ActionResult<InvoiceListResponse>> {
  return answer(() => listInvoices(params));
}

export async function createInvoiceAction(body: InvoiceRequest) {
  return answer(() => createInvoice(body));
}

export async function sendInvoiceAction(invoiceId: string, body: SendInvoiceRequest) {
  return answer(() => sendInvoice(invoiceId, body));
}

export async function getInvoiceTemplateAction() {
  return answer(() => getInvoiceTemplate());
}

/** Owner only: a manager's attempt is refused by the service and ignored by the page */
export async function setInvoiceTemplateAction(template: InvoiceTemplateName) {
  return answer(() => setInvoiceTemplate(template));
}

/** The PDF as base64: a server action can't hand bytes to the browser */
export async function downloadInvoicePdfAction(invoiceId: string) {
  return answer(async () => Buffer.from(await downloadInvoicePdf(invoiceId)).toString("base64"));
}

export async function resendInvoiceAction(invoiceId: string) {
  return answer(() => resendInvoice(invoiceId));
}

export async function remindInvoiceAction(invoiceId: string) {
  return answer(() => remindInvoice(invoiceId));
}

export async function sendInvoiceReceiptAction(invoiceId: string, body: SendReceiptRequest) {
  return answer(() => sendInvoiceReceipt(invoiceId, body));
}

export async function recordInvoicePaymentAction(invoiceId: string, body: PaymentRequest) {
  return answer(() => recordInvoicePayment(invoiceId, body));
}

export async function refundOverpaymentAction(invoiceId: string, financialAccountId: string) {
  return answer(() => refundInvoiceOverpayment(invoiceId, { financial_account_id: financialAccountId }));
}

export async function reverseInvoicePaymentAction(
  invoiceId: string,
  paymentId: string,
  body: ReversePaymentRequest,
) {
  return answer(() => reverseInvoicePayment(invoiceId, paymentId, body));
}

export async function cancelInvoiceAction(invoiceId: string, body: CancelInvoiceRequest) {
  return answer(() => cancelInvoice(invoiceId, body));
}

export async function getInvoiceSendCheckAction(invoiceId: string) {
  return answer(() => getInvoiceSendCheck(invoiceId));
}

export async function getInvoiceHistoryAction(invoiceId: string) {
  return answer(() => getInvoiceHistory(invoiceId));
}

export async function getInvoicesSummaryAction(branchId?: string | null) {
  return answer(() => getInvoicesSummary(branchId));
}

export async function getNextInvoiceNumberAction() {
  return answer(() => getNextInvoiceNumber());
}

// ---- Sales Management — Sales Overview and Sales (9 FRONTEND operations) --------------------------------

export async function getSalesOverviewAction(params?: SalesOverviewParams) {
  return answer(() => getSalesOverview(params));
}

export async function listSalesAction(params?: ListSalesParams) {
  return answer(() => listSales(params));
}

export async function recordSaleAction(body: SaleRequest) {
  return answer(() => recordSale(body));
}

export async function reverseSaleAction(saleId: string, body: ReverseSaleRequest) {
  return answer(() => reverseSale(saleId, body));
}

export async function getSaleAction(saleId: string) {
  return answer(() => getSale(saleId));
}

export async function getSalesSummaryAction(params?: SalesSummaryParams) {
  return answer(() => getSalesSummary(params));
}

export async function listSalesPaymentsAction(params?: ListSalesPaymentsParams): Promise<ActionResult<SalesPageResponse<PaymentRow>>> {
  return answer(() => listSalesPayments(params));
}

export async function listItemSalesAction(params?: ListItemSalesParams) {
  return answer(() => listItemSales(params));
}

export async function getItemSalesSummaryAction(params?: ItemSalesSummaryParams) {
  return answer(() => getItemSalesSummary(params));
}

// ---- Voice-to-Invoice (2 FRONTEND operations) -----------------------------------------------------------

export async function transcribeVoiceNoteAction(formData: FormData) {
  return answer(() => transcribeVoiceNote(formData));
}

export async function draftInvoiceFromVoiceTextAction(body: VoiceTextDraftRequest) {
  return answer(() => draftInvoiceFromVoiceText(body));
}

// ---- Customer Operations (10 FRONTEND operations) ------------------------------------------------------

export async function listCustomersAction(query: ListCustomersQuery = {}): Promise<ActionResult<Customer[]>> {
  return answer(() => listCustomers(query));
}

export async function getCustomerAction(customerId: string): Promise<ActionResult<Customer>> {
  return answer(() => getCustomer(customerId));
}

export async function createCustomerAction(
  body: CreateCustomerRequest,
  force = false,
): Promise<ActionResult<Customer>> {
  const result = await answer(() => createCustomer(body, force));
  if (result.ok) {
    revalidatePath("/sales/customers");
    revalidatePath("/sales/invoices");
  }
  return result;
}

export async function updateCustomerAction(
  customerId: string,
  body: UpdateCustomerRequest,
): Promise<ActionResult<Customer>> {
  const result = await answer(() => updateCustomer(customerId, body));
  if (result.ok) {
    revalidatePath("/sales/customers");
    revalidatePath(`/sales/customers/${customerId}`);
    revalidatePath("/sales/invoices");
  }
  return result;
}

export async function deleteCustomerAction(customerId: string): Promise<ActionResult<{ success: boolean }>> {
  const result = await answer(() => deleteCustomer(customerId));
  if (result.ok) {
    revalidatePath("/sales/customers");
    revalidatePath(`/sales/customers/${customerId}`);
    revalidatePath("/sales/invoices");
  }
  return result;
}

export async function setCustomerStatusAction(
  customerId: string,
  isActive: boolean,
): Promise<ActionResult<Customer>> {
  const result = await answer(() => setCustomerStatus(customerId, isActive));
  if (result.ok) {
    revalidatePath("/sales/customers");
    revalidatePath(`/sales/customers/${customerId}`);
    revalidatePath("/sales/invoices");
  }
  return result;
}

export async function getCustomerPaymentsAction(customerId: string): Promise<ActionResult<Payment[]>> {
  return answer(() => getCustomerPayments(customerId));
}

export async function getCustomerInvoicesAction(customerId: string): Promise<ActionResult<Invoice[]>> {
  return answer(() => getCustomerInvoices(customerId));
}

export async function getCustomerActivityAction(
  customerId: string,
): Promise<ActionResult<CustomerActivityItem[]>> {
  return answer(() => getCustomerActivity(customerId));
}

export async function checkCustomerDuplicateAction(
  query: CheckDuplicateQuery,
): Promise<ActionResult<DuplicateMatchResult>> {
  return answer(() => checkCustomerDuplicate(query));
}



// ---- Voice invoice ----------------------------------------------------------------------------------------

const VOICE_POLL_MS = 1500;
const VOICE_WAIT_MS = 120_000;

/** Waits for an AI job to finish; a failed, cancelled or too slow job is an error the form can show */
async function finished<T>(jobId: string): Promise<T> {
  const until = Date.now() + VOICE_WAIT_MS;
  while (Date.now() < until) {
    const job: AiJob<T> = await getAiJob<T>(jobId);
    if (job.status === "succeeded" && job.result) return job.result;
    if (job.status === "failed" || job.status === "cancelled") {
      const message = typeof job.error === "string" ? job.error : job.error?.message;
      throw new ApiError(422, "VOICE_FAILED", message || "The voice note could not be read.");
    }
    await new Promise((resolve) => setTimeout(resolve, VOICE_POLL_MS));
  }
  throw new ApiError(504, "VOICE_TIMEOUT", "Reading the voice note took too long. Try a shorter recording.");
}

/**
 * Voice to invoice, step 1: the AI service transcribes the voice note (a background job; the form data holds `file`
 * and, when chosen, `language` km or en). Nothing is drafted or saved.
 */
export async function voiceTranscribeAction(formData: FormData): Promise<ActionResult<VoiceTranscription>> {
  return answer(async () => {
    const heard = await finished<VoiceTranscription>((await transcribeVoiceNote(formData)).job_id);
    return { text: heard.text, language: heard.language ?? null, language_uncertain: heard.language_uncertain ?? false };
  });
}

/** Voice to invoice, step 2: the AI service drafts an invoice from the (checked) transcript. Nothing is saved. */
export async function voiceDraftFromTextAction(text: string, language: VoiceLanguage | null): Promise<ActionResult<VoiceInvoiceDraft>> {
  return answer(async () => finished<VoiceInvoiceDraft>((await draftInvoiceFromVoiceText({ text, language })).job_id));
}
