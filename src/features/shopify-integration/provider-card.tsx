"use client";

import Link from "next/link";
import { useId } from "react";
import { ChevronRightIcon, TriangleAlertIcon } from "lucide-react";
import { StatusBadge, type StatusTone } from "@/components/shared/status-badge";
import type { IntegrationStatus } from "@/lib/types/integrations";
import { card, fill, labels, providerStatus } from "./content";
import { ProviderLogo, type LogoProvider } from "./provider-logo";

export const SHOPIFY_HREF = "/settings/integrations/shopify";
export const WEBILL_HREF = "/settings/integrations/webill365";
export const BAKONG_HREF = "/settings/integrations/bakong";

const NAMES: Record<LogoProvider, string> = { shopify: labels.shopify, webill365: labels.webill365, bakong: labels.bakong };

const TONE: Record<IntegrationStatus | "NONE", StatusTone> = { CONNECTED: "success", SYNCING: "info", ERROR: "danger", DISCONNECTED: "neutral", NONE: "neutral" };

/** `status` is the provider's state, NONE when nothing is connected yet; `detail` names what is connected (a store address) */
export type ProviderState = { status: IntegrationStatus | "NONE"; detail?: string | null };

export function ProviderCard({ provider, href, attention, state }: { provider: LogoProvider; href: string; attention?: { count: number; href: string } | null; state?: ProviderState | null }) {
  const titleId = useId();
  return (
    <article
      data-row={provider}
      aria-labelledby={titleId}
      className="relative flex flex-col gap-2 rounded-xl border bg-card p-5 wrap-anywhere transition-colors hover:bg-muted/40 has-[a[data-slot=card-link]:focus-visible]:ring-3 has-[a[data-slot=card-link]:focus-visible]:ring-ring/50"
    >
      <div className="flex items-center gap-3">
        <h3 id={titleId} className="flex min-h-10 min-w-0 flex-1 items-center">
          <Link href={href} data-slot="card-link" className="flex min-h-10 items-center outline-none after:absolute after:inset-0 after:rounded-xl">
            <ProviderLogo provider={provider} name={NAMES[provider]} className={provider === "shopify" ? "h-8" : provider === "bakong" ? "h-9" : "h-6"} />
          </Link>
        </h3>
        {state ? (
          <StatusBadge tone={TONE[state.status]} className="shrink-0">
            {providerStatus[state.status]}
          </StatusBadge>
        ) : null}
        <ChevronRightIcon aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
      </div>
      {state?.detail ? <p className="truncate text-sm text-muted-foreground">{state.detail}</p> : null}
      {attention && attention.count > 0 ? (
        <Link
          href={attention.href}
          className="relative z-10 inline-flex min-h-10 w-fit items-center gap-1.5 rounded-md text-sm font-medium text-foreground underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <TriangleAlertIcon aria-hidden="true" className="size-4 shrink-0 text-chart-3" />
          {fill(card.needsAttention, { count: attention.count })}
        </Link>
      ) : null}
    </article>
  );
}
