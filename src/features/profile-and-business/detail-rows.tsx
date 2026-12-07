import type { LucideIcon } from "lucide-react";

export function DetailRows({ children }: { children: React.ReactNode }) {
  return <dl className="@container divide-y px-5">{children}</dl>;
}

export function DetailRow({ icon: Icon, label, action, children }: { icon: LucideIcon; label: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5 py-3.5 @lg:min-h-14 @lg:flex-row @lg:items-center @lg:gap-4">
      <dt className="flex shrink-0 items-center gap-2.5 text-sm text-muted-foreground @lg:w-44">
        <Icon aria-hidden="true" className="size-4 shrink-0" />
        {label}
      </dt>
      <dd className="min-w-0 flex-1 text-sm font-medium wrap-anywhere">{children}</dd>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}
