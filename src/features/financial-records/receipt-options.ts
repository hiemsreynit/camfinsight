"use client";

import { useMemo } from "react";
import type { FinancialAccount } from "@/lib/types/financial-accounts";
import type { FinancialCategory } from "@/lib/types/financial-categories";
import { listFinancialCategoriesAction, listPaymentAccountsAction } from "./actions";
import { useRemote } from "./use-remote";

export type ReceiptOptions = {
  /** Active EXPENSE categories, and the receipt's own when it has another (RCT: any type, any state, is allowed at save) */
  categories: FinancialCategory[];
  /** The caller's active accounts as the server lists them (a Manager's list is theirs), and the receipt's own when it has been turned off */
  accounts: FinancialAccount[];
  state: "loading" | "error" | "ready";
  reload: () => void;
};

/**
 * The pickers of the receipt form, read from the backend: the lists are the server's. A receipt keeps the category and
 * the account it was saved with even when they have since been turned off, so those are added to the list (an account
 * as inactive, which the picker shows and won't let you choose again).
 */
export function useReceiptOptions(current: { category_id: string | null; category_name: string | null; account_id: string | null; account_name: string | null; currency: FinancialAccount["currency"] | null; branch_id: string | null }, enabled = true): ReceiptOptions {
  const categories = useRemote("receipt-categories", () => listFinancialCategoriesAction({ type: "EXPENSE", status: "ACTIVE" }), enabled);
  const accounts = useRemote("receipt-accounts", () => listPaymentAccountsAction(), enabled);

  const categoryList = useMemo(() => {
    const list = [...(categories.data ?? [])];
    if (current.category_id && current.category_name && !list.some((row) => row.category_id === current.category_id)) {
      list.push({ category_id: current.category_id, business_id: null, category_name: current.category_name, category_type: "EXPENSE", color: "grey", is_active: false, is_system: false });
    }
    return list;
  }, [categories.data, current.category_id, current.category_name]);

  const accountList = useMemo<FinancialAccount[]>(() => {
    const list: FinancialAccount[] = (accounts.data ?? []).map((account) => ({
      financial_account_id: account.financial_account_id,
      business_id: "",
      account_name: account.account_name,
      account_type: account.account_type,
      currency: account.currency,
      current_balance: account.current_balance,
      is_business_wide: account.is_business_wide,
      account_number_last4: null,
      is_active: account.is_active,
      branch_id: account.branch_id ?? null,
    }));
    if (current.account_id && current.account_name && !list.some((row) => row.financial_account_id === current.account_id)) {
      list.push({ financial_account_id: current.account_id, business_id: "", account_name: current.account_name, account_type: "CASH_TILL", currency: current.currency ?? "USD", current_balance: 0, is_business_wide: current.branch_id === null, account_number_last4: null, is_active: false, branch_id: current.branch_id });
    }
    return list;
  }, [accounts.data, current.account_id, current.account_name, current.currency, current.branch_id]);

  const state = categories.state === "error" || accounts.state === "error" ? "error" : categories.state === "loading" || accounts.state === "loading" ? "loading" : "ready";
  return {
    categories: categoryList,
    accounts: accountList,
    state,
    reload: () => {
      if (categories.state === "error") categories.reload();
      if (accounts.state === "error") accounts.reload();
    },
  };
}
