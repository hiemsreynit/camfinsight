import { ArrowDownRightIcon, ArrowUpRightIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/** `rise` (which way is good news) is still accepted by the callers that pass it; the colour follows the direction only */
export function ChangeIndicator({ change, unit = "%", className }: { change: number; rise?: "good" | "bad"; unit?: string; className?: string }) {
  const up = change >= 0;
  const Arrow = up ? ArrowUpRightIcon : ArrowDownRightIcon;
  // Green for a rise, red for a fall: the direction, whether it is good news or not
  return (
    <span className={cn("inline-flex h-6 items-center gap-1 rounded-md px-1.5 font-numeric text-xs font-semibold tabular-nums", up ? "bg-change-up/10 text-change-up" : "bg-change-down/10 text-change-down", className)}>
      <Arrow aria-hidden="true" className="size-3.5" />
      {up ? "+" : "−"}
      {Math.abs(change).toFixed(1)}
      {unit}
    </span>
  );
}

export function ChangeLine({ change, text }: { change: number; text: string; tone?: "good" | "bad" | "neutral" }) {
  const Arrow = change >= 0 ? ArrowUpRightIcon : ArrowDownRightIcon;
  return (
    <span className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
      <Arrow aria-hidden="true" className={cn("size-4", change > 0 ? "text-change-up" : change < 0 ? "text-change-down" : "text-muted-foreground")} />
      {text}
    </span>
  );
}
