import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { destinationFor, requireMe } from "@/components/layout/session-gate";
import { SessionLoadError } from "@/components/layout/session-load-error";
import { buttonVariants } from "@/components/ui/button";
import { getProfile } from "@/lib/api/auth";
import { signOutAction } from "@/lib/session/actions";
import { cn } from "@/lib/utils";
import { AuthShell } from "@/features/authentication/auth-shell";
import { ChangePasswordForm } from "@/features/authentication/change-password-form";
import { changePassword, pageTitles } from "@/features/authentication/content";

export const metadata: Metadata = { title: pageTitles.changePassword };

const signOutClass = cn(buttonVariants({ variant: "outline", size: "lg" }), "h-10 px-4");

async function LiveChangePassword() {
  const me = await requireMe();
  if (!me) return <SessionLoadError />;
  const target = destinationFor(me);
  if (target !== "/change-password") redirect(target);

  const profile = await getProfile().catch(() => null);
  return (
    <ChangePasswordForm
      userEmail={profile?.email ?? me.email}
      userName={profile?.user_name ?? me.user_name}
      branchName={profile?.branch?.branch_name ?? null}
    />
  );
}

export default function ChangePasswordPage() {
  return (
    <AuthShell
      layout="single"
      bare
      topEnd={
        <form action={signOutAction}>
          <button type="submit" className={signOutClass}>
            {changePassword.signOut}
          </button>
        </form>
      }
    >
      <Suspense fallback={<ChangePasswordForm />}>
        <LiveChangePassword />
      </Suspense>
    </AuthShell>
  );
}
