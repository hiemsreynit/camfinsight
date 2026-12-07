import type { Metadata } from "next";
import { Suspense } from "react";
import { BranchListSkeleton } from "@/features/branch-management/branch-skeleton";
import { pageTitles } from "@/features/branch-management/content";
import { ManagerList } from "@/features/branch-management/manager-list";
import { PageHeader } from "@/features/branch-management/page-header";

export const instant = false;

export const metadata: Metadata = { title: pageTitles.managers };

export default function BranchManagersPage() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-col gap-6">
          <PageHeader page="managers" />
          <BranchListSkeleton withCards={false} />
        </div>
      }
    >
      <ManagerList />
    </Suspense>
  );
}
