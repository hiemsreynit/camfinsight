import type { Metadata } from "next";
import { AuthShell } from "@/features/authentication/auth-shell";
import { pageTitles } from "@/features/authentication/content";
import { VerifyEmailFlow } from "@/features/authentication/verify-email-flow";

export const metadata: Metadata = { title: pageTitles.verifyEmail };

export default function VerifyEmailPage() {
  return (
    <AuthShell layout="panel" panel="signUp">
      <VerifyEmailFlow />
    </AuthShell>
  );
}
