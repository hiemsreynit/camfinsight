"use client";

import { tidyMissingItems } from "./missing-items";
import { AlertTriangleIcon, CheckCircle2Icon, MinusIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { checksFor, orderedChecks, type Check } from "./checks";
import { dialog as d, completeness as t, fill, report as r } from "./content";
import { monthName, monthYear } from "./figures";
import { HistoryCard } from "./history-card";
import { stampOf, type Version } from "./report-rows";
import { hasOpenItem, OPEN_ITEM_BRANCH, scopeName } from "./report-data";
import { lineOf } from "./check-lines";
import { ALL_SCOPE } from "./types";
import type { Reports } from "./use-reports";

export function CompletenessTab({ reports, version, versions, onReview }: { reports: Reports; version: Version; versions: Version[]; onReview: (check: Check) => void }) {
  const { month, scope } = version;
  const { rows, ownerName } = reports;
  const set = checksFor(month, scope, version.included);
  const list = orderedChecks(set);
  const missing = list.filter((check) => !check.passed);
  const passed = list.filter((check) => check.passed);
  const all = scope === ALL_SCOPE;
  const complete = version.status === "COMPLETE";
  const stamp = stampOf(version.generated_at);
  const open = hasOpenItem(month) && !version.variant;
  const flipped = (check: Check) => rows.flips.includes(`${month}|${scope}|${check.id}`);
  const activeBranches = reports.viewer.branches.filter((b) => b.is_active);
  const branchIds = activeBranches.map((b) => b.branch_id);

  if (set.total === 0) {
    const missingItems = version.details_loaded ? version.missing_items ?? [] : null;
    void onReview;
    return (
      <div data-slot="completeness-tab" className="flex flex-col gap-4">
        <section className="rounded-xl border bg-card p-5">
          <h2 className="text-base font-semibold">{t.reportStatus}</h2>
          <p className="mt-2 text-sm">{complete ? r.complete : r.incomplete}</p>
          {missingItems && missingItems.length ? (
            <ul className="mt-2 list-disc space-y-0.5 pl-4 text-sm text-muted-foreground">
              {tidyMissingItems(missingItems).map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          ) : (
            <p className="mt-1 text-sm text-muted-foreground">{missingItems === null ? "The details of the completeness check are still loading." : "Nothing was missing."}</p>
          )}
        </section>
        <HistoryCard versions={versions} shown={version.version} />
      </div>
    );
  }

  return (
    <div data-slot="completeness-tab" className="flex flex-col gap-6">
      <div className="grid gap-4 md:grid-cols-3">
        <div data-slot="status-card" className={cn("flex flex-col gap-2 rounded-xl border p-5", complete ? "border-success/30 bg-success/5" : "border-chart-3/40 bg-chart-3/10")}>
          <span className="text-sm text-muted-foreground">{t.reportStatus}</span>
          <span className="text-2xl font-semibold">{complete ? r.complete : r.incomplete}</span>
          <span className="text-sm text-muted-foreground">{fill(t.statusGenerated, { date: stamp.date, time: stamp.time })}</span>
        </div>
        <div data-slot="checks-card" className="flex flex-col gap-2 rounded-xl border bg-card p-5">
          <span className="text-sm text-muted-foreground">{t.checksPassed}</span>
          <span className="text-2xl font-semibold">{fill("{passed} of {total}", { passed: set.passed, total: set.total })}</span>
          <span className="text-sm text-muted-foreground">{missing.length === 0 ? t.allChecksPassed : fill(missing.length === 1 ? t.checksOneMissing : t.checksMissing, { count: missing.length })}</span>
        </div>
        <div data-slot="missing-card" className="flex flex-col gap-2 rounded-xl border bg-card p-5">
          <span className="text-sm text-muted-foreground">{t.missingItems}</span>
          <span className="text-2xl font-semibold">{missing.length}</span>
          <span className="text-sm text-muted-foreground">
            {missing.length === 0 ? t.nothingMissing : missing.map((check) => `${check.account ?? ""} · ${monthName(month)} ${check.id === "bank" ? "statement not signed off" : "reconciliation returned"}`).join(" ")}
          </span>
        </div>
      </div>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-6">
          {missing.length > 0 ? (
            <section data-slot="missing-list" aria-label={t.missingList} className="flex flex-col gap-3 rounded-xl border bg-card p-5">
              <div>
                <h2 className="flex items-center gap-2 text-base font-semibold">
                  {t.missingList}
                  <span className="rounded-full bg-chart-3/20 px-2 text-xs font-medium text-warning-ink tabular-nums">{missing.length}</span>
                </h2>
                <p className="text-sm text-muted-foreground">{t.missingSub}</p>
              </div>
              <ul className="flex flex-col divide-y">
                {missing.map((check) => {
                  const line = lineOf(check, month, scope, ownerName);
                  return (
                    <li key={check.id} data-check={check.id} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
                      <AlertTriangleIcon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-chart-3" />
                      <div className="flex min-w-0 flex-1 flex-col text-sm">
                        <span className="font-medium">{line.title}</span>
                        <span className="text-muted-foreground">{line.text}</span>
                      </div>
                      {flipped(check) ? null : (
                        <Button type="button" variant="outline" className="h-10 shrink-0 px-3" onClick={() => onReview(check)}>
                          {d.review}
                        </Button>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          ) : null}
          <section data-slot="passed-list" aria-label={t.passed} className="flex flex-col gap-3 rounded-xl border bg-card p-5">
            <h2 className="flex items-center gap-2 text-base font-semibold">
              {t.passed}
              <span className="rounded-full bg-success/10 px-2 text-xs font-medium text-success-ink tabular-nums">{passed.length}</span>
            </h2>
            <ul className="flex flex-col divide-y">
              {passed.map((check) => {
                const line = lineOf(check, month, scope, ownerName);
                return (
                  <li key={check.id} data-check={check.id} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
                    <CheckCircle2Icon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-success" />
                    <div className="flex min-w-0 flex-col text-sm">
                      <span className="font-medium">{line.title}</span>
                      <span className="text-muted-foreground">{line.text}</span>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>
        <div className="flex min-w-0 flex-col gap-6">
          {all ? (
            <section data-slot="by-branch" aria-label={t.byBranch} className="overflow-hidden rounded-xl border bg-card">
              <div className="p-5 pb-3">
                <h2 className="text-base font-semibold">{t.byBranch}</h2>
                <p className="text-sm text-muted-foreground">{fill(t.byBranchSub, { month: monthName(month), year: monthYear(month) })}</p>
              </div>
              <div className="overflow-x-auto">
                <Table className="[&_tr>*:first-child]:pl-5 [&_tr>*:last-child]:pr-5">
                  <TableHeader>
                    <TableRow>
                      <TableHead scope="col">{t.branch}</TableHead>
                      <TableHead scope="col" className="text-center">{t.salesSynced}</TableHead>
                      <TableHead scope="col" className="text-center">{t.signedOff}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {[...branchIds, "business"].map((id) => (
                      <TableRow key={id} data-row={id}>

                        <TableCell className="font-medium">{id === "business" ? t.businessWide : scopeName(id)}</TableCell>
                        <TableCell className="text-center">
                          {id === "business" ? <MinusIcon aria-label={t.recordNa} className="mx-auto size-4 text-muted-foreground" /> : <CheckCircle2Icon aria-label={t.recordComplete} className="mx-auto size-5 text-success" />}
                        </TableCell>
                        <TableCell className="text-center">
                          {id === OPEN_ITEM_BRANCH && open ? <AlertTriangleIcon aria-label={t.recordOpen} className="mx-auto size-5 text-chart-3" /> : <CheckCircle2Icon aria-label={t.recordComplete} className="mx-auto size-5 text-success" />}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              <ul className="flex flex-wrap gap-4 border-t px-5 py-3 text-xs text-muted-foreground">
                <li className="flex items-center gap-1"><CheckCircle2Icon aria-hidden="true" className="size-4 text-success" />{t.recordComplete}</li>
                <li className="flex items-center gap-1"><AlertTriangleIcon aria-hidden="true" className="size-4 text-chart-3" />{t.recordOpen}</li>
                <li className="flex items-center gap-1"><MinusIcon aria-hidden="true" className="size-4" />{t.recordNa}</li>
              </ul>
            </section>
          ) : null}
          <HistoryCard versions={versions} shown={version.version} />
        </div>
      </div>
    </div>
  );
}
