import type { Metadata } from "next";
import { AddBranch } from "@/features/branch-management/add-branch";
import { pageTitles } from "@/features/branch-management/content";

export const instant = false;

export const metadata: Metadata = { title: pageTitles.addBranch };

export default function AddBranchPage() {
  return <AddBranch />;
}
