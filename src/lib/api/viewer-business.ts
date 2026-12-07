import "server-only";

import type { Branch } from "@/lib/types/business-and-branches";
import { getMe } from "./auth";
import { getBranch, listBranches } from "./branches";
import { getMyBusiness, type BusinessSettings } from "./business";
import { api } from "./client";

/** `businesses.exchange_rate` defaults to 4100 (identity V1 migration) */
const DEFAULT_EXCHANGE_RATE = 4100;

/**
 * The business as the signed-in user may see it. The business settings (GET /businesses/me) and the branch list
 * (GET /branches) are owner-only in identity-service: a branch manager gets 403, which used to stop the dashboard,
 * advisor, banking and bills for managers. A manager gets the id and name from their session and the business's KHR
 * rate from their branch's ledger (each posted transaction records it); the owner-only fields stay empty.
 */
export async function getBusinessForViewer(): Promise<BusinessSettings> {
  const me = await getMe();
  if (me.role_name === "BUSINESS_OWNER") return getMyBusiness();
  const page = await api<{ items?: { exchange_rate?: number | string }[]; content?: { exchange_rate?: number | string }[] }>(
    "/bank-statements/transactions?status=POSTED&page=0&size=1",
  ).catch(() => null);
  const rate = Number((page?.items ?? page?.content ?? [])[0]?.exchange_rate);
  return {
    business_id: me.business_id ?? me.business?.business_id ?? "",
    business_name: me.business?.business_name ?? "",
    email: "",
    phone_number: null,
    address: null,
    country: null,
    exchange_rate: Number.isFinite(rate) && rate > 0 ? Math.round(rate) : DEFAULT_EXCHANGE_RATE,
    logo: null,
    created_at: "",
    updated_at: "",
  };
}

/** The branches the signed-in user may see: all of them for the owner, their own for a branch manager. */
export async function listBranchesForViewer(status: "all" | "active" | "inactive" = "all"): Promise<Branch[]> {
  const me = await getMe();
  if (me.role_name === "BUSINESS_OWNER") return listBranches(status);
  return me.branch_id ? [await getBranch(me.branch_id)] : [];
}
