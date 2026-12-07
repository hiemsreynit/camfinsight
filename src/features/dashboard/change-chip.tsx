import { ArrowDownRightIcon, ArrowUpRightIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { changeView, type Rise } from "./figures";

export function ChangeChip({ value, digits = 1, rise = "good", unit = "%", className }: { value: number; digits?: number; rise?: Rise; unit?: string; className?: string }) {
  const view = changeView(value, digits, rise);
  const Arrow = view.direction === "up" ? ArrowUpRightIcon : ArrowDownRightIcon;
  return (
    <span
      data-slot="change-chip"
      data-tone={view.tone}
      data-direction={view.direction}
      className={cn(
        "inline-flex h-6 items-center gap-1 rounded-md px-1.5 font-numeric text-xs font-semibold tabular-nums",
        // Green for a rise, red for a fall: the direction, whether it is good news or not
        view.direction === "up" ? "bg-change-up/10 text-change-up" : view.direction === "down" ? "bg-change-down/10 text-change-down" : "bg-muted text-foreground",
        className,
      )}
    >
      {view.direction === "none" ? null : <Arrow aria-hidden="true" className="size-3.5" />}
      {view.text}
      {unit}
    </span>
  );
}
