"use client";

import type { FinancialAccount } from "@/lib/types/financial-accounts";
import { ChoiceField, type ChoiceOption } from "./choice-field";
import { labels, payments } from "./content";

export const accountLabel = (account: Pick<FinancialAccount, "account_name" | "account_number_last4" | "currency">) => {
  if (account.account_number_last4) return `${account.account_name} •••• ${account.account_number_last4}`;
  // A cash till is a USD row and a KHR row with one name: the currency tells them apart
  return account.account_name.endsWith(account.currency) ? account.account_name : `${account.account_name} · ${account.currency}`;
};

export function AccountPicker({
  accounts,
  branches,
  value,
  error,
  hint,
  label = payments.paidFrom,
  placeholder = payments.chooseAccount,
  onChange,
}: {
  accounts: FinancialAccount[];
  branches: { branch_id: string; branch_name: string }[];
  value: string;
  error?: string;
  hint?: React.ReactNode;
  label?: string;
  placeholder?: string;
  onChange: (account_id: string) => void;
}) {
  const options: ChoiceOption[] = accounts.map((account) => ({
    value: account.financial_account_id,
    label: accountLabel(account),
    detail: account.is_active ? (account.is_business_wide ? labels.businessWide : (branches.find((branch) => branch.branch_id === account.branch_id)?.branch_name ?? "")) : "Inactive",
    disabled: !account.is_active,
  }));
  return <ChoiceField field="financial_account_id" label={label} placeholder={placeholder} value={value} options={options} error={error} hint={hint} onChange={onChange} />;
}
