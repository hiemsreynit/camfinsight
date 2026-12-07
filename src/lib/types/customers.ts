export type Customer = {
  customer_id: string;
  /** Required, max 100 */
  customer_name: string;
  /** Optional, max 20; digits, spaces, `+`, `-`, `(`, `)` */
  phone_number?: string | null;
  /** Optional, max 50 */
  email?: string | null;
  address?: string | null;
  /** Default true */
  is_active: boolean;
  created_at: string;
  updated_at: string;
  webill_account_no?: string | null;
  business_id: string;
  anonymized_at?: string | null;
};
