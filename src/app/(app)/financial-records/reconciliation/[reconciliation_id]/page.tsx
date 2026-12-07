import type { Metadata } from "next";
import { Suspense } from "react";
import { pageTitles } from "@/features/financial-records/content";
import { ReconciliationPage } from "@/features/financial-records/reconciliation-page";

export const instant = false;

export const metadata: Metadata = { title: pageTitles.workspace };

export default function ReconciliationDetailPage({ params }: PageProps<"/financial-records/reconciliation/[reconciliation_id]">) {
  return (
    <Suspense fallback={null}>
      <Details params={params} />
    </Suspense>
  );
}

async function Details({ params }: { params: PageProps<"/financial-records/reconciliation/[reconciliation_id]">["params"] }) {
  const { reconciliation_id } = await params;
  return <ReconciliationPage reconciliation_id={reconciliation_id} />;
}
