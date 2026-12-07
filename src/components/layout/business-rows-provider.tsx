"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { BusinessRows, ManagerRow, OwnerRow } from "@/lib/business-rows";
import { useSessionUser } from "@/lib/session/session-user";
import { getBranchAction, listBranchesAction, listBranchManagersAction } from "@/features/branch-management/actions";
import { getBusinessAction, getBusinessRateAction } from "@/lib/session/actions";
import { ScreenLoad, type LoadState } from "@/components/shared/screen-load";
import { Skeleton } from "@/components/ui/skeleton";

type Value = {
  rows: BusinessRows;
  update: (change: (rows: BusinessRows) => BusinessRows) => void;
  load: LoadState;
  reload: () => void;
};

const Context = createContext<Value | null>(null);

export function BusinessRowsProvider({ children }: { children: React.ReactNode }) {
  const session = useSessionUser();
  const [load, setLoad] = useState<LoadState>(session ? "loading" : "ready");
  const [attempt, setAttempt] = useState(0);
  const [rows, setRows] = useState<BusinessRows>(() => ({
    branches: [],
    managers: [],
    owner: (session?.user
      ? {
          user_id: session.user.user_id,
          user_name: session.user.user_name,
          email: session.user.email,
          role_name: session.user.role_name,
          branch_id: session.user.branch_id,
          business_id: session.user.business_id,
          is_email_verified: session.user.is_email_verified,
          requires_password_change: session.user.requires_password_change ?? false,
          is_active: session.user.is_active ?? true,
          profile_picture: session.user.profile_picture ?? null,
          language: session.user.language ?? "English",
        }
      : {
          user_id: "",
          user_name: "",
          email: "",
          role_name: "OWNER" as const,
          branch_id: null,
          business_id: null,
          is_email_verified: null,
          requires_password_change: false,
          is_active: true,
          profile_picture: null,
          language: "English" as const,
        }) as OwnerRow,
    business: {
      business_id: session?.user.business_id ?? "",
      business_name: session?.business_name ?? "",
      email: session?.user.email ?? "",
      phone_number: "",
      address: "",
      country: "",
      logo: null,
      exchange_rate: 0,
      deleted_at: null,
      created_at: "",
      updated_at: "",
    },
    transfer: null,
    wrong_passwords: 0,
    contact_banner: false,
  }));

  useEffect(() => {
    if (!session) return;
    let active = true;

    // A branch manager may not list the business's branches or managers, nor read the business settings: identity-service
    // answers 403 (owner only), which used to stop every page for managers. They load what they may: their own branch,
    // the business name from their session and the business rate from their branch's ledger.
    if (session.user.role_name === "BRANCH_MANAGER") {
      const ownBranchId = session.user.branch_id;
      void Promise.all([
        ownBranchId ? getBranchAction(ownBranchId) : Promise.resolve(null),
        getBusinessRateAction(),
      ]).then(([branchRes, rateRes]) => {
        if (!active) return;
        if (!branchRes || !branchRes.ok) {
          console.error("[business-rows] manager: own branch could not be loaded", {
            role: session.user.role_name,
            branch_id: ownBranchId,
            result: branchRes && !branchRes.ok ? { code: branchRes.code } : branchRes,
          });
          setLoad("error");
          return;
        }
        setRows((prev) => ({
          ...prev,
          branches: [branchRes.data],
          business: {
            ...prev.business,
            business_id: session.user.business_id ?? prev.business.business_id,
            business_name: session.business_name ?? prev.business.business_name,
            exchange_rate: rateRes.ok ? rateRes.data : 4100,
          },
          managers: [
            {
              user: {
                user_id: session.user.user_id,
                user_name: session.user.user_name,
                email: session.user.email,
                role_name: "BRANCH_MANAGER" as const,
                branch_id: ownBranchId,
                business_id: session.user.business_id ?? null,
                is_email_verified: session.user.is_email_verified,
                requires_password_change: session.user.requires_password_change ?? false,
                is_active: true,
                profile_picture: session.user.profile_picture ?? null,
                language: session.user.language ?? "English",
              },
              invitation: { status: "INVITED", sent_at: null, expires_at: null, accepted_at: null, branch_id: ownBranchId },
              last_sent_ms: null,
              invited_this_session: false,
              api_status: "ACTIVE",
            },
          ] as ManagerRow[],
        }));
        setLoad("ready");
      }).catch(() => {
        if (active) setLoad("error");
      });
      return () => {
        active = false;
      };
    }

    void Promise.all([
      listBranchesAction("all"),
      getBusinessAction(),
      listBranchManagersAction(),
    ]).then(([branchesRes, bizRes, managersRes]) => {
      if (!active) return;
      if (!branchesRes.ok || !bizRes.ok || !managersRes.ok) {
        console.error("[business-rows] owner data could not be loaded", {
          role: session.user.role_name,
          branches: branchesRes.ok ? "ok" : branchesRes.code,
          business: bizRes.ok ? "ok" : bizRes.code,
          managers: managersRes.ok ? "ok" : managersRes.code,
        });
        setLoad("error");
        return;
      }
      setRows((prev) => ({
        ...prev,
        branches: branchesRes.data,
        business: {
                ...prev.business,
                business_id: bizRes.data.business_id,
                business_name: bizRes.data.business_name,
                email: bizRes.data.email,
                phone_number: bizRes.data.phone_number ?? "",
                address: bizRes.data.address ?? "",
                country: bizRes.data.country ?? "",
                // The signed link: `logo` is the storage key ("identity/<id>.png"), which no browser can open
                logo: bizRes.data.logo_url ?? bizRes.data.logo ?? null,
                exchange_rate: bizRes.data.exchange_rate,
              },
        managers: managersRes.data.map((m) => {
                const isExpired = m.status === "INVITATION_EXPIRED";
                return {
                  user: {
                    user_id: m.user_id,
                    user_name: m.user_name,
                    email: m.email,
                    role_name: "BRANCH_MANAGER" as const,
                    branch_id: m.branch?.branch_id ?? null,
                    business_id: session?.user.business_id ?? null,
                    is_email_verified: null,
                    requires_password_change: m.status === "AWAITING_PASSWORD_CHANGE",
                    is_active: m.status !== "DEACTIVATED",
                    profile_picture: null,
                    language: "English" as const,
                  },
                  invitation: {
                    status: isExpired ? "EXPIRED" : "INVITED",
                    sent_at: m.invited_at ?? null,
                    expires_at: null,
                    accepted_at: m.activated_at ?? null,
                    branch_id: m.branch?.branch_id ?? null,
                  },
                  last_sent_ms: null,
                  invited_this_session: false,
                  api_status: m.status,
                };
              }) as ManagerRow[],
      }));
      setLoad("ready");
    }).catch(() => {
      if (active) setLoad("error");
    });

    return () => {
      active = false;
    };
  }, [session, attempt]);

  const update = useCallback((change: (rows: BusinessRows) => BusinessRows) => {
    setRows(change);
  }, []);

  const reload = useCallback(() => {
    setLoad("loading");
    setAttempt((value) => value + 1);
  }, []);
  const value = useMemo(() => ({ rows, update, load, reload }), [rows, update, load, reload]);
  return (
    <Context.Provider value={value}>
      {session && load !== "ready" ? (
        <main className="mx-auto flex min-h-dvh w-full max-w-screen-xl items-center px-4 py-10 sm:px-6">
          <div className="w-full">
            <ScreenLoad
              state={load}
              skeleton={<div className="flex flex-col gap-4"><Skeleton className="h-10 w-1/3" /><Skeleton className="h-48 w-full" /></div>}
              errorText="Business information is unavailable."
              errorHint="Business, branch, and manager data could not be loaded from the API. Retry to continue."
              retryLabel="Retry"
              onRetry={reload}
            >{null}</ScreenLoad>
          </div>
        </main>
      ) : children}
    </Context.Provider>
  );
}

export function useBusinessRows(): Value {
  const current = useContext(Context);
  if (!current) throw new Error("useBusinessRows must be used within a BusinessRowsProvider");
  return current;
}
