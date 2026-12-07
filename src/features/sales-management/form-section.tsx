import { cn } from "@/lib/utils";

/** One block of the invoice form: a numbered header with a line saying what goes in it */
export function FormSection({ id, step, icon: Icon, title, hint, className, children }: { id: string; step: number; icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean | "true" }>; title: string; hint?: string; className?: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className={cn("@container flex min-w-0 flex-col gap-5 rounded-2xl border bg-card p-5 shadow-xs sm:p-6", className)}>
      <header className="flex items-start gap-3">
        <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <Icon aria-hidden="true" className="size-[18px]" />
        </span>
        <div className="min-w-0">
          <h2 id={id} className="text-base leading-6 font-semibold">
            <span className="mr-1.5 text-primary/70 tabular-nums">{step}.</span>
            {title}
          </h2>
          {hint ? <p className="text-sm text-muted-foreground">{hint}</p> : null}
        </div>
      </header>
      {children}
    </section>
  );
}
