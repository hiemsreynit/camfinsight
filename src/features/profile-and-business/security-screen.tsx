"use client";

import { useCurrentUser } from "@/components/layout/use-current-user";
import { Fresh } from "@/components/shared/fresh";
import { Skeleton } from "@/components/ui/skeleton";
import { canAccess } from "@/lib/permissions";
import { useArrivalFocus } from "@/lib/use-focus";
import { ChangePasswordCard } from "./change-password-card";
import { security } from "./content";
import { DeleteAccountCard } from "./delete-account-card";
import { GoogleCard } from "./google-card";
import { PageTitle } from "./page-title";

export function SecurityScreen() {
  return (
    <Fresh>
      <Screen />
    </Fresh>
  );
}

function Screen() {
  const { root } = useArrivalFocus("h2");
  const user = useCurrentUser();

  return (
    <div ref={root} className="flex flex-col gap-6">
      <PageTitle title={security.heading} />
      {user === null || user.user_id === undefined ? (
        <div aria-busy="true" className="flex flex-col gap-4">
          <Skeleton className="h-64 rounded-xl" />
          <Skeleton className="h-20 rounded-xl" />
          <Skeleton className="h-20 rounded-xl" />
        </div>
      ) : (
        <>
          <ChangePasswordCard user={user} />
          <div className="rounded-xl border bg-card">
            <GoogleCard user={{ ...user, user_id: user.user_id }} />
          </div>
          {canAccess(user, "delete_account") ? <DeleteAccountCard /> : null}
        </>
      )}
    </div>
  );
}
