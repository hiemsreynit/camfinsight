"use client";

import Link from "next/link";
import { useId } from "react";
import { ChevronRightIcon, CircleAlertIcon, PackageIcon, RefreshCwIcon, TriangleAlertIcon, UnplugIcon, UsersIcon } from "lucide-react";
import { PendingButton } from "@/components/shared/pending-button";
import { StatusBadge, type StatusTone } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import type { Integration, IntegrationStatus } from "@/lib/types/integrations";
import { badges, card, customerImportAction, fill, importAction, labels } from "./content";
import { Notice } from "./notice";
import { ProviderLogo } from "./provider-logo";
import { relativeTime } from "./relative-time";
import { customerImportNote, customerImportOffered, importNote, importOffered } from "./rules";

export type CardMode = "manage" | "readonly";

export type CardActions = {
  /** The card whose Retry or Add products is waiting for its answer, and which of the two it is */
  pendingId: string | null;
  pendingAction: "retry" | "import" | "customers" | null;
  importNotice: { integration_id: string; text: string } | null;
  onRetry: (integration_id: string) => void;
  onImport: (integration: Integration, opener: HTMLElement) => void;
  onImportCustomers?: (integration_id: string) => void;
  onConnect: (integration: Integration, opener: HTMLElement) => void;
  onDisconnect: (integration: Integration, opener: HTMLElement) => void;
};

const TONE: Record<IntegrationStatus, StatusTone> = {
  CONNECTED: "success",
  SYNCING: "info",
  ERROR: "danger",
  DISCONNECTED: "neutral",
};

type CardButton = "retry" | "connect" | "import" | "customers" | "disconnect";

/** The actions available for each status */
const STATUS_ACTIONS: Record<IntegrationStatus, readonly Exclude<CardButton, "import">[]> = {
  CONNECTED: ["retry", "disconnect"],
  SYNCING: ["disconnect"],
  ERROR: ["retry", "connect", "disconnect"],
  DISCONNECTED: ["connect"],
};

export const attentionHref = (integration_id: string) => `/settings/integrations/shopify?tab=needs-attention&store=${integration_id}`;

export function StoreCard({
  integration,
  branchName,
  count,
  mode,
  actions,
}: {
  integration: Integration;
  branchName: string;
  count: number;
  mode: CardMode;
  actions?: CardActions;
}) {
  const titleId = useId();
  const { status } = integration;
  const note =
    status === "DISCONNECTED" ? card.disconnected : integration.last_synced_at ? fill(card.synced, { time: relativeTime(integration.last_synced_at) }) : null;
  const importText = importNote(integration);
  const offered = mode === "manage" && actions ? STATUS_ACTIONS[status] : [];
  // Add products comes before Disconnect, which stays last
  const withImport = importOffered(integration) && offered.length > 0;
  const withCustomers = Boolean(actions?.onImportCustomers) && customerImportOffered(integration) && offered.length > 0;
  const buttons: readonly CardButton[] = offered.flatMap((action): CardButton[] =>
    action === "disconnect" ? [...(withImport ? (["import"] as const) : []), ...(withCustomers ? (["customers"] as const) : []), action] : [action],
  );
  const customerText = customerImportNote(integration);
  const importNotice = actions?.importNotice?.integration_id === integration.integration_id ? actions.importNotice.text : null;
  const showLink = mode !== "readonly" && count > 0;
  return (
    <article data-row={integration.integration_id} data-status={status} aria-labelledby={titleId} className="rounded-xl border bg-card wrap-anywhere">
      <div className="flex items-center gap-3 p-5 pb-4">
        <h3 id={titleId} tabIndex={-1} className="flex min-h-10 min-w-0 flex-1 items-center outline-none">
          <ProviderLogo provider="shopify" name={labels.shopify} className="h-8" />
        </h3>
        <StatusBadge tone={TONE[status]} className="shrink-0">
          {badges[status]}
        </StatusBadge>
      </div>
      <dl className="grid gap-x-6 gap-y-3 px-5 pb-5 text-sm sm:grid-cols-2">
        <div className="min-w-0">
          <dt className="text-muted-foreground">{card.shopDomain}</dt>
          <dd data-field="shop_domain" className="font-medium">
            {integration.shop_domain}
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="text-muted-foreground">{card.branch}</dt>
          <dd data-field="branch" className="font-medium">
            {branchName}
          </dd>
        </div>
      </dl>
      {status === "ERROR" && integration.last_error ? (
        <div data-slot="callout" className="mx-5 mb-5 flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-sm text-foreground">
          <CircleAlertIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-destructive" />
          <p>{integration.last_error}</p>
        </div>
      ) : null}
      {importNotice ? (
        <div className="px-5 pb-5">
          <Notice>{importNotice}</Notice>
        </div>
      ) : null}
      {note || importText || customerText || showLink ? (
        <div className="flex flex-col gap-4 border-t px-5 py-5 text-sm">
          {note ? <p className="text-muted-foreground">{note}</p> : null}
          {importText || customerText ? (
            <ul className="flex flex-col gap-3">
              {importText ? (
                <li data-slot="import-note" className="flex gap-3 leading-6">
                  <PackageIcon aria-hidden="true" className="mt-1 size-4 shrink-0 text-muted-foreground" />
                  <span className="text-foreground/80">{importText}</span>
                </li>
              ) : null}
              {customerText ? (
                <li data-slot="customer-import-note" className="flex gap-3 leading-6">
                  <UsersIcon aria-hidden="true" className="mt-1 size-4 shrink-0 text-muted-foreground" />
                  <span className="text-foreground/80">{customerText}</span>
                </li>
              ) : null}
            </ul>
          ) : null}
          {showLink ? (
            <Link
              href={attentionHref(integration.integration_id)}
              className="flex min-h-12 items-center gap-3 rounded-lg border border-chart-3/40 bg-chart-3/10 px-4 py-2.5 font-medium text-foreground outline-none transition-colors hover:bg-chart-3/15 focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <TriangleAlertIcon aria-hidden="true" className="size-4 shrink-0 text-chart-3" />
              <span className="min-w-0 flex-1">{fill(card.needsAttention, { count })}</span>
              <ChevronRightIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
            </Link>
          ) : null}
        </div>
      ) : null}
      {buttons.length > 0 && actions ? (
        <div className="flex flex-wrap items-center gap-3 rounded-b-xl border-t bg-muted/30 px-5 py-4">
          {buttons.includes("retry") && status === "ERROR" ? (
            <PendingButton type="button" compact pending={actions.pendingId === integration.integration_id && actions.pendingAction === "retry"} disabled={actions.pendingId === integration.integration_id} onClick={() => actions.onRetry(integration.integration_id)}>
              {card.retry}
            </PendingButton>
          ) : null}
          {buttons.includes("connect") ? (
            <Button type="button" variant="outline" className="h-10 px-4" disabled={actions.pendingId === integration.integration_id} onClick={(event) => actions.onConnect(integration, event.currentTarget)}>
              {card.connect}
            </Button>
          ) : null}
          {buttons.includes("import") ? (
            <PendingButton
              type="button"
              compact
              pending={actions.pendingId === integration.integration_id && actions.pendingAction === "import"}
              disabled={actions.pendingId === integration.integration_id}
              onClick={(event) => actions.onImport(integration, event.currentTarget)}
            >
              <PackageIcon aria-hidden="true" className="size-4" />
              {importAction.button}
            </PendingButton>
          ) : null}
          {buttons.includes("customers") ? (
            <PendingButton
              type="button"
              compact
              variant="outline"
              pending={actions.pendingId === integration.integration_id && actions.pendingAction === "customers"}
              disabled={actions.pendingId === integration.integration_id}
              onClick={() => actions.onImportCustomers?.(integration.integration_id)}
            >
              <UsersIcon aria-hidden="true" className="size-4" />
              {customerImportAction.button}
            </PendingButton>
          ) : null}
          {buttons.includes("retry") && status !== "ERROR" ? (
            <PendingButton
              type="button"
              compact
              variant="outline"
              pending={actions.pendingId === integration.integration_id && actions.pendingAction === "retry"}
              disabled={actions.pendingId === integration.integration_id}
              onClick={() => actions.onRetry(integration.integration_id)}
            >
              <RefreshCwIcon aria-hidden="true" className="size-4" />
              {card.syncNow}
            </PendingButton>
          ) : null}
          {buttons.includes("disconnect") ? (
            <Button
              type="button"
              variant="ghost"
              className="ml-auto h-10 px-3 text-destructive hover:bg-destructive/10 hover:text-destructive"
              disabled={actions.pendingId === integration.integration_id}
              onClick={(event) => actions.onDisconnect(integration, event.currentTarget)}
            >
              <UnplugIcon aria-hidden="true" className="size-4" />
              {card.disconnect}
            </Button>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}
