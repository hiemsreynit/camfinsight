"use client";

import { useSessionUser } from "@/lib/session/session-user";
import type { User } from "@/lib/types/authentication";

export function useCurrentUser(): User | null {
  const session = useSessionUser();
  return session ? session.user : null;
}

export function useShellBusiness(): { business_name: string; logo?: string | null } {
  const session = useSessionUser();
  return { business_name: session?.business_name ?? "", logo: null };
}
