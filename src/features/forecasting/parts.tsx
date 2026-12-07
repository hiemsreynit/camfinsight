import Link from "next/link";
import { ArrowRightIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/** A titled card, as on the dashboard */
export function Panel({
  title,
  text,
  badge,
  action,
  children,
  className,
  bodyClassName,
}: {
  title: React.ReactNode;
  text?: React.ReactNode;
  badge?: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section className={cn("flex min-w-0 flex-col gap-4 rounded-xl border bg-card p-5 text-card-foreground", className)}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="flex flex-wrap items-center gap-2 text-base font-semibold">
            {title}
            {badge}
          </h2>
          {text ? <p className="mt-0.5 text-sm text-muted-foreground">{text}</p> : null}
        </div>
        {action}
      </div>
      <div className={bodyClassName}>{children}</div>
    </section>
  );
}

/** A row of an explanation list: icon, title, a line of text, and an optional value or link on the right */
export function InfoRow({ icon, title, text, value, href, linkLabel }: { icon: React.ReactNode; title: React.ReactNode; text?: React.ReactNode; value?: React.ReactNode; href?: string; linkLabel?: string }) {
  return (
    <li className="flex flex-1 items-center gap-3 border-b py-3.5 first:pt-0 last:border-b-0 last:pb-0">
      <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground [&_svg]:size-4">
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">{title}</p>
        {text ? <p className="text-sm text-muted-foreground">{text}</p> : null}
      </div>
      {value !== undefined ? <div className="shrink-0 text-right text-sm font-medium">{value}</div> : null}
      {href ? (
        <Link href={href} className="inline-flex h-10 shrink-0 items-center gap-1 rounded-md px-2 text-sm font-medium text-primary hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none">
          {linkLabel}
          <ArrowRightIcon aria-hidden="true" className="size-4" />
        </Link>
      ) : null}
    </li>
  );
}

/** "Likely $X – $Y" style small range line */
export const rangeText = (low: string, high: string) => `${low} – ${high}`;

/**
 * A list of `InfoRow`s that fills its card: when the card is stretched to match a taller neighbour, the rows share the
 * extra height evenly instead of leaving it empty at the bottom. Use inside a `Panel` with `bodyClassName={FILL}`.
 */
export function InfoList({ children }: { children: React.ReactNode }) {
  return <ul className="flex flex-1 flex-col">{children}</ul>;
}

/** A `Panel` body that grows with its card, for an `InfoList` */
export const FILL = "flex flex-1 flex-col";
