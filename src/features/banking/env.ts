import type { BusinessRows } from "@/lib/business-rows";
import { canAccess } from "@/lib/permissions";
import type { User } from "@/lib/types/authentication";
import type { BankingRows } from "./banking-rows";
import type { Env } from "./banking-env";

export function buildEnv({ rows, shared, user }: { rows: BankingRows; shared: BusinessRows; user: User; branch?: string | null }): Env {
  const stored = shared.business.exchange_rate;
  const rate = stored ? stored : null;
  return {
    rows,
    branches: shared.branches,
    managers: shared.managers,
    rate,
    caller: { user_id: user.user_id ?? "", user_name: user.user_name, is_owner: canAccess(user, "banking_owner"), branch_id: user.branch_id ?? null },
  };
}
