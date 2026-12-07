import "server-only";

import { api, apiWithMessage } from "./client";
import { getBusinessForViewer } from "./viewer-business";
import { normalizeStorageUrl } from "./gateway";
import type { FinancialCategory, FinancialCategoryDetail, CategoryType } from "@/lib/types/financial-categories";
import type { Bill, BillLine, BillListRow, BillPayment, BillStatus, PaymentMethod } from "@/lib/types/bills";
import type { Currency } from "@/lib/types/financial-accounts";
import type { RecordEvent } from "@/lib/types/record-events";
import type { ReceiptDetail, ReceiptInput, ReceiptPage, ReceiptSummary, ReceiptWithLines } from "@/lib/types/receipts";
import { toUsd } from "@/lib/money";
import { normalizeDocumentLink, normalizeReceiptDetail, normalizeReceiptPage, normalizeReceiptSummary, normalizeReceiptWithLines } from "./receipt-normalizers";

export const PALETTE = ["blue", "teal", "orange", "sky", "green", "pink", "grey"] as const;

export type BackendCategoryType = "INCOME" | "EXPENSE" | "TRANSFER" | "UNCATEGORIZED";

export type CategoryRequest = {
  category_name: string;
  category_type: "INCOME" | "EXPENSE";
};

export type CategoryRenameRequest = { category_name: string };

export type CategoryRequestNotification = {
  category_name: string;
  category_type: "INCOME" | "EXPENSE";
  reason?: string | null;
};

export type CategoryResponse = {
  business_category_id: string;
  category_name: string;
  category_type: BackendCategoryType;
  is_system: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

const rowsOf = <T>(data: unknown): T[] => {
  if (!data || typeof data !== "object") throw new Error("The financial records API returned an invalid list response.");
  if (Array.isArray(data)) return data;
  const obj = data as Record<string, unknown>;
  if (Array.isArray(obj.categories)) return obj.categories as T[];
  if (Array.isArray(obj.items)) return obj.items as T[];
  if (Array.isArray(obj.content)) return obj.content as T[];
  if (Array.isArray(obj.data)) return obj.data as T[];
  throw new Error("The financial records API response did not contain a list.");
};

export function normalizeCategory(raw: unknown, index = 0): FinancialCategory {
  if (!raw || typeof raw !== "object") throw new Error("The financial categories API returned an invalid category.");

  const obj = raw as Record<string, unknown>;
  const item = (obj.data && typeof obj.data === "object" && !Array.isArray(obj.data)
    ? obj.data
    : obj.category && typeof obj.category === "object"
    ? obj.category
    : obj) as Record<string, unknown>;

  const category_id = item.business_category_id ?? item.categoryId ?? item.category_id ?? item.id;
  const category_name = item.category_name ?? item.categoryName ?? item.name;
  const rawType = String(item.category_type ?? item.categoryType ?? item.type ?? "").toUpperCase();
  if (typeof category_id !== "string" || !category_id || typeof category_name !== "string" || !category_name) throw new Error("The financial categories API response is missing category identity fields.");
  if (!["INCOME", "EXPENSE", "TRANSFER", "UNCATEGORIZED"].includes(rawType)) throw new Error("The financial categories API response has an unsupported category type.");
  const category_type: CategoryType = rawType === "INCOME" ? "INCOME" : rawType === "EXPENSE" ? "EXPENSE" : "SYSTEM";
  if (typeof item.is_active !== "boolean" && typeof item.isActive !== "boolean") throw new Error("The financial categories API response is missing is_active.");
  const is_system = Boolean(item.is_system ?? item.isSystem ?? (category_type === "SYSTEM"));
  const is_active = typeof item.is_active === "boolean" ? item.is_active : item.isActive as boolean;
  const color = typeof item.color === "string" && item.color ? item.color : PALETTE[index % PALETTE.length];
  const business_id = (item.business_id ?? item.businessId ?? null) as string | null;

  return {
    category_id,
    business_id,
    category_name,
    category_type,
    color,
    is_active,
    is_system,
  };
}

export function normalizeCategoryDetail(raw: unknown, index = 0): FinancialCategoryDetail {
  if (!raw || typeof raw !== "object") throw new Error("The category detail API returned an invalid response.");
  const obj = raw as Record<string, unknown>;
  const categoryRaw = obj.category ?? obj;
  const category = normalizeCategory(categoryRaw, index);
  const month = obj.month;
  const usedInMonth = obj.used_in_month ?? obj.usedInMonth;
  const usedAllTime = obj.used_all_time ?? obj.usedAllTime;
  const ruleCount = obj.rule_count ?? obj.ruleCount;
  if (typeof month !== "string" || typeof usedInMonth !== "number" || typeof usedAllTime !== "number" || typeof ruleCount !== "number") {
    throw new Error("The category detail API response is missing its month usage or rule counts.");
  }
  return { category, month, used_in_month: usedInMonth, used_all_time: usedAllTime, rule_count: ruleCount };
}

export const listFinancialCategories = async (params?: {
  type?: BackendCategoryType;
  status?: "ACTIVE" | "INACTIVE";
}): Promise<CategoryResponse[]> => {
  const qs = new URLSearchParams();
  if (params?.type) qs.set("type", params.type);
  if (params?.status) qs.set("status", params.status);
  const q = qs.toString();
  const res = await api<unknown>(`/financial-records/categories${q ? `?${q}` : ""}`);
  return rowsOf<CategoryResponse>(res);
};

export const getFinancialCategory = (categoryId: string, month?: string) => {
  const qs = new URLSearchParams();
  if (month) qs.set("month", month);
  const query = qs.toString();
  return api<unknown>(`/financial-records/categories/${encodeURIComponent(categoryId)}${query ? `?${query}` : ""}`);
};

export const createFinancialCategory = (body: CategoryRequest) =>
  api<CategoryResponse>("/financial-records/categories", { method: "POST", body });

export const updateFinancialCategory = (categoryId: string, body: CategoryRenameRequest) =>
  api<CategoryResponse>(`/financial-records/categories/${encodeURIComponent(categoryId)}`, {
    method: "PUT",
    body,
  });

export const deleteFinancialCategory = (categoryId: string) =>
  api<void>(`/financial-records/categories/${encodeURIComponent(categoryId)}`, {
    method: "DELETE",
  });

export const activateFinancialCategory = (categoryId: string) =>
  api<CategoryResponse>(
    `/financial-records/categories/${encodeURIComponent(categoryId)}/activate`,
    { method: "PATCH" },
  );

export const deactivateFinancialCategory = (categoryId: string) =>
  api<CategoryResponse>(
    `/financial-records/categories/${encodeURIComponent(categoryId)}/deactivate`,
    { method: "PATCH" },
  );

export const requestFinancialCategory = (body: CategoryRequestNotification) =>
  api<void>("/financial-records/categories/request", { method: "POST", body });

export type AttachmentUploadResponse = {
  attachment: string;
  url?: string;
};

export type AttachmentUrlQuery = {
  key: string;
};

export type AttachmentUrlResponse = {
  attachment: string;
  url: string;
};

export const uploadAttachment = async (formData: FormData): Promise<AttachmentUploadResponse> => {
  const res = await api<AttachmentUploadResponse>("/financial-records/attachments", {
    method: "POST",
    body: formData,
  });
  return {
    ...res,
    url: normalizeStorageUrl(res.url) ?? res.url,
  };
};

export const getAttachmentUrl = async (query: AttachmentUrlQuery): Promise<AttachmentUrlResponse> => {
  const qs = new URLSearchParams();
  qs.set("key", query.key);
  const q = qs.toString();
  const res = await api<AttachmentUrlResponse>(`/financial-records/attachments/url${q ? `?${q}` : ""}`);
  return {
    ...res,
    url: normalizeStorageUrl(res.url) ?? res.url,
  };
};

export type BillLineRequest = {
  description: string;
  quantity: number;
  unit_price: number;
};

export type CreateBillRequest = {
  branch_id?: string | null;
  supplier_name: string;
  bill_number?: string | null;
  bill_date?: string | null;
  due_date?: string | null;
  business_category_id: string | null;
  tax: number;
  currency: Currency;
  line_items: BillLineRequest[];
  confirm: boolean;
  attachment?: string | null;
};

export type UpdateBillRequest = Partial<CreateBillRequest>;

export type RecordBillPaymentRequest = {
  financial_account_id: string;
  payment_date: string;
  amount: number;
  payment_method: PaymentMethod;
  reference_number?: string | null;
  /** The bill was already paid and booked (e.g. from a bank statement): attach to that expense, deduct nothing more */
  existing_transaction_id?: string | null;
};

export type PaymentCandidate = {
  transaction_id: string;
  transaction_date: string;
  amount: number;
  currency: string;
  description: string | null;
};

export type UpdateBillPaymentRequest = Partial<RecordBillPaymentRequest>;

export type ReverseBillPaymentRequest = {
  reversal_reason: string;
};

export type CancelBillRequest = {
  cancellation_reason: string;
};

export type BillsSummaryResponse = {
  total_unpaid: number;
  due_soon: number;
  overdue: number;
  paid_this_month: number;
};

export type SupplierItem = {
  supplier_name: string;
  open_bills_count?: number;
  total_open_amount?: number;
};

export type ListBillsParams = {
  search?: string;
  status?: string | null;
  supplier?: string | null;
  branch_id?: string | null;
  from?: string | null;
  to?: string | null;
  page?: number;
  size?: number;
  sort?: string;
  /** Fetch every backend page for an explicit export request. Never sent as a query parameter. */
  all_pages?: boolean;
};

export function normalizeBill(raw: unknown, exchange_rate: number, fallbackBusinessId = ""): Bill {
  if (!raw || typeof raw !== "object") throw new Error("The bills API returned an invalid bill response.");

  const obj = raw as Record<string, unknown>;
  const item = (obj.data && typeof obj.data === "object" && !Array.isArray(obj.data)
    ? obj.data
    : obj.bill && typeof obj.bill === "object"
    ? obj.bill
    : obj) as Record<string, unknown>;

  const bill_id = item.bill_id ?? item.billId ?? item.id;
  // finance-service's bill has no business_id (the caller's business is implied): the caller passes it
  const business_id = item.business_id ?? item.businessId ?? fallbackBusinessId;
  const branch_id = item.branch_id ?? item.branchId;
  if (typeof bill_id !== "string" || !bill_id || typeof business_id !== "string" || typeof branch_id !== "string" || !branch_id) throw new Error("The bills API response is missing bill or branch identity.");
  const bill_number = (item.bill_number ?? item.billNumber ?? null) as string | null;
  const supplier = item.supplier_name ?? item.supplierName ?? item.supplier;
  if (typeof supplier !== "string") throw new Error("The bills API response is missing supplier_name.");
  const supplier_name = supplier;
  const bill_date = (item.bill_date ?? item.billDate ?? null) as string | null;
  const due_date = (item.due_date ?? item.dueDate ?? null) as string | null;
  const category_id = (item.business_category_id ?? item.businessCategoryId ?? item.category_id ?? item.categoryId ?? null) as string | null;
  const totalValue = item.total_amount ?? item.totalAmount;
  if (totalValue === undefined || totalValue === null || !Number.isFinite(Number(totalValue))) throw new Error("The bills API response is missing total_amount.");
  const total_amount = Number(totalValue);
  const taxValue = item.tax_amount ?? item.taxAmount ?? item.tax;
  if (taxValue === undefined || taxValue === null) throw new Error("The bills API response is missing tax_amount.");
  const tax_amount = Number(taxValue);
  const balanceValue = item.balance_due ?? item.balanceDue;
  if (balanceValue === undefined || balanceValue === null) throw new Error("The bills API response is missing balance_due.");
  // finance-service sends the tax amount, not the subtotal or the rate: both follow from total and tax
  const subtotal = item.subtotal !== undefined && item.subtotal !== null ? Number(item.subtotal) : Math.round((total_amount - tax_amount) * 100) / 100;
  const taxRateValue = item.tax_rate ?? item.taxRate;
  const tax_rate = taxRateValue !== undefined && taxRateValue !== null ? Number(taxRateValue) : subtotal > 0 ? Math.round((tax_amount / subtotal) * 10000) / 100 : 0;
  const balance_due = Number(balanceValue);
  const currencyValue = item.currency;
  if (currencyValue !== "USD" && currencyValue !== "KHR") throw new Error("The bills API response has an unsupported currency.");
  const currency = currencyValue as Currency;
  const actualRate = Number(item.exchange_rate ?? item.exchangeRate ?? exchange_rate);
  if (!(actualRate > 0)) throw new Error("Business exchange rate is unavailable; bill amounts cannot be converted.");
  const usd_equivalent = Number(item.usd_equivalent ?? item.usdEquivalent ?? (currency === "USD" ? total_amount : total_amount / actualRate));
  const rawStatus = item.status;
  if (typeof rawStatus !== "string") throw new Error("The bills API response is missing status.");
  const status = rawStatus as BillStatus;
  const cancel_reason = (item.cancellation_reason ?? item.cancellationReason ?? item.cancel_reason ?? item.cancelReason ?? null) as string | null;
  const cancelled_by = (item.cancelled_by ?? item.cancelledBy ?? null) as string | null;
  const cancelled_at = (item.cancelled_at ?? item.cancelledAt ?? null) as string | null;
  const document_id = (item.document_id ?? item.documentId ?? null) as string | null;
  const attachment = (item.attachment ?? null) as string | null;
  const created_by = item.created_by ?? item.createdBy ?? item.created_by_user_id ?? "";
  const created_at = item.created_at ?? item.createdAt;
  const updated_at = item.updated_at ?? item.updatedAt ?? created_at;
  if (typeof created_by !== "string" || typeof created_at !== "string" || typeof updated_at !== "string") throw new Error("The bills API response is missing audit fields.");

  return {
    bill_id,
    business_id,
    branch_id,
    bill_number,
    supplier_name,
    bill_date,
    due_date,
    category_id,
    subtotal,
    tax_rate,
    tax_amount,
    total_amount,
    balance_due,
    currency,
    exchange_rate: actualRate,
    usd_equivalent,
    status,
    cancel_reason,
    cancelled_by,
    cancelled_at,
    document_id,
    attachment,
    created_by,
    created_at,
    updated_at,
  };
}

export function normalizeBillListRow(raw: unknown, exchange_rate: number): BillListRow {
  if (!raw || typeof raw !== "object") throw new Error("The bills API returned an invalid list row.");

  const obj = raw as Record<string, unknown>;
  const item = (obj.data && typeof obj.data === "object" && !Array.isArray(obj.data)
    ? obj.data
    : obj.bill && typeof obj.bill === "object"
    ? obj.bill
    : obj) as Record<string, unknown>;

  const billId = item.bill_id ?? item.billId ?? item.id;
  const branchId = item.branch_id ?? item.branchId;
  const supplierName = item.supplier_name ?? item.supplierName;
  const status = String(item.status ?? "").toUpperCase();
  if (typeof billId !== "string" || !billId || typeof branchId !== "string" || !branchId || typeof supplierName !== "string" || !supplierName) {
    throw new Error("The bills list response is missing bill, branch, or supplier identity.");
  }
  if (!["DRAFT", "OPEN", "PARTIALLY_PAID", "OVERDUE", "PAID", "CANCELLED"].includes(status)) {
    throw new Error("The bills list response has an unsupported status.");
  }

  const totalValue = item.total_amount ?? item.totalAmount;
  const balanceValue = item.balance_due ?? item.balanceDue;
  if (totalValue === undefined || totalValue === null || !Number.isFinite(Number(totalValue)) || balanceValue === undefined || balanceValue === null || !Number.isFinite(Number(balanceValue))) {
    throw new Error("The bills list response is missing total or balance amounts.");
  }
  const currencyValue = item.currency;
  if (currencyValue !== "USD" && currencyValue !== "KHR") throw new Error("The bills list response has an unsupported currency.");
  if (!(exchange_rate > 0)) throw new Error("Business exchange rate is unavailable; bill amounts cannot be converted.");

  const totalAmount = Number(totalValue);
  const billCurrency = currencyValue as Currency;
  return {
    bill_id: billId,
    bill_number: (item.bill_number ?? item.billNumber ?? null) as string | null,
    supplier_name: supplierName,
    bill_date: (item.bill_date ?? item.billDate ?? null) as string | null,
    due_date: (item.due_date ?? item.dueDate ?? null) as string | null,
    category_id: (item.business_category_id ?? item.businessCategoryId ?? item.category_id ?? item.categoryId ?? null) as string | null,
    branch_id: branchId,
    total_amount: totalAmount,
    balance_due: Number(balanceValue),
    currency: billCurrency,
    exchange_rate,
    usd_equivalent: Number(item.usd_equivalent ?? item.usdEquivalent ?? toUsd(totalAmount, billCurrency, exchange_rate)),
    status: status as BillListRow["status"],
  };
}

export function normalizeBillLines(raw: unknown, billId: string): BillLine[] {
  if (!raw || typeof raw !== "object") throw new Error("The bill lines API returned an invalid response.");
  const obj = raw as Record<string, unknown>;
  const values = Array.isArray(obj) ? obj : obj.lines ?? obj.items ?? obj.line_items ?? obj.lineItems;
  if (!Array.isArray(values)) throw new Error("The bill detail response is missing line items.");
  const linesRaw = values as Record<string, unknown>[];
  return linesRaw.map((l, index) => {
    // finance-service keeps the lines as JSON on the bill, without ids: the position names them
    const id = l.bill_line_id ?? l.billLineId ?? l.bill_line_item_id ?? l.billLineItemId ?? l.id ?? `${billId}:${index}`;
    const description = l.description;
    const quantityValue = l.quantity;
    const unitPriceValue = l.unit_price ?? l.unitPrice;
    if (typeof id !== "string" || !id || typeof description !== "string" || quantityValue === undefined || unitPriceValue === undefined) throw new Error("The bill detail response contains an incomplete line item.");
    const quantity = Number(quantityValue);
    const unit_price = Number(unitPriceValue);
    return {
      bill_line_id: id,
      bill_id: billId,
      description,
      quantity,
      unit_price,
      amount: Number(l.amount ?? l.line_total ?? l.lineTotal ?? quantity * unit_price),
    };
  });
}

/**
 * finance-service's payment methods are CASH, KHQR, ABA, WING, CARD, OTHER; the bill screens offer Cash, Bank transfer,
 * Wallet and Cheque. A bank transfer is stored as OTHER (finance-service's own note: "until the dictionary adds it").
 */
const BACKEND_METHOD: Record<PaymentMethod, string> = { CASH: "CASH", BANK_TRANSFER: "OTHER", WALLET: "WING", CHEQUE: "OTHER" };
export const toBackendMethod = (method: PaymentMethod): string => BACKEND_METHOD[method] ?? "OTHER";
export function fromBackendMethod(method: unknown): PaymentMethod {
  if (method === "CASH" || method === "BANK_TRANSFER" || method === "WALLET" || method === "CHEQUE") return method;
  return method === "WING" ? "WALLET" : "BANK_TRANSFER";
}

export function normalizePayment(raw: unknown, fallbackRate = 0): BillPayment {
  if (!raw || typeof raw !== "object") throw new Error("The bill payments API returned an invalid payment.");

  const obj = raw as Record<string, unknown>;
  const item = (obj.data && typeof obj.data === "object" && !Array.isArray(obj.data)
    ? obj.data
    : obj.payment && typeof obj.payment === "object"
    ? obj.payment
    : obj) as Record<string, unknown>;

  const originalAmount = item.original_amount ?? item.originalAmount ?? item.amount;
  const originalCurrency = item.original_currency ?? item.originalCurrency ?? item.currency;
  // A payment recorded in USD through the app comes back with no rate: the business's rate stands in
  const exchangeRate = item.exchange_rate ?? item.exchangeRate ?? fallbackRate;
  const usdEquivalent = item.usd_equivalent ?? item.usdEquivalent;
  const method = item.payment_method ?? item.paymentMethod;
  const status = item.status;
  const billPaymentId = item.bill_payment_id ?? item.billPaymentId ?? item.payment_id ?? item.paymentId ?? item.id;
  const billId = item.bill_id ?? item.billId;
  const accountId = item.financial_account_id ?? item.financialAccountId ?? item.account_id;
  const transactionId = item.transaction_id ?? item.transactionId;
  const paymentDate = item.payment_date ?? item.paymentDate;
  const createdBy = item.created_by ?? item.createdBy ?? item.created_by_user_id ?? "";
  const createdAt = item.created_at ?? item.createdAt;
  const updatedAt = item.updated_at ?? item.updatedAt ?? createdAt;
  if ([billPaymentId, billId, accountId, transactionId, paymentDate, createdAt, updatedAt].some((value) => typeof value !== "string" || !value) || typeof createdBy !== "string" || !Number.isFinite(Number(originalAmount)) || !(Number(exchangeRate) > 0) || (originalCurrency !== "USD" && originalCurrency !== "KHR") || !["ACTIVE", "REVERSED"].includes(String(status))) throw new Error("The bill payments API response is missing required payment fields.");
  const original_amount = Number(originalAmount);
  const original_currency = originalCurrency as Currency;
  const exchange_rate = Number(exchangeRate);
  // finance-service sends no USD amount on a payment: it follows from the amount and the payment's rate
  const usd_equivalent = usdEquivalent !== undefined && usdEquivalent !== null ? Number(usdEquivalent) : original_currency === "USD" ? original_amount : Math.round((original_amount / exchange_rate) * 100) / 100;

  return {
    bill_payment_id: billPaymentId as string,
    bill_id: billId as string,
    financial_account_id: accountId as string,
    transaction_id: transactionId as string,
    payment_date: paymentDate as string,
    original_amount,
    original_currency,
    exchange_rate,
    usd_equivalent,
    payment_method: fromBackendMethod(method),
    reference_number: (item.reference_number ?? item.referenceNumber ?? null) as string | null,
    status: status as "ACTIVE" | "REVERSED",
    reversal_reason: (item.reversal_reason ?? item.reversalReason ?? null) as string | null,
    reversed_by: (item.reversed_by ?? item.reversedBy ?? null) as string | null,
    reversed_at: (item.reversed_at ?? item.reversedAt ?? null) as string | null,
    created_by: createdBy as string,
    created_at: createdAt as string,
    updated_at: updatedAt as string,
  };
}

// ---- Operations ---------------------------------------------------------------------------------

export const listBills = async (params: ListBillsParams = {}): Promise<{ bills: BillListRow[]; total: number }> => {
  const pageSize = params.supplier || params.from || params.to ? 100 : params.size ?? 20;
  const needsLocalFilters = Boolean(params.supplier || params.from || params.to);
  const wantedPage = needsLocalFilters || params.all_pages ? 0 : params.page ? Math.max(0, params.page - 1) : 0;
  const fetchPage = async (page: number) => {
    const qs = new URLSearchParams();
    if (params.search) qs.set("search", params.search);
    if (params.status) qs.set("status", params.status.toUpperCase());
    if (params.branch_id) qs.set("branchId", params.branch_id);
    qs.set("page", String(page));
    qs.set("size", String(pageSize));
    if (params.sort) qs.set("sort", `bill_date,${params.sort === "oldest" ? "asc" : "desc"}`);
    return api<unknown>(`/financial-records/bills?${qs.toString()}`);
  };
  const first = await fetchPage(wantedPage);
  const firstObj = first && typeof first === "object" ? first as Record<string, unknown> : {};
  const firstRows = rowsOf<unknown>(first);
  const backendTotal = Number(firstObj.total_elements ?? firstObj.totalElements ?? firstRows.length);
  const pageCount = needsLocalFilters || params.all_pages ? Math.max(1, Math.ceil(backendTotal / pageSize)) : 1;
  if (!Number.isInteger(pageCount) || pageCount > 1000) throw new Error("The bills API returned an invalid page count.");
  const raw = [...firstRows];
  for (let page = 1; page < pageCount; page++) raw.push(...rowsOf<unknown>(await fetchPage(page)));
  const business = await getBusinessForViewer();
  const bills = raw.map((bill) => normalizeBillListRow(bill, business.exchange_rate)).filter((bill) =>
    (!params.supplier || bill.supplier_name === params.supplier) &&
    (!params.from || (bill.bill_date ?? "") >= params.from) &&
    (!params.to || (bill.bill_date ?? "") <= params.to),
  );
  return { bills, total: needsLocalFilters ? bills.length : backendTotal };
};

export const getBill = async (billId: string): Promise<{ bill: Bill; lines: BillLine[]; payments: BillPayment[]; document: unknown | null }> => {
  const [res, business] = await Promise.all([
    api<Record<string, unknown>>(`/financial-records/bills/${encodeURIComponent(billId)}`),
    getBusinessForViewer(),
  ]);
  const bill = normalizeBill(res, business.exchange_rate, business.business_id);
  const lines = normalizeBillLines(res.lines ?? res.items ?? res.line_items ?? res.lineItems ?? res, bill.bill_id);
  const rawPayments = rowsOf(res.payments);
  const payments = rawPayments.map((payment) => normalizePayment(payment, business.exchange_rate));
  return {
    bill,
    lines,
    payments,
    document: res.document ?? null,
  };
};

export const createBill = async (body: CreateBillRequest): Promise<Bill> => {
  const business = await getBusinessForViewer();
  const res = await api<unknown>("/financial-records/bills", { method: "POST", body });
  return normalizeBill(res, business.exchange_rate, business.business_id);
};

export const updateBill = async (billId: string, body: UpdateBillRequest): Promise<Bill> => {
  const business = await getBusinessForViewer();
  const res = await api<unknown>(`/financial-records/bills/${encodeURIComponent(billId)}`, { method: "PUT", body });
  return normalizeBill(res, business.exchange_rate, business.business_id);
};

export const deleteBill = (billId: string) =>
  api<void>(`/financial-records/bills/${encodeURIComponent(billId)}`, { method: "DELETE" });

export const confirmBill = async (billId: string): Promise<Bill> => {
  const business = await getBusinessForViewer();
  const res = await api<unknown>(`/financial-records/bills/${encodeURIComponent(billId)}/confirm`, { method: "POST" });
  return normalizeBill(res, business.exchange_rate, business.business_id);
};

export const cancelBill = async (billId: string, body: CancelBillRequest): Promise<Bill> => {
  const business = await getBusinessForViewer();
  const res = await api<unknown>(`/financial-records/bills/${encodeURIComponent(billId)}/cancel`, { method: "POST", body });
  return normalizeBill(res, business.exchange_rate, business.business_id);
};

/**
 * finance-service answers a bill's history with its change log (`change_log_id`, `action`, `previous_value`,
 * `new_value`, `change_at`, `user_id`). A payment's entry carries the balance before and after: the difference is the
 * amount, in the bill's currency, which the bill page adds.
 */
export const getBillHistory = async (billId: string): Promise<RecordEvent[]> => {
  const res = await api<unknown>(`/financial-records/bills/${encodeURIComponent(billId)}/history`);
  return rowsOf<Record<string, unknown>>(res).map((row, index) => {
    const event_type = String(row.event_type ?? row.action ?? "");
    const before = Number(row.previous_value);
    const after = Number(row.new_value);
    const paymentAmount = /^PAYMENT_/.test(event_type) && Number.isFinite(before) && Number.isFinite(after) ? String(Math.round(Math.abs(before - after) * 100) / 100) : null;
    return {
      record_event_id: String(row.record_event_id ?? row.change_log_id ?? `${billId}:${index}`),
      record_type: "BILL",
      record_id: String(row.record_id ?? billId),
      event_type,
      detail: (row.detail as string | null | undefined) ?? paymentAmount,
      actor_id: (row.actor_id ?? row.user_id ?? null) as string | null,
      created_at: String(row.created_at ?? row.change_at ?? ""),
    };
  });
};

export const getSuppliers = async (search?: string | null): Promise<SupplierItem[]> => {
  const qs = new URLSearchParams();
  if (search) qs.set("search", search);
  const q = qs.toString();
  const res = await api<unknown>(`/financial-records/bills/suppliers${q ? `?${q}` : ""}`);
  return rowsOf<unknown>(res).map((item) => {
    if (typeof item === "string") return { supplier_name: item };
    if (item && typeof item === "object") {
      const name = (item as Record<string, unknown>).supplier_name ?? (item as Record<string, unknown>).supplierName;
      if (typeof name === "string") return { supplier_name: name };
    }
    throw new Error("The bills suppliers API returned an invalid item.");
  });
};

/**
 * finance-service answers a payment's record, edit or reversal with the whole bill (`BillResponse`, its `payments`
 * inside): the payment is taken from it, by id, or the newest one for a payment just recorded.
 */
function paymentFromBill(res: unknown, rate: number, paymentId?: string): BillPayment {
  const bill = (res && typeof res === "object" ? res : {}) as Record<string, unknown>;
  if (!Array.isArray(bill.payments)) return normalizePayment(res, rate);
  const payments = (bill.payments as Record<string, unknown>[]).map((payment) => normalizePayment({ ...payment, bill_id: payment.bill_id ?? bill.bill_id }, rate));
  const found = paymentId
    ? payments.find((payment) => payment.bill_payment_id === paymentId)
    : [...payments].sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
  if (!found) throw new Error("The bill payments API response does not contain the payment.");
  return found;
}

export const recordBillPayment = async (billId: string, body: RecordBillPaymentRequest): Promise<BillPayment> => {
  const [res, business] = await Promise.all([
    api<unknown>(`/financial-records/bills/${encodeURIComponent(billId)}/payments`, { method: "POST", body: { ...body, payment_method: toBackendMethod(body.payment_method) } }),
    getBusinessForViewer(),
  ]);
  return paymentFromBill(res, business.exchange_rate);
};

/** Posted expenses on the account that pay no bill yet: the bank-statement lines already booked for this bill */
export const listPaymentCandidates = async (billId: string, financialAccountId: string): Promise<PaymentCandidate[]> => {
  const res = await api<unknown>(`/financial-records/bills/${encodeURIComponent(billId)}/payment-candidates?financial_account_id=${encodeURIComponent(financialAccountId)}`);
  return rowsOf<Record<string, unknown>>(res).map((row) => ({
    transaction_id: String(row.transaction_id),
    transaction_date: String(row.transaction_date),
    amount: Number(row.amount),
    currency: String(row.currency),
    description: (row.description as string | null | undefined) ?? null,
  }));
};

export const updateBillPayment = async (paymentId: string, body: UpdateBillPaymentRequest): Promise<BillPayment> => {
  const [res, business] = await Promise.all([
    api<unknown>(`/financial-records/payments/${encodeURIComponent(paymentId)}`, { method: "PUT", body: body.payment_method ? { ...body, payment_method: toBackendMethod(body.payment_method) } : body }),
    getBusinessForViewer(),
  ]);
  return paymentFromBill(res, business.exchange_rate, paymentId);
};

export const reverseBillPayment = async (paymentId: string, body: ReverseBillPaymentRequest): Promise<BillPayment> => {
  const [res, business] = await Promise.all([
    api<unknown>(`/financial-records/payments/${encodeURIComponent(paymentId)}/reverse`, { method: "POST", body }),
    getBusinessForViewer(),
  ]);
  return paymentFromBill(res, business.exchange_rate, paymentId);
};

export type BackendReconStatus = "IN_PROGRESS" | "SUBMITTED" | "RETURNED" | "SIGNED_OFF" | "DRAFT";

export type ListReconciliationsParams = {
  financialAccountId?: string;
  status?: string;
  page?: number;
  size?: number;
  sort?: string;
};

export type CreateReconciliationRequest = {
  financial_account_id: string;
  period_start: string;
  period_end?: string;
  statement_opening_balance?: number;
  statement_closing_balance?: number;
  import_job_id?: string;
};

export type UpdateReconciliationRequest = {
  statement_opening_balance?: number;
  statement_closing_balance?: number;
};

export type ReturnReconciliationRequest = {
  review_note?: string;
  return_note?: string;
};

export type ReconciliationResponse = {
  reconciliation_id: string;
  financial_account_id: string;
  account_name?: string;
  import_job_id?: string;
  period_start?: string;
  period_end?: string;
  statement_opening_balance?: number;
  statement_closing_balance?: number;
  system_closing_balance?: number;
  difference?: number;
  status: BackendReconStatus;
  is_month_reconciled?: boolean;
  review_note?: string | null;
  return_note?: string | null;
  reconciled_by_user_id?: string | null;
  prepared_by_user_id?: string | null;
  signed_off_by_user_id?: string | null;
  submitted_at?: string | null;
  signed_off_at?: string | null;
  created_at?: string;
  lines?: unknown[];
};

export function normalizeReconciliation(raw: unknown): {
  reconciliation_id: string;
  financial_account_id: string;
  period_month: string;
  statement_balance: number | null;
  status: "DRAFT" | "SUBMITTED" | "RETURNED" | "SIGNED_OFF";
  prepared_by: string | null;
  submitted_at?: string | null;
  signed_off_by?: string | null;
  signed_off_at?: string | null;
  return_note?: string | null;
  reopen_reason?: string | null;
  is_month_reconciled: boolean;
  document_id?: string | null;
} {
  if (!raw || typeof raw !== "object") throw new Error("The reconciliations API returned an invalid record.");

  const obj = raw as Record<string, unknown>;
  const item = (obj.data && typeof obj.data === "object" && !Array.isArray(obj.data)
    ? obj.data
    : obj.reconciliation && typeof obj.reconciliation === "object"
    ? obj.reconciliation
    : obj) as Record<string, unknown>;

  const rawStatus = String(item.status ?? "").toUpperCase();
  if (!["DRAFT", "IN_PROGRESS", "SUBMITTED", "RETURNED", "SIGNED_OFF"].includes(rawStatus)) throw new Error("The reconciliations API returned an unsupported status.");
  const status: "DRAFT" | "SUBMITTED" | "RETURNED" | "SIGNED_OFF" =
    rawStatus === "SUBMITTED"
      ? "SUBMITTED"
      : rawStatus === "RETURNED"
      ? "RETURNED"
      : rawStatus === "SIGNED_OFF"
      ? "SIGNED_OFF"
      : "DRAFT";

  const reconciliation_id = item.reconciliation_id ?? item.reconciliationId ?? item.id;
  const financial_account_id = item.financial_account_id ?? item.financialAccountId ?? item.account_id;
  const periodStart = item.period_start ?? item.periodStart ?? item.period_month ?? item.periodMonth;
  if (typeof reconciliation_id !== "string" || !reconciliation_id || typeof financial_account_id !== "string" || !financial_account_id || typeof periodStart !== "string" || !periodStart) throw new Error("The reconciliations API response is missing record identity or period.");
  const period_month = periodStart.length >= 7 ? `${periodStart.slice(0, 7)}-01` : periodStart;
  const statementBalance = item.statement_closing_balance ?? item.statementClosingBalance ?? item.statement_balance ?? item.statementBalance ?? null;
  const preparedBy = item.prepared_by ?? item.preparedBy ?? item.prepared_by_user_id ?? item.preparedByUserId ?? item.reconciled_by_user_id ?? item.reconciledByUserId ?? null;
  if (statementBalance !== null && typeof statementBalance !== "number") throw new Error("The reconciliation statement balance is invalid.");
  if (preparedBy !== null && typeof preparedBy !== "string") throw new Error("The reconciliation preparer is invalid.");

  return {
    reconciliation_id,
    financial_account_id,
    period_month,
    statement_balance: statementBalance,
    status,
    prepared_by: preparedBy,
    submitted_at: (item.submitted_at ?? item.submittedAt ?? null) as string | null,
    signed_off_by: (item.signed_off_by ?? item.signedOffBy ?? item.signed_off_by_user_id ?? item.signedOffByUserId ?? null) as string | null,
    signed_off_at: (item.signed_off_at ?? item.signedOffAt ?? null) as string | null,
    return_note: (item.return_note ?? item.returnNote ?? item.review_note ?? item.reviewNote ?? null) as string | null,
    reopen_reason: (item.reopen_reason ?? item.reopenReason ?? null) as string | null,
    is_month_reconciled: Boolean(item.is_month_reconciled ?? item.isMonthReconciled ?? (status === "SIGNED_OFF")),
    document_id: (item.document_id ?? item.documentId ?? null) as string | null,
  };
}

export const listReconciliations = async (params: ListReconciliationsParams = {}): Promise<{ reconciliations: ReconciliationResponse[]; total: number }> => {
  const qs = new URLSearchParams();
  if (params.financialAccountId) qs.set("financialAccountId", params.financialAccountId);
  if (params.status) qs.set("status", params.status);
  if (params.page !== undefined) qs.set("page", String(params.page));
  if (params.size !== undefined) qs.set("size", String(params.size));
  if (params.sort) qs.set("sort", params.sort);
  const q = qs.toString();
  const res = await api<unknown>(`/financial-records/reconciliations${q ? `?${q}` : ""}`);
  const list = rowsOf<ReconciliationResponse>(res);
  const total = typeof (res as Record<string, unknown>)?.total_elements === "number"
    ? ((res as Record<string, unknown>).total_elements as number)
    : list.length;
  return { reconciliations: list, total };
};

export const getReconciliation = (reconciliationId: string) =>
  api<ReconciliationResponse>(`/financial-records/reconciliations/${encodeURIComponent(reconciliationId)}`);

export const createReconciliation = (body: CreateReconciliationRequest) =>
  api<ReconciliationResponse>("/financial-records/reconciliations", { method: "POST", body });

export const updateReconciliation = (reconciliationId: string, body: UpdateReconciliationRequest) =>
  api<ReconciliationResponse>(`/financial-records/reconciliations/${encodeURIComponent(reconciliationId)}`, {
    method: "PUT",
    body,
  });

export const submitReconciliation = (reconciliationId: string) =>
  api<ReconciliationResponse>(`/financial-records/reconciliations/${encodeURIComponent(reconciliationId)}/submit`, {
    method: "POST",
  });

export const signOffReconciliation = (reconciliationId: string) =>
  api<ReconciliationResponse>(`/financial-records/reconciliations/${encodeURIComponent(reconciliationId)}/sign-off`, {
    method: "POST",
  });

export const returnReconciliation = (reconciliationId: string, body: ReturnReconciliationRequest) =>
  api<ReconciliationResponse>(`/financial-records/reconciliations/${encodeURIComponent(reconciliationId)}/return`, {
    method: "POST",
    body: { review_note: body.review_note ?? body.return_note ?? "" },
  });

/** The fields the AI service read from the slip (`PaymentSlipData`); null when not printed */
export type PaymentSlipData = {
  payment_type?: string | null;
  payment_date?: string | null;
  payment_time?: string | null;
  /** As printed, without its sign, e.g. "1,250.00" */
  amount?: string | null;
  currency?: "USD" | "KHR" | null;
  payment_method?: string | null;
  reference_number?: string | null;
  payer_name?: string | null;
  receiver_name?: string | null;
  payer_account?: string | null;
  receiver_account?: string | null;
  remark?: string | null;
};

/** POST /ai/ocr/payment-slip (`PaymentSlipDraft`): a draft for review; the read fields are in `extracted_data` */
export type PaymentSlipOcrResponse = {
  extraction_type?: string;
  status?: string;
  review_status?: string;
  confidence_score?: number | null;
  raw_ocr_or_transcript?: string | null;
  error_message?: string | null;
  extracted_data?: PaymentSlipData | null;
};

export type ReceiptExtractionResponse = {
  review_status: "NEEDS_REVIEW";
  engine: string;
  vendor_name: ReceiptExtractedField<string>;
  receipt_number: ReceiptExtractedField<string>;
  receipt_date: ReceiptExtractedField<string>;
  currency: ReceiptExtractedField<"USD" | "KHR">;
  subtotal: ReceiptExtractedField<string | number>;
  tax_amount: ReceiptExtractedField<string | number>;
  total_amount: ReceiptExtractedField<string | number>;
  payment_method: ReceiptExtractedField<string>;
  line_items: Array<{
    description: ReceiptExtractedField<string>;
    quantity: ReceiptExtractedField<string | number>;
    unit_price: ReceiptExtractedField<string | number>;
    line_total: ReceiptExtractedField<string | number>;
    source_text: string | null;
  }>;
  issues: Array<{ code: string; message: string; field: string | null; line_index: number | null }>;
  raw_lines: Array<{ text: string; confidence: number | null }>;
  overall_confidence: number | null;
};

export type ReceiptExtractedField<T> = {
  value: T | null;
  confidence: number | null;
  source_text: string | null;
};

/** POST /ai/bills/draft (`BillDraft`): the `bills` columns read from the document are in `extracted_data`
    (amounts as decimal strings), the per-field confidence and issues in `ai_suggestions`. */
export type BillDraftResponse = {
  import_type?: string;
  validation_status?: string;
  extracted_data?: {
    bill_number?: string | null;
    supplier_name?: string | null;
    bill_date?: string | null;
    due_date?: string | null;
    line_items?: Array<{ description?: string | null; quantity?: string | null; unit_price?: string | null; line_total?: string | null }>;
    /** Tax amount, not a rate */
    tax?: string | null;
    currency?: "USD" | "KHR" | null;
    total_amount?: string | null;
    balance_due?: string | null;
  } | null;
  ai_suggestions?: {
    /** 0 to 1 */
    confidence_score?: number | null;
    fields?: Record<string, { confidence?: number | null; source_text?: string | null }>;
    issues?: Array<{ code?: string; message?: string; field?: string | null }>;
  } | null;
};

export const ocrPaymentSlip = (body: FormData | Record<string, unknown>) =>
  api<PaymentSlipOcrResponse>("/ai/ocr/payment-slip", { method: "POST", body });

export const extractReceipt = (body: FormData | Record<string, unknown>) =>
  api<ReceiptExtractionResponse>("/ai/receipts/extract", { method: "POST", body });

export const draftBillFromAi = (body: FormData | Record<string, unknown>) =>
  api<BillDraftResponse>("/ai/bills/draft", { method: "POST", body });


// ---- Receipts (plan §3: /financial-records/receipts) ------------------------------------------------------

export type ListReceiptsParams = {
  status?: string | null;
  businessCategoryId?: string | null;
  financialAccountId?: string | null;
  dateFrom?: string | null;
  dateTo?: string | null;
  branchId?: string | null;
  search?: string | null;
  /** From 0 */
  page?: number;
  size?: number;
};

const receiptPath = (receiptId: string, tail = "") => `/financial-records/receipts/${encodeURIComponent(receiptId)}${tail}`;

export const listReceipts = async (params: ListReceiptsParams = {}): Promise<ReceiptPage> => {
  const qs = new URLSearchParams();
  const set = (name: string, value: string | number | null | undefined) => {
    if (value !== null && value !== undefined && String(value) !== "") qs.set(name, String(value));
  };
  set("status", params.status);
  set("businessCategoryId", params.businessCategoryId);
  set("financialAccountId", params.financialAccountId);
  set("dateFrom", params.dateFrom);
  set("dateTo", params.dateTo);
  set("branchId", params.branchId);
  set("search", params.search?.trim());
  set("page", params.page ?? 0);
  set("size", params.size ?? 20);
  return normalizeReceiptPage(await api<unknown>(`/financial-records/receipts?${qs.toString()}`));
};

export const getReceiptSummary = async (params: { branchId?: string | null } = {}): Promise<ReceiptSummary> => {
  const qs = new URLSearchParams();
  if (params.branchId) qs.set("branchId", params.branchId);
  const q = qs.toString();
  return normalizeReceiptSummary(await api<unknown>(`/financial-records/receipts/summary${q ? `?${q}` : ""}`));
};

export const getReceipt = async (receiptId: string): Promise<ReceiptDetail> => normalizeReceiptDetail(await api<unknown>(receiptPath(receiptId)));

/** A pre-signed link to the file, valid 15 minutes; the storage origin is rewritten to the app's own `/api/storage` */
export const getReceiptDocumentUrl = async (receiptId: string): Promise<{ url: string; expires_at: string | null }> => {
  const link = normalizeDocumentLink(await api<unknown>(receiptPath(receiptId, "/document")));
  return { ...link, url: normalizeStorageUrl(link.url) ?? link.url };
};

/** A receipt change's result with the server's own message ("Receipt saved", "… is posted as …"), shown word for word (plan §4) */
export type ReceiptResult = { receipt: ReceiptWithLines; message: string | null };

const receiptResult = async (call: Promise<{ data: unknown; message: string | null }>): Promise<ReceiptResult> => {
  const answer = await call;
  return { receipt: normalizeReceiptWithLines(answer.data), message: answer.message };
};

/** `multipart/form-data`: the optional `file` and the `receipt` JSON part */
export const createReceipt = (file: File | null, receipt: ReceiptInput): Promise<ReceiptResult> => {
  const form = new FormData();
  if (file) form.append("file", file, file.name);
  form.append("receipt", new Blob([JSON.stringify(receipt)], { type: "application/json" }));
  return receiptResult(apiWithMessage<unknown>("/financial-records/receipts", { method: "POST", body: form }));
};

export const updateReceipt = (receiptId: string, receipt: ReceiptInput): Promise<ReceiptResult> =>
  receiptResult(apiWithMessage<unknown>(receiptPath(receiptId), { method: "PUT", body: receipt }));

export const postReceipt = (receiptId: string): Promise<ReceiptResult> =>
  receiptResult(apiWithMessage<unknown>(receiptPath(receiptId, "/post"), { method: "POST" }));

export const markNotDuplicate = (receiptId: string): Promise<ReceiptResult> =>
  receiptResult(apiWithMessage<unknown>(receiptPath(receiptId, "/not-duplicate"), { method: "POST" }));

/** Nothing comes back but the message ("{receipt} from {vendor} was removed. Nothing was counted.") */
export const discardReceipt = async (receiptId: string): Promise<{ message: string | null }> => ({ message: (await apiWithMessage<unknown>(receiptPath(receiptId), { method: "DELETE" })).message });

export const reverseReceipt = (receiptId: string, reason: string): Promise<ReceiptResult> =>
  receiptResult(apiWithMessage<unknown>(receiptPath(receiptId, "/reverse"), { method: "POST", body: { reason } }));
