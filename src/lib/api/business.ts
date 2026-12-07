import "server-only";

import type { Profile } from "./auth";
import { api } from "./client";
import { normalizeStorageUrl } from "./gateway";

export type MainBranch = {
  branch_name: string;
  address?: string;
  contact_information?: string;
};

export type BusinessSetupRequest = {
  business_name: string;
  email: string;
  phone_number?: string;
  address?: string;
  country?: string;
  exchange_rate: number;
  branch: MainBranch;
};

export type BusinessSettingsRequest = {
  business_name: string;
  email: string;
  phone_number?: string | null;
  address?: string | null;
  country?: string | null;
  exchange_rate: number;
};

export type BusinessSettings = {
  business_id: string;
  business_name: string;
  email: string;
  phone_number: string | null;
  address: string | null;
  country: string | null;
  exchange_rate: number;
  logo: string | null;
  logo_url?: string | null;
  created_at: string;
  updated_at: string;
};

export type BusinessDeletionResult = {
  deleted_at: string;
  restorable_until: string;
};

export type PendingOwnershipTransfer = {
  to: {
    user_id: string;
    user_name: string;
    email: string;
  };
  expires_at: string;
};

export type OwnershipTransferOffer = {
  business_name: string;
  from: {
    user_name: string;
  };
  expires_at: string;
};

export type ManagerSummary = {
  user_id: string;
  user_name: string;
  email: string;
  branch: { branch_id: string; branch_name: string } | null;
  status: "PENDING_ACTIVATION" | "INVITATION_EXPIRED" | "AWAITING_PASSWORD_CHANGE" | "ACTIVE" | "DEACTIVATED";
  invited_at?: string | null;
  activated_at?: string | null;
};

export type BusinessSetupResponse = {
  business?: {
    business_id: string;
    logo?: string | null;
  };
  business_id?: string;
  logo?: string | null;
};

export async function setupBusiness(request: BusinessSetupRequest, logoFile?: File | Blob | null) {
  const form = new FormData();
  form.append("data", new Blob([JSON.stringify(request)], { type: "application/json" }));
  if (logoFile) {
    form.append("logo", logoFile);
  }
  return api<BusinessSetupResponse>("/businesses", { method: "POST", body: form });
}

export const restoreBusiness = () => api<{ business_id: string }>("/businesses/restore", { method: "POST" });

function normalizeBusiness(business: BusinessSettings): BusinessSettings {
  return {
    ...business,
    logo: normalizeStorageUrl(business.logo),
    logo_url: normalizeStorageUrl(business.logo_url) ?? undefined,
  };
}

export const getMyBusiness = async () => normalizeBusiness(await api<BusinessSettings>("/businesses/me"));

export async function updateMyBusiness(request: BusinessSettingsRequest, logoFile?: File | Blob | null) {
  const form = new FormData();
  form.append("data", new Blob([JSON.stringify(request)], { type: "application/json" }));
  if (logoFile) {
    form.append("logo", logoFile);
  }
  return normalizeBusiness(await api<BusinessSettings>("/businesses/me", { method: "PUT", body: form }));
}

export const deleteBusiness = (business_name: string, password: string, remove_members: boolean) =>
  api<BusinessDeletionResult>("/businesses/deletion", {
    method: "POST",
    body: { business_name, password, remove_members },
  });

export const getPendingOwnershipTransfer = () =>
  api<PendingOwnershipTransfer | null>("/businesses/ownership-transfer");

export const startOwnershipTransfer = (to_user_id: string, password: string) =>
  api<PendingOwnershipTransfer>("/businesses/ownership-transfer", {
    method: "POST",
    body: { to_user_id, password },
  });

export const cancelOwnershipTransfer = () =>
  api<null>("/businesses/ownership-transfer", { method: "DELETE" });

export const getOwnershipTransferOffer = (token: string) =>
  api<OwnershipTransferOffer>(`/businesses/ownership-transfer/${encodeURIComponent(token)}`);

export const acceptOwnershipTransfer = (token: string, password: string) =>
  api<Profile>(`/businesses/ownership-transfer/${encodeURIComponent(token)}/accept`, {
    method: "POST",
    body: { password },
  });

export const declineOwnershipTransfer = (token: string) =>
  api<null>(`/businesses/ownership-transfer/${encodeURIComponent(token)}/decline`, {
    method: "POST",
  });

export const listManagers = () => api<ManagerSummary[]>("/branches/managers");
