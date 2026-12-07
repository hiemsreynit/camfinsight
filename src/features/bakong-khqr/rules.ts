import { fieldErrors } from "./content";

/** The Bakong account is up to 32 characters in a KHQR, the merchant name 25 and the city 15 */
export const LIMITS = { account_username: 32, account_name: 25, merchant_city: 15 } as const;

const ACCOUNT = /^[^\s@]+@[^\s@]+$/;

export function accountUsernameError(value: string): string | undefined {
  const text = value.trim();
  if (text === "") return fieldErrors.accountUsername;
  if (text.length > LIMITS.account_username) return fieldErrors.accountUsernameLong;
  return ACCOUNT.test(text) ? undefined : fieldErrors.accountUsernameFormat;
}

export function accountNameError(value: string): string | undefined {
  const text = value.trim();
  if (text === "") return fieldErrors.accountName;
  return text.length > LIMITS.account_name ? fieldErrors.accountNameLong : undefined;
}

export const cityError = (value: string) => (value.trim().length > LIMITS.merchant_city ? fieldErrors.cityLong : undefined);


export const branchError = (value: string, activeIds: string[]) => (activeIds.includes(value) ? undefined : fieldErrors.branch);
