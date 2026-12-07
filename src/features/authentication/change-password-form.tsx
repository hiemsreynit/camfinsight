"use client";

import { setFlashToast } from "@/lib/flash-toast";
import { Form } from "@base-ui/react/form";
import { useState } from "react";
import { flushSync } from "react-dom";
import { cn } from "@/lib/utils";
import { changePasswordAction } from "@/lib/session/actions";
import { HOME_PATH } from "@/lib/session/cookies";
import { AuthCard } from "./auth-shell";
import { changePassword, fill, labels, message, passwordsMatch, serverMessages, toasts, type MessageCode, passwordField } from "./content";
import { FormAlert } from "./form-alert";
import { headingClass } from "./form-utils";
import { focusFirstInvalid } from "@/lib/form-utils";
import { PasswordField } from "@/components/shared/password-field";
import { PendingButton } from "@/components/shared/pending-button";
import { confirmError, passwordError, requiredPasswordError } from "./rules";
import { FOCUS, useFocusAfterRender } from "@/lib/use-focus";
import { freshPage } from "@/lib/session/fresh-page";

type Errors = { current_password?: string; new_password?: string; confirm_password?: string };

export function ChangePasswordForm({
  userEmail = "",
  userName = "",
  branchName = null,
}: {
  userEmail?: string;
  userName?: string;
  branchName?: string | null;
}) {
  const [current, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [refusal, setRefusal] = useState<MessageCode | null>(null);
  const [pending, setPending] = useState(false);
  const { root, focusNext } = useFocusAfterRender();

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const next: Errors = {
      current_password: requiredPasswordError(current),
      new_password:
        passwordError(password, { email: userEmail, user_name: userName }) ??
        (current !== "" && password === current ? message("PASSWORD_SAME_AS_CURRENT").title : undefined),
      confirm_password: confirmError(password, confirm),
    };
    setRefusal(null);
    setErrors(next);
    if (next.current_password || next.new_password || next.confirm_password) {
      focusFirstInvalid(event.currentTarget, next);
      return;
    }
    const form = event.currentTarget;
    setPending(true);
    const answer = await changePasswordAction(current, password);
    if (answer.ok) {
      setFlashToast(toasts.passwordChanged);
      freshPage(HOME_PATH);
      return;
    }
    flushSync(() => setPending(false));
    if (answer.code === "CURRENT_PASSWORD_INCORRECT") {
      const refused = { current_password: message("CURRENT_PASSWORD_INCORRECT").title };
      setErrors(refused);
      focusFirstInvalid(form, refused);
      return;
    }
    if (answer.fields) {
      setErrors(answer.fields);
      focusFirstInvalid(form, answer.fields);
      return;
    }
    setRefusal(answer.code in serverMessages ? (answer.code as MessageCode) : "INTERNAL_ERROR");
    focusNext(FOCUS.alert);
  }

  const refused = refusal ? message(refusal) : null;
  const clear = (name: keyof Errors) => setErrors((value) => ({ ...value, [name]: undefined }));

  return (
    <AuthCard ref={root}>
      {branchName ? (
        <span className="inline-flex rounded-full bg-accent px-3 py-1 text-xs font-medium text-accent-foreground">
          {fill(changePassword.badge, { branch_name: branchName })}
        </span>
      ) : null}
      <h1 className={cn(headingClass, branchName ? "mt-3 text-2xl" : "text-2xl")}>{changePassword.heading}</h1>
      <p className="mt-2 text-base text-muted-foreground">{changePassword.subheading}</p>

      {refused ? <FormAlert tone="error" title={refused.title} body={refused.body} className="mt-6" /> : null}

      <Form onSubmit={submit} className="mt-6 flex flex-col gap-5">
        <PasswordField
          texts={passwordField}
          name="current_password"
          label={changePassword.temporaryPassword}
          hint={changePassword.temporaryHint}
          autoComplete="current-password"
          aria-required="true"
          value={current}
          disabled={pending}
          error={errors.current_password}
          onChange={(event) => {
            setCurrent(event.target.value);
            clear("current_password");
          }}
        />
        <PasswordField
          texts={passwordField}
          name="new_password"
          label={labels.newPassword}
          autoComplete="new-password"
          aria-required="true"
          value={password}
          disabled={pending}
          error={errors.new_password}
          checklist={{ identity: { email: userEmail, user_name: userName } }}
          onChange={(event) => {
            setPassword(event.target.value);
            clear("new_password");
          }}
        />
        <PasswordField
          texts={passwordField}
          name="confirm_password"
          label={changePassword.confirmPassword}
          autoComplete="new-password"
          aria-required="true"
          value={confirm}
          disabled={pending}
          error={errors.confirm_password}
          success={confirm !== "" && confirm === password ? passwordsMatch : undefined}
          onChange={(event) => {
            setConfirm(event.target.value);
            clear("confirm_password");
          }}
        />
        <PendingButton pending={pending}>{changePassword.submit}</PendingButton>
      </Form>
    </AuthCard>
  );
}
