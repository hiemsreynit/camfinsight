import { ChartColumnIcon, CheckIcon } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/shared/empty-state";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button, buttonVariants } from "@/components/ui/button";
import type { SetupProgressData } from "@/lib/api/dashboard";
import { cn } from "@/lib/utils";
import { chart, fill, welcome } from "./content";
import { DashboardHeader } from "./dashboard-header";
import { EmptyKpiTile } from "./kpi-cards";
import { KPI_IDS } from "./layout-store";
import { links } from "./links";

const LIVE_STEPS = (progress: SetupProgressData) => [
  {
    title: "Add a financial account",
    line: progress.account_added
      ? "Financial account added"
      : "Add your bank or cash account to track balances.",
    done: progress.account_added,
    href: "/banking",
  },
  {
    title: "Import a bank statement",
    line: progress.statement_imported
      ? "Bank statement imported"
      : "Upload a bank statement to import and categorise transactions.",
    done: progress.statement_imported,
    href: "/banking/import",
  },
  {
    title: "Import inventory",
    line: progress.items_added
      ? "Inventory items added"
      : "Add or import your items and opening stock per branch.",
    done: progress.items_added,
    href: "/items",
  },
  {
    title: "Reconcile your accounts",
    line: progress.reconciliation_signed_off
      ? "Reconciliation signed off"
      : "Match your statement lines with your records.",
    done: progress.reconciliation_signed_off,
    href: links.reconciliation,
  },
];

export function Welcome({
  firstName,
  owner,
  businessName,
  branchName,
  setupProgress,
  onViewDashboard,
}: {
  firstName: string;
  owner: boolean;
  businessName: string;
  branchName: string;
  setupProgress?: SetupProgressData | null;
  onViewDashboard?: () => void;
}) {
  const text = owner ? fill(welcome.ownerText, { business_name: businessName }) : fill(welcome.managerText, { branch: branchName });
  const steps = setupProgress ? LIVE_STEPS(setupProgress) : [];
  const done = setupProgress?.steps_done ?? 0;
  const progressText = setupProgress
    ? `${done} of ${steps.length} steps done · about 15 minutes`
    : "Setup progress can't be shown right now.";

  return (
    <>
      <DashboardHeader title={fill(welcome.title, { first_name: firstName })} subtitle={text}>
        {onViewDashboard ? (
          <Button type="button" variant="outline" className="h-10 px-3" onClick={onViewDashboard}>
            View dashboard
          </Button>
        ) : null}
      </DashboardHeader>
      <div data-slot="welcome" className="flex flex-col gap-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {KPI_IDS.map((id) => (
            <EmptyKpiTile key={id} id={id} />
          ))}
        </div>
        <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <section aria-labelledby="setup-title" className="flex flex-col gap-4 rounded-xl border bg-card p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <h2 id="setup-title" className="text-base font-semibold">
                  {welcome.setUp}
                </h2>
                <p className="text-sm text-muted-foreground">{progressText}</p>
              </div>
              {setupProgress ? <div
                role="progressbar"
                aria-label={welcome.progressName}
                aria-valuemin={0}
                aria-valuemax={steps.length}
                aria-valuenow={done}
                aria-valuetext={progressText}
                className="mt-2 h-1.5 w-full shrink-0 overflow-hidden rounded-full bg-muted sm:w-44"
              >
                <div className="h-full rounded-full bg-primary" style={{ width: `${(done / steps.length) * 100}%` }} />
              </div> : null}
            </div>
            {setupProgress ? <ol className="flex flex-col gap-3">
              {steps.map((step) => (
                <li key={step.title} data-step={step.done ? "done" : "open"} className="flex items-center gap-3 rounded-lg border bg-muted/40 p-3">
                  <span
                    aria-hidden="true"
                    className={cn("flex size-6 shrink-0 items-center justify-center rounded-full", step.done ? "bg-success text-primary-foreground" : "border-2 border-border")}
                  >
                    {step.done ? <CheckIcon className="size-3.5" /> : null}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="text-sm font-medium wrap-anywhere">{step.title}</span>
                    <span className="text-sm text-muted-foreground wrap-anywhere">{step.line}</span>
                  </span>
                  {step.done ? (
                    <StatusBadge tone="success">{welcome.done}</StatusBadge>
                  ) : (
                    <Link href={step.href} className={cn(buttonVariants({ variant: "outline" }), "h-10 px-3 font-medium")}>
                      {welcome.start}
                    </Link>
                  )}
                </li>
              ))}
            </ol> : <p role="status" className="rounded-lg border p-4 text-sm text-muted-foreground">{progressText}</p>}
          </section>
          <section data-slot="chart-card" aria-labelledby="welcome-chart-title" className="flex flex-col gap-3 rounded-xl border bg-card p-5">
            <h2 id="welcome-chart-title" className="text-base font-semibold">
              {chart.title}
            </h2>
            <EmptyState className="flex-1 justify-center" icon={<ChartColumnIcon />} title={welcome.chartEmptyTitle} text={welcome.chartEmptyText} />
          </section>
        </div>
      </div>
    </>
  );
}
