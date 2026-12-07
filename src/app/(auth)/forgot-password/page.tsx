import type { Metadata } from "next";
import { AuthShell } from "@/features/authentication/auth-shell";
import { pageTitles } from "@/features/authentication/content";
import { ForgotPasswordFlow } from "@/features/authentication/forgot-password-flow";

export const metadata: Metadata = { title: pageTitles.forgotPassword };

export default function ForgotPasswordPage() {
  return (
    <AuthShell layout="panel" panel="recovery">
      <ForgotPasswordFlow />
    </AuthShell>
  );
}
