export type CategoryType = "INCOME" | "EXPENSE" | "SYSTEM";

export type FinancialCategory = {
  category_id: string;
  business_id: string | null;
  /** varchar 100, unique per type ignoring letter case and outer spaces */
  category_name: string;
  /** Locks once a record uses it */
  category_type: CategoryType;
  /** Assigned, not chosen by the user */
  color: string;
  /** An off category is hidden from new records */
  is_active: boolean;
  /** Transfer and Uncategorised; can't be changed or targeted by a rule */
  is_system: boolean;
};

export type FinancialCategoryDetail = {
  category: FinancialCategory;
  month: string;
  used_in_month: number;
  used_all_time: number;
  rule_count: number;
};

export type MatchType = "CONTAINS" | "STARTS_WITH" | "EQUALS";

export type CategorizationRule = {
  rule_id: string;
  business_id: string;
  match_type: MatchType;
  /** varchar 100 */
  match_text: string;
  /** Not a system category */
  category_id: string;
  is_active: boolean;
  created_by: string | null;
  /** The newest matching rule wins */
  created_at: string;
};

export type CategoryRequest = {
  category_request_id: string;
  business_id: string;
  category_name: string;
  category_type: "INCOME" | "EXPENSE";
  message?: string | null;
  requested_by: string;
  created_at: string;
};
