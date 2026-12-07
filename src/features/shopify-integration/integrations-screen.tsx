"use client";

import { useEffect, useState } from "react";
import { Fresh } from "@/components/shared/fresh";
import { ScreenLoad } from "@/components/shared/screen-load";
import { useArrivalFocus } from "@/lib/use-focus";
import { fill, labels, loadError, providerStatus } from "./content";
import { needsAttentionCount, shopifyStores } from "./integration-rows";
import { useIntegrationRows } from "./integration-rows-provider";
import { PageHeading } from "./page-heading";
import { ProviderCard, BAKONG_HREF, SHOPIFY_HREF, WEBILL_HREF, type ProviderState } from "./provider-card";
import { loadWebillAction } from "../webill365-integration/actions";
import { loadBakongAction } from "../bakong-khqr/actions";
import { CardsSkeleton } from "./skeletons";
import { attentionHref } from "./store-card";
import { useIntegrationsLoad } from "./use-integrations-load";

export function IntegrationsScreen() {
  return (
    <Fresh>
      <Screen />
    </Fresh>
  );
}

/** One state for all the stores: a problem first, then updating, then connected; none when no store is connected */
function shopifyState(stores: ReturnType<typeof shopifyStores>): ProviderState {
  const live = stores.filter((store) => store.status !== "DISCONNECTED");
  if (live.length === 0) return { status: "NONE" };
  const status = live.some((s) => s.status === "ERROR") ? "ERROR" : live.some((s) => s.status === "SYNCING") ? "SYNCING" : "CONNECTED";
  const first = live[0].shop_domain ?? null;
  const detail = first && live.length > 1 ? fill(providerStatus.moreStores, { domain: first, count: live.length - 1 }) : first;
  return { status, detail };
}

function Screen() {
  const { root } = useArrivalFocus("h2");
  const load = useIntegrationsLoad();
  const { rows } = useIntegrationRows();
  const stores = shopifyStores(rows);
  const waiting = stores.map((store) => ({ store, count: needsAttentionCount(rows, store.integration_id) })).filter((entry) => entry.count > 0);
  const total = waiting.reduce((sum, entry) => sum + entry.count, 0);
  const [webill, setWebill] = useState<ProviderState | null>(null);
  useEffect(() => {
    let current = true;
    void loadWebillAction().then((answer) => {
      if (!current || !answer.ok) return;
      const connection = answer.data.overview.connection;
      setWebill(connection && connection.status !== "DISCONNECTED" ? { status: connection.status, detail: connection.client_id } : { status: "NONE" });
    });
    return () => {
      current = false;
    };
  }, []);

  const [bakong, setBakong] = useState<ProviderState | null>(null);
  useEffect(() => {
    let current = true;
    void loadBakongAction().then((answer) => {
      if (!current || !answer.ok) return;
      const connection = answer.data.connection;
      setBakong(connection.status !== "NOT_CONNECTED" && connection.status !== "DISCONNECTED" ? { status: connection.status === "ERROR" ? "ERROR" : "CONNECTED", detail: connection.account_username } : { status: "NONE" });
    });
    return () => {
      current = false;
    };
  }, []);

  return (
    <div ref={root} className="flex flex-col gap-6" data-screen="integrations">
      <PageHeading title={labels.integrations} />
      <ScreenLoad state={load.state} skeleton={<CardsSkeleton />} errorText={loadError.text} retryLabel={loadError.tryAgain} onRetry={load.retry}>
        <div className="flex flex-col gap-4">
          <ProviderCard provider="webill365" href={WEBILL_HREF} state={webill} />
          <ProviderCard provider="bakong" href={BAKONG_HREF} state={bakong} />
          <ProviderCard provider="shopify" href={SHOPIFY_HREF} attention={waiting.length > 0 ? { count: total, href: attentionHref(waiting[0].store.integration_id) } : null} state={shopifyState(stores)} />
        </div>
      </ScreenLoad>
    </div>
  );
}
