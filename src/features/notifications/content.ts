import { fill } from "@/lib/fill";
import type { AlertType } from "@/lib/types/notifications";

export { fill };

// ---- Page titles ---------------------------------------------------------------------
export const pageTitles = {
  notifications: "Notifications · CamFinSight",
  preferences: "Notification preferences · CamFinSight",
} as const;

// ---- Shared by the load states -------------------------------------------------------------------------
export const answers = {
  loadFailed: "Couldn't load this page. Try again.",
  tryAgain: "Try again",
} as const;

// ---- The types' names and descriptions -----------------------------------------------------------------
export const alertNames: Record<AlertType, string> = {
  DUE_DATE: "Due date",
  STOCK: "Stock",
  IMPORT: "Import",
  MONTHLY_REPORT: "Monthly report",
  UNMATCHED_LINES: "Unmatched lines",
  INTEGRATION_FAILURE: "Integration failure",
  REVENUE_DRIFT: "Revenue drift",
  BUDGET_EXCEEDED: "Budget exceeded",
  REVIEW_SUBMITTED: "Review submitted",
  REVIEW_RETURNED: "Review returned",
  REVIEW_SIGNED_OFF: "Review signed off",
  CATEGORY_REQUEST: "Category request",
  DAILY_SALES: "Daily sales",
  INVOICE_PAID: "Invoice paid",
};

export const alertDescriptions: Record<AlertType, string> = {
  DUE_DATE: "Invoices and bills: 3 days before the due date, and on the day they become overdue.",
  STOCK: "An item reaches or falls below its minimum.",
  IMPORT: "An import has finished, failed or needs your review.",
  MONTHLY_REPORT: "The monthly report is ready to view.",
  UNMATCHED_LINES: "Bank statement lines are still unmatched after 7 days.",
  INTEGRATION_FAILURE: "A Shopify, WeBill365 or POS sync or sale fails.",
  REVENUE_DRIFT: "Revenue moves more than 20% from the forecast over the last 7 days.",
  BUDGET_EXCEEDED: "Spending in an expense category passes its budget.",
  REVIEW_SUBMITTED: "A Branch Manager submits a reconciliation for sign-off.",
  REVIEW_RETURNED: "A reconciliation is sent back for correction.",
  REVIEW_SIGNED_OFF: "The Business Owner signs off a reconciliation you prepared.",
  CATEGORY_REQUEST: "A Branch Manager asks for a new category.",
  DAILY_SALES: "The day's sales summary, at 20:00.",
  INVOICE_PAID: "A customer pays an invoice, in part or in full.",
};

// ---- The bell ------------------------------------------------------------------------------------------------
export const bell = {
  label: "Notifications",
  markAllRead: "Mark all as read",
  viewAll: "View all",
  empty: "You're all caught up.",
  loadFailed: "Couldn't load your notifications. Try again.",
  tryAgain: "Try again",
} as const;

// ---- The page ------------------------------------------------------------------------------------------------
export const page = {
  title: "Notifications",
  ownerText: "Financial and System alerts. Each one links to the record it is about and is marked read when you open it.",
  managerText: "Alerts for {branch_name}. Each one links to the record it is about.",
  markAllRead: "Mark all as read",
  preferences: "Preferences",
  tabAll: "All",
  tabUnread: "Unread",
  tabFinancial: "Financial",
  tabSystem: "System",
  typeFilter: "Type: {type}",
  typeAll: "Type: All",
  branchFilter: "Branch: {branch_name}",
  branchAll: "Branch: All branches",
  groupToday: "Today",
  groupYesterday: "Yesterday",
  groupEarlier: "Earlier",
  allBranches: "All branches",
  loadMore: "Load more",
  markRead: "Mark as read",
  markUnread: "Mark as unread",
  managerNote: "You are viewing {branch_name} only. Alerts from other branches are not included.",
  cardTitle: "Where alerts are sent",
  deliveryApp: "Alerts reach you in the app.",
  deliveryTelegramOn: "They also arrive on Telegram.",
  deliveryTelegramOff: "Telegram is not connected.",
  deliverySetUp: "Set up Telegram",
  deliveryManage: "Manage delivery",
  manage: "Manage",
  inApp: "In the app",
  on: "On",
  telegram: "Telegram",
  connected: "Connected",
  notConnected: "Not connected",
  viewAllNotifications: "View all notifications",
  unread: "Unread",
  clearFilters: "Clear filters",
  actionsFor: "Actions for {name}",
} as const;

export const emptyStates = {
  none: "No notifications yet.",
  unread: "No unread notifications.",
  filtered: "No notifications match these filters.",
} as const;

// ---- Preferences -----------------------------------------------------------------------------------------------
export const preferences = {
  breadcrumbHome: "Notifications",
  breadcrumbPage: "Preferences",
  title: "Notification preferences",
  text: "Choose where you get each alert type: in the app, and optionally on Telegram. These settings apply only to you.",
  cardTitle: "Alert types",
  columnAlert: "Alert",
  columnInApp: "In-app",
  columnTelegram: "Telegram",
  ownerOnly: "Owner only",
  save: "Save preferences",
  reset: "Reset to defaults",
  switchName: "{type}: {channel}",
  groupFinancial: "Financial",
  groupSystem: "System",
  unsaved: "You have unsaved changes.",
  telegramBanner: "Link Telegram in Security to get alerts there.",
  connectTelegram: "Connect Telegram",
} as const;

// ---- Toasts and inline answers ----------------------------------------------------------------------------------
export const toasts = {
  saved: "Preferences saved.",
  rowFailed: "Couldn't update this notification. Try again.",
  manyFailed: "Couldn't update these notifications. Try again.",
  loadMoreFailed: "Couldn't load more. Try again.",
} as const;

export const saveFailed = "Couldn't save your preferences. Try again.";

export const relativeTimes = {
  now: "Just now",
  oneMinute: "1 minute ago",
  minutes: "{n} minutes ago",
  oneHour: "1 hour ago",
  hours: "{n} hours ago",
  oneDay: "1 day ago",
  days: "{n} days ago",
} as const;
