import type { Metadata } from "next";
import { Suspense } from "react";
import { BranchDetails } from "@/features/branch-management/branch-details";
import { pageTitles } from "@/features/branch-management/content";

export const instant = false;

export const metadata: Metadata = { title: pageTitles.details };

export default function BranchDetailsPage({ params }: PageProps<"/branches/[branch_id]">) {
  return (
    <Suspense fallback={null}>
      <Details params={params} />
    </Suspense>
  );
}

async function Details({ params }: { params: PageProps<"/branches/[branch_id]">["params"] }) {
  const { branch_id } = await params;
  return <BranchDetails branch_id={branch_id} />;
}
