import { CheckCircle2Icon, InfoIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export function InfoBanner({ title, children, action, className, tone = "info" }: { title?: string; children?: React.ReactNode; action?: React.ReactNode; className?: string; tone?: "info" | "success" }) {
  return (
    <div role="note" data-slot="info-banner" className={cn("flex flex-wrap items-start gap-3 rounded-lg border p-3 text-foreground", tone === "success" ? "border-success/30 bg-success/5" : "border-primary/20 bg-accent text-accent-foreground", className)}>
      {tone === "success" ? <CheckCircle2Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-success" /> : <InfoIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />}
      <div className="flex min-w-0 flex-1 flex-col gap-0.5 text-sm">
        {title ? <p className="font-medium">{title}</p> : null}
        {children ? <div>{children}</div> : null}
      </div>
      {action}
    </div>
  );
}
