import { InfoIcon } from "lucide-react";
import { fill, m } from "./content";

export function BranchBanner({ branch_name }: { branch_name: string }) {
  return (
    <div role="status" className="flex items-center gap-3 rounded-lg border bg-muted/60 px-4 py-3 text-sm">
      <InfoIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
      <p>{fill(m.M10, { branch_name })}</p>
    </div>
  );
}
