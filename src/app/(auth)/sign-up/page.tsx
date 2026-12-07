import type { Metadata } from "next";
import { AuthShell } from "@/features/authentication/auth-shell";
import { pageTitles } from "@/features/authentication/content";
import { DemoSignUpNotice } from "@/features/authentication/demo-sign-up-notice";
import { SignUpForm } from "@/features/authentication/sign-up-form";
import { isDemoMode } from "@/lib/demo-mode";

export const metadata: Metadata = { title: pageTitles.signUp };

export default function SignUpPage() {
  return (
    <AuthShell layout="panel" panel="signUp" compact>
      {isDemoMode() ? <DemoSignUpNotice /> : <SignUpForm />}
    </AuthShell>
  );
}
