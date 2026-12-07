import type { Metadata } from "next";
import { Suspense } from "react";
import { EditBranch } from "@/features/branch-management/edit-branch";
import { pageTitles } from "@/features/branch-management/content";

export const instant = false;

export const metadata: Metadata = { title: pageTitles.editBranch };

export default function EditBranchPage({ params }: PageProps<"/branches/[branch_id]/edit">) {
  return (
    <Suspense fallback={null}>
      <Edit params={params} />
    </Suspense>
  );
}

async function Edit({ params }: { params: PageProps<"/branches/[branch_id]/edit">["params"] }) {
  const { branch_id } = await params;
  return <EditBranch branch_id={branch_id} />;
}
