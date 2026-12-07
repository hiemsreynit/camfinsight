import type { Invitation, Language, User } from "@/lib/types/authentication";
import type { Branch, Business } from "@/lib/types/business-and-branches";

/** A manager: the `users` row, its latest `invitations` row, and two things only this tab knows */
export type ManagerRow = {
  user: User & { user_id: string };
  /** Authoritative status returned by /branches/managers. */
  api_status?: "PENDING_ACTIVATION" | "INVITATION_EXPIRED" | "AWAITING_PASSWORD_CHANGE" | "ACTIVE" | "DEACTIVATED";
  invitation: Invitation;
  last_sent_ms: number | null;
  invited_this_session: boolean;
};

export type OwnerRow = User & { user_id: string };

export type Transfer = { to_user_id: string };

export type BusinessRows = {
  branches: Branch[];
  managers: ManagerRow[];
  owner: OwnerRow;
  business: Business;
  transfer: Transfer | null;
  wrong_passwords: number;
  contact_banner: boolean;
};

export function businessUserName(rows: BusinessRows, userId: string | null | undefined): string {
  if (!userId) return "Unknown user";
  if (rows.owner.user_id === userId) return rows.owner.user_name || userId;
  const manager = rows.managers.find((row) => row.user.user_id === userId);
  return manager?.user.user_name || userId;
}

const nowIso = () => new Date().toISOString();

// ---- Branches ----------------------------------------------------------------------------------

export type BranchFields = { branch_name: string; address: string; contact_information: string };

export function addBranch(rows: BusinessRows, branch_id: string, fields: BranchFields): BusinessRows {
  const branch: Branch = {
    branch_id,
    branch_name: fields.branch_name.trim(),
    address: fields.address.trim() || null,
    contact_information: fields.contact_information.trim() || null,
    is_active: true,
    is_main_branch: false,
  };
  return { ...rows, branches: [...rows.branches, branch] };
}

export function editBranch(rows: BusinessRows, branch_id: string, fields: BranchFields): BusinessRows {
  return {
    ...rows,
    branches: rows.branches.map((branch) =>
      branch.branch_id === branch_id
        ? {
            ...branch,
            branch_name: fields.branch_name.trim(),
            address: fields.address.trim() || null,
            contact_information: fields.contact_information.trim() || null,
          }
        : branch,
    ),
  };
}

export function setBranchActive(rows: BusinessRows, branch_id: string, is_active: boolean): BusinessRows {
  return {
    ...rows,
    branches: rows.branches.map((branch) => (branch.branch_id === branch_id ? { ...branch, is_active } : branch)),
  };
}

export function setMainBranch(rows: BusinessRows, branch_id: string): BusinessRows {
  return {
    ...rows,
    branches: rows.branches.map((branch) => ({ ...branch, is_main_branch: branch.branch_id === branch_id })),
  };
}

// ---- Managers ----------------------------------------------------------------------------------

export function isListed(row: ManagerRow): boolean {
  return !row.user.deleted_at;
}

export function findUser(rows: BusinessRows, user_id: string | null | undefined): (User & { user_id: string }) | undefined {
  if (!user_id) return undefined;
  if (rows.owner.user_id === user_id) return rows.owner;
  return rows.managers.find((row) => row.user.user_id === user_id)?.user;
}

export function updateManager(rows: BusinessRows, user_id: string, change: (row: ManagerRow) => ManagerRow): BusinessRows {
  return {
    ...rows,
    managers: rows.managers.map((row) => (row.user.user_id === user_id ? change(row) : row)),
  };
}

export function reassignManager(rows: BusinessRows, user_id: string, branch_id: string): BusinessRows {
  return updateManager(rows, user_id, (row) => ({
    ...row,
    user: { ...row.user, branch_id },
    invitation: { ...row.invitation, branch_id },
  }));
}

export function setManagerActive(rows: BusinessRows, user_id: string, is_active: boolean): BusinessRows {
  return updateManager(rows, user_id, (row) => ({
    ...row,
    user: { ...row.user, is_active },
  }));
}

export function removeManager(rows: BusinessRows, user_id: string): BusinessRows {
  return { ...rows, managers: rows.managers.filter((row) => row.user.user_id !== user_id) };
}

export function updateUser(rows: BusinessRows, user_id: string, change: (user: User & { user_id: string }) => User & { user_id: string }): BusinessRows {
  if (rows.owner.user_id === user_id) return { ...rows, owner: change(rows.owner) };
  return updateManager(rows, user_id, (row) => ({ ...row, user: change(row.user) }));
}

export type ProfileFields = { user_name: string; language: Language; profile_picture: string | null };

export function saveProfile(rows: BusinessRows, user_id: string, fields: ProfileFields): BusinessRows {
  return updateUser(rows, user_id, (user) => ({ ...user, user_name: fields.user_name.trim(), language: fields.language, profile_picture: fields.profile_picture }));
}

export function changeEmail(rows: BusinessRows, user_id: string, email: string): BusinessRows {
  return updateUser(rows, user_id, (user) => ({ ...user, email: email.trim().toLowerCase() }));
}

export function countPassword(rows: BusinessRows, outcome: "ok" | "incorrect" | "locked"): BusinessRows {
  return { ...rows, wrong_passwords: outcome === "ok" ? 0 : rows.wrong_passwords + 1 };
}

export type BusinessFields = {
  business_name: string;
  email: string;
  phone_number: string;
  address: string;
  country: string;
  exchange_rate: number;
  logo: string | null;
};

export function saveBusiness(rows: BusinessRows, fields: BusinessFields): BusinessRows {
  const { business } = rows;
  return {
    ...rows,
    business: {
      ...business,
      business_name: fields.business_name.trim(),
      email: fields.email.trim(),
      phone_number: fields.phone_number.trim() || null,
      address: fields.address.trim() || null,
      country: fields.country.trim() || null,
      exchange_rate: fields.exchange_rate,
      logo: fields.logo ?? business.logo ?? null,
      updated_at: nowIso(),
    },
  };
}

export function removeAllManagers(rows: BusinessRows): BusinessRows {
  const removed = rows.managers.filter(isListed).reduce((current, row) => removeManager(current, row.user.user_id), rows);
  return { ...removed, transfer: null };
}

export function startTransfer(rows: BusinessRows, to_user_id: string): BusinessRows {
  return { ...rows, transfer: { to_user_id } };
}

export function cancelTransfer(rows: BusinessRows): BusinessRows {
  return { ...rows, transfer: null };
}

export function acceptTransfer(rows: BusinessRows, user_id: string): BusinessRows {
  const manager = rows.managers.find((row) => row.user.user_id === user_id);
  if (!manager) return rows;
  return {
    ...rows,
    owner: { ...manager.user, role_name: "BUSINESS_OWNER", branch_id: null },
    managers: rows.managers.filter((row) => row.user.user_id !== user_id),
    transfer: null,
    contact_banner: true,
  };
}

export function dismissContactBanner(rows: BusinessRows): BusinessRows {
  return { ...rows, contact_banner: false };
}
