import {
  BookOpenCheckIcon,
  Building2Icon,
  LayoutDashboardIcon,
  LandmarkIcon,
  PackageIcon,
  ShoppingCartIcon,
  SparklesIcon,
  TrendingUpIcon,
  FileBarChartIcon,
  type LucideIcon,
} from "lucide-react";
import { ALL_ROLES, rolesFor } from "@/lib/permissions";
import type { RoleName } from "@/lib/types/authentication";
import { shellContent as t } from "./shell-content";

export type NavItem = {
  label: string;
  icon: LucideIcon;
  href?: string;
  hrefFor?: (user: { role_name: RoleName }) => string;
  allowed_roles: readonly RoleName[];
  count?: "branches" | "managers" | "open_invoices" | "bank_accounts" | "uncategorised" | "bills" | "receipts" | "reconciliations";
  /** A group shows its links under a row that opens and closes them */
  children?: NavItem[];
  /** A decorative chevron, as the frames draw for groups that open in a later feature */
  chevron?: boolean;
};

export type NavSection = { section: string; items: NavItem[] };

const everyone = ALL_ROLES;
const owner = rolesFor("branch_management");

export const nav: NavSection[] = [
  { section: t.overview, items: [{ label: t.dashboard, icon: LayoutDashboardIcon, href: "/dashboard", allowed_roles: everyone }] },
  {
    section: t.money,
    items: [
      { label: t.banking, icon: LandmarkIcon, href: "/banking", allowed_roles: everyone },
      {
        label: t.financialRecords,
        icon: BookOpenCheckIcon,
        allowed_roles: everyone,
        chevron: true,
        children: [
          { label: t.financeBills, icon: BookOpenCheckIcon, href: "/financial-records/bills", allowed_roles: everyone, count: "bills" },
          { label: t.financeReceipts, icon: BookOpenCheckIcon, href: "/financial-records/receipts", allowed_roles: everyone, count: "receipts" },
          { label: t.financeCategories, icon: BookOpenCheckIcon, href: "/financial-records/categories", allowed_roles: rolesFor("financial_categories") },
          { label: t.financeReconciliation, icon: BookOpenCheckIcon, href: "/financial-records/reconciliation", allowed_roles: everyone, count: "reconciliations" },
        ],
      },
    ],
  },
  {
    section: t.operations,
    items: [
      {
        label: t.sales,
        icon: ShoppingCartIcon,
        allowed_roles: everyone,
        chevron: true,
        children: [
          { label: t.invoices, icon: ShoppingCartIcon, href: "/sales/invoices", allowed_roles: everyone, count: "open_invoices" },
          { label: t.customers, icon: ShoppingCartIcon, href: "/sales/customers", allowed_roles: everyone },
          { label: t.payments, icon: ShoppingCartIcon, href: "/sales/payments", allowed_roles: everyone },
        ],
      },
      {
        label: t.itemsAndInventory,
        icon: PackageIcon,
        allowed_roles: everyone,
        chevron: true,
        children: [
          { label: t.items, icon: PackageIcon, href: "/items", allowed_roles: everyone },
          { label: t.itemSales, icon: PackageIcon, href: "/items/sales", allowed_roles: everyone },
          { label: t.adjustmentsAndHistory, icon: PackageIcon, href: "/items/adjustments", allowed_roles: everyone },
        ],
      },
      {
        label: t.branches,
        icon: Building2Icon,
        allowed_roles: owner,
        chevron: true,
        children: [
          { label: t.branches, icon: Building2Icon, href: "/branches", allowed_roles: owner, count: "branches" },
          { label: t.branchManagers, icon: Building2Icon, href: "/branches/managers", allowed_roles: owner, count: "managers" },
        ],
      },
    ],
  },
  {
    section: t.insights,
    items: [
      { label: t.aiAdvisor, icon: SparklesIcon, href: "/advisor", allowed_roles: everyone },
      { label: t.monthlyReports, icon: FileBarChartIcon, href: "/monthly-reports", allowed_roles: everyone },
      {
        label: t.forecasting,
        icon: TrendingUpIcon,
        // Owner only, like Branches: a Branch Manager can't use it, so it isn't offered. The page still tells a manager
        // who reaches it by link that forecasting is the owner's.
        allowed_roles: owner,
        href: "/forecasting",
      },
    ],
  },
];

export const settingsHref = "/settings/profile";

export const hasBranchControls = (pathname: string) =>
  pathname === "/monthly-reports" || pathname.startsWith("/monthly-reports/") || pathname === "/dashboard" || pathname === "/forecasting";

export function isCurrent(href: string, pathname: string): boolean {
  if (href === "/forecasting" || href === "/forecasting/scenarios") return pathname === "/forecasting" || pathname.startsWith("/forecasting/");
  if (href === "/banking") return pathname === href || pathname.startsWith("/banking/");
  if (href === "/monthly-reports") return pathname === href || pathname.startsWith("/monthly-reports/");
  if (href.startsWith("/financial-records/")) return pathname === href || pathname.startsWith(`${href}/`);
  if (href === "/advisor") return pathname === href || pathname.startsWith("/advisor/");
  if (href === "/items/sales") return pathname === href || pathname.startsWith("/items/sales/");
  if (href === "/sales/invoices" || href === "/sales/customers" || href === "/sales/payments") return pathname === href || pathname.startsWith(`${href}/`);
  if (href === "/items/adjustments") return pathname === href;
  if (href === "/items") return pathname === href || (pathname.startsWith("/items/") && !isCurrent("/items/sales", pathname) && pathname !== "/items/adjustments");
  if (href === "/branches/managers") return pathname === href;
  if (href === "/branches") return pathname === href || (pathname.startsWith("/branches/") && pathname !== "/branches/managers");
  return pathname === href;
}

/** Whether a nav item is the current page, by its route (`isCurrent`) */
export const isItemCurrent = (item: NavItem, pathname: string): boolean => isCurrent(item.href!, pathname);
