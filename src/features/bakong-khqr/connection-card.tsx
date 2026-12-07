"use client";

import { ProviderLogo } from "../shopify-integration/provider-logo";
import { CircleAlertIcon, FlaskConicalIcon } from "lucide-react";
import { useId } from "react";
import { StatusBadge, type StatusTone } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import type { BakongConnection } from "@/lib/types/khqr";
import { card, labels, statuses, testMode } from "./content";

const TONE: Record<BakongConnection["status"], StatusTone> = { CONNECTED: "success", ERROR: "danger", NOT_CONNECTED: "neutral", DISCONNECTED: "neutral" };

export function ConnectionCard({
  connection,
  branchName,
  busy,
  onEdit,
  onDisconnect,
}: {
  connection: BakongConnection;
  branchName: string;
  busy: boolean;
  onEdit: (opener: HTMLElement) => void;
  onDisconnect: (opener: HTMLElement) => void;
}) {
  const titleId = useId();
  const { status } = connection;
  return (
    <article data-slot="bakong-card" data-status={status} aria-labelledby={titleId} className="rounded-xl border bg-card wrap-anywhere">
      <div className="flex items-center gap-3 p-5 pb-4">
        <h3 id={titleId} tabIndex={-1} className="flex min-h-10 min-w-0 flex-1 items-center gap-2 text-base font-semibold outline-none">
          <ProviderLogo provider="bakong" name={labels.bakong} className="h-9" />
        </h3>
        {connection.client === "stub" ? (
          <StatusBadge tone="warning" className="shrink-0">
            <FlaskConicalIcon aria-hidden="true" className="size-3" />
            {testMode}
          </StatusBadge>
        ) : null}
        <StatusBadge tone={TONE[status]} className="shrink-0">
          {statuses[status]}
        </StatusBadge>
      </div>
      <dl className="grid gap-x-6 gap-y-3 px-5 pb-5 text-sm sm:grid-cols-2">
        <div className="min-w-0">
          <dt className="text-muted-foreground">{card.account}</dt>
          <dd data-field="account_username" className="font-medium">
            {connection.account_username}
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="text-muted-foreground">{card.merchant}</dt>
          <dd data-field="account_name" className="font-medium">
            {connection.account_name}
          </dd>
        </div>
        {connection.merchant_city ? (
          <div className="min-w-0">
            <dt className="text-muted-foreground">{card.city}</dt>
            <dd data-field="merchant_city" className="font-medium">
              {connection.merchant_city}
            </dd>
          </div>
        ) : null}
        {branchName ? (
          <div className="min-w-0">
            <dt className="text-muted-foreground">{card.branch}</dt>
            <dd data-field="branch" className="font-medium">
              {branchName}
            </dd>
          </div>
        ) : null}
        <div className="min-w-0">
          <dt className="text-muted-foreground">{card.confirmation}</dt>
          <dd data-field="confirmation" className="font-medium">
            {connection.platform_token ? card.confirmationAutomatic : <span className="font-normal text-muted-foreground">{card.confirmationUnavailable}</span>}
          </dd>
        </div>
      </dl>
      {connection.client === "stub" ? <p className="mx-5 mb-5 text-sm text-muted-foreground">{card.testNote}</p> : null}
      {status === "ERROR" && connection.last_error ? (
        <div data-slot="callout" className="mx-5 mb-5 flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-sm text-foreground">
          <CircleAlertIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-destructive" />
          <p>{connection.last_error}</p>
        </div>
      ) : null}
      <div className="flex flex-wrap justify-end gap-2 border-t px-5 py-4">
        <Button type="button" variant="outline" className="h-10 px-4" disabled={busy} onClick={(event) => onEdit(event.currentTarget)}>
          {card.edit}
        </Button>
        <Button type="button" variant="outline" className="h-10 border-destructive/40 px-4 text-destructive hover:text-destructive" disabled={busy} onClick={(event) => onDisconnect(event.currentTarget)}>
          {card.disconnect}
        </Button>
      </div>
    </article>
  );
}
