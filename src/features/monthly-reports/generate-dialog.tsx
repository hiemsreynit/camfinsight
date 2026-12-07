"use client";

import { Field } from "@base-ui/react/field";
import { BuildingIcon, CircleHelpIcon, FileTextIcon, SparklesIcon } from "lucide-react";
import { useState } from "react";
import { AppDialog } from "@/components/shared/app-dialog";
import { MonthPicker } from "@/components/shared/month-picker";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { all, dialog as t, fill } from "./content";
import { ReviewDialog, type ReviewTarget } from "./review-dialog";
import { currentReportMonth, monthName, monthYear } from "./figures";
import { scopeName } from "./report-data";
import { ALL_SCOPE, type ReportMonth, type ScopeKey } from "./types";
import type { Reports } from "./use-reports";

export type GenerateRequest = { month: ReportMonth };

const monthLabel = (month: ReportMonth) => `${monthName(month)} ${monthYear(month)}`;

export function GenerateDialog({
  reports,
  request,
  onClose,
}: {
  reports: Reports;
  request: GenerateRequest | null;
  onClose: () => void;
}) {
  // Review sits inside this dialog's tree, so it stacks over it and the dialog doesn't read a press in it as outside
  const [review, setReview] = useState<ReviewTarget | null>(null);
  const { scope, viewer, rows, run, startRun } = reports;
  const open = request !== null;
  const own = scope.locked ? scope.key : null;
  // The branch asked for: the page's scope, or a manager's own branch; None falls back to All branches
  const initialScope = (): ScopeKey => (scope.key ?? ALL_SCOPE);
  const [month, setMonth] = useState<ReportMonth>(request?.month ?? currentReportMonth());
  const [chosen, setChosen] = useState<ScopeKey>(initialScope);
  // A new opening starts from its own month and the page's scope (derived state, reset when the request changes)
  const [seen, setSeen] = useState<GenerateRequest | null>(request);
  if (request !== seen) {
    setSeen(request);
    setReview(null);
    if (request !== null) {
      setMonth(request.month);
      setChosen(initialScope());
    }
  }
  const branchKey = own ?? chosen;
  const all_ = branchKey === ALL_SCOPE;
  const generating = run !== null;

  const availableMonths = new Set<ReportMonth>(Object.values(rows.versions).flat().map((version) => version.month));
  const current = currentReportMonth();
  for (let offset = 0; offset < 12; offset += 1) {
    const date = new Date(`${current}-01T00:00:00Z`);
    date.setUTCMonth(date.getUTCMonth() - offset);
    availableMonths.add(date.toISOString().slice(0, 7));
  }
  const months = [...availableMonths].sort();
  const activeBranches = viewer.branches.filter((b) => b.is_active);
  const branchOptions = [
    { value: ALL_SCOPE, label: fill(t.allBranchesCount, { count: activeBranches.length }) },
    ...activeBranches.map((b) => ({ value: b.branch_id, label: b.branch_name || scopeName(b.branch_id) })),
  ];

  function generate() {
    if (!viewer.user) return;
    onClose();
    startRun(month, branchKey, viewer.user.user_id);
  }

  return (
    <AppDialog
      open={open}
      onOpenChange={(next) => (next ? undefined : onClose())}
      closeLabel={t.close}
      className="sm:max-w-xl"
      icon={<FileTextIcon />}
      title={t.title}
      description={all_ ? t.textAll : fill(t.textBranch, { branch: scopeName(branchKey) })}
      footer={
        <div className="flex w-full flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <Popover>
            <PopoverTrigger render={<Button type="button" variant="link" className="h-10 justify-start px-0 text-sm" />}>
              {t.whatMakes}
              <CircleHelpIcon aria-hidden="true" />
            </PopoverTrigger>
            <PopoverContent className="w-80 text-sm">{all.definition}</PopoverContent>
          </Popover>
          <div className="flex flex-col-reverse gap-2 sm:flex-row">
            <Button type="button" variant="outline" className="h-10 px-4" onClick={onClose}>
              {t.cancel}
            </Button>
            <Button type="button" className="h-10 px-4" disabled={generating || !viewer.ready} onClick={generate}>
              <SparklesIcon aria-hidden="true" />
              {t.generate}
            </Button>
          </div>
        </div>
      }
    >
      <div data-slot="generate-form" className="flex flex-col gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field.Root className="flex min-w-0 flex-col items-stretch gap-1.5">
            <Field.Label className="text-sm font-medium">{t.month}</Field.Label>
            <MonthPicker
              value={month}
              onChange={setMonth}
              triggerLabel={monthLabel(month)}
              min={months[0]}
              max={months[months.length - 1]}
              disabled={(value) => !availableMonths.has(value)}
              triggerClassName="w-full"
            />
          </Field.Root>
          <Field.Root disabled={scope.locked} className="flex min-w-0 flex-col items-stretch gap-1.5">
            <Field.Label className="text-sm font-medium">{t.branches}</Field.Label>
            {scope.locked ? (
              <>
                <Select value={own} items={[{ value: own ?? "", label: fill("{branch} Branch", { branch: scopeName(own ?? "") }) }]} disabled>
                  <SelectTrigger className="h-10 w-full">
                    <BuildingIcon aria-hidden="true" className="text-muted-foreground" />
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent />
                </Select>
                <span className="text-sm text-muted-foreground">{t.yourBranch}</span>
              </>
            ) : (
              <Select value={chosen} items={branchOptions} onValueChange={(next) => setChosen(String(next))}>
                <SelectTrigger className="h-10 w-full">
                  <BuildingIcon aria-hidden="true" className="text-muted-foreground" />
                  <SelectValue />
                </SelectTrigger>
                <SelectContent alignItemWithTrigger={false}>
                  {branchOptions.map((option) => (
                    <SelectItem key={option.value} value={option.value} className="min-h-10">
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </Field.Root>
        </div>

        <section aria-label={t.checkTitle} role="status" className="rounded-lg border p-4 text-sm text-muted-foreground">
          {t.checkNote}
        </section>

        <ReviewDialog reports={reports} target={review} onClose={() => setReview(null)} />
      </div>
    </AppDialog>
  );
}
