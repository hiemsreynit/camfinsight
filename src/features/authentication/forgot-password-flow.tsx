"use client";

import { notify } from "@/components/shared/toaster";
import { Form } from "@base-ui/react/form";
import { ArrowLeftIcon, MailIcon } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { clearCarry } from "@/lib/carry";
import { forgotPasswordAction, resetPasswordAction, verifyResetCodeAction } from "@/lib/session/actions";
import { CodeBoxes } from "@/components/shared/code-boxes";
import { backToSignIn, codeBoxes, fieldErrors, fill, forgotPassword, labels, message, passwordsMatch, passwordField, toasts } from "./content";
import { FormAlert, InfoNote, ResultIcon } from "./form-alert";
import { headingClass, linkClass, subheadingClass, touchLinkClass } from "./form-utils";
import { focusFirstInvalid } from "@/lib/form-utils";
import { PasswordField } from "@/components/shared/password-field";
import { PendingButton } from "@/components/shared/pending-button";
import { confirmError, emailError, passwordError } from "./rules";
import { RESEND_SECONDS } from "./rules";
import { TextField } from "@/components/shared/text-field";
import { useCountdown } from "@/lib/use-countdown";
import { FOCUS, useFocusAfterRender } from "@/lib/use-focus";

type Step = "email" | "code" | "password" | "done";

const backLinkClass =
  "inline-flex min-h-10 items-center gap-2 rounded-sm text-sm font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50";

export function ForgotPasswordFlow() {
  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [emailProblem, setEmailProblem] = useState<string | undefined>();
  const [code, setCode] = useState("");
  const [shortPaste, setShortPaste] = useState(false);
  const [codeRefused, setCodeRefused] = useState(false);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<{ new_password?: string; confirm_password?: string }>({});
  const [refusal, setRefusal] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const { seconds, running, start } = useCountdown();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const { root, focusNext } = useFocusAfterRender();
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    headingRef.current?.focus();
  }, [step]);

  const codeProblem = shortPaste ? fieldErrors.code : codeRefused ? message("RESET_CODE_INVALID").title : undefined;

  async function sendCode(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const problem = emailError(email);
    setRefusal(null);
    setEmailProblem(problem);
    if (problem) {
      focusFirstInvalid(event.currentTarget, { email: problem });
      return;
    }
    setPending(true);
    const answer = await forgotPasswordAction(email);
    flushSync(() => setPending(false));
    if (!answer.ok) {
      setRefusal(message("INTERNAL_ERROR").title);
      focusNext(FOCUS.alert);
      return;
    }
    setCode("");
    setCodeRefused(false);
    setShortPaste(false);
    start(RESEND_SECONDS);
    notify({ title: toasts.resetCodeSent.title, text: fill(toasts.resetCodeSent.text, { email: email.trim() }) });
    setStep("code");
  }

  async function checkCode(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || code.length < 6 || codeProblem) return;
    setRefusal(null);
    setPending(true);
    const answer = await verifyResetCodeAction(email, code);
    flushSync(() => setPending(false));
    if (answer.ok) {
      setStep("password");
      return;
    }
    // A wrong, expired or unknown code stays on this step: nobody reaches the new-password step without the code
    if (answer.code === "RESET_CODE_INVALID" || answer.code === "OTP_EXPIRED" || answer.code === "OTP_INCORRECT") {
      setCodeRefused(true);
      focusNext(FOCUS.firstCodeBox);
      return;
    }
    setRefusal(message("INTERNAL_ERROR").title);
    focusNext(FOCUS.alert);
  }

  async function sendNewCode() {
    if (running || pending) return;
    setPending(true);
    const resent = await forgotPasswordAction(email);
    flushSync(() => setPending(false));
    if (resent.ok) notify({ title: toasts.resetCodeSent.title, text: fill(toasts.resetCodeSent.text, { email: email.trim() }) });
    setCode("");
    setCodeRefused(false);
    setShortPaste(false);
    start(RESEND_SECONDS);
    focusNext(FOCUS.firstCodeBox);
  }

  async function setPasswordNow(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const next = { new_password: passwordError(password, { email }), confirm_password: confirmError(password, confirm) };
    setRefusal(null);
    setErrors(next);
    if (next.new_password || next.confirm_password) {
      focusFirstInvalid(event.currentTarget, next);
      return;
    }
    const form = event.currentTarget;
    setPending(true);
    const answer = await resetPasswordAction(email, code, password);
    flushSync(() => setPending(false));
    if (answer.ok) {
      clearCarry();
      notify(toasts.passwordUpdated);
      setStep("done");
      return;
    }
    if (answer.code === "RESET_CODE_INVALID" || answer.code === "OTP_EXPIRED" || answer.code === "OTP_INCORRECT") {
      setCode("");
      setCodeRefused(true);
      setStep("code");
      return;
    }
    if (answer.fields?.new_password || answer.code === "PASSWORD_CONTAINS_IDENTITY") {
      const refused = { new_password: answer.fields?.new_password ?? fieldErrors.containsIdentity };
      setErrors(refused);
      focusFirstInvalid(form, refused);
      return;
    }
    setRefusal(message("INTERNAL_ERROR").title);
    focusNext(FOCUS.alert);
  }

  if (step === "done") {
    const done = message("PASSWORD_UPDATED");
    return (
      <div ref={root} className="flex flex-col items-center text-center">
        <ResultIcon tone="success" />
        <h1 ref={headingRef} tabIndex={-1} className={cn(headingClass, "mt-5 outline-none")}>
          {done.title}
        </h1>
        <p className="mt-2 text-base text-muted-foreground">{done.body}</p>
        <Link href="/sign-in" className={cn(buttonVariants({ size: "lg" }), "mt-6 h-12 w-full text-base")}>
          {backToSignIn}
        </Link>
      </div>
    );
  }

  if (step === "password") {
    return (
      <div ref={root}>
        <h1 ref={headingRef} tabIndex={-1} className={cn(headingClass, "outline-none")}>
          {forgotPassword.passwordHeading}
        </h1>
        <p className={subheadingClass}>{fill(forgotPassword.passwordSubheading, { email })}</p>
        {refusal ? <FormAlert tone="error" title={refusal} className="mt-6" /> : null}
        <Form onSubmit={setPasswordNow} className="mt-8 flex flex-col gap-5">
          <PasswordField
            texts={passwordField}
            name="new_password"
            label={labels.newPassword}
            autoComplete="new-password"
            aria-required="true"
            value={password}
            disabled={pending}
            error={errors.new_password}
            checklist={{ identity: { email }, emailOnly: true }}
            onChange={(event) => {
              setPassword(event.target.value);
              setErrors((current) => ({ ...current, new_password: undefined }));
            }}
          />
          <PasswordField
            texts={passwordField}
            name="confirm_password"
            label={forgotPassword.confirmPassword}
            autoComplete="new-password"
            aria-required="true"
            value={confirm}
            disabled={pending}
            error={errors.confirm_password}
            success={confirm !== "" && confirm === password ? passwordsMatch : undefined}
            onChange={(event) => {
              setConfirm(event.target.value);
              setErrors((current) => ({ ...current, confirm_password: undefined }));
            }}
          />
          <PendingButton pending={pending}>{forgotPassword.updatePassword}</PendingButton>
        </Form>
      </div>
    );
  }

  if (step === "code") {
    const sentence = message("RESET_CODE_SENT", { email }).title;
    return (
      <div ref={root}>
        <button type="button" onClick={() => setStep("email")} className={backLinkClass}>
          <ArrowLeftIcon aria-hidden="true" className="size-4" />
          {forgotPassword.differentEmail}
        </button>
        <h1 ref={headingRef} tabIndex={-1} className={cn(headingClass, "mt-4 outline-none")}>
          {forgotPassword.codeHeading}
        </h1>
        <p className={subheadingClass}>{sentence}</p>
        {refusal ? <FormAlert tone="error" title={refusal} className="mt-6" /> : null}
        <Form onSubmit={checkCode} className="mt-6 flex flex-col gap-5">
          <CodeBoxes
            texts={codeBoxes}
            value={code}
            disabled={pending}
            error={codeProblem}
            onChange={(next) => {
              setCode(next);
              setShortPaste(false);
              setCodeRefused(false);
            }}
            onShortPaste={() => setShortPaste(true)}
          />
          <PendingButton pending={pending} disabled={code.length < 6 || !!codeProblem}>
            {forgotPassword.verifyCode}
          </PendingButton>
        </Form>
        <p className="mt-6 flex flex-wrap items-center justify-center gap-x-1.5 text-center text-sm text-muted-foreground">
          <span>{codeBoxes.didNotGetIt}</span>
          <button
            type="button"
            onClick={sendNewCode}
            disabled={running || pending}
            className={`${linkClass} ${touchLinkClass} disabled:pointer-events-none disabled:text-muted-foreground`}
          >
            {running ? fill(codeBoxes.sendNewIn, { seconds }) : codeBoxes.sendNew}
          </button>
        </p>
      </div>
    );
  }

  return (
    <div ref={root}>
      <Link href="/sign-in" className={backLinkClass}>
        <ArrowLeftIcon aria-hidden="true" className="size-4" />
        {backToSignIn}
      </Link>
      <h1 ref={headingRef} tabIndex={-1} className={cn(headingClass, "mt-4 outline-none")}>
        {forgotPassword.heading}
      </h1>
      <p className={subheadingClass}>{forgotPassword.subheading}</p>
      {refusal ? <FormAlert tone="error" title={refusal} className="mt-6" /> : null}
      <Form onSubmit={sendCode} className="mt-8 flex flex-col gap-5">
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
          error={emailProblem}
          onChange={(event) => {
            setEmail(event.target.value);
            setEmailProblem(undefined);
          }}
        />
        <PendingButton pending={pending}>{forgotPassword.submit}</PendingButton>
      </Form>
      <InfoNote className="mt-6">{forgotPassword.googleNote}</InfoNote>
    </div>
  );
}
