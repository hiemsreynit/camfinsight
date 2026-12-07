import { fieldErrors } from "./content";

/** `client_id` is varchar 100; the bank accounts are varchar 50 */
export const LIMITS = { client_id: 100, parent_account: 50 } as const;

export function accountIdError(value: string): string | undefined {
  const text = value.trim();
  if (text === "") return fieldErrors.accountId;
  return text.length > LIMITS.client_id ? fieldErrors.accountIdLong : undefined;
}

export const secretKeyError = (value: string) => (value.trim() === "" ? fieldErrors.secretKey : undefined);

/** The account number the payments go to: required, and only its length is checked */
export const bankAccountError = (value: string) => (value.trim() === "" ? fieldErrors.accountNumber : value.trim().length > LIMITS.parent_account ? fieldErrors.bankAccountLong : undefined);

export const branchError = (value: string, activeIds: string[]) => (activeIds.includes(value) ? undefined : fieldErrors.branch);
