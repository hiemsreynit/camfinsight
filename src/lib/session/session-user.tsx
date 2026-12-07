"use client";

import { createContext, Fragment, useContext } from "react";
import type { User } from "@/lib/types/authentication";

export type SessionUser = {
  user: User & { user_id: string };
  business_name: string | null;
};

const SessionUserContext = createContext<SessionUser | null>(null);

export function SessionUserProvider({ value, children }: { value: SessionUser; children: React.ReactNode }) {
  // Keyed by who is signed in: should the user ever change without a page load, every
  // provider below starts empty instead of showing the previous user's data
  return (
    <SessionUserContext.Provider value={value}>
      <Fragment key={`${value.user.user_id}:${value.user.business_id ?? ""}`}>{children}</Fragment>
    </SessionUserContext.Provider>
  );
}

export const useSessionUser = () => useContext(SessionUserContext);
