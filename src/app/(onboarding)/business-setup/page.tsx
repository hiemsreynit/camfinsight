import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { destinationFor, requireMe } from "@/components/layout/session-gate";
import { SessionLoadError } from "@/components/layout/session-load-error";
import { AuthShell } from "@/features/authentication/auth-shell";
import { BusinessSetupForm } from "@/features/authentication/business-setup-form";
import { pageTitles } from "@/features/authentication/content";
import { SetupAccountMenu } from "@/features/authentication/setup-account-menu";

export const metadata: Metadata = { title: pageTitles.businessSetup };

async function LiveSetup() {
  const me = await requireMe();
  if (!me) return <SessionLoadError />;
  const target = destinationFor(me);
  if (target !== "/business-setup") redirect(target);

  return (
    <AuthShell layout="single" wide tight account={<SetupAccountMenu userName={me.user_name || "Business Owner"} picture={me.profile_picture} />}>
      <BusinessSetupForm prefilledEmail={me.email} />
    </AuthShell>
  );
}

export default function BusinessSetupPage() {
  return (
    <Suspense fallback={<AuthShell layout="single" wide tight><BusinessSetupForm /></AuthShell>}>
      <LiveSetup />
    </Suspense>
  );
}
