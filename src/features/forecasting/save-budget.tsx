"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { FlagIcon } from "lucide-react";
import { AppDialog } from "@/components/shared/app-dialog";
import { PendingButton } from "@/components/shared/pending-button";
import { TextField } from "@/components/shared/text-field";
import { notify } from "@/components/shared/toaster";
import { Button } from "@/components/ui/button";
import type { WhatIfScenarios } from "@/lib/api/forecasting";
import { saveTargetBudgetAction, type WhatIfResult } from "./actions";
import { planFrom } from "./budget-model";
import { budgets, fill } from "./content";
import { dayText } from "./overview-tab";

/**
 * "Save as target budget" under a What-if result (spec 2.11): the scenario's expected day-by-day revenue, expenses and
 * cash become the plan that the budget page compares what is recorded with.
 */
export function SaveBudgetButton({ name, branch, horizon, scenarios, result, disabled }: {
  name: string;
  /** "all" or a branch id */
  branch: string;
  horizon: number;
  scenarios: WhatIfScenarios;
  result: WhatIfResult;
  disabled: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState(name);
  const [error, setError] = useState<string | undefined>();
  const [pending, setPending] = useState(false);
  const sim = result.simulation;
  const from = sim.daily[0]?.date;
  const to = sim.daily.at(-1)?.date;

  async function save() {
    if (pending) return;
    if (!title.trim()) {
      setError(budgets.nameRequired);
      document.querySelector<HTMLInputElement>('input[name="budget_name"]')?.focus();
      return;
    }
    setPending(true);
    const plan = planFrom({ name: title.trim(), horizon, scenarios, daily: sim.daily, scenario: sim.scenario, baseline: sim.baseline });
    const res = await saveTargetBudgetAction({ name: title.trim(), branch_id: branch === "all" ? null : branch, plan });
    setPending(false);
    if (!res.ok) {
      notify({ title: res.message || budgets.saveFailed, tone: "error" });
      return;
    }
    setOpen(false);
    notify({ title: budgets.saved });
    router.push(`/forecasting/budgets/${res.id}`);
  }

  return (
    <>
      <Button
        type="button"
        className="h-10 gap-2 px-4"
        disabled={disabled || !from}
        onClick={() => {
          setTitle(name);
          setError(undefined);
          setOpen(true);
        }}
      >
        <FlagIcon aria-hidden="true" className="size-4" />
        {budgets.save}
      </Button>
      <AppDialog
        open={open}
        onOpenChange={(next) => !pending && setOpen(next)}
        pending={pending}
        closeLabel={budgets.cancel}
        icon={<FlagIcon />}
        title={budgets.saveTitle}
        description={from && to ? fill(budgets.saveText, { from: dayText(from), to: dayText(to) }) : undefined}
        footer={
          <>
            <Button type="button" variant="outline" className="h-10 px-4" disabled={pending} onClick={() => setOpen(false)}>
              {budgets.cancel}
            </Button>
            <PendingButton type="button" compact pending={pending} onClick={() => void save()}>
              {budgets.confirm}
            </PendingButton>
          </>
        }
      >
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <TextField
            name="budget_name"
            compact
            label={budgets.name}
            aria-required="true"
            maxLength={100}
            value={title}
            disabled={pending}
            error={error}
            onChange={(event) => {
              setTitle(event.target.value);
              setError(undefined);
            }}
          />
        </form>
      </AppDialog>
    </>
  );
}
