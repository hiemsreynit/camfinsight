import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { destinationFor, requireMe } from "@/components/layout/session-gate";
import { SessionLoadError } from "@/components/layout/session-load-error";
import { AuthShell } from "@/features/authentication/auth-shell";
import { pageTitles } from "@/features/profile-and-business/content";
import { RestoreBusiness } from "@/features/profile-and-business/restore-business";

export const metadata: Metadata = { title: pageTitles.restore };

async function LiveRestoreBusiness() {
  const me = await requireMe();
  if (!me) return <SessionLoadError />;
  const target = destinationFor(me);
  if (target !== "/restore-business") redirect(target);

  return <RestoreBusiness deletedAt={me.business?.deleted_at ?? null} />;
}

export default function RestoreBusinessPage() {
  return (
    <AuthShell layout="single">
      <Suspense fallback={null}>
        <LiveRestoreBusiness />
      </Suspense>
    </AuthShell>
  );
}
