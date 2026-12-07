"use client";

import { setFlashToast } from "@/lib/flash-toast";
import { Form } from "@base-ui/react/form";
import { MailIcon, UserIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { flushSync } from "react-dom";
import { writeCarry } from "@/lib/carry";
import { signUpAction } from "@/lib/session/actions";
import { FOCUS, useFocusAfterRender } from "@/lib/use-focus";
import { fill, labels, message, signUp, toasts, passwordField } from "./content";
import { FormAlert } from "./form-alert";
import { inlineLinkClass, linkClass, mutedLinkClass, touchLinkClass } from "./form-utils";
import { focusFirstInvalid } from "@/lib/form-utils";
import { PasswordChecklist } from "@/components/shared/password-checklist";
import { PasswordField } from "@/components/shared/password-field";
import { PendingButton } from "@/components/shared/pending-button";
import { confirmError, emailError, LIMITS, passwordError, textError } from "./rules";
import { TextField } from "@/components/shared/text-field";

type Errors = { user_name?: React.ReactNode; email?: React.ReactNode; password?: string; confirmPassword?: string };

export function SignUpForm() {
  const router = useRouter();
  const [userName, setUserName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [refusal, setRefusal] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const { root, focusNext } = useFocusAfterRender();

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const next: Errors = {
      user_name: textError(userName, LIMITS.userName),
      email: emailError(email),
      password: passwordError(password, { email, user_name: userName }),
      confirmPassword: confirmError(password, confirmPassword),
    };
    setRefusal(null);
    setErrors(next);
    if (next.user_name || next.email || next.password || next.confirmPassword) {
      focusFirstInvalid(event.currentTarget, next);
      return;
    }
    const form = event.currentTarget;
    setPending(true);
    const answer = await signUpAction(userName, email, password);
    if (answer.ok) {
      const sentTo = answer.data.email || email.trim();
      writeCarry({ email: sentTo, notice: answer.data.email_sent ? "ACCOUNT_CREATED" : "ACCOUNT_CREATED_NO_MAIL" });
      setFlashToast(
        answer.data.email_sent
          ? { title: toasts.accountCreated.title, text: fill(toasts.accountCreated.text, { email: sentTo }) }
          : { ...toasts.accountCreatedNoMail, tone: "warning" },
      );
      router.push("/verify-email");
      return;
    }
    flushSync(() => setPending(false));
    if (answer.code === "EMAIL_ALREADY_REGISTERED") {
      const taken = { email: <TakenEmail /> };
      setErrors(taken);
      focusFirstInvalid(form, taken);
      return;
    }
    if (answer.fields) {
      setErrors(answer.fields);
      focusFirstInvalid(form, answer.fields);
      return;
    }
    setRefusal(message("INTERNAL_ERROR").title);
    focusNext(FOCUS.alert);
  }

  const clear = (name: keyof Errors) => setErrors((current) => ({ ...current, [name]: undefined }));

  return (
    <div ref={root}>
      <h1 className="text-2xl font-semibold tracking-tight text-foreground">{signUp.heading}</h1>
      <p className="mt-1 text-sm text-muted-foreground">{signUp.subheading}</p>

      {refusal ? <FormAlert tone="error" title={refusal} className="mt-3" /> : null}

      <Form onSubmit={submit} className="mt-4 flex flex-col gap-3">
        <TextField
          name="user_name"
          compact
          icon={UserIcon}
          label={signUp.userName}
          autoComplete="name"
          placeholder={signUp.userNamePlaceholder}
          maxLength={LIMITS.userName}
          aria-required="true"
          value={userName}
          disabled={pending}
          error={errors.user_name}
          onChange={(event) => {
            setUserName(event.target.value);
            clear("user_name");
          }}
        />
        <TextField
          name="email"
          compact
          label={labels.email}
          icon={MailIcon}
          type="text"
          inputMode="email"
          autoComplete="email"
          placeholder={labels.emailPlaceholder}
          maxLength={LIMITS.email}
          aria-required="true"
          value={email}
          disabled={pending}
          error={errors.email}
          onChange={(event) => {
            setEmail(event.target.value);
            clear("email");
          }}
        />
        <div className="grid gap-3 sm:grid-cols-2">
          <PasswordField
            texts={passwordField}
            name="password"
            compact
            label={labels.password}
            autoComplete="new-password"
            placeholder={signUp.passwordPlaceholder}
            aria-required="true"
            value={password}
            disabled={pending}
            error={errors.password}
            onChange={(event) => {
              setPassword(event.target.value);
              clear("password");
            }}
          />
          <PasswordField
            texts={passwordField}
            name="confirm_password"
            compact
            label={labels.confirmPassword}
            autoComplete="new-password"
            placeholder={signUp.confirmPasswordPlaceholder}
            aria-required="true"
            value={confirmPassword}
            disabled={pending}
            error={errors.confirmPassword}
            onChange={(event) => {
              setConfirmPassword(event.target.value);
              clear("confirmPassword");
            }}
          />
        </div>
        <PasswordChecklist password={password} identity={{ email, user_name: userName }} texts={passwordField} compact />
        <PendingButton pending={pending}>{signUp.submit}</PendingButton>
      </Form>

      <p className="mt-3 flex flex-wrap items-center justify-center gap-x-1.5 text-center text-sm text-muted-foreground">
        {signUp.haveAccount}
        <Link href="/sign-in" aria-disabled={pending || undefined} tabIndex={pending ? -1 : undefined} className={`${linkClass} ${touchLinkClass} ${pending ? mutedLinkClass : ""}`}>
          {signUp.signInLink}
        </Link>
      </p>
    </div>
  );
}

function TakenEmail() {
  return (
    <>
      {message("EMAIL_ALREADY_REGISTERED").title}{" "}
      <Link href="/sign-in" className={`${linkClass} ${inlineLinkClass}`}>
        {signUp.signInInstead}
      </Link>
    </>
  );
}
