"use client";

import { useCallback, useEffect, useState } from "react";
import { useScreenLoad, type LoadState } from "@/components/shared/screen-load";
import { useView } from "@/lib/use-view";
import { loadRecordsPageAction } from "./actions";
import { needsAttentionCount, withRecords } from "./integration-rows";
import { useIntegrationRows } from "./integration-rows-provider";

export function useIntegrationsLoad() {
  const view = useView();
  const load = useScreenLoad({ ms: 0, failed: false });
  const { backend, load: service, ensureLoaded, reload } = useIntegrationRows();
  useEffect(() => {
    if (backend) ensureLoaded();
  }, [backend, ensureLoaded]);
  return {
    state: backend ? service : load.state,
    retry: () => {
      if (backend) {
        reload();
        return;
      }
      load.retry();
    },
    view,
  };
}

/**
 * Reads one page of the store's held orders. It reads again when the store's count of held orders changes (an order was linked,
 * retried or rejected), so the page and its total stay true; `total` is what the service says there are.
 */
export function useRecordsLoad(integration_id: string | undefined, page: number): { state: LoadState; retry: () => void; total: number | null } {
  const { backend, load, update, rows } = useIntegrationRows();
  const [state, setState] = useState<LoadState>("loading");
  const [attempt, setAttempt] = useState(0);
  const [total, setTotal] = useState<number | null>(null);
  const held = integration_id ? needsAttentionCount(rows, integration_id) : 0;
  const retry = useCallback(() => {
    setState("loading");
    setAttempt((count) => count + 1);
  }, []);
  useEffect(() => {
    if (!backend || load !== "ready" || !integration_id) return;
    let current = true;
    void loadRecordsPageAction(integration_id, page).then((answer) => {
      if (!current) return;
      if (answer.ok) {
        update((current) => withRecords(current, integration_id, answer.data.items));
        setTotal(answer.data.total_elements);
      }
      setState(answer.ok ? "ready" : "error");
    });
    return () => {
      current = false;
    };
  }, [backend, load, integration_id, page, held, update, attempt]);
  return { state: !integration_id && load === "ready" ? "ready" : state, retry, total };
}
