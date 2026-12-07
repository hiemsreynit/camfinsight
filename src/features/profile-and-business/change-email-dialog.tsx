"use client";

import { Form } from "@base-ui/react/form";
import { MailIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AppDialog } from "@/components/shared/app-dialog";
import { CodeBoxes } from "@/components/shared/code-boxes";
import { PasswordField } from "@/components/shared/password-field";
import { PendingButton } from "@/components/shared/pending-button";
import { TextField } from "@/components/shared/text-field";
import { notify } from "@/components/shared/toaster";
import { Button } from "@/components/ui/button";
import { fill } from "@/lib/fill";
import { focusFirstInvalid } from "@/lib/form-utils";
import { confirmEmailChangeAction, requestEmailChangeAction } from "@/lib/session/actions";
import { useCountdown } from "@/lib/use-countdown";
import { FOCUS, useFocusAfterRender } from "@/lib/use-focus";
import { authMessages, changeEmail as copy, codeBoxes, fieldErrors, labels, passwordTexts, toasts, words } from "./content";
import { FormNotice } from "./form-notice";
import { codeError, emailError, LIMITS, requiredPasswordError } from "./rules";

type Errors = { new_email?: string; password?: string };
const FORM_ID = "change-email";
const RESEND_SECONDS = 60;

export type EmailDialogState = { opener: HTMLElement | null } | null;

export function ChangeEmailDialog({
  user,
  state,
  onEmailChanged,
  onClose,
}: {
  user: { user_id: string; email: string };
  state: EmailDialogState;
  onEmailChanged: (newEmail: string) => void;
  onClose: () => void;
}) {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2>(1);
  const [newEmail, setNewEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [shortPaste, setShortPaste] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  const [cooling, setCooling] = useState(false);
  const [pending, setPending] = useState(false);
  const { seconds, running, start } = useCountdown();
  const { root, focusNext } = useFocusAfterRender();
  const [last, setLast] = useState(state);
  if (state && state !== last) setLast(state);
  const opener = (state ?? last)?.opener;

  const shownNotice = cooling && !running ? null : notice;
  const codeProblem = shortPaste ? fieldErrors.code : (refused ?? undefined);

  async function send(from: "form" | "resend", form?: HTMLFormElement) {
    if (newEmail.trim().toLowerCase() === user.email.trim().toLowerCase()) {
      const error = { new_email: copy.sameAsCurrent };
      setErrors(error);
      if (form) focusFirstInvalid(form, error);
      return;
    }

    setPending(true);
    try {
      const result = await requestEmailChangeAction(newEmail, password);
      if (!result.ok) {
        if (result.code === "EMAIL_UNCHANGED" || result.code === "SAME_EMAIL") {
          const error = { new_email: copy.sameAsCurrent };
          setErrors(error);
          if (form) focusFirstInvalid(form, error);
          return;
        }
        if (result.code === "CURRENT_PASSWORD_INCORRECT" || result.code === "PASSWORD_CHANGE_LOCKED") {
          const message = result.code === "PASSWORD_CHANGE_LOCKED" ? authMessages.PASSWORD_CHANGE_LOCKED : authMessages.CURRENT_PASSWORD_INCORRECT;
          if (from === "form") {
            const error = { password: message };
            setErrors(error);
            if (form) focusFirstInvalid(form, error);
          } else {
            setNotice(message);
            focusNext(FOCUS.alert);
          }
          return;
        }
        if (result.code === "EMAIL_ALREADY_REGISTERED") {
          const error = { new_email: copy.alreadyRegistered };
          setErrors(error);
          if (form) focusFirstInvalid(form, error);
          return;
        }
        if (result.code === "OTP_RESEND_COOLDOWN") {
          const waitSeconds =
            typeof result.data === "object" && result.data !== null && "retry_after_seconds" in result.data && typeof result.data.retry_after_seconds === "number"
              ? result.data.retry_after_seconds
              : RESEND_SECONDS;
          setCooling(true);
          start(waitSeconds);
          setNotice(authMessages.OTP_RESEND_COOLDOWN);
          focusNext(FOCUS.alert);
          return;
        }
        if (result.fields) {
          setErrors(result.fields);
          if (form) focusFirstInvalid(form, result.fields);
          return;
        }
        setNotice(result.code === "CODE_NOT_SENT" ? authMessages.CODE_NOT_SENT : authMessages.INTERNAL_ERROR);
        focusNext(FOCUS.alert);
        return;
      }

      if (result.data.email_sent === false) {
        setNotice(authMessages.CODE_NOT_SENT);
        focusNext(FOCUS.alert);
        return;
      }

      setNotice(null);
      setCooling(false);
      setErrors({});
      setCode("");
      setShortPaste(false);
      setRefused(null);
      start(RESEND_SECONDS);
      setStep(2);
      focusNext(FOCUS.firstCodeBox);
    } finally {
      setPending(false);
    }
  }

  function submitRequest(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || running) return;
    const next: Errors = { new_email: emailError(newEmail), password: requiredPasswordError(password) };
    setNotice(null);
    setCooling(false);
    setErrors(next);
    if (next.new_email || next.password) {
      focusFirstInvalid(event.currentTarget, next);
      return;
    }
    void send("form", event.currentTarget);
  }

  async function submitCode(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || codeError(code) || codeProblem) return;
    setPending(true);
    try {
      const result = await confirmEmailChangeAction(code);
      if (!result.ok) {
        if (result.code === "EMAIL_ALREADY_REGISTERED") {
          setRefused(copy.alreadyRegistered);
        } else if (result.code === "OTP_EXPIRED") {
          setRefused(authMessages.OTP_EXPIRED);
        } else if (result.code === "OTP_INCORRECT") {
          setRefused(authMessages.OTP_INCORRECT);
        } else {
          setRefused(authMessages.INTERNAL_ERROR);
        }
        focusNext(FOCUS.firstCodeBox);
        return;
      }
      onEmailChanged(newEmail.trim().toLowerCase());
      router.refresh();
      notify({ title: toasts.emailUpdated });
      onClose();
    } finally {
      setPending(false);
    }
  }

  const resendLabel = running ? fill(codeBoxes.resendIn, { seconds }) : codeBoxes.resend;

  return (
    <AppDialog
      icon={<MailIcon />}
      open={state !== null}
      onOpenChange={(open) => !open && !pending && onClose()}
      pending={pending}
      closeLabel={labels.close}
      finalFocus={() => (opener && opener.isConnected ? opener : true)}
      title={step === 1 ? copy.title : copy.codeTitle}
      description={step === 1 ? copy.text : fill(copy.codeText, { new_email: newEmail.trim() })}
      footer={
        <>
          <Button type="button" variant="outline" className="h-10 px-4" disabled={pending} onClick={onClose}>
            {words.cancel}
          </Button>
          {step === 1 ? (
            <PendingButton compact form={FORM_ID} pending={pending} disabled={running}>
              {copy.send}
            </PendingButton>
          ) : (
            <PendingButton compact form={FORM_ID} pending={pending} disabled={code.length < 6 || !!codeProblem}>
              {copy.verify}
            </PendingButton>
          )}
        </>
      }
    >
      <div ref={root} className="flex flex-col gap-4">
        {shownNotice ? <FormNotice tone="error">{cooling ? fill(shownNotice, { seconds }) : shownNotice}</FormNotice> : null}
        {step === 1 ? (
          <Form id={FORM_ID} onSubmit={submitRequest} className="flex flex-col gap-4">
            <TextField
              name="new_email"
              compact
              icon={MailIcon}
              label={copy.newEmail}
              type="text"
              inputMode="email"
              autoComplete="off"
              aria-required="true"
              maxLength={LIMITS.email}
              value={newEmail}
              disabled={pending}
              error={errors.new_email}
              onChange={(event) => {
                setNewEmail(event.target.value);
                setErrors((current) => ({ ...current, new_email: undefined }));
              }}
            />
            <PasswordField
              name="password"
              compact
              texts={passwordTexts}
              label={copy.password}
              autoComplete="current-password"
              aria-required="true"
              value={password}
              disabled={pending}
              error={errors.password}
              onChange={(event) => {
                setPassword(event.target.value);
                setErrors((current) => ({ ...current, password: undefined }));
              }}
            />
          </Form>
        ) : (
          <Form id={FORM_ID} onSubmit={submitCode} className="flex flex-col gap-4">
            <CodeBoxes
              texts={codeBoxes}
              value={code}
              disabled={pending}
              error={codeProblem}
              onChange={(next) => {
                setCode(next);
                setShortPaste(false);
                setRefused(null);
              }}
              onShortPaste={() => setShortPaste(true)}
            />
            <button
              type="button"
              disabled={running || pending}
              onClick={() => void send("resend")}
              className="inline-flex min-h-10 items-center self-start rounded-sm text-sm font-medium text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:text-muted-foreground dark:text-accent-foreground"
            >
              {resendLabel}
            </button>
          </Form>
        )}
      </div>
    </AppDialog>
  );
}
