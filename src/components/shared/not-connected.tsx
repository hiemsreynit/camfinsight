import { CheckCircle2Icon, InfoIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * What an integration screen shows before anything is connected: the provider's logo, what connecting gives, what to have ready, and the
 * button that starts it. One card for every integration, so they read alike.
 */
export function NotConnected({
  logo,
  title,
  text,
  points,
  note,
  children,
  className,
}: {
  logo: React.ReactNode;
  title: React.ReactNode;
  text?: React.ReactNode;
  /** What connecting gives, one short sentence each */
  points?: readonly React.ReactNode[];
  /** What to have ready, or what to know first */
  note?: React.ReactNode;
  /** The Connect button */
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <section data-slot="not-connected" className={cn("flex flex-col items-center gap-5 rounded-xl border bg-card px-5 py-10 text-center wrap-anywhere sm:px-10", className)}>
      <span aria-hidden="true" className="flex min-h-14 items-center justify-center rounded-2xl bg-muted/50 px-6 py-3">
        {logo}
      </span>
      <div className="flex max-w-md flex-col gap-1.5">
        <h3 className="text-lg font-semibold text-foreground">{title}</h3>
        {text ? <p className="text-sm text-muted-foreground">{text}</p> : null}
      </div>
      {points && points.length > 0 ? (
        <ul className="flex w-full max-w-md flex-col gap-2.5 text-left text-sm">
          {points.map((point, index) => (
            <li key={index} className="flex items-start gap-2.5">
              <CheckCircle2Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-success" />
              <span>{point}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {children ? <div className="flex flex-wrap justify-center gap-2">{children}</div> : null}
      {note ? (
        <p className="flex max-w-md items-start gap-2 text-left text-xs text-muted-foreground">
          <InfoIcon aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
          <span>{note}</span>
        </p>
      ) : null}
    </section>
  );
}
