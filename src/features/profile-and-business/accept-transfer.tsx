"use client";

import { Form } from "@base-ui/react/form";
import { ShieldAlertIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useCurrentUser } from "@/components/layout/use-current-user";
import { Fresh } from "@/components/shared/fresh";
import { PasswordField } from "@/components/shared/password-field";
import { PendingButton } from "@/components/shared/pending-button";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { OwnershipTransferOffer } from "@/lib/api/business";
import { fill } from "@/lib/fill";
import { focusFirstInvalid } from "@/lib/form-utils";
import {
  acceptOwnershipTransferAction,
  declineOwnershipTransferAction,
  getOwnershipTransferOfferAction,
} from "@/lib/session/actions";
import { useArrivalFocus } from "@/lib/use-focus";
import { cn } from "@/lib/utils";
import { accept, authMessages, passwordTexts } from "./content";
import { FormNotice } from "./form-notice";
import { requiredPasswordError } from "./rules";

type OfferStatus =
  | { state: "loading" }
  | { state: "offer"; data: OwnershipTransferOffer }
  | { state: "not_addressed" }
  | { state: "not_valid" };

export function AcceptTransfer({ token }: { token: string }) {
  return (
    <Fresh>
      <Screen token={token} />
    </Fresh>
  );
}

function Screen({ token }: { token: string }) {
  const user = useCurrentUser();
  const { root } = useArrivalFocus("h1");
  const [status, setStatus] = useState<OfferStatus>({ state: "loading" });

  useEffect(() => {
    let active = true;
    void getOwnershipTransferOfferAction(token).then((res) => {
      if (!active) return;
      if (res.ok) {
        setStatus({ state: "offer", data: res.data });
      } else if (res.code === "FORBIDDEN" || res.code === "TRANSFER_NOT_ADDRESSED_TO_YOU") {
        setStatus({ state: "not_addressed" });
      } else {
        setStatus({ state: "not_valid" });
      }
    });
    return () => {
      active = false;
    };
  }, [token]);

  if (user === null || status.state === "loading") {
    return (
      <div aria-busy="true" className="mx-auto flex w-full max-w-lg flex-col gap-4 pt-8">
        <Skeleton className="h-64 rounded-xl" />
      </div>
    );
  }

  return (
    <div ref={root} className="mx-auto flex w-full max-w-lg flex-col pt-4 md:pt-10">
      {status.state === "offer" ? (
        <Offer token={token} offer={status.data} />
      ) : (
        <Refused text={status.state === "not_addressed" ? accept.notAddressed : accept.notValid} />
      )}
    </div>
  );
}

function Refused({ text }: { text: string }) {
  return (
    <section data-card="refused" className="flex flex-col items-center gap-4 rounded-xl border bg-card px-5 py-12 text-center">
      <span aria-hidden="true" className="flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
        <ShieldAlertIcon className="size-6" />
      </span>
      <h1 tabIndex={-1} className="text-xl font-semibold outline-none">
        {text}
      </h1>
      <Link href="/settings/profile" className={cn(buttonVariants({ variant: "outline" }), "h-10 px-4")}>
        {accept.goToSettings}
      </Link>
    </section>
  );
}

function Offer({ token, offer }: { token: string; offer: OwnershipTransferOffer }) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [problem, setProblem] = useState<string | undefined>();
  const [serverError, setServerError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [declining, setDeclining] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const missing = requiredPasswordError(password);
    setProblem(missing);
    setServerError(null);
    if (missing) {
      focusFirstInvalid(event.currentTarget, { password: missing });
      return;
    }

    const form = event.currentTarget;
    setPending(true);
    try {
      const result = await acceptOwnershipTransferAction(token, password);
      if (!result.ok) {
        if (result.code === "CURRENT_PASSWORD_INCORRECT" || result.code === "PASSWORD_CHANGE_LOCKED") {
          const refused =
            result.code === "PASSWORD_CHANGE_LOCKED" ? authMessages.PASSWORD_CHANGE_LOCKED : authMessages.CURRENT_PASSWORD_INCORRECT;
          setProblem(refused);
          focusFirstInvalid(form, { password: refused });
          return;
        }
        setServerError(authMessages.INTERNAL_ERROR);
        return;
      }

      router.push("/settings/business?transfer=accepted");
      router.refresh();
    } finally {
      setPending(false);
    }
  }

  async function decline() {
    setDeclining(true);
    setPending(true);
    setServerError(null);
    try {
      const result = await declineOwnershipTransferAction(token);
      if (!result.ok) {
        setServerError(authMessages.INTERNAL_ERROR);
        return;
      }
      router.push("/settings/profile");
    } finally {
      setPending(false);
      setDeclining(false);
    }
  }

  return (
    <section className="flex flex-col gap-5 rounded-xl border bg-card p-5 sm:p-8">
      <div className="flex flex-col gap-2">
        <h1 tabIndex={-1} className="text-2xl font-semibold outline-none">
          {accept.heading}
        </h1>
        <p className="text-sm text-muted-foreground">
          {fill(accept.text, { owner: offer.from.user_name, business: offer.business_name })}
        </p>
      </div>
      {serverError ? <FormNotice tone="error">{serverError}</FormNotice> : null}
      <Form onSubmit={submit} className="flex flex-col gap-5">
        <PasswordField
          name="password"
          compact
          texts={passwordTexts}
          label={accept.password}
          autoComplete="current-password"
          aria-required="true"
          value={password}
          disabled={pending}
          error={problem}
          onChange={(event) => {
            setPassword(event.target.value);
            setProblem(undefined);
          }}
        />
        <div className="flex flex-wrap justify-end gap-2">
          <PendingButton type="button" compact variant="outline" pending={pending && declining} disabled={pending} onClick={() => void decline()}>
            {accept.decline}
          </PendingButton>
          <PendingButton compact pending={pending && !declining} disabled={pending}>
            {accept.accept}
          </PendingButton>
        </div>
      </Form>
    </section>
  );
}
