import type { Metadata } from "next";
import { Suspense } from "react";
import { BranchList } from "@/features/branch-management/branch-list";
import { BranchesFallback } from "@/features/branch-management/branch-skeleton";
import { pageTitles } from "@/features/branch-management/content";

export const instant = false;

export const metadata: Metadata = { title: pageTitles.branches };

export default function BranchesPage() {
  return (
    <Suspense fallback={<BranchesFallback />}>
      <BranchList />
    </Suspense>
  );
}
