import { CheckIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export type StepState = "done" | "current" | "todo";
export type Step = { label: string; detail?: string; state: StepState };

export function Stepper({ steps, label }: { steps: Step[]; label: string }) {
  return (
    <ol aria-label={label} data-slot="stepper" className="flex flex-col gap-3 rounded-xl border bg-card p-4 sm:flex-row sm:items-start sm:gap-4">
      {steps.map((step, index) => (
        <li key={`${step.label}-${index}`} data-step={index + 1} data-state={step.state} aria-current={step.state === "current" ? "step" : undefined} className="flex min-w-0 flex-1 items-start gap-3">
          <span
            aria-hidden="true"
            className={cn(
              "flex size-7 shrink-0 items-center justify-center rounded-full border text-sm font-medium",
              step.state === "done" && "border-success bg-success text-white",
              step.state === "current" && "border-primary bg-primary text-primary-foreground",
              step.state === "todo" && "border-border bg-muted text-muted-foreground",
            )}
          >
            {step.state === "done" ? <CheckIcon className="size-4" /> : index + 1}
          </span>
          <span className="flex min-w-0 flex-col wrap-anywhere">
            <span className={cn("text-sm font-medium", step.state === "todo" && "text-muted-foreground")}>{step.label}</span>
            {step.detail ? <span className="text-xs text-muted-foreground">{step.detail}</span> : null}
          </span>
        </li>
      ))}
    </ol>
  );
}

/** The four steps of the import and the workspace: `current` is 1 to 4 (the others before it are done) */
export const importSteps = (labels: readonly string[], current: 1 | 2 | 3 | 4): Step[] =>
  labels.map((label, index) => ({ label, state: index + 1 < current ? "done" : index + 1 === current ? "current" : "todo" }));
