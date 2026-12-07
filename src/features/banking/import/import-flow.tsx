"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { NotFoundScreen } from "@/components/shared/not-found-screen";
import { notify } from "@/components/shared/toaster";
import { StatusBadge } from "@/components/shared/status-badge";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { formatDateRange } from "@/lib/format";
import { useFocusOnArrival } from "@/lib/use-focus";
import { BankingLoad } from "../banking-load";
import { BankingSkeleton } from "../banking-skeleton";
import { useFollowScope } from "../banking-rows-provider";
import { details, fill, importFlow, m, states } from "../content";
import { getReconciliation, getStatementImport, getStatementImports, ok, patchReconciliation, patchStatementImport, type ImportDto } from "../banking-service";
import { importHref, importStepOf, retryHref, type ImportStepName } from "../queries";
import { lastDayOf, monthLabel } from "../rules";
import { useBankingCall, useBankingMutation, useBankingRead } from "../use-banking-api";
import { CategoriseStep } from "./categorise-step";
import { LeaveGuard } from "./leave-guard";
import { ReconcileStep } from "./reconcile-step";
import { ReviewStep } from "./review-step";
import { StepIndicator } from "./step-indicator";
import type { StepProps } from "./shared";

const TITLES: Record<ImportStepName, string> = { categorise: importFlow.step2Title, review: importFlow.step3Title, reconcile: importFlow.step4Title };
const N: Record<ImportStepName, 2 | 3 | 4> = { categorise: 2, review: 3, reconcile: 4 };

export function ImportFlow({ importId }: { importId: string }) {
  const root = useFocusOnArrival();
  const params = useSearchParams();
  const router = useRouter();
  const step = importStepOf(params.get("step"));
  const read = useBankingRead((env) => {
    const imp = getStatementImport(env, importId);
    if (!imp.body.data) return imp as never;
    const recon = imp.body.data.reconciliation_id ? (getReconciliation(env, imp.body.data.reconciliation_id).body.data ?? null) : null;
    return ok({ imp: imp.body.data, recon, categories: env.rows.categories, owner: env.caller.is_owner, caller_id: env.caller.user_id });
  });
  const draft = useBankingMutation();

  function saveDraft() {
    draft.call(
      (env) => {
        const imp = getStatementImport(env, importId).body.data;
        if (imp?.reconciliation_id && step === "reconcile") {
          const month = patchReconciliation(env, imp.reconciliation_id);
          if (month.status >= 300) return month as never;
        }
        return patchStatementImport(env, importId, { current_step: step === "categorise" ? "CATEGORISE" : step === "review" ? "REVIEW" : "RECONCILE" });
      },
      {
        onOk: (result) => {
          notify({ title: result.body.message });
          router.push("/banking?tab=imports");
        },
        onError: (result) => notify({ title: result.body.message, tone: "error" }),
      },
    );
  }

  return (
    <div ref={root} className="flex flex-col gap-6">
      <BankingLoad
        read={read}
        skeleton={
          <div className="flex flex-col gap-6">
            <h1 tabIndex={-1} className="sr-only">
              {importFlow.title}
            </h1>
            <BankingSkeleton />
          </div>
        }
        notFound={<NotFoundScreen title={states.importNotFound} href="/banking?tab=imports" linkLabel={states.backToImports} />}
      >
        {(data) => {
          const { imp, recon } = data;
          if (imp.import_status === "FAILED") {
            return (
              <>
                <FollowScope imp={imp} />
                <RetryRedirect imp={imp} />
              </>
            );
          }
          const editable = recon === null || recon.status === "DRAFT" || recon.status === "RETURNED";
          const props: StepProps = {
            imp,
            recon,
            categories: data.categories,
            owner: data.owner,
            caller_id: data.caller_id,
            readOnly: !editable,
            onSaveDraft: saveDraft,
            saving: draft.pending,
          };
          const period = formatDateRange(`${imp.period_month}T12:00:00+07:00`, `${lastDayOf(imp.period_month)}T12:00:00+07:00`);
          return (
            <>
              <FollowScope imp={imp} />
              <div className="flex flex-col gap-3">
                <Breadcrumb aria-label={details.breadcrumbs}>
                  <BreadcrumbList>
                    <BreadcrumbItem>
                      <BreadcrumbLink render={<Link href="/banking" className="inline-flex min-h-10 items-center" />}>{importFlow.breadcrumbBanking}</BreadcrumbLink>
                    </BreadcrumbItem>
                    <BreadcrumbSeparator />
                    <BreadcrumbItem>
                      <BreadcrumbLink render={<Link href="/banking/import" className="inline-flex min-h-10 items-center" />}>{importFlow.breadcrumbImport}</BreadcrumbLink>
                    </BreadcrumbItem>
                    <BreadcrumbSeparator />
                    <BreadcrumbItem>
                      <BreadcrumbPage>{TITLES[step]}</BreadcrumbPage>
                    </BreadcrumbItem>
                  </BreadcrumbList>
                </Breadcrumb>
                <div className="flex flex-wrap items-center gap-3">
                  <h1 tabIndex={-1} className="text-2xl font-semibold outline-none">
                    {TITLES[step]}
                  </h1>
                  <Badge step={step} imp={imp} recon={recon} />
                </div>
                <p className="text-sm text-muted-foreground wrap-anywhere">{fill(importFlow.step2Subtitle, { file: imp.file_name, account: imp.account_name, period })}</p>
              </div>
              <StepIndicator current={N[step]} />
              <div data-slot="step-help" className="rounded-xl border bg-muted/40 p-4 text-sm">
                <p className="font-medium">{importFlow.stepHelp[step].what}</p>
                <p className="mt-1 text-muted-foreground">{importFlow.stepHelp[step].todo}</p>
              </div>
              {step === "categorise" ? <CategoriseStep {...props} /> : step === "review" ? <ReviewStep {...props} /> : <ReconcileStep {...props} />}
              {/* Every change on these steps is saved as it is made, so leaving loses nothing: ask only while a save is still on its way */}
              <LeaveGuard active={draft.pending} />
            </>
          );
        }}
      </BankingLoad>
    </div>
  );
}

function FollowScope({ imp }: { imp: ImportDto }) {
  useFollowScope({ id: imp.statement_import_id, branch_id: imp.account_branch_id });
  return null;
}

function Badge({ step, imp, recon }: { step: ImportStepName; imp: import("../banking-service").ImportDto; recon: import("../banking-service").ReconciliationDto | null }) {
  if (step === "review") {
    const n = imp.totals.still_to_fix;
    return <StatusBadge tone={n > 0 ? "warning" : "success"}>{n > 0 ? fill(n === 1 ? importFlow.linesToFixOne : importFlow.linesToFix, { count: n }) : importFlow.allFixed}</StatusBadge>;
  }
  if (step === "reconcile" && recon) {
    if (recon.status === "SIGNED_OFF") return <StatusBadge tone="success">{importFlow.signedOffBadge}</StatusBadge>;
    if (recon.status === "SUBMITTED") return <StatusBadge tone="info">{importFlow.submittedBadge}</StatusBadge>;
    if (recon.status === "RETURNED") return <StatusBadge tone="danger">{importFlow.returnedBadge}</StatusBadge>;
    if (recon.difference === 0 && recon.needs_action === 0) return <StatusBadge tone="success">{importFlow.balanced}</StatusBadge>;
  }
  return null;
}

function RetryRedirect({ imp }: { imp: ImportDto }) {
  const router = useRouter();
  const call = useBankingCall();
  const { account_id: accountId, period_month: period, statement_import_id: failedId, account_is_active: active } = imp;
  useEffect(() => {
    const existing = active ? call((env) => getStatementImports(env, { financial_account_id: accountId, import_status: "NEEDS_REVIEW", period_month: period }))?.body.data?.rows[0] : undefined;
    if (existing) {
      notify({ title: fill(m.M60, { month: monthLabel(period) }) });
      router.replace(importHref(existing));
      return;
    }
    router.replace(retryHref({ account_id: accountId, period_month: period, statement_import_id: failedId }));
  }, [call, accountId, period, failedId, active, router]);
  return <BankingSkeleton />;
}
