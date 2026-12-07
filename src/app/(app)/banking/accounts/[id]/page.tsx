import type { Metadata } from "next";
import { Suspense } from "react";
import { AccountDetails } from "@/features/banking/account-details";
import { pageTitles } from "@/features/banking/content";

export const instant = false;

export const metadata: Metadata = { title: pageTitles.account };

export default function AccountPage({ params }: PageProps<"/banking/accounts/[id]">) {
  return (
    <Suspense fallback={null}>
      <Details params={params} />
    </Suspense>
  );
}

async function Details({ params }: { params: PageProps<"/banking/accounts/[id]">["params"] }) {
  const { id } = await params;
  return <AccountDetails id={id} />;
}
