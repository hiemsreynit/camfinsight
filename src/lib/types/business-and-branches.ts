export type Business = {
  business_id: string;
  business_name: string;
  email: string;
  phone_number?: string | null;
  address?: string | null;
  country?: string | null;
  /** Storage key of the uploaded logo */
  logo?: string | null;
  /** KHR per 1 USD, a whole number from 1 to 100,000 */
  exchange_rate: number;
  deleted_at?: string | null;
  created_at: string;
  updated_at: string;
};

export type Branch = {
  branch_id: string;
  branch_name: string;
  address?: string | null;
  contact_information?: string | null;
  /** Default true; changed only by Activate / Deactivate */
  is_active: boolean;
  /** Default false; one per business, changed only by Set as main */
  is_main_branch: boolean;
};
