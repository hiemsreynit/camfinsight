"use client";

import { CircleAlertIcon, UnlinkIcon } from "lucide-react";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { AppDialog } from "@/components/shared/app-dialog";
import { PendingButton } from "@/components/shared/pending-button";
import { StatusBadge } from "@/components/shared/status-badge";
import { notify } from "@/components/shared/toaster";
import { Button } from "@/components/ui/button";
import { fill } from "@/lib/fill";
import { startGoogleAction, unlinkGoogleAction } from "@/lib/session/actions";
import { SECURITY_PATH } from "@/lib/session/google";
import type { User } from "@/lib/types/authentication";
import { useTransientDialog } from "@/lib/use-transient-dialog";
import { authMessages, google, labels, toasts } from "./content";

function googleErrorText(code: string | null): string | null {
  if (!code) return null;
  return code === "GOOGLE_ACCOUNT_ALREADY_LINKED" ? authMessages.GOOGLE_ACCOUNT_ALREADY_LINKED : authMessages.INTERNAL_ERROR;
}

export function GoogleCard({ user }: { user: User & { user_id: string } }) {
  const router = useRouter();
  const params = useSearchParams();
  const [pending, setPending] = useState(false);
  const [confirm, setConfirm] = useTransientDialog<{ opener: HTMLElement | null } | null>(null);
  const [problem, setProblem] = useState<string | null>(() => googleErrorText(params.get("google_error")));
  const [linked, setLinked] = useState(() => !!user.google_account_id || params.get("google") === "linked");

  useEffect(() => {
    const status = params.get("google");
    const err = params.get("google_error");
    if (status === "linked") {
      notify({ title: toasts.googleLinked });
      router.replace(SECURITY_PATH);
    } else if (err) {
      router.replace(SECURITY_PATH);
    }
  }, [params, router]);

  async function link() {
    setProblem(null);
    setPending(true);
    const answer = await startGoogleAction("link");
    if (answer.ok) {
      window.location.assign(answer.data.url);
      return;
    }
    flushSync(() => setPending(false));
    setProblem(authMessages.INTERNAL_ERROR);
  }

  async function unlink() {
    setPending(true);
    const answer = await unlinkGoogleAction();
    flushSync(() => setPending(false));
    setConfirm(null);
    if (answer.ok) {
      setLinked(false);
      notify({ title: toasts.googleUnlinked });
      return;
    }
    setProblem(authMessages.INTERNAL_ERROR);
  }

  return (
    <section data-block="google" className="flex flex-col gap-3 p-5">
      <div className="flex flex-wrap items-center gap-4">
        <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-lg border bg-white">
          <Image src="/auth/google-mark.svg" alt="" width={20} height={20} unoptimized />
        </span>
        <div className="flex min-w-0 flex-1 basis-24 flex-col">
          <h3 className="text-base font-semibold">{google.title}</h3>
          <p className="text-sm text-muted-foreground">{google.text}</p>
        </div>
        <div className="flex items-center gap-3 max-sm:w-full max-sm:justify-between">
          <StatusBadge tone={linked ? "success" : "neutral"}>{linked ? google.linked : google.notLinked}</StatusBadge>
          {linked ? (
            <Button type="button" variant="outline" className="h-10 px-4" onClick={(event) => setConfirm({ opener: event.currentTarget })}>
              {google.unlink}
            </Button>
          ) : (
            <PendingButton type="button" compact variant="outline" pending={pending} onClick={() => void link()}>
              {google.link}
            </PendingButton>
          )}
        </div>
      </div>
      {problem ? (
        <p role="alert" className="flex items-start gap-1.5 text-sm text-destructive">
          <CircleAlertIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          {problem}
        </p>
      ) : null}
      <AppDialog
        icon={<UnlinkIcon />}
        iconTone="warning"
        open={confirm !== null}
        onOpenChange={(open) => !open && setConfirm(null)}
        pending={pending}
        closeLabel={labels.close}
        finalFocus={() => (confirm?.opener?.isConnected ? confirm.opener : true)}
        title={google.confirmTitle}
        description={fill(google.confirmText, { email: user.email })}
        footer={
          <>
            <Button type="button" variant="outline" className="h-10 px-4" disabled={pending} onClick={() => setConfirm(null)}>
              {google.keep}
            </Button>
            <PendingButton type="button" compact variant="destructive" pending={pending} onClick={() => void unlink()}>
              {google.confirm}
            </PendingButton>
          </>
        }
      />
    </section>
  );
}
