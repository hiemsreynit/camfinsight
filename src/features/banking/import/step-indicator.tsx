import { CheckIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { importFlow } from "../content";

export function StepIndicator({ current }: { current: 1 | 2 | 3 | 4 }) {
  return (
    <ol aria-label={importFlow.stepIndicator} className="flex items-center gap-2 overflow-x-auto rounded-xl border bg-card p-4" data-slot="step-indicator">
      {importFlow.steps.map((label, index) => {
        const n = index + 1;
        const done = n < current;
        const active = n === current;
        return (
          <li key={label} aria-current={active ? "step" : undefined} className="flex min-w-0 flex-1 items-center gap-2 last:flex-none">
            <span aria-hidden="true" className={cn("flex size-8 shrink-0 items-center justify-center rounded-full border text-sm font-medium", done && "border-primary bg-primary text-primary-foreground", active && "border-primary text-primary", !done && !active && "text-muted-foreground")}>
              {done ? <CheckIcon className="size-4" /> : n}
            </span>
            <span className={cn("text-sm whitespace-nowrap", active ? "font-medium" : "text-muted-foreground")}>{label}</span>
            {n < 4 ? <span aria-hidden="true" className={cn("h-px min-w-4 flex-1", done ? "bg-primary" : "bg-border")} /> : null}
          </li>
        );
      })}
    </ol>
  );
}
