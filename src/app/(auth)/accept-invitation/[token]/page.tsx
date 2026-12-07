import type { Metadata } from "next";
import { Suspense } from "react";
import { ActivateAccount } from "@/features/authentication/activate-account";
import { AuthShell } from "@/features/authentication/auth-shell";
import { pageTitles } from "@/features/authentication/content";

export const metadata: Metadata = { title: pageTitles.acceptInvitation };

export default function AcceptInvitationPage({ params }: PageProps<"/accept-invitation/[token]">) {
  return (
    <AuthShell layout="single">
      <Suspense fallback={null}>
        <Activate params={params} />
      </Suspense>
    </AuthShell>
  );
}

async function Activate({ params }: { params: PageProps<"/accept-invitation/[token]">["params"] }) {
  const { token } = await params;
  return <ActivateAccount token={token} />;
}
