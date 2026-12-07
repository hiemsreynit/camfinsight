import { CheckIcon, TriangleAlertIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { billUpload, fill } from "./content";

export type ChipState = { kind: "confident"; confidence: number } | { kind: "flag"; confidence: number | null; date: boolean; label?: string } | { kind: "missing"; label: string } | { kind: "checked" };

export function ConfidenceChip({ state }: { state: ChipState }) {
  const base = "inline-flex h-6 items-center gap-1 rounded-full px-2 text-xs font-medium text-foreground";
  if (state.kind === "checked") {
    return (
      <span data-chip="checked" className={cn(base, "bg-accent")}>
        <CheckIcon aria-hidden="true" className="size-3 text-primary" />
        {billUpload.checkedByYou}
      </span>
    );
  }
  if (state.kind === "missing") {
    return (
      <span data-chip="missing" className={cn(base, "bg-destructive/10 text-danger-ink")}>
        <TriangleAlertIcon aria-hidden="true" className="size-3 text-destructive" />
        {state.label}
      </span>
    );
  }
  if (state.kind === "flag") {
    return (
      <span data-chip="flag" className={cn(base, "bg-destructive/10 text-danger-ink")}>
        <TriangleAlertIcon aria-hidden="true" className="size-3 text-destructive" />
        {state.label ?? (state.date || state.confidence === null ? billUpload.checkDate : fill(billUpload.confident, { n: state.confidence }))}
      </span>
    );
  }
  return (
    <span data-chip="confident" className={cn(base, "bg-success/10 text-success-ink")}>
      {fill(billUpload.confident, { n: state.confidence })}
    </span>
  );
}
