"use client";

import { useEffect, useState } from "react";
import { useFinanceRows } from "@/components/layout/finance-rows-provider";
import { NotFoundScreen } from "@/components/shared/not-found-screen";
import { ScreenLoad, useScreenLoad } from "@/components/shared/screen-load";
import { Skeleton } from "@/components/ui/skeleton";
import { answers, labels, workspace } from "./content";
import { DetailSkeleton } from "./list-skeleton";
import { canPrepare } from "./rules";
import { ReconciliationReview } from "./reconciliation-review";
import { getReconciliation } from "./financial-service";
import { RecordReloadProvider } from "./use-line-call";
import { useViewer } from "./use-viewer";
import { Workspace } from "./workspace";
import { getReconciliationAction } from "./actions";

export function ReconciliationPage({ reconciliation_id }: { reconciliation_id: string }) {
  const viewer = useViewer(null);
  if (!viewer.ready) {
    return (
      <div aria-busy="true" className="flex flex-col gap-6">
        <Skeleton className="h-10 w-72 max-w-full" />
        <DetailSkeleton />
      </div>
    );
  }
  return <Screen reconciliation_id={reconciliation_id} />;
}

function Screen({ reconciliation_id }: { reconciliation_id: string }) {
  const viewer = useViewer(null);
  const { rows, update } = useFinanceRows();
  const load = useScreenLoad({ ms: 0, failed: false });
  const answer = getReconciliation(rows, { user: viewer.user! }, reconciliation_id);
  const [fetchingLive, setFetchingLive] = useState(Boolean(viewer.user) && !answer.data);

  useEffect(() => {
    let active = true;
    if (viewer.user) {
      getReconciliationAction(reconciliation_id).then((res) => {
        if (!active) return;
        setFetchingLive(false);
        if (res.ok) {
          update((prev) => {
            const nextRecs = [
              res.data.reconciliation,
              ...prev.reconciliations.filter((r) => r.reconciliation_id !== reconciliation_id),
            ];
            return {
              ...prev,
              reconciliations: nextRecs,
            };
          });
        }
      }).catch(() => {
        if (active) setFetchingLive(false);
      });
    }
    return () => {
      active = false;
    };
  }, [viewer.user, reconciliation_id, update]);

  return (
    <RecordReloadProvider value={load.retry}>
      <ScreenLoad
        state={fetchingLive ? "loading" : load.state}
        skeleton={<DetailSkeleton />}
        errorText={answers.loadFailed}
        errorHint={answers.loadFailedText}
        retryLabel={labels.tryAgain}
        onRetry={() => {
          load.retry();
        }}
      >
        {answer.data ? (
          answer.data.reconciliation.status === "DRAFT" ? (
            <Workspace detail={answer.data} editable={canPrepare(viewer.user, answer.data.account)} />
          ) : (
            <ReconciliationReview detail={answer.data} />
          )
        ) : (
          <NotFoundScreen title={workspace.notFound} href="/financial-records/reconciliation" linkLabel={workspace.backToList} />
        )}
      </ScreenLoad>
    </RecordReloadProvider>
  );
}
