"use client";

import { LIMITS } from "./rules";
import { MailIcon, UserIcon } from "lucide-react";
import { TextField } from "@/components/shared/text-field";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { isListed, type BusinessRows } from "@/lib/business-rows";
import { cn } from "@/lib/utils";
import { addBranchPage as t } from "./content";
import { ManagerPicker } from "./manager-picker";
import { emailError, fullNameError, inviteAnswer } from "./rules";

export type ManagerChoiceKind = "later" | "existing" | "invite";
export type ManagerChoice = { kind: ManagerChoiceKind; user_id: string | null; name: string; email: string };
export type ManagerChoiceErrors = { manager?: string; invite_name?: string; invite_email?: string };

export const NO_MANAGER: ManagerChoice = { kind: "later", user_id: null, name: "", email: "" };

/** What blocks adding the branch with this choice (checked before the branch is created) */
export function managerChoiceErrors(choice: ManagerChoice, rows: BusinessRows): ManagerChoiceErrors {
  if (choice.kind === "existing") return { manager: choice.user_id ? undefined : t.chooseManager };
  if (choice.kind === "invite") {
    const email = emailError(choice.email) ?? (inviteAnswer(rows, choice.email).kind === "refused" ? t.emailTaken : undefined);
    return { invite_name: fullNameError(choice.name), invite_email: email };
  }
  return {};
}

/** The Branch Manager card of Add branch: run it yourself for now, move an existing manager here, or invite someone */
export function ManagerChoiceCard({
  rows,
  choice,
  errors,
  disabled,
  onChange,
}: {
  rows: BusinessRows;
  choice: ManagerChoice;
  errors: ManagerChoiceErrors;
  disabled: boolean;
  onChange: (next: ManagerChoice) => void;
}) {
  const hasManagers = rows.managers.some((row) => isListed(row) && row.user.is_active);
  const options: { kind: ManagerChoiceKind; title: string; text: string }[] = [
    { kind: "later", title: t.later, text: t.laterText },
    { kind: "existing", title: t.existing, text: hasManagers ? t.existingText : t.noExisting },
    { kind: "invite", title: t.invite, text: t.inviteText },
  ];
  return (
    <section className="flex flex-col gap-4 rounded-xl border bg-card p-5">
      <div>
        <h2 className="text-base font-semibold">{t.managerCard}</h2>
        <p className="mt-0.5 text-sm text-muted-foreground">{t.managerCardText}</p>
      </div>
      <RadioGroup value={choice.kind} onValueChange={(kind) => onChange({ ...choice, kind: kind as ManagerChoiceKind })} disabled={disabled} className="gap-3">
        {options.map((option) => {
          const selected = choice.kind === option.kind;
          const off = option.kind === "existing" && !hasManagers;
          return (
            <div key={option.kind} className={cn("flex flex-col gap-3 rounded-lg border p-4 transition-colors", selected ? "border-primary bg-accent/40" : "bg-card", off && "opacity-60")}>
              <label className={cn("flex items-start gap-3", off ? "cursor-not-allowed" : "cursor-pointer")}>
                <RadioGroupItem value={option.kind} disabled={off || disabled} className="mt-0.5" />
                <span className="flex flex-col gap-0.5">
                  <span className="text-sm font-medium">{option.title}</span>
                  <span className="text-sm text-muted-foreground">{option.text}</span>
                </span>
              </label>
              {selected && option.kind === "existing" ? (
                <div className="pl-7">
                  <ManagerPicker rows={rows} user_id={choice.user_id} disabled={disabled} onChange={(user_id) => onChange({ ...choice, user_id })} />
                  {errors.manager ? <p className="mt-1.5 text-sm text-destructive">{errors.manager}</p> : null}
                </div>
              ) : null}
              {selected && option.kind === "invite" ? (
                <div className="grid gap-4 pl-7 md:grid-cols-2">
                  <TextField
                    name="invite_name"
                    compact
                    icon={UserIcon}
                    label={t.inviteName}
                    placeholder={t.inviteNamePlaceholder}
                    autoComplete="off"
                    aria-required="true"
                    maxLength={LIMITS.userName}
                    value={choice.name}
                    disabled={disabled}
                    error={errors.invite_name}
                    onChange={(event) => onChange({ ...choice, name: event.target.value })}
                  />
                  <TextField
                    name="invite_email"
                    compact
                    icon={MailIcon}
                    type="email"
                    label={t.inviteEmail}
                    placeholder={t.inviteEmailPlaceholder}
                    autoComplete="off"
                    aria-required="true"
                    maxLength={LIMITS.email}
                    value={choice.email}
                    disabled={disabled}
                    error={errors.invite_email}
                    onChange={(event) => onChange({ ...choice, email: event.target.value })}
                  />
                </div>
              ) : null}
            </div>
          );
        })}
      </RadioGroup>
    </section>
  );
}
