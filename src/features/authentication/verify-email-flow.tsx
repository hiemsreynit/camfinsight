"use client";

import { notify } from "@/components/shared/toaster";
import { Form } from "@base-ui/react/form";
import { ArrowLeftIcon, MailIcon } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useHydrated } from "@/lib/use-hydrated";
import { dropNotice, readCarry, writeCarry, type CarryNotice } from "@/lib/carry";
import { resendVerificationAction, verifyEmailAction } from "@/lib/session/actions";
import { CodeBoxes } from "@/components/shared/code-boxes";
import { codeBoxes, fieldErrors, fill, goToSignIn, labels, message, toasts, verifyEmail, type MessageCode } from "./content";
import { FormAlert, ResultIcon } from "./form-alert";
import { headingClass, linkClass, subheadingClass, touchLinkClass } from "./form-utils";
import { PendingButton } from "@/components/shared/pending-button";
import { emailError } from "./rules";
import { COOLDOWN_SECONDS, RESEND_SECONDS } from "./rules";
import { TextField } from "@/components/shared/text-field";
import { useCountdown } from "@/lib/use-countdown";
import { FOCUS, useFocusAfterRender } from "@/lib/use-focus";

type Notice = { tone: "error" | "neutral"; code: MessageCode; values?: Record<string, string | number> };

const carryNotices: Partial<Record<CarryNotice, Notice>> = {
  ACCOUNT_CREATED: { tone: "neutral", code: "ACCOUNT_CREATED" },
  ACCOUNT_CREATED_NO_MAIL: { tone: "neutral", code: "ACCOUNT_CREATED_NO_MAIL" },
  EMAIL_NOT_VERIFIED: { tone: "error", code: "EMAIL_NOT_VERIFIED" },
};

function cooldownSeconds(data: unknown): number {
  if (typeof data === "object" && data !== null) {
    const obj = data as Record<string, unknown>;
    const raw = obj.seconds ?? obj.retry_after ?? obj.retry_after_seconds;
    if (typeof raw === "number" && raw > 0) return Math.ceil(raw);
  }
  return COOLDOWN_SECONDS;
}

export function VerifyEmailFlow() {
  const hydrated = useHydrated();
  return hydrated ? <VerifyEmailScreen /> : null;
}

function VerifyEmailScreen() {
  const [arrival] = useState(() => readCarry());
  const carriedEmail = arrival?.email ?? "";
  const [typedEmail, setTypedEmail] = useState("");
  const [emailProblem, setEmailProblem] = useState<string | undefined>();
  const [code, setCode] = useState("");
  const [shortPaste, setShortPaste] = useState(false);
  const [refusedCode, setRefusedCode] = useState<MessageCode | null>(null);
  const [notice, setNotice] = useState<Notice | null>(() => (arrival?.notice ? (carryNotices[arrival.notice] ?? null) : null));
  const [verified, setVerified] = useState(false);
  const [pending, setPending] = useState(false);
  const { seconds, running, start } = useCountdown();
  const { root, focusNext } = useFocusAfterRender();

  useEffect(() => {
    dropNotice();
    if (arrival?.notice === "ACCOUNT_CREATED") start(RESEND_SECONDS);
  }, [arrival, start]);

  const email = carriedEmail || typedEmail;
  const hasCarriedEmail = carriedEmail !== "";
  const codeProblem = shortPaste ? fieldErrors.code : refusedCode ? message(refusedCode).title : undefined;
  const sendNew = refusedCode !== null && refusedCode !== "EMAIL_ALREADY_VERIFIED";

  function emailIsValid(): boolean {
    if (hasCarriedEmail) return true;
    const problem = emailError(typedEmail);
    setEmailProblem(problem);
    return !problem;
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || code.length < 6 || codeProblem) return;
    if (!emailIsValid()) {
      event.currentTarget.querySelector<HTMLInputElement>('input[name="email"]')?.focus();
      return;
    }
    setPending(true);
    const answer = await verifyEmailAction(email, code);
    flushSync(() => setPending(false));
    if (answer.ok) {
      notify(toasts.emailVerified);
      setVerified(true);
      focusNext(FOCUS.heading);
      return;
    }
    if (answer.code === "EMAIL_ALREADY_VERIFIED") {
      setNotice({ tone: "neutral", code: "EMAIL_ALREADY_VERIFIED" });
      focusNext(FOCUS.alert);
      return;
    }
    if (answer.code === "OTP_INCORRECT" || answer.code === "OTP_EXPIRED") {
      setRefusedCode(answer.code);
      focusNext(FOCUS.firstCodeBox);
      return;
    }
    setNotice({ tone: "error", code: "INTERNAL_ERROR" });
    focusNext(FOCUS.alert);
  }

  async function resend() {
    if (running || pending || !emailIsValid()) return;
    setPending(true);
    const answer = await resendVerificationAction(email);
    flushSync(() => setPending(false));
    setCode("");
    setShortPaste(false);
    setRefusedCode(null);
    if (answer.ok) {
      if (answer.data.email_sent) {
        notify({ title: toasts.codeSent.title, text: fill(toasts.codeSent.text, { email }) });
        setNotice({ tone: "neutral", code: "CODE_RESENT" });
        start(RESEND_SECONDS);
      } else {
        setNotice({ tone: "neutral", code: "CODE_NOT_SENT" });
      }
    } else if (answer.code === "OTP_RESEND_COOLDOWN") {
      const wait = cooldownSeconds(answer.data);
      setNotice({ tone: "neutral", code: "OTP_RESEND_COOLDOWN", values: { seconds: wait } });
      start(wait);
    } else {
      setNotice({ tone: "neutral", code: "CODE_NOT_SENT" });
    }
    focusNext(FOCUS.firstCodeBox);
  }

  if (verified) {
    const done = message("EMAIL_VERIFIED");
    return (
      <div ref={root} className="flex flex-col items-center text-center">
        <ResultIcon tone="success" />
        <h1 tabIndex={-1} className="mt-5 text-3xl font-semibold tracking-tight text-foreground outline-none">
          {done.title}
        </h1>
        <p className="mt-2 text-base text-muted-foreground">{done.body}</p>
        <Link
          href="/sign-in"
          onClick={() => writeCarry({ email })}
          className={cn(buttonVariants({ size: "lg" }), "mt-6 h-12 w-full text-base")}
        >
          {goToSignIn}
        </Link>
      </div>
    );
  }

  const shown = notice ? message(notice.code, notice.values) : null;
  const label = running
    ? fill(sendNew ? codeBoxes.sendNewIn : codeBoxes.resendIn, { seconds })
    : sendNew
      ? codeBoxes.sendNew
      : codeBoxes.resend;

  return (
    <div ref={root}>
      <Link href="/sign-up" className="inline-flex min-h-10 items-center gap-2 rounded-sm text-sm font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50">
        <ArrowLeftIcon aria-hidden="true" className="size-4" />
        {verifyEmail.back}
      </Link>
      <h1 className={`${headingClass} mt-4`}>{verifyEmail.heading}</h1>
      <p className={subheadingClass}>{hasCarriedEmail ? fill(verifyEmail.subheading, { email }) : verifyEmail.subheadingEmpty}</p>

      {shown && notice ? <FormAlert tone={notice.tone} title={shown.title} body={shown.body} className="mt-6" /> : null}

      <Form onSubmit={submit} className="mt-6 flex flex-col gap-5">
        {hasCarriedEmail ? null : (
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
            value={typedEmail}
            error={emailProblem}
            disabled={pending}
            onChange={(event) => {
              setTypedEmail(event.target.value);
              setEmailProblem(undefined);
            }}
          />
        )}
        <CodeBoxes
          texts={codeBoxes}
          value={code}
          disabled={pending}
          error={codeProblem}
          onChange={(next) => {
            setCode(next);
            setShortPaste(false);
            setRefusedCode(null);
          }}
          onShortPaste={() => setShortPaste(true)}
        />
        <PendingButton pending={pending} disabled={code.length < 6 || !!codeProblem}>
          {verifyEmail.submit}
        </PendingButton>
      </Form>

      <p className="mt-6 flex flex-wrap items-center justify-center gap-x-1.5 text-center text-sm text-muted-foreground">
        <span>{codeBoxes.didNotGetIt}</span>
        <button
          type="button"
          onClick={resend}
          disabled={running || pending}
          className={`${linkClass} ${touchLinkClass} disabled:pointer-events-none disabled:text-muted-foreground`}
        >
          {label}
        </button>
      </p>
    </div>
  );
}
