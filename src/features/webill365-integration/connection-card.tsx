"use client";

import { CircleAlertIcon } from "lucide-react";
import { useId } from "react";
import { StatusBadge, type StatusTone } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import type { WebillConnection } from "@/lib/types/integrations";
import { card, statuses } from "./content";
import { ProviderLogo } from "./provider-logo";

const TONE: Record<WebillConnection["status"], StatusTone> = { CONNECTED: "success", ERROR: "danger", DISCONNECTED: "neutral" };

export function ConnectionCard({
  connection,
  branchName,
  busy,
  onReplace,
  onDisconnect,
}: {
  connection: WebillConnection;
  branchName: string;
  busy: boolean;
  onReplace: (opener: HTMLElement) => void;
  onDisconnect: (opener: HTMLElement) => void;
}) {
  const titleId = useId();
  const { status } = connection;
  return (
    <article data-slot="webill-card" data-status={status} aria-labelledby={titleId} className="rounded-xl border bg-card wrap-anywhere">
      <div className="flex items-center gap-3 p-5 pb-4">
        <h3 id={titleId} tabIndex={-1} className="flex min-h-10 min-w-0 flex-1 items-center outline-none">
          <ProviderLogo provider="webill365" name="WeBill365" className="h-6" />
        </h3>
        <StatusBadge tone={TONE[status]} className="shrink-0">
          {statuses[status]}
        </StatusBadge>
      </div>
      <dl className="grid gap-x-6 gap-y-3 px-5 pb-5 text-sm sm:grid-cols-2">
        <div className="min-w-0">
          <dt className="text-muted-foreground">{card.accountId}</dt>
          <dd data-field="client_id" className="font-medium">
            {connection.client_id}
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="text-muted-foreground">{card.branch}</dt>
          <dd data-field="branch" className="font-medium">
            {branchName}
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="text-muted-foreground">{card.secretKey}</dt>
          <dd className="flex flex-wrap items-center gap-2">
            <span data-field="secret" className="font-medium tracking-widest">
              {connection.client_secret_mask}
            </span>
            <Button type="button" variant="outline" className="h-10 px-4" disabled={busy} onClick={(event) => onReplace(event.currentTarget)}>
              {card.replaceSecret}
            </Button>
          </dd>
        </div>
        {connection.parent_account_no_usd ? (
          <div className="min-w-0">
            <dt className="text-muted-foreground">{card.usd}</dt>
            <dd data-field="usd" className="font-medium">
              {connection.parent_account_no_usd}
            </dd>
          </div>
        ) : null}
        {connection.parent_account_no_khr ? (
          <div className="min-w-0">
            <dt className="text-muted-foreground">{card.khr}</dt>
            <dd data-field="khr" className="font-medium">
              {connection.parent_account_no_khr}
            </dd>
          </div>
        ) : null}
      </dl>
      {status === "ERROR" && connection.last_error ? (
        <div data-slot="callout" className="mx-5 mb-5 flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-sm text-foreground">
          <CircleAlertIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-destructive" />
          <p>{connection.last_error}</p>
        </div>
      ) : null}
      <div className="flex flex-wrap justify-end gap-2 border-t px-5 py-4">
        <Button type="button" variant="outline" className="h-10 border-destructive/40 px-4 text-destructive hover:text-destructive" disabled={busy} onClick={(event) => onDisconnect(event.currentTarget)}>
          {card.disconnect}
        </Button>
      </div>
    </article>
  );
}
