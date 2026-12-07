export type AccountType = "CASH_TILL" | "BANK_ACCOUNT" | "MOBILE_WALLET";

export type Currency = "USD" | "KHR";

export type FinancialAccount = {
  financial_account_id: string;
  business_id: string;
  account_name: string;
  account_type: AccountType;
  currency: Currency;
  current_balance: number;
  /** True = shared by all branches */
  is_business_wide: boolean;
  /** varchar 4, shown as "•••• 4821" */
  account_number_last4?: string | null;
  /** Default true; an inactive account is never offered or listed */
  is_active: boolean;
  deactivated_at?: string | null;
  /** Null for a business-wide account */
  branch_id?: string | null;
};

export type Provider = "ABA" | "ACLEDA" | "WING";

export type FinancialAccountRow = {
  financial_account_id: string;
  business_id: string;
  /** Max 100, unique per business ignoring letter case; the two rows of a till share one name */
  account_name: string;
  account_type: AccountType;
  /** Required for bank accounts and wallets, null for tills */
  provider: Provider | null;
  /** Exactly 4 digits for bank accounts and wallets, null for tills */
  account_number_last4: string | null;
  currency: Currency;
  /** numeric(18,2), at least 0, can't change after creation */
  opening_balance: number;
  opening_balance_date: string;
  /** Opening balance plus posted transactions */
  current_balance: number;
  /** Null = business-wide; required for tills */
  branch_id: string | null;
  /** Tills only: shared by the USD row and the KHR row, and the till's id in routes */
  till_group_id: string | null;
  is_active: boolean;
  created_at: string;
  /** Set when deactivated, cleared on reactivate */
  deactivated_at: string | null;
};
