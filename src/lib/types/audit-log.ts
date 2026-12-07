export type InvoiceChangeAction = "CREATE" | "UPDATE" | "SENT" | "REMINDER" | "PAYMENT_RECORDED" | "CANCELLED";

export type ChangeLog = {
  change_log_id: string;
  /** The table name of the changed record: `invoices` */
  record_type: string;
  record_id: string;
  /** e.g. CREATE, UPDATE, DELETE; for an invoice, an {@link InvoiceChangeAction} */
  action: string;
  /** A JSON object of only the changed fields, keyed by dictionary names */
  previous_value?: string | null;
  new_value?: string | null;
  change_at: string;
  user_id?: string | null;
  business_id: string;
};
