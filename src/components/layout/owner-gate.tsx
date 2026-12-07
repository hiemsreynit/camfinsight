"use client";

import { Skeleton } from "@/components/ui/skeleton";
import { canAccess, type Area } from "@/lib/permissions";
import { ForbiddenScreen } from "./forbidden-screen";
import { useCurrentUser } from "./use-current-user";

export function OwnerGate({ children, area = "branch_management" }: { children: React.ReactNode; area?: Area }) {
  const user = useCurrentUser();
  if (user === null) return <PageSkeleton />;
  if (!canAccess(user, area)) return <ForbiddenScreen />;
  return <>{children}</>;
}

function PageSkeleton() {
  return (
    <div aria-busy="true" className="flex flex-col gap-6">
      <Skeleton className="h-9 w-48" />
      <Skeleton className="h-5 w-full max-w-xl" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-32 rounded-xl" />
        ))}
      </div>
    </div>
  );
}
