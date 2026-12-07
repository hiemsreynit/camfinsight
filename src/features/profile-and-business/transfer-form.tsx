"use client";

import { Form } from "@base-ui/react/form";
import { useState } from "react";
import { PasswordField } from "@/components/shared/password-field";
import { StatusBadge } from "@/components/shared/status-badge";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import type { ManagerSummary, PendingOwnershipTransfer } from "@/lib/api/business";
import { focusFirstInvalid } from "@/lib/form-utils";
import { startOwnershipTransferAction } from "@/lib/session/actions";
import { FOCUS, useFocusAfterRender } from "@/lib/use-focus";
import { authMessages, passwordTexts, transfer } from "./content";
import { FormNotice } from "./form-notice";
import { requiredPasswordError } from "./rules";

export const TRANSFER_FORM_ID = "transfer-form";

export function TransferForm({
  managers,
  pending,
  onPendingChange,
  chosen,
  onChoose,
  onStarted,
}: {
  managers: ManagerSummary[];
  pending: boolean;
  onPendingChange: (pending: boolean) => void;
  chosen: string;
  onChoose: (user_id: string) => void;
  onStarted: (transferData: PendingOwnershipTransfer) => void;
}) {
  const [password, setPassword] = useState("");
  const [passwordProblem, setPasswordProblem] = useState<string | undefined>();
  const [refusal, setRefusal] = useState<string | null>(null);
  const { root, focusNext } = useFocusAfterRender();

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || chosen === "") return;
    const missing = requiredPasswordError(password);
    setRefusal(null);
    setPasswordProblem(missing);
    if (missing) {
      focusFirstInvalid(event.currentTarget, { password: missing });
      return;
    }

    const form = event.currentTarget;
    onPendingChange(true);
    try {
      const result = await startOwnershipTransferAction(chosen, password);
      if (!result.ok) {
        if (result.code === "MANAGER_NOT_ELIGIBLE") {
          setRefusal(transfer.notEligibleError);
          focusNext(FOCUS.alert);
          return;
        }
        if (result.code === "CURRENT_PASSWORD_INCORRECT" || result.code === "PASSWORD_CHANGE_LOCKED") {
          const problem = result.code === "PASSWORD_CHANGE_LOCKED" ? authMessages.PASSWORD_CHANGE_LOCKED : authMessages.CURRENT_PASSWORD_INCORRECT;
          setPasswordProblem(problem);
          focusFirstInvalid(form, { password: problem });
          return;
        }
        if (result.code === "EMAIL_SEND_FAILED" || result.code === "CODE_NOT_SENT") {
          setRefusal(transfer.emailFailed);
          focusNext(FOCUS.alert);
          return;
        }
        setRefusal(authMessages.INTERNAL_ERROR);
        focusNext(FOCUS.alert);
        return;
      }

      onStarted(result.data);
    } finally {
      onPendingChange(false);
    }
  }

  return (
    <Form id={TRANSFER_FORM_ID} onSubmit={submit} className="flex flex-col gap-4">
      <div ref={root} className="flex flex-col gap-4">
        {refusal ? <FormNotice tone="error">{refusal}</FormNotice> : null}
        <div role="group" aria-labelledby="transfer-choose" className="flex flex-col gap-1.5">
          <span id="transfer-choose" className="text-sm font-medium">
            {transfer.choose}
          </span>
          {managers.length === 0 ? (
            <p className="text-sm text-muted-foreground">{transfer.noManagers}</p>
          ) : (
            <RadioGroup
              value={chosen}
              onValueChange={(value) => {
                onChoose(String(value));
                setRefusal(null);
              }}
              disabled={pending}
            >
              {managers.map((row) => {
                const eligible = row.status === "ACTIVE";
                return (
                  <label
                    key={row.user_id}
                    data-manager={row.user_id}
                    className="flex items-start gap-3 rounded-lg border p-3 has-data-checked:border-primary has-data-checked:bg-accent"
                  >
                    <RadioGroupItem value={row.user_id} className="mt-0.5" />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="text-sm font-medium">{row.user_name}</span>
                      <span className="text-xs text-muted-foreground">{[row.email, row.branch?.branch_name].filter(Boolean).join(" · ")}</span>
                    </span>
                    {eligible ? null : <StatusBadge tone="neutral">{transfer.notEligible}</StatusBadge>}
                  </label>
                );
              })}
            </RadioGroup>
          )}
        </div>
        <PasswordField
          name="password"
          compact
          texts={passwordTexts}
          label={transfer.password}
          autoComplete="current-password"
          aria-required="true"
          value={password}
          disabled={pending}
          error={passwordProblem}
          onChange={(event) => {
            setPassword(event.target.value);
            setPasswordProblem(undefined);
          }}
        />
      </div>
    </Form>
  );
}
