import type { Metadata } from "next";
import { Suspense } from "react";
import { AcceptTransfer } from "@/features/profile-and-business/accept-transfer";
import { pageTitles } from "@/features/profile-and-business/content";

export const instant = false;

export const metadata: Metadata = { title: pageTitles.accept };

export function generateStaticParams() {
  return [{ token: "offer" }];
}

export default function AcceptTransferPage({ params }: PageProps<"/settings/ownership/accept/[token]">) {
  return (
    <Suspense fallback={null}>
      <Accept params={params} />
    </Suspense>
  );
}

async function Accept({ params }: { params: PageProps<"/settings/ownership/accept/[token]">["params"] }) {
  const { token } = await params;
  return <AcceptTransfer token={token} />;
}
