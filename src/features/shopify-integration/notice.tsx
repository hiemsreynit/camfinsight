import { CircleAlertIcon } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { cn } from "@/lib/utils";

export function Notice({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <Alert data-tone="error" tabIndex={-1} role="alert" className={cn("border-destructive/30 bg-destructive/10 px-4 py-3 text-foreground outline-none wrap-anywhere", className)}>
      <CircleAlertIcon aria-hidden="true" className="text-destructive!" />
      <div className="text-sm font-medium">{children}</div>
    </Alert>
  );
}
