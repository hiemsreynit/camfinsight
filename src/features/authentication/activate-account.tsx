"use client";

import { notify } from "@/components/shared/toaster";
import Link from "next/link";
import { useState } from "react";
import { flushSync } from "react-dom";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { AuthCard } from "./auth-shell";
import { writeCarry } from "@/lib/carry";
import { acceptInvitationAction } from "@/lib/session/actions";
import { acceptInvitation, backToSignIn, goToSignIn, message, toasts, type MessageCode } from "./content";
import { InfoNote, ResultIcon } from "./form-alert";
import { headingClass } from "./form-utils";
import { PendingButton } from "@/components/shared/pending-button";
import type { ActivationOutcome } from "./rules";
import { FOCUS, useFocusAfterRender } from "@/lib/use-focus";

const buttonClass = cn(buttonVariants({ size: "lg" }), "mt-6 h-12 w-full text-base");

function mapActivationCode(code: string): ActivationOutcome {
  switch (code) {
    case "INVITATION_EXPIRED":
      return { kind: "refused", code: "INVITATION_EXPIRED", body: "own", backTo: "back" };
    case "INVITATION_ALREADY_ACCEPTED":
      return { kind: "refused", code: "INVITATION_ALREADY_ACCEPTED", body: "already-active", backTo: "go" };
    case "ACCOUNT_DEACTIVATED":
      return { kind: "refused", code: "ACCOUNT_DEACTIVATED", body: "none", backTo: "back" };
    case "INTERNAL_ERROR":
      return { kind: "refused", code: "INTERNAL_ERROR", body: "none", backTo: "back" };
    default:
      return { kind: "refused", code: "INVITATION_NOT_FOUND", body: "not-valid", backTo: "back" };
  }
}

export function ActivateAccount({ token }: { token: string }) {
  const [outcome, setOutcome] = useState<ActivationOutcome | null>(null);
  const [pending, setPending] = useState(false);
  const { root, focusNext } = useFocusAfterRender();

  async function handleActivate() {
    if (pending) return;
    setPending(true);
    const answer = await acceptInvitationAction(token);
    if (answer.ok) notify(toasts.accountActivated);
    flushSync(() => {
      setPending(false);
      setOutcome(answer.ok ? { kind: "verified", email: answer.data.email } : mapActivationCode(answer.code));
    });
    focusNext(FOCUS.heading);
  }

  if (outcome) return <ActivationResult outcome={outcome} rootRef={root} />;

  return (
    <AuthCard ref={root} className="text-center">
      <h1 className={cn(headingClass, "text-2xl")}>{acceptInvitation.heading}</h1>
      <p className="mt-3 text-base text-muted-foreground">{acceptInvitation.body}</p>
      <PendingButton
        type="button"
        pending={pending}
        pendingLabel={acceptInvitation.activating}
        onClick={handleActivate}
        className="mt-6"
      >
        {acceptInvitation.activate}
      </PendingButton>
    </AuthCard>
  );
}

function ActivationResult({ outcome, rootRef }: { outcome: ActivationOutcome; rootRef: React.Ref<HTMLDivElement> }) {
  if (outcome.kind === "verified") {
    const done = message("ACCOUNT_VERIFIED");
    return (
      <AuthCard ref={rootRef} className="flex flex-col items-center text-center">
        <ResultIcon tone="success" />
        <h1 tabIndex={-1} className={cn(headingClass, "mt-5 text-2xl outline-none")}>{done.title}</h1>
        <p className="mt-2 text-base text-muted-foreground">{done.body}</p>
        <Link href="/sign-in" onClick={() => writeCarry({ email: outcome.email })} className={buttonClass}>
          {goToSignIn}
        </Link>
        <InfoNote className="mt-4 w-full text-left">{acceptInvitation.note}</InfoNote>
      </AuthCard>
    );
  }

  const refused = message(outcome.code as MessageCode);
  const body =
    outcome.body === "not-valid"
      ? acceptInvitation.notValid
      : outcome.body === "already-active"
        ? acceptInvitation.alreadyActive
        : outcome.body === "own"
          ? refused.body
          : undefined;
  return (
    <AuthCard ref={rootRef} className="flex flex-col items-center text-center">
      <ResultIcon tone="error" />
      <h1 tabIndex={-1} className={cn(headingClass, "mt-5 text-2xl outline-none")}>{refused.title}</h1>
      {body ? <p className="mt-2 text-base text-muted-foreground">{body}</p> : null}
      <Link href="/sign-in" className={buttonClass}>
        {outcome.backTo === "go" ? goToSignIn : backToSignIn}
      </Link>
      {outcome.code === "INVITATION_ALREADY_ACCEPTED" ? null : <InfoNote className="mt-4 w-full text-left">{acceptInvitation.note}</InfoNote>}
    </AuthCard>
  );
}
