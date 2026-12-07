"use client";

import { FileTextIcon, Loader2Icon } from "lucide-react";
import { BranchControl } from "@/components/layout/branch-control";
import { Button } from "@/components/ui/button";
import { fill, header } from "./content";
import type { Reports } from "./use-reports";

export function PageHeader({ reports, onGenerate, headingRef }: { reports: Reports; onGenerate: () => void; headingRef?: React.Ref<HTMLHeadingElement> }) {
  const { scope, branchName, run, loadState } = reports;
  const text = scope.kind === "branch" || (scope.kind === "none" && branchName !== null) ? fill(header.textBranch, { branch: branchName ?? "" }) : header.textAll;
  const generating = run !== null;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 flex-col gap-1">
          <h1 ref={headingRef} tabIndex={-1} className="text-2xl font-semibold outline-none">
            {header.title}
          </h1>
          <p className="max-w-3xl text-sm text-muted-foreground">{text}</p>
        </div>
        {scope.kind === "none" ? null : (
          <Button type="button" variant="outline" className="h-10 shrink-0 self-start px-4" disabled={generating || loadState !== "ready"} onClick={onGenerate}>
            {generating ? <Loader2Icon aria-hidden="true" className="animate-spin motion-reduce:animate-none" /> : <FileTextIcon aria-hidden="true" />}
            {generating ? header.generating : header.generate}
          </Button>
        )}
      </div>
      <ReportToolbar reports={reports} />
    </div>
  );
}

/** The branch menu (an owner's), below `md:` only; nothing for a manager */
export function ReportToolbar({ reports }: { reports: Reports }) {
  const { viewer, scope } = reports;
  if (!viewer.ready || scope.locked) return null;
  return (
    <div data-slot="report-toolbar" className="flex flex-wrap items-center gap-2 md:hidden">
      <BranchControl branches={viewer.branches} />
    </div>
  );
}
