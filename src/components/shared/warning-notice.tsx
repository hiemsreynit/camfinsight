import { AlertTriangleIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export function WarningNotice({
  title,
  children,
  className,
}: {
  title?: string;
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <div role="status" className={cn("app-rise flex gap-3 rounded-lg border border-chart-3/40 bg-chart-3/10 p-3 text-foreground", className)}>
      <AlertTriangleIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-chart-3" />
      <div className="flex min-w-0 flex-col gap-1.5">
        {title ? <p className="text-sm font-medium">{title}</p> : null}
        {children}
      </div>
    </div>
  );
}
