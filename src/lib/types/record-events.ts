export type RecordType = "BILL" | "RECEIPT" | "RECONCILIATION";

export type RecordEvent = {
  record_event_id: string;
  record_type: RecordType;
  /** Stays after a discard */
  record_id: string;
  /** e.g. PAYMENT_RECORDED, PAYMENT_REVERSED, SIGNED_OFF */
  event_type: string;
  /** Reason, note, or "9 fields extracted · 2 corrected by you" */
  detail?: string | null;
  /** Null for System */
  actor_id?: string | null;
  created_at: string;
};
