import { CircleAlertIcon, InfoIcon } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { cn } from "@/lib/utils";

export function FormNotice({ tone = "error", children, className }: { tone?: "error" | "neutral"; children: React.ReactNode; className?: string }) {
  const error = tone === "error";
  return (
    <Alert
      data-tone={tone}
      tabIndex={-1}
      role={error ? "alert" : "status"}
      className={cn("px-4 py-3 outline-none", error ? "border-destructive/30 bg-destructive/10 text-foreground" : "bg-muted/60 text-foreground", className)}
    >
      {error ? <CircleAlertIcon aria-hidden="true" className="text-destructive!" /> : <InfoIcon aria-hidden="true" className="text-muted-foreground!" />}
      <div className="text-sm font-medium">{children}</div>
    </Alert>
  );
}
