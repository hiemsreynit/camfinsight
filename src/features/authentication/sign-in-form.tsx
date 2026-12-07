"use client";

import { setFlashToast } from "@/lib/flash-toast";
import { Form } from "@base-ui/react/form";
import { Loader2Icon, MailIcon } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { dropNotice, useCarry, writeCarry } from "@/lib/carry";
import { formatDate } from "@/lib/format";
import { closesOn } from "@/lib/restore-day";
import { HOME_PATH, isEndedReason } from "@/lib/session/cookies";
import { signInAction, startGoogleAction } from "@/lib/session/actions";
import { demo as demoText, google, labels, message, serverMessages, signIn, toasts, type MessageCode, passwordField } from "./content";
import { DemoAccounts } from "./demo-accounts";
import { FormAlert, InfoNote } from "./form-alert";
import { headingClass, linkClass, mutedLinkClass, subheadingClass, touchLinkClass } from "./form-utils";
import { focusFirstInvalid } from "@/lib/form-utils";
import { GoogleButton } from "./google-button";
import { PasswordField } from "@/components/shared/password-field";
import { PendingButton } from "@/components/shared/pending-button";
import { emailError, requiredPasswordError } from "./rules";
import { TextField } from "@/components/shared/text-field";
import { FOCUS, useFocusAfterRender } from "@/lib/use-focus";
import { freshPage } from "@/lib/session/fresh-page";

/** `demo`: the app runs on sample data (DEMO_MODE=1): one-click demo accounts take the place of Google sign-in */
export function SignInForm({ demo = false }: { demo?: boolean }) {
  const carry = useCarry();
  return <SignInScreen key={carry?.email ?? ""} initialEmail={carry?.email ?? ""} deleted={carry?.notice === "BUSINESS_DELETION_SCHEDULED"} demo={demo} />;
}

function SessionEndedNotice() {
  const params = useSearchParams();
  const googleError = params.get("google_error");
  if (googleError) {
    const code: MessageCode = googleError in serverMessages ? (googleError as MessageCode) : "GOOGLE_SIGN_IN_FAILED";
    const { title, body } = message(code);
    return <FormAlert tone="error" title={title} body={body} className="mt-6" />;
  }
  const reason = params.get("reason");
  if (!isEndedReason(reason)) return null;
  const { title, body } = message(reason === "ACCOUNT_DEACTIVATED" ? reason : "SESSION_EXPIRED");
  return <FormAlert tone="error" title={title} body={body} className="mt-6" />;
}

function SignInScreen({ initialEmail, deleted, demo }: { initialEmail: string; deleted: boolean; demo: boolean }) {
  const router = useRouter();
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [refusal, setRefusal] = useState<MessageCode | null>(null);
  const [mode, setMode] = useState<"form" | "google">("form");
  const [pending, setPending] = useState(false);
  const { root, focusNext } = useFocusAfterRender();
  const deletedAt: string | null = null;

  const [showDeleted] = useState(deleted);
  useEffect(() => {
    if (showDeleted) dropNotice();
  }, [showDeleted]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const next = { email: emailError(email), password: requiredPasswordError(password) };
    setRefusal(null);
    setErrors(next);
    if (next.email || next.password) {
      focusFirstInvalid(event.currentTarget, next);
      return;
    }
    setPending(true);
    const answer = await signInAction(email, password);
    if (answer.ok) {
      setFlashToast(toasts.signedIn);
      freshPage(HOME_PATH);
      return;
    }
    if (answer.code === "EMAIL_NOT_VERIFIED") {
      writeCarry({ email: email.trim(), notice: "EMAIL_NOT_VERIFIED" });
      router.push("/verify-email");
      return;
    }
    flushSync(() => setPending(false));
    setRefusal(answer.code in serverMessages ? (answer.code as MessageCode) : "INTERNAL_ERROR");
    focusNext(FOCUS.alert);
  }

  async function continueWithGoogle() {
    if (pending) return;
    setRefusal(null);
    setErrors({});
    setMode("google");
    focusNext(FOCUS.heading);
    const answer = await startGoogleAction("sign-in");
    if (answer.ok) {
      window.location.assign(answer.data.url);
      return;
    }
    setMode("form");
    setRefusal("GOOGLE_SIGN_IN_FAILED");
    focusNext(FOCUS.alert);
  }

  if (mode === "google") {
    return (
      <div ref={root} role="status" className="flex flex-col items-center text-center">
        <span className="grid size-17 place-items-center rounded-full bg-accent">
          <Loader2Icon aria-hidden="true" className="size-7 text-primary motion-safe:animate-spin" />
        </span>
        <h1 tabIndex={-1} className="mt-5 text-2xl font-semibold tracking-tight text-foreground outline-none">
          {google.heading}
        </h1>
        <InfoNote className="mt-6 w-full text-left">{google.note}</InfoNote>
      </div>
    );
  }

  const refused = refusal ? message(refusal) : null;
  const bothRed = refusal === "INVALID_CREDENTIALS";
  const linkState = pending ? mutedLinkClass : "";

  return (
    <div ref={root}>
      <h1 className={headingClass}>{signIn.heading}</h1>
      <p className={subheadingClass}>{signIn.subheading}</p>

      {showDeleted ? (
        <FormAlert
          tone="neutral"
          title={message("BUSINESS_DELETION_SCHEDULED", { date: formatDate(closesOn(deletedAt ?? new Date().toISOString())) }).title}
          className="mt-6"
        />
      ) : null}
      {!refused ? (
        <Suspense>
          <SessionEndedNotice />
        </Suspense>
      ) : null}
      {refused ? <FormAlert tone="error" title={refused.title} body={refused.body} className="mt-6" /> : null}

      {demo ? (
        <DemoAccounts
          className="mt-6"
          onRefused={(code) => {
            setRefusal(code in serverMessages ? (code as MessageCode) : "INTERNAL_ERROR");
            focusNext(FOCUS.alert);
          }}
        />
      ) : (
        <div className="mt-6">
          <GoogleButton onClick={continueWithGoogle} disabled={pending} />
        </div>
      )}

      <div className="my-6 flex items-center gap-4 text-sm text-muted-foreground">
        <span aria-hidden="true" className="h-px flex-1 bg-border" />
        {demo ? demoText.divider : signIn.divider}
        <span aria-hidden="true" className="h-px flex-1 bg-border" />
      </div>

      <Form onSubmit={submit} className="flex flex-col gap-5">
        <TextField
          name="email"
          label={labels.email}
          icon={MailIcon}
          type="text"
          inputMode="email"
          autoComplete="email"
          placeholder={labels.emailPlaceholder}
          maxLength={50}
          aria-required="true"
          value={email}
          disabled={pending}
          error={errors.email}
          invalid={!!errors.email || bothRed}
          onChange={(event) => {
            setEmail(event.target.value);
            setErrors((current) => ({ ...current, email: undefined }));
          }}
        />
        <div className="flex flex-col gap-2">
          <PasswordField
            texts={passwordField}
            name="password"
            label={labels.password}
            autoComplete="current-password"
            placeholder={signIn.passwordPlaceholder}
            aria-required="true"
            value={password}
            disabled={pending}
            error={errors.password}
            invalid={!!errors.password || bothRed}
            onChange={(event) => {
              setPassword(event.target.value);
              setErrors((current) => ({ ...current, password: undefined }));
            }}
          />
          <Link
            href="/forgot-password"
            aria-disabled={pending || undefined}
            tabIndex={pending ? -1 : undefined}
            className={`${linkClass} ${touchLinkClass} self-end text-sm ${linkState}`}
          >
            {signIn.forgotPassword}
          </Link>
        </div>
        <PendingButton pending={pending} pendingLabel={signIn.submitting}>
          {signIn.submit}
        </PendingButton>
      </Form>

      <p className="mt-4 flex flex-wrap items-center justify-center gap-x-1.5 text-center text-sm text-muted-foreground">
        {signIn.newHere}
        <Link href="/sign-up" aria-disabled={pending || undefined} tabIndex={pending ? -1 : undefined} className={`${linkClass} ${touchLinkClass} ${linkState}`}>
          {signIn.createAccount}
        </Link>
      </p>
      <InfoNote className="mt-4">{signIn.managerNote}</InfoNote>
    </div>
  );
}
