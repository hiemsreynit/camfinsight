import { ArrowDownRightIcon, ArrowUpRightIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { isZeroChange } from "./figures";

export function ChangeChip({ value, higherIsBetter = true, suffix = "%", className }: { value: number; higherIsBetter?: boolean; suffix?: string; className?: string }) {
  const zero = isZeroChange(value);
  const rising = value > 0;
  const good = rising === higherIsBetter;
  const Arrow = rising ? ArrowUpRightIcon : ArrowDownRightIcon;
  const shown = (Math.round(Math.abs(value) * 10) / 10).toFixed(1);
  return (
    <span
      data-slot="change-chip"
      data-tone={zero ? "neutral" : good ? "good" : "bad"}
      className={cn(
        "inline-flex min-h-6 items-center gap-1 rounded-md px-1.5 py-0.5 font-numeric text-xs font-medium tabular-nums",
        // Green for a rise, red for a fall: the direction, whether it is good news or not
        zero ? "bg-muted text-muted-foreground" : rising ? "bg-change-up/10 text-change-up" : "bg-change-down/10 text-change-down",
        className,
      )}
    >
      {zero ? null : <Arrow aria-hidden="true" className="size-3" />}
      {shown}
      {suffix}
    </span>
  );
}
