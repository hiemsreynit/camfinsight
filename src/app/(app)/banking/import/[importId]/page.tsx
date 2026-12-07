import type { Metadata } from "next";
import { Suspense } from "react";
import { pageTitles } from "@/features/banking/content";
import { ImportFlow } from "@/features/banking/import/import-flow";

export const instant = false;

export const metadata: Metadata = { title: pageTitles.importStep };

export default function ImportStepPage({ params }: PageProps<"/banking/import/[importId]">) {
  return (
    <Suspense fallback={null}>
      <Flow params={params} />
    </Suspense>
  );
}

async function Flow({ params }: { params: PageProps<"/banking/import/[importId]">["params"] }) {
  const { importId } = await params;
  return <ImportFlow importId={importId} />;
}
