import { CheckCircle2Icon, CircleAlertIcon, InfoIcon } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { cn } from "@/lib/utils";

export function FormAlert({
  tone,
  title,
  body,
  className,
}: {
  tone: "error" | "neutral";
  title: string;
  body?: string;
  className?: string;
}) {
  const error = tone === "error";
  return (
    <Alert
      data-tone={tone}
      tabIndex={-1}
      role={error ? "alert" : "status"}
      className={cn(
        "gap-y-0.5 px-4 py-3 outline-none",
        error ? "border-destructive/30 bg-destructive/10 text-foreground" : "bg-muted/60 text-foreground",
        className,
      )}
    >
      {error ? (
        <CircleAlertIcon aria-hidden="true" className="text-destructive!" />
      ) : (
        <InfoIcon aria-hidden="true" className="text-muted-foreground!" />
      )}
      <AlertTitle className="font-semibold">{title}</AlertTitle>
      {body ? <AlertDescription className="text-foreground">{body}</AlertDescription> : null}
    </Alert>
  );
}

export function InfoNote({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <p className={cn("flex items-start gap-2 rounded-lg bg-muted/60 px-3 py-2.5 text-sm text-sidebar-foreground/80 dark:text-muted-foreground", className)}>
      <InfoIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      <span>{children}</span>
    </p>
  );
}

/** The round icon above a result screen: a green check, or a red alert for a refusal */
export function ResultIcon({ tone }: { tone: "success" | "error" }) {
  const success = tone === "success";
  return (
    <span className={cn("grid size-17 place-items-center rounded-full", success ? "bg-success/10" : "bg-destructive/10")}>
      {success ? (
        <CheckCircle2Icon aria-hidden="true" className="size-8 text-success" />
      ) : (
        <CircleAlertIcon aria-hidden="true" className="size-8 text-destructive" />
      )}
    </span>
  );
}
