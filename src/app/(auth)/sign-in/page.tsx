import type { Metadata } from "next";
import { AuthShell } from "@/features/authentication/auth-shell";
import { pageTitles } from "@/features/authentication/content";
import { SignInForm } from "@/features/authentication/sign-in-form";
import { isDemoMode } from "@/lib/demo-mode";

export const metadata: Metadata = { title: pageTitles.signIn };

export default function SignInPage() {
  return (
    <AuthShell layout="panel" panel="signIn">
      <SignInForm demo={isDemoMode()} />
    </AuthShell>
  );
}
