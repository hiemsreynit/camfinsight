/** `notifications.feed` */
export type NotificationFeed = "FINANCIAL" | "SYSTEM";

/** `notifications.alert_type`, in display order */
export type AlertType =
  | "DUE_DATE"
  | "STOCK"
  | "IMPORT"
  | "MONTHLY_REPORT"
  | "UNMATCHED_LINES"
  | "INTEGRATION_FAILURE"
  | "REVENUE_DRIFT"
  | "BUDGET_EXCEEDED"
  | "REVIEW_SUBMITTED"
  | "REVIEW_RETURNED"
  | "REVIEW_SIGNED_OFF"
  | "CATEGORY_REQUEST"
  | "DAILY_SALES"
  | "INVOICE_PAID";

/** `notifications.related_record_type`: the table of the related record */
export type RelatedRecordType =
  | "bills"
  | "invoices"
  | "items"
  | "import_jobs"
  | "monthly_reports"
  | "reconciliations"
  | "integrations"
  | "forecasts"
  | "target_budgets"
  | "business_categories"
  | "sales";

export type NotificationParams = {
  DUE_DATE: {
    record_kind: "BILL" | "INVOICE";
    number: string;
    counterparty_name: string;
    due_date: string;
    amount: number;
    currency: "USD" | "KHR";
    due_state: "DUE_SOON" | "OVERDUE";
  };
  STOCK: { item_name: string; quantity: number; minimum_stock: number };
  IMPORT: { import_status: "COMPLETED" | "NEEDS_REVIEW" | "FAILED"; source_name: string };
  MONTHLY_REPORT: { report_month: string; is_complete: boolean };
  UNMATCHED_LINES: { unmatched_count: number; source_name: string };
  INTEGRATION_FAILURE: { provider: "SHOPIFY" | "WEBILL365" | "POS"; reason: string };
  /** A signed integer: negative is below the forecast */
  REVENUE_DRIFT: { drift_percent: number; period_start: string; period_end: string };
  BUDGET_EXCEEDED: { budget_name: string; category_name: string };
  REVIEW_SUBMITTED: { account_name: string; period_end: string; submitted_by_name: string };
  REVIEW_RETURNED: { account_name: string; period_end: string; review_note: string };
  REVIEW_SIGNED_OFF: { account_name: string; period_end: string; signed_off_by_name: string };
  CATEGORY_REQUEST: { category_name: string; category_type: "INCOME" | "EXPENSE"; reason: string; requested_by_name: string };
  /** `top_item_name` is null on a day without sales */
  DAILY_SALES: { date: string; sales_count: number; revenue_usd: number; top_item_name: string | null; refunds_count: number };
  /** `is_fully_paid` false: a part payment, with `balance_due` still to pay */
  INVOICE_PAID: { invoice_number: string; customer_name: string; amount: number; currency: "USD" | "KHR"; balance_due: number; is_fully_paid: boolean };
};

type NotificationOf<T extends AlertType> = {
  notification_id: string;
  feed: NotificationFeed;
  alert_type: T;
  message: string;
  params: NotificationParams[T];
  related_record_type?: RelatedRecordType | null;
  related_record_id?: string | null;
  is_read: boolean;
  read_at?: string | null;
  dedup_key: string;
  is_sent_to_telegram: boolean;
  created_at: string;
  user_id: string;
  /** Null for a business-wide alert */
  branch_id?: string | null;
};

/** The `notifications` row; `params` is typed by `alert_type` */
export type Notification = { [T in AlertType]: NotificationOf<T> }[AlertType];

/** One alert type's channels in `users.notification_preferences` */
export type AlertChannels = { in_app: boolean; telegram: boolean };

export type NotificationPreferences = {
  version: 1;
  alerts: Partial<Record<AlertType, AlertChannels>>;
};
