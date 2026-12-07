import "server-only";

import { api, apiBinary } from "./client";

export type SalesCurrency = "USD" | "KHR";
export type InvoiceStatus = "DRAFT" | "SENT" | "PARTIALLY_PAID" | "PAID" | "OVERPAID" | "OVERDUE" | "CANCELLED";
export type InvoiceSource = "MANUAL" | "VOICE" | "WEBILL365" | "FILE_IMPORT" | "SHOPIFY";
export type InvoicePaymentType = "ANY_AMOUNT" | "FIXED_AMOUNT";
export type DeliveryChannel = "EMAIL" | "TELEGRAM";
export type SaleSourceType = "WALK_IN" | "POS" | "SHOPIFY" | "WEBILL365" | "FILE_IMPORT";
export type SalePaymentMethod = "CASH" | "KHQR" | "ABA" | "WING" | "CARD" | "OTHER";
export type SaleRecordStatus = "COMPLETED" | "REVERSED";

export type PageResponse<T> = {
  items: T[];
  page: number;
  size: number;
  total_elements: number;
  total_pages: number;
};

// ---- Invoice Schemas ------------------------------------------------------------------------------------

export type InvoiceLineRequest = {
  item_id?: string | null;
  description?: string | null;
  quantity: number;
  unit_price: number;
};

export type InvoiceRequest = {
  customer_id: string;
  invoice_number?: string | null;
  invoice_date: string;
  due_date: string;
  branch_id: string;
  currency: SalesCurrency;
  items: InvoiceLineRequest[];
  discount_amount?: number;
  tax_amount?: number;
  notes?: string | null;
  source?: InvoiceSource;
  /** What the WeBill365 KHQR asks for; left out on an edit, the draft keeps its own */
  payment_type?: InvoicePaymentType;
};

export type InvoiceAlert = {
  code: string;
  message: string;
};

export type InvoiceCustomerSummary = {
  customer_id: string;
  customer_name: string;
  phone_number: string | null;
  email: string | null;
  is_active: boolean;
};

export type InvoiceLine = {
  invoice_item_id: string;
  item_id: string | null;
  item_name: string | null;
  description: string;
  quantity: number;
  unit_price: number;
  line_total: number;
};

export type InvoicePaymentStatus = {
  total: number;
  paid: number;
  balance: number;
  due_in_days: number | null;
  is_overdue: boolean;
};

export type InvoiceDetail = {
  invoice_id: string;
  invoice_number: string;
  status: InvoiceStatus;
  source: InvoiceSource;
  invoice_date: string;
  due_date: string;
  currency: SalesCurrency;
  payment_type?: InvoicePaymentType;
  subtotal: number;
  discount_amount: number;
  tax_amount: number;
  total_amount: number;
  amount_paid: number;
  balance_due: number;
  notes: string | null;
  external_id: string | null;
  external_payment_status: string | null;
  khqr_string: string | null;
  deeplink_url: string | null;
  customer: InvoiceCustomerSummary;
  branch_id: string;
  branch_name: string;
  created_by_user_id: string;
  created_by_name: string;
  created_at: string;
  updated_at: string;
  items: InvoiceLine[];
  payment_status: InvoicePaymentStatus;
  alerts: InvoiceAlert[];
};

export type InvoiceListRow = {
  invoice_id: string;
  invoice_number: string;
  customer_id: string;
  customer_name: string;
  invoice_date: string;
  due_date: string;
  total_amount: number;
  amount_paid: number;
  balance_due: number;
  currency: SalesCurrency;
  status: InvoiceStatus;
  source: InvoiceSource;
  branch_id: string;
  branch_name: string;
};

export type InvoiceListResponse = {
  invoices: PageResponse<InvoiceListRow>;
  counts_by_status: Record<string, number>;
};

export type SendInvoiceRequest = {
  channels: DeliveryChannel[];
};

export type SendReceiptRequest = {
  channels: DeliveryChannel[];
};

/** User-facing payment request (Swagger forbids `external_id` and `settlement_status` on user calls) */
export type PaymentRequest = {
  payment_date: string;
  amount: number;
  currency: SalesCurrency;
  financial_account_id: string;
  payment_method: SalePaymentMethod;
  reference?: string | null;
  notes?: string | null;
};

export type PaymentResult = {
  payment_id: string;
  transaction_id: string;
  amount_applied: number;
  invoice: InvoiceDetail;
  duplicate: boolean;
};

export type ReversePaymentRequest = {
  reason: string;
};

export type CancelInvoiceRequest = {
  reason: string;
};

export type SendCheckItem = {
  check: string;
  ok: boolean;
  blocking: boolean;
  message: string;
  details?: Record<string, unknown> | null;
};

export type SendCheck = {
  ready: boolean;
  checks: SendCheckItem[];
};

export type SalesChangeLogEntry = {
  change_log_id: string;
  record_type: string;
  record_id: string;
  action: string;
  previous_value: string | null;
  new_value: string | null;
  change_at: string;
  user_id: string | null;
};

export type InvoiceSummaryCard = {
  amount: number;
  amount_khr: number;
  count: number;
};

export type InvoiceSummaryOverdue = {
  amount: number;
  amount_khr: number;
  count: number;
  oldest_days_overdue: number;
};

export type InvoiceSummary = {
  outstanding: InvoiceSummaryCard;
  overdue: InvoiceSummaryOverdue;
  due_within7_days: InvoiceSummaryCard;
  paid_this_month: InvoiceSummaryCard;
  exchange_rate: number;
};

// ---- Sales Overview & Sales Schemas ---------------------------------------------------------------------

export type SaleLineRequest = {
  item_id: string;
  quantity: number;
  unit_price?: number;
};

export type SaleRequest = {
  branch_id: string;
  sale_date?: string;
  source?: SaleSourceType;
  currency: SalesCurrency;
  items: SaleLineRequest[];
  discount_amount?: number;
  tax_amount?: number;
  payment_method: SalePaymentMethod;
  financial_account_id: string;
};

export type SaleDetail = {
  sale_id: string;
  sale_reference: string;
  source: SaleSourceType;
  sale_date: string;
  status: SaleRecordStatus;
  currency: SalesCurrency;
  subtotal: number;
  discount_amount: number;
  tax_amount: number;
  shipping_amount: number;
  total_amount: number;
  payment_method: SalePaymentMethod;
  financial_account_id: string;
  account_name: string;
  branch_id: string;
  branch_name: string;
  transaction_id: string;
  recorded_by_user_id: string | null;
  recorded_by_name: string | null;
  reversed_at: string | null;
  reverse_reason: string | null;
  reversed_by_user_id: string | null;
  reversed_by_name: string | null;
  created_at: string;
  items: InvoiceLine[];
};

export type ReverseSaleRequest = {
  reason: string;
};

export type SaleListRow = {
  sale_id: string;
  sale_date: string;
  sale_reference: string;
  items_summary: string;
  payment_method: SalePaymentMethod;
  financial_account_id: string;
  account_name: string;
  branch_id: string;
  branch_name: string;
  total_amount: number;
  currency: SalesCurrency;
  source: SaleSourceType;
  status: SaleRecordStatus;
};

export type SaleSummary = {
  date: string;
  compared_with: string;
  total: number;
  total_change_percent: number | null;
  count: number;
  count_change_percent: number | null;
  average_sale: number;
  average_sale_change_percent: number | null;
  khqr_share_percent: number;
  khqr_share_change_points: number | null;
};

export type PaymentRow = {
  payment_id: string;
  invoice_id: string;
  invoice_number: string;
  customer_id: string;
  customer_name: string;
  payment_date: string;
  amount: number;
  currency: SalesCurrency;
  exchange_rate: number;
  amount_applied: number;
  usd_equivalent: number;
  payment_method: SalePaymentMethod;
  reference_number: string | null;
  notes: string | null;
  status: string;
  reversed_at: string | null;
  reversal_reason: string | null;
  financial_account_id: string;
  account_name: string;
  transaction_id: string;
  recorded_by_user_id: string | null;
  branch_id: string;
  created_at: string;
};

export type AttentionInvoice = {
  invoice_id: string;
  invoice_number: string;
  customer_id: string;
  customer_name: string;
  balance_due: number;
  currency: SalesCurrency;
  due_date: string;
  days_overdue: number;
  status: string;
};

export type OutstandingOverview = {
  amount: number;
  open_count: number;
  overdue_amount: number;
  overdue_count: number;
};

export type WeekPoint = {
  week_start: string;
  wholesale: number;
  walk_in: number;
  online: number;
};

export type SourceSlice = {
  source: string;
  amount: number;
};

export type TopCustomer = {
  customer_id: string;
  customer_name: string;
  invoiced_amount: number;
  invoice_count: number;
};

export type SalesOverview = {
  month: string;
  total_sales: number;
  total_sales_change_percent: number | null;
  wholesale_invoiced: number;
  walk_in_sales: number;
  online_sales: number;
  outstanding: OutstandingOverview;
  sales_by_week: WeekPoint[];
  sales_by_source: SourceSlice[];
  invoices_needing_attention: AttentionInvoice[];
  top_customers: TopCustomer[];
};

export type ItemSaleRow = {
  date: string;
  item_id: string;
  item_name: string;
  quantity: number;
  unit_price: number;
  total: number;
  currency: SalesCurrency;
  branch_id: string;
  branch_name: string;
  source: string;
  document_id: string;
  reference: string;
};

export type TopItem = {
  item_id: string;
  item_name: string;
  units: number;
  revenue: number;
};

export type ItemSalesSummary = {
  month: string;
  units_sold: number;
  units_sold_change_percent: number | null;
  item_revenue: number;
  item_revenue_change_percent: number | null;
  top_item: TopItem | null;
  online_sales: number;
  online_sales_change_percent: number | null;
};

// ---- Query Parameter Types ------------------------------------------------------------------------------

export type ListInvoicesParams = {
  status?: InvoiceStatus | null;
  search?: string;
  customerId?: string | null;
  from?: string;
  to?: string;
  branchId?: string | null;
  page?: number;
  size?: number;
  sort?: string[];
};

export type SalesOverviewParams = {
  month?: string | null;
  branchId?: string | null;
};

export type ListSalesParams = {
  search?: string;
  from?: string;
  to?: string;
  paymentMethod?: SalePaymentMethod | null;
  financialAccountId?: string | null;
  source?: SaleSourceType | null;
  status?: SaleRecordStatus | null;
  branchId?: string | null;
  page?: number;
  size?: number;
  sort?: string[];
};

export type SalesSummaryParams = {
  date?: string | null;
  branchId?: string | null;
};

export type ListSalesPaymentsParams = {
  search?: string;
  from?: string;
  to?: string;
  paymentMethod?: SalePaymentMethod | null;
  financialAccountId?: string | null;
  branchId?: string | null;
  customerId?: string | null;
  invoiceId?: string | null;
  status?: string | null;
  page?: number;
  size?: number;
  sort?: string[];
};

export type ListItemSalesParams = {
  search?: string;
  from?: string;
  to?: string;
  source?: string | null;
  itemId?: string | null;
  branchId?: string | null;
  page?: number;
  size?: number;
  sort?: string[];
};

export type ItemSalesSummaryParams = {
  month?: string | null;
  branchId?: string | null;
};

function buildQuery(
  params: Record<string, string | number | boolean | string[] | null | undefined>,
): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") continue;
    if (Array.isArray(value)) {
      for (const item of value) {
        if (item !== "") search.append(key, item);
      }
    } else {
      search.set(key, String(value));
    }
  }
  const qs = search.toString();
  return qs ? `?${qs}` : "";
}

// ---- Sales Management — Invoices (15 FRONTEND operations) -----------------------------------------------

export const getInvoice = (invoiceId: string) =>
  api<InvoiceDetail>(`/sales/invoices/${encodeURIComponent(invoiceId)}`);

export const updateInvoice = (invoiceId: string, body: InvoiceRequest) =>
  api<InvoiceDetail>(`/sales/invoices/${encodeURIComponent(invoiceId)}`, { method: "PUT", body });

export const deleteInvoice = (invoiceId: string) =>
  api<void>(`/sales/invoices/${encodeURIComponent(invoiceId)}`, { method: "DELETE" });

export const listInvoices = (params: ListInvoicesParams = {}) =>
  api<InvoiceListResponse>(`/sales/invoices${buildQuery(params)}`);

export const createInvoice = (body: InvoiceRequest) =>
  api<InvoiceDetail>("/sales/invoices", { method: "POST", body });

export const sendInvoice = (invoiceId: string, body: SendInvoiceRequest) =>
  api<InvoiceDetail>(`/sales/invoices/${encodeURIComponent(invoiceId)}/send`, { method: "POST", body });

/** The look of the invoice PDF the business chose: sales-service draws every PDF it makes (export, email) in it. null until chosen */
export type InvoiceTemplateName = "classic" | "modern";
export const getInvoiceTemplate = () => api<{ template: InvoiceTemplateName | null }>("/sales/invoice-template");
export const setInvoiceTemplate = (template: InvoiceTemplateName) =>
  api<{ template: InvoiceTemplateName | null }>("/sales/invoice-template", { method: "PUT", body: { template } });

/** The invoice as the PDF the customer gets by email */
export const downloadInvoicePdf = (invoiceId: string) => apiBinary(`/sales/invoices/${encodeURIComponent(invoiceId)}/pdf`);

export const resendInvoice = (invoiceId: string) =>
  api<void>(`/sales/invoices/${encodeURIComponent(invoiceId)}/resend`, { method: "POST" });

export const remindInvoice = (invoiceId: string) =>
  api<void>(`/sales/invoices/${encodeURIComponent(invoiceId)}/remind`, { method: "POST" });

export const sendInvoiceReceipt = (invoiceId: string, body: SendReceiptRequest) =>
  api<void>(`/sales/invoices/${encodeURIComponent(invoiceId)}/receipt`, { method: "POST", body });

export const recordInvoicePayment = (invoiceId: string, body: PaymentRequest) =>
  api<PaymentResult>(`/sales/invoices/${encodeURIComponent(invoiceId)}/payments`, { method: "POST", body });

export const reverseInvoicePayment = (
  invoiceId: string,
  paymentId: string,
  body: ReversePaymentRequest,
) =>
  api<InvoiceDetail>(
    `/sales/invoices/${encodeURIComponent(invoiceId)}/payments/${encodeURIComponent(paymentId)}/reverse`,
    { method: "POST", body },
  );

export const refundInvoiceOverpayment = (invoiceId: string, body: { financial_account_id: string }) =>
  api<InvoiceDetail>(`/sales/invoices/${encodeURIComponent(invoiceId)}/refund-overpayment`, { method: "POST", body });

export const cancelInvoice = (invoiceId: string, body: CancelInvoiceRequest) =>
  api<InvoiceDetail>(`/sales/invoices/${encodeURIComponent(invoiceId)}/cancel`, { method: "POST", body });

export const getInvoiceSendCheck = (invoiceId: string) =>
  api<SendCheck>(`/sales/invoices/${encodeURIComponent(invoiceId)}/send-check`);

export const getInvoiceHistory = (invoiceId: string) =>
  api<SalesChangeLogEntry[]>(`/sales/invoices/${encodeURIComponent(invoiceId)}/history`);

export const getInvoicesSummary = (branchId?: string | null) =>
  api<InvoiceSummary>(`/sales/invoices/summary${buildQuery({ branchId })}`);

export const getNextInvoiceNumber = () =>
  api<Record<string, string>>("/sales/invoices/next-number");

// ---- Sales Management — Sales Overview and Sales (9 FRONTEND operations) --------------------------------

export const getSalesOverview = (params: SalesOverviewParams = {}) =>
  api<SalesOverview>(`/sales/overview${buildQuery(params)}`);

export const listSales = (params: ListSalesParams = {}) =>
  api<PageResponse<SaleListRow>>(`/sales${buildQuery(params)}`);

export const recordSale = (body: SaleRequest) =>
  api<SaleDetail>("/sales", { method: "POST", body });

export const reverseSale = (saleId: string, body: ReverseSaleRequest) =>
  api<SaleDetail>(`/sales/${encodeURIComponent(saleId)}/reverse`, { method: "POST", body });

export const getSale = (saleId: string) =>
  api<SaleDetail>(`/sales/${encodeURIComponent(saleId)}`);

export const getSalesSummary = (params: SalesSummaryParams = {}) =>
  api<SaleSummary>(`/sales/summary${buildQuery(params)}`);

export const listSalesPayments = (params: ListSalesPaymentsParams = {}) =>
  api<PageResponse<PaymentRow>>(`/sales/payments${buildQuery(params)}`);

export const listItemSales = (params: ListItemSalesParams = {}) =>
  api<PageResponse<ItemSaleRow>>(`/sales/item-sales${buildQuery(params)}`);

export const getItemSalesSummary = (params: ItemSalesSummaryParams = {}) =>
  api<ItemSalesSummary>(`/sales/item-sales/summary${buildQuery(params)}`);

