import "server-only";

import type { Customer } from "@/lib/types/customers";
import type { Invoice } from "@/lib/types/invoices";
import type { Payment } from "@/lib/types/payments";
import { api } from "./client";

export type { Customer };

export type CreateCustomerRequest = {
  customer_name: string;
  phone_number?: string | null;
  email?: string | null;
  address?: string | null;
  force?: boolean;
};

export type UpdateCustomerRequest = {
  customer_name: string;
  phone_number?: string | null;
  email?: string | null;
  address?: string | null;
};

export type CustomerStatusRequest = {
  is_active: boolean;
};

export type CheckDuplicateQuery = {
  phone_number?: string | null;
  email?: string | null;
  exclude_customer_id?: string | null;
};

export type DuplicateMatchResult = {
  is_duplicate: boolean;
  matched_field?: "phone_number" | "email" | "name" | null;
  existing_customer?: Customer | null;
};

export type CustomerActivityItem = {
  activity_id?: string;
  change_log_id?: string;
  action: string;
  record_type?: string;
  record_id?: string;
  description?: string;
  previous_value?: string | Record<string, unknown> | null;
  new_value?: string | Record<string, unknown> | null;
  created_at?: string;
  change_at?: string;
  user_id?: string | null;
  user_name?: string | null;
};

export type RedactCustomerRequest = {
  customer_id: string;
  reason?: string | null;
};

export type BulkImportCustomersRequest = {
  customers: CreateCustomerRequest[];
};

export type ListCustomersQuery = {
  status?: "active" | "inactive" | "all";
  search?: string;
  page?: number;
  limit?: number;
};

const rowsOf = <T>(data: unknown): T[] => {
  if (!data || typeof data !== "object") return [];
  if (Array.isArray(data)) return data;
  const obj = data as Record<string, unknown>;
  if (Array.isArray(obj.customers)) return obj.customers as T[];
  if (Array.isArray(obj.items)) return obj.items as T[];
  if (Array.isArray(obj.data)) return obj.data as T[];
  return [];
};

export function normalizeCustomer(raw: unknown): Customer {
  if (!raw || typeof raw !== "object") {
    return {
      customer_id: "",
      customer_name: "",
      phone_number: null,
      email: null,
      address: null,
      is_active: true,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      business_id: "",
      anonymized_at: null,
    };
  }

  const obj = raw as Record<string, unknown>;
  const item = (obj.data && typeof obj.data === "object" && !Array.isArray(obj.data)
    ? obj.data
    : obj.customer && typeof obj.customer === "object"
    ? obj.customer
    : obj) as Record<string, unknown>;

  const customer_id = String(item.customer_id ?? item.customerId ?? item.id ?? "");
  const customer_name = String(item.customer_name ?? item.customerName ?? item.name ?? "");
  const phone_number = (item.phone_number ?? item.phoneNumber ?? item.phone ?? null) as string | null;
  const email = (item.email ?? null) as string | null;
  const address = (item.address ?? null) as string | null;
  const is_active = typeof item.is_active === "boolean"
    ? item.is_active
    : typeof item.isActive === "boolean"
    ? item.isActive
    : item.status === "ACTIVE" || item.status === "active" || item.status === undefined;

  const rawCreatedAt = item.created_at ?? item.createdAt ?? item.createdDate ?? item.created_date;
  const created_at = typeof rawCreatedAt === "string" && rawCreatedAt ? rawCreatedAt : new Date().toISOString();
  const rawUpdatedAt = item.updated_at ?? item.updatedAt ?? item.updatedDate ?? item.updated_date;
  const updated_at = typeof rawUpdatedAt === "string" && rawUpdatedAt ? rawUpdatedAt : created_at;

  const business_id = String(item.business_id ?? item.businessId ?? "");
  const anonymized_at = (item.anonymized_at ?? item.anonymizedAt ?? null) as string | null;
  const webill_account_no = (item.webill_account_no ?? item.webillAccountNo ?? null) as string | null;

  return {
    customer_id,
    customer_name,
    phone_number,
    email,
    address,
    is_active,
    created_at,
    updated_at,
    business_id,
    anonymized_at,
    webill_account_no,
  };
}

export const listCustomers = async (query: ListCustomersQuery = {}): Promise<Customer[]> => {
  const params = new URLSearchParams();
  if (query.status && query.status !== "all") params.set("status", query.status.toUpperCase());
  if (query.search?.trim()) params.set("search", query.search.trim());
  if (query.page) params.set("page", String(query.page));
  if (query.limit) params.set("limit", String(query.limit));

  const qs = params.toString();
  const path = `/sales/customers${qs ? `?${qs}` : ""}`;
  const res = await api<unknown>(path);
  const rows = rowsOf(res);
  return rows.map(normalizeCustomer);
};

export const getCustomer = async (customerId: string): Promise<Customer> => {
  const res = await api<unknown>(`/sales/customers/${encodeURIComponent(customerId)}`);
  return normalizeCustomer(res);
};

export const createCustomer = async (body: CreateCustomerRequest, force = false): Promise<Customer> => {
  const payload = force ? { ...body, force: true } : body;
  const qs = force ? "?force=true" : "";
  const res = await api<unknown>(`/sales/customers${qs}`, { method: "POST", body: payload });
  return normalizeCustomer(res);
};

export const updateCustomer = async (customerId: string, body: UpdateCustomerRequest): Promise<Customer> => {
  const res = await api<unknown>(`/sales/customers/${encodeURIComponent(customerId)}`, { method: "PUT", body });
  return normalizeCustomer(res);
};

export const deleteCustomer = (customerId: string) =>
  api<{ success: boolean }>(`/sales/customers/${encodeURIComponent(customerId)}`, { method: "DELETE" });

export const setCustomerStatus = async (customerId: string, isActive: boolean): Promise<Customer> => {
  const res = await api<unknown>(`/sales/customers/${encodeURIComponent(customerId)}/status`, {
    method: "PATCH",
    body: { is_active: isActive },
  });
  return normalizeCustomer(res);
};

export const getCustomerPayments = async (customerId: string): Promise<Payment[]> => {
  const res = await api<unknown>(
    `/sales/customers/${encodeURIComponent(customerId)}/payments`,
  );
  return rowsOf<Payment>(res);
};

export const getCustomerInvoices = async (customerId: string): Promise<Invoice[]> => {
  const res = await api<unknown>(
    `/sales/customers/${encodeURIComponent(customerId)}/invoices`,
  );
  // The rows of this endpoint don't carry customer_id (they are all this customer's); the customer screen filters on it
  return rowsOf<Invoice>(res).map((invoice) => ({ ...invoice, customer_id: invoice.customer_id ?? customerId }));
};

export const getCustomerActivity = async (customerId: string): Promise<CustomerActivityItem[]> => {
  const res = await api<unknown>(
    `/sales/customers/${encodeURIComponent(customerId)}/activity`,
  );
  return rowsOf<CustomerActivityItem>(res);
};

export const checkCustomerDuplicate = async (query: CheckDuplicateQuery): Promise<DuplicateMatchResult> => {
  const params = new URLSearchParams();
  if (query.phone_number?.trim()) params.set("phone_number", query.phone_number.trim());
  if (query.email?.trim()) params.set("email", query.email.trim());
  if (query.exclude_customer_id?.trim()) params.set("exclude_customer_id", query.exclude_customer_id.trim());

  const qs = params.toString();
  const res = await api<Record<string, unknown>>(`/sales/customers/check-duplicate${qs ? `?${qs}` : ""}`);
  if (res && typeof res === "object") {
    const existing = (res.existing_customer ?? res.existingCustomer ?? null) as unknown;
    return {
      is_duplicate: Boolean(res.is_duplicate ?? res.isDuplicate),
      matched_field: (res.matched_field ?? res.matchedField ?? null) as DuplicateMatchResult["matched_field"],
      existing_customer: existing ? normalizeCustomer(existing) : null,
    };
  }
  return { is_duplicate: false, matched_field: null, existing_customer: null };
};

