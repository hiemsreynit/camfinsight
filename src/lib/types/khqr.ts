import type { Currency } from "./financial-accounts";

/** Where each channel's QR comes from: Bakong (direct) or WeBill365 */
export type KhqrChannel = "BAKONG" | "WEBILL365";

export type BakongStatus = "NOT_CONNECTED" | "CONNECTED" | "ERROR" | "DISCONNECTED";

/** `GET /integrations/bakong` and what saving or disconnecting answers */
export type BakongConnection = {
  status: BakongStatus;
  connected: boolean;
  account_username?: string | null;
  account_name?: string | null;
  merchant_city?: string | null;
  branch_id?: string | null;
  /** FinSight has its own National Bank token, so payments are confirmed automatically; false: they are not, whatever the business does */
  platform_token?: boolean;
  /** `stub` answers without calling Bakong: local runs only */
  client: "http" | "stub";
  preferred_channel: KhqrChannel;
  webill_connected: boolean;
  last_error?: string | null;
};

export type KhqrPaymentStatus = "PENDING" | "PAID" | "EXPIRED" | "CANCELLED" | "UNCONFIRMED" | "FAILED";

/** One QR payment of an invoice */
export type KhqrPayment = {
  khqr_payment_id: string;
  invoice_id: string;
  channel: KhqrChannel;
  status: KhqrPaymentStatus;
  amount: number;
  currency: Currency;
  qr_string?: string | null;
  /** The QR already drawn by the service; shown as an image, never inserted as markup */
  qr_svg?: string | null;
  expires_at?: string | null;
  merchant_name?: string | null;
  paid_at?: string | null;
  bank_reference?: string | null;
  /** Another channel can take over (the owner connected WeBill365 too) */
  can_use_webill?: boolean;
  message?: string | null;
  /** The code carries no amount and the payer chooses it (a WeBill365 bill made for any amount) */
  any_amount?: boolean;
};

/** Error codes of the KHQR endpoints the screens word themselves; any other shows the service's message */
export const KHQR_CODES = {
  notConnected: ["KHQR_NOT_AVAILABLE", "KHQR_NOT_CONNECTED", "NO_PAYMENT_CHANNEL", "BAKONG_NOT_CONNECTED"],
  notPayable: ["INVOICE_NOT_BILLABLE", "INVOICE_NOT_PAYABLE"],
  forbidden: ["FORBIDDEN_ROLE", "FORBIDDEN"],
  unreachable: ["DEPENDENCY_UNAVAILABLE", "UNAVAILABLE"],
} as const;
