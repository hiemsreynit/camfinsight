"use client";

import { Form } from "@base-ui/react/form";
import { LockIcon } from "lucide-react";
import { useState } from "react";
import { flushSync } from "react-dom";
import { PasswordChecklist } from "@/components/shared/password-checklist";
import { PasswordField } from "@/components/shared/password-field";
import { PendingButton } from "@/components/shared/pending-button";
import { notify } from "@/components/shared/toaster";
import { Button } from "@/components/ui/button";
import { focusFirstInvalid } from "@/lib/form-utils";
import { changePasswordAction } from "@/lib/session/actions";
import type { User } from "@/lib/types/authentication";
import { FOCUS, useFocusAfterRender } from "@/lib/use-focus";
import { authMessages, passwordTexts, passwordsMatch, security, toasts } from "./content";
import { FormNotice } from "./form-notice";
import { confirmError, newPasswordError, requiredPasswordError } from "./rules";

type Errors = { current_password?: string; new_password?: string; confirm_password?: string };

export function ChangePasswordCard({ user }: { user: User }) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [refusal, setRefusal] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const { root, focusNext } = useFocusAfterRender();

  function reset() {
    setCurrent("");
    setNext("");
    setConfirm("");
    setErrors({});
    setRefusal(null);
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const found: Errors = {
      current_password: requiredPasswordError(current),
      new_password:
        newPasswordError(next, { email: user.email, user_name: user.user_name }) ??
        (current !== "" && next === current ? authMessages.PASSWORD_SAME_AS_CURRENT : undefined),
      confirm_password: confirmError(next, confirm),
    };
    setRefusal(null);
    setErrors(found);
    if (found.current_password || found.new_password || found.confirm_password) {
      focusFirstInvalid(event.currentTarget, found);
      return;
    }

    const form = event.currentTarget;
    setPending(true);
    const answer = await changePasswordAction(current, next);
    flushSync(() => setPending(false));
    if (answer.ok) {
      notify({ title: toasts.passwordChanged });
      reset();
      focusNext('input[name="current_password"]');
      return;
    }
    if (answer.code === "CURRENT_PASSWORD_INCORRECT") {
      const refused = { current_password: authMessages.CURRENT_PASSWORD_INCORRECT };
      setErrors(refused);
      focusFirstInvalid(form, refused);
      return;
    }
    if (answer.fields) {
      setErrors(answer.fields);
      focusFirstInvalid(form, answer.fields);
      return;
    }
    if (answer.code === "PASSWORD_SAME_AS_CURRENT") {
      setRefusal(authMessages.PASSWORD_SAME_AS_CURRENT);
    } else if (answer.code === "PASSWORD_CHANGE_LOCKED") {
      setRefusal(authMessages.PASSWORD_CHANGE_LOCKED);
    } else {
      setRefusal(authMessages.INTERNAL_ERROR);
    }
    focusNext(FOCUS.alert);
  }

  const clear = (name: keyof Errors) => setErrors((value) => ({ ...value, [name]: undefined }));

  return (
    <div ref={root}>
      <section className="flex flex-col gap-5 rounded-xl border bg-card p-5">
        <h3 className="text-base font-semibold">{security.changePasswordTitle}</h3>
        {refusal ? <FormNotice tone="error">{refusal}</FormNotice> : null}
        <Form onSubmit={submit} className="@container flex flex-col gap-5">
          <div className="grid items-start gap-5 @2xl:grid-cols-2">
            <div className="@2xl:col-span-2">
              <PasswordField
                name="current_password"
                compact
                texts={passwordTexts}
                label={security.currentPassword}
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
            </div>
            <div className="flex flex-col gap-5">
              <PasswordField
                name="new_password"
                compact
                texts={passwordTexts}
                label={security.newPassword}
                autoComplete="new-password"
                aria-required="true"
                value={next}
                disabled={pending}
                error={errors.new_password}
                onChange={(event) => {
                  setNext(event.target.value);
                  clear("new_password");
                }}
              />
              <PasswordField
                name="confirm_password"
                compact
                texts={passwordTexts}
                label={security.confirmPassword}
                autoComplete="new-password"
                aria-required="true"
                value={confirm}
                disabled={pending}
                error={errors.confirm_password}
                success={confirm !== "" && confirm === next ? passwordsMatch : undefined}
                onChange={(event) => {
                  setConfirm(event.target.value);
                  clear("confirm_password");
                }}
              />
            </div>
            <div className="@2xl:pt-7 [&>section]:mt-0">
              <PasswordChecklist password={next} identity={{ email: user.email, user_name: user.user_name }} texts={passwordTexts} />
            </div>
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" className="h-10 px-4" disabled={pending} onClick={reset}>
              {security.cancel}
            </Button>
            <PendingButton compact pending={pending}>
              <LockIcon aria-hidden="true" />
              {security.submit}
            </PendingButton>
          </div>
        </Form>
      </section>
    </div>
  );
}
