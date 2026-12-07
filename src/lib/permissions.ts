import type { RoleName } from "@/lib/types/authentication";

/** The areas a role decides. Later features add theirs here. */
export type Area =
  | "branch_management"
  | "business_settings"
  | "integrations"
  | "delete_account"
  | "item_catalog"
  | "forecasting"
  | "customer_admin"
  | "banking_owner"
  | "financial_overview"
  | "financial_categories"
  | "bill_cancel"
  | "reconciliation_sign_off";

const ALLOWED: Record<Area, readonly RoleName[]> = {
  branch_management: ["BUSINESS_OWNER"],
  business_settings: ["BUSINESS_OWNER"],
  integrations: ["BUSINESS_OWNER"],
  delete_account: ["BUSINESS_OWNER"],
  item_catalog: ["BUSINESS_OWNER"],
  forecasting: ["BUSINESS_OWNER"],
  customer_admin: ["BUSINESS_OWNER"],
  banking_owner: ["BUSINESS_OWNER"],
  financial_overview: ["BUSINESS_OWNER"],
  financial_categories: ["BUSINESS_OWNER"],
  bill_cancel: ["BUSINESS_OWNER"],
  reconciliation_sign_off: ["BUSINESS_OWNER"],
};

/** Every role: what an item that doesn't depend on the role allows */
export const ALL_ROLES: readonly RoleName[] = ["BUSINESS_OWNER", "BRANCH_MANAGER"];

export function canSee(user: { role_name: RoleName } | null, allowed: readonly RoleName[]): boolean {
  return user !== null && allowed.includes(user.role_name);
}

export function canAccess(user: { role_name: RoleName } | null, area: Area): boolean {
  return canSee(user, ALLOWED[area]);
}

/** Roles allowed in an area, for the nav config's `allowed_roles` */
export const rolesFor = (area: Area): readonly RoleName[] => ALLOWED[area];

/** What a list or a form of Item Management may show: the branch it is fixed to, or the one the owner asked for */
export type BranchScope = { locked: boolean; branch_id: string | null };

export function branchScope(user: { role_name: RoleName; branch_id?: string | null } | null, wanted: string | null): BranchScope {
  if (user !== null && user.role_name === "BRANCH_MANAGER") return { locked: true, branch_id: user.branch_id ?? null };
  return { locked: false, branch_id: wanted };
}
