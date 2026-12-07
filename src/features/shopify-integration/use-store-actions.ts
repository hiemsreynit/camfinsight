"use client";

import { useRef, useState } from "react";
import { useTransientDialog } from "@/lib/use-transient-dialog";
import type { Integration } from "@/lib/types/integrations";
import type { CardActions } from "./store-card";
import type { DisconnectState } from "./disconnect-dialog";
import { disconnectStoreAction, loadLocationsAction, retryStoreAction, startCustomerImportAction, startImportAction } from "./actions";
import { replaceIntegration } from "./integration-rows";
import type { LocationState } from "./location-dialog";
import { useUpdateRows } from "./use-update-rows";

export function useStoreActions({
  onRetried,
  onConnect,
  onImportStarted,
  onImportRefused,
}: {
  onRetried: (integration_id: string) => void;
  onConnect: (integration: Integration, opener: HTMLElement) => void;
  onImportStarted: (integration_id: string) => void;
  onImportRefused: (integration_id: string) => void;
}) {
  const update = useUpdateRows();
  const [calling, setCalling] = useState(false);
  const pending = calling;
  const [acting, setActing] = useState<{ integration_id: string; action: "retry" | "import" | "customers" } | null>(null);
  const [dialog, setDialog] = useTransientDialog<DisconnectState>(null);
  const [location, setLocation] = useTransientDialog<LocationState>(null);
  const [importNotice, setImportNotice] = useState<{ integration_id: string; text: string } | null>(null);
  const requests = useRef(0);

  // With a session: the same steps, each answered by the service. A refusal shows its own words on the card.
  async function call<T>(integration_id: string, request: () => Promise<{ ok: true; data: T } | { ok: false; message: string }>, done: (data: T) => void) {
    setImportNotice(null);
    setCalling(true);
    const answer = await request();
    setCalling(false);
    setActing(null);
    if (answer.ok) {
      done(answer.data);
    } else {
      setImportNotice({ integration_id, text: answer.message });
      onImportRefused(integration_id);
    }
  }

  const actions: CardActions = {
    pendingId: pending ? (acting?.integration_id ?? dialog?.integration_id ?? null) : null,
    pendingAction: pending ? (acting?.action ?? null) : null,
    importNotice,
    onRetry: (integration_id) => {
      setImportNotice(null);
      setActing({ integration_id, action: "retry" });
      void call(integration_id, () => retryStoreAction(integration_id), (row) => {
        update((rows) => replaceIntegration(rows, row));
        onRetried(integration_id);
      });
    },
    onImport: (integration, opener) => {
      const { integration_id } = integration;
      setImportNotice(null);
      setActing({ integration_id, action: "import" });
      void call(integration_id, () => loadLocationsAction(integration_id), (locations) => {
        if (locations.length > 1) {
          setLocation({ key: ++requests.current, integration_id, opener, locations });
          return;
        }
        setActing({ integration_id, action: "import" });
        void call(integration_id, () => startImportAction(integration_id), (row) => {
          update((rows) => replaceIntegration(rows, row));
          onImportStarted(integration_id);
        });
      });
    },
    onImportCustomers: (integration_id) => {
          setActing({ integration_id, action: "customers" });
          void call(integration_id, () => startCustomerImportAction(integration_id), (row) => {
            update((rows) => replaceIntegration(rows, row));
            onImportStarted(integration_id);
          });
        },
    onConnect,
    onDisconnect: (integration, opener) => setDialog({ integration_id: integration.integration_id, shop_domain: integration.shop_domain ?? "", opener }),
  };

  return {
    actions,
    dialog,
    pending,
    location,
    closeLocation: () => setLocation(null),
    closeDialog: () => setDialog(null),
    confirmDisconnect: () => {
      if (!dialog) return;
      const { integration_id } = dialog;
      setActing(null);
      setImportNotice(null);
      void call(integration_id, () => disconnectStoreAction(integration_id), (row) => update((rows) => replaceIntegration(rows, row))).then(() => setDialog(null));
    },
  };
}
