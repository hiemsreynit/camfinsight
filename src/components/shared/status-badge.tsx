import { cn } from "@/lib/utils";

const tones = {
  success: { pill: "bg-success/10 text-success-ink", dot: "bg-success" },
  info: { pill: "bg-accent text-accent-foreground", dot: "bg-primary" },
  warning: { pill: "bg-chart-3/20 text-warning-ink", dot: "bg-chart-3" },
  neutral: { pill: "bg-muted text-foreground", dot: "bg-muted-foreground" },
  // The pill text is an ink colour of its tone (4.5:1 or better on the tint), not the plain tone colour
  danger: { pill: "bg-destructive/10 text-danger-ink", dot: "bg-destructive" },
} as const;

export type StatusTone = keyof typeof tones;

export function StatusBadge({ tone, children, className }: { tone: StatusTone; children: React.ReactNode; className?: string }) {
  return (
    <span
      data-slot="status-badge"
      data-tone={tone}
      className={cn("inline-flex min-h-6 max-w-full items-center gap-1.5 rounded-md px-2 py-0.5 text-xs font-medium", tones[tone].pill, className)}
    >
      <span aria-hidden="true" className={cn("size-1.5 shrink-0 rounded-full", tones[tone].dot)} />
      {children}
    </span>
  );
}
