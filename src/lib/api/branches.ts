import "server-only";

import type { Branch } from "@/lib/types/business-and-branches";
import { api } from "./client";

export type { Branch };

export type CreateBranchRequest = {
  branch_name: string;
  address?: string | null;
  contact_information?: string | null;
};

export type UpdateBranchRequest = {
  branch_name: string;
  address?: string | null;
  contact_information?: string | null;
};

export type BranchManagerSummary = {
  user_id: string;
  user_name: string;
  email: string;
  branch: { branch_id: string; branch_name: string } | null;
  status: "PENDING_ACTIVATION" | "INVITATION_EXPIRED" | "AWAITING_PASSWORD_CHANGE" | "ACTIVE" | "DEACTIVATED";
  invited_at?: string | null;
  activated_at?: string | null;
};

export type InviteBranchManagerRequest = {
  user_name: string;
  email: string;
  branch_id: string;
};

export type ReassignBranchManagerRequest = {
  branch_id: string;
};

export const listBranches = (status: "all" | "active" | "inactive" = "all") =>
  api<Branch[]>(`/branches?status=${status}`);

export const getBranch = (branchId: string) =>
  api<Branch>(`/branches/${encodeURIComponent(branchId)}`);

export const createBranch = (body: CreateBranchRequest) =>
  api<Branch>("/branches", { method: "POST", body });

export const updateBranch = (branchId: string, body: UpdateBranchRequest) =>
  api<Branch>(`/branches/${encodeURIComponent(branchId)}`, { method: "PUT", body });

export const setMainBranch = (branchId: string) =>
  api<Branch>(`/branches/${encodeURIComponent(branchId)}/set-main`, { method: "POST" });

export const deactivateBranch = (branchId: string) =>
  api<Branch>(`/branches/${encodeURIComponent(branchId)}/deactivate`, { method: "POST" });

export const activateBranch = (branchId: string) =>
  api<Branch>(`/branches/${encodeURIComponent(branchId)}/activate`, { method: "POST" });

export const listBranchManagers = () =>
  api<BranchManagerSummary[]>("/branches/managers");

export const inviteBranchManager = (body: InviteBranchManagerRequest) =>
  api<BranchManagerSummary>("/branches/managers", { method: "POST", body });

export const reassignBranchManager = (userId: string, body: ReassignBranchManagerRequest) =>
  api<BranchManagerSummary>(`/branches/managers/${encodeURIComponent(userId)}/branch`, {
    method: "PUT",
    body,
  });

export const resendManagerInvitation = (userId: string) =>
  api<{ sent: boolean; expires_at?: string } | null>(
    `/branches/managers/${encodeURIComponent(userId)}/resend-invitation`,
    { method: "POST" },
  );

export const deactivateBranchManager = (userId: string) =>
  api<BranchManagerSummary>(`/branches/managers/${encodeURIComponent(userId)}/deactivate`, {
    method: "POST",
  });

export const activateBranchManager = (userId: string) =>
  api<BranchManagerSummary>(`/branches/managers/${encodeURIComponent(userId)}/activate`, {
    method: "POST",
  });

export const deleteBranchManager = (userId: string) =>
  api<null>(`/branches/managers/${encodeURIComponent(userId)}`, { method: "DELETE" });

