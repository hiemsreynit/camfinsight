export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 64;

export type PasswordIdentity = { email?: string; user_name?: string };

export type PasswordChecks = {
  length: boolean;
  upper: boolean;
  lower: boolean;
  number: boolean;
  special: boolean;
  identity: boolean;
};

function contains(lowerPassword: string, value: string | undefined): boolean {
  if (!value) return false;
  const trimmed = value.trim().toLowerCase();
  if (!trimmed) return false;
  if (lowerPassword.includes(trimmed)) return true;
  const tokens = trimmed.split(/[\s@._\-+]+/).filter((t) => t.length >= 3);
  return tokens.some((token) => lowerPassword.includes(token));
}

export function passwordChecks(password: string, identity: PasswordIdentity = {}): PasswordChecks {
  const lower = password.toLowerCase();
  return {
    length: password.length >= PASSWORD_MIN && password.length <= PASSWORD_MAX,
    upper: /\p{Lu}/u.test(password),
    lower: /\p{Ll}/u.test(password),
    number: /\p{Nd}/u.test(password),
    special: /[^\p{L}\p{Nd}]/u.test(password),
    identity: !contains(lower, identity.email) && !contains(lower, identity.user_name),
  };
}

export const meetsPolicy = (checks: PasswordChecks) => checks.length && checks.upper && checks.lower && checks.number && checks.special;
