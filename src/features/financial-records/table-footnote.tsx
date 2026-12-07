import { InfoIcon } from "lucide-react";

export function TableFootnote({ children }: { children: React.ReactNode }) {
  return (
    <p data-slot="footnote" className="flex items-start gap-2 text-sm text-muted-foreground">
      <InfoIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      <span>{children}</span>
    </p>
  );
}
