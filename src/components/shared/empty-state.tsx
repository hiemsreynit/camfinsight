import { cn } from "@/lib/utils";

export function EmptyState({
  icon,
  title,
  text,
  children,
  className,
}: {
  icon?: React.ReactNode;
  title: React.ReactNode;
  text?: React.ReactNode;
  /** Buttons or links */
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <div data-slot="empty-state" className={cn("flex flex-col items-center gap-2 px-4 py-12 text-center wrap-anywhere", className)}>
      {icon ? (
        <span aria-hidden="true" className="mb-1 flex size-10 items-center justify-center rounded-full bg-muted text-muted-foreground [&_svg]:size-5">
          {icon}
        </span>
      ) : null}
      <div className="text-base font-medium text-foreground">{title}</div>
      {text ? <p className="max-w-md text-sm text-muted-foreground">{text}</p> : null}
      {children ? <div className="mt-3 flex flex-wrap justify-center gap-2">{children}</div> : null}
    </div>
  );
}
