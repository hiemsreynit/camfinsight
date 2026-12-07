"use client";

import { useRef, useState } from "react";
import { ScreenLoad } from "@/components/shared/screen-load";
import { NotConnected } from "@/components/shared/not-connected";
import { Fresh } from "@/components/shared/fresh";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { useTransientDialog } from "@/lib/use-transient-dialog";
import { useView } from "@/lib/use-view";
import { useArrivalFocus } from "@/lib/use-focus";
import type { Integration } from "@/lib/types/integrations";
import { ConnectDialog, type ConnectState } from "./connect-dialog";
import { card, connectNotices, fill, labels, loadError, notConnected, storeCount, tabs } from "./content";
import { DisconnectDialog } from "./disconnect-dialog";
import { LocationDialog } from "./location-dialog";
import { needsAttentionCount, shopifyStores } from "./integration-rows";
import { useIntegrationRows, useStoreBranches } from "./integration-rows-provider";
import { Notice } from "./notice";
import { ListSkeleton } from "./skeletons";
import { useIntegrationsLoad } from "./use-integrations-load";
import { NeedsAttentionTab } from "./needs-attention-tab";
import { PageHeading } from "./page-heading";
import { ProviderLogo } from "./provider-logo";
import { StoreCard } from "./store-card";
import type { TryAllState } from "./try-all-notice";
import { useStoreActions } from "./use-store-actions";

export function ShopifyScreen() {
  return (
    <Fresh>
      <Screen />
    </Fresh>
  );
}

function connectErrorText(error: string | null, currency: string | null): string | null {
  switch (error) {
    case "CONNECT_NOT_CONFIRMED":
      return connectNotices.notConfirmed;
    case "CURRENCY_NOT_ALLOWED":
      return fill(connectNotices.currencyNotAllowed, { currency: currency ?? "" });
    case "STORE_IN_ANOTHER_BUSINESS":
      return connectNotices.otherBusiness;
    case "STORE_ON_ANOTHER_BRANCH":
      return connectNotices.otherBranch;
    case "BRANCH_ALREADY_CONNECTED":
      return connectNotices.alreadyConnected;
    default:
      return null;
  }
}

function Screen() {
  const { root, focusNext } = useArrivalFocus("h2");
  const view = useView();
  const tab =
    view.params.get("tab") === "needs-attention" ? "needs-attention" : "stores";
  const { rows, backend } = useIntegrationRows();
  const connectError = backend ? connectErrorText(view.params.get("error"), view.params.get("currency")) : null;
  const stores = shopifyStores(rows);
  const connected = stores.filter(
    (store) => store.status !== "DISCONNECTED",
  ).length;
  const [connect, setConnect] = useTransientDialog<ConnectState>(null);
  const requests = useRef(0);
  const [tryAll, setTryAll] = useState<TryAllState>(null);
  const openConnect = (opener: HTMLElement, integration?: Integration) =>
    setConnect({
      key: ++requests.current,
      shop_domain: integration?.shop_domain ?? "",
      branch_id: integration?.status === "ERROR" ? integration.branch_id : "",
      opener,
    });

  return (
    <div ref={root} className="flex flex-col gap-6" data-screen="shopify">
      <div className="flex flex-col gap-1">
        <PageHeading
          title={
            <ProviderLogo
              provider="shopify"
              name={labels.shopify}
              className="h-9"
            />
          }
          action={
            stores.length > 0 ? (
              <Button
                type="button"
                data-slot="connect-open"
                className="h-10 px-4"
                onClick={(event) => openConnect(event.currentTarget)}
              >
                {card.connect}
              </Button>
            ) : undefined
          }
        />
        {stores.length > 0 ? (
          <p
            role="status"
            data-slot="store-count"
            className="text-sm text-muted-foreground"
          >
            {connected === 1
              ? storeCount.one
              : fill(storeCount.many, { count: connected })}
          </p>
        ) : null}
      </div>
      {connectError ? <Notice>{connectError}</Notice> : null}
      <Tabs
        value={tab}
        onValueChange={(next) =>
          view.set({
            tab: next === "stores" ? null : String(next),
            store: null,
          })
        }
      >
        <TabsList
          variant="line"
          aria-label={labels.shopify}
          className="h-10! w-full justify-start gap-2 border-b"
        >
          <TabsTrigger
            value="stores"
            className="h-10! flex-none px-3 data-active:text-primary"
          >
            {tabs.stores}
          </TabsTrigger>
          <TabsTrigger
            value="needs-attention"
            className="h-10! flex-none px-3 data-active:text-primary"
          >
            {tabs.needsAttention}
          </TabsTrigger>
        </TabsList>
        <TabsContent value="stores" className="flex flex-col gap-4 pt-4">
          <StoresTab focusNext={focusNext} onConnect={openConnect} />
        </TabsContent>
        <TabsContent value="needs-attention" className="pt-4">
          <NeedsAttentionTab onDone={() => root.current?.querySelector<HTMLElement>("h2")?.focus({ preventScroll: true })} tryAll={tryAll} setTryAll={setTryAll} />
        </TabsContent>
      </Tabs>
      <ConnectDialog state={connect} onClose={() => setConnect(null)} />
    </div>
  );
}

function StoresTab({
  focusNext,
  onConnect,
}: {
  focusNext: (selector: string) => void;
  onConnect: (opener: HTMLElement, integration?: Integration) => void;
}) {
  const { rows, backend } = useIntegrationRows();
  const branches = useStoreBranches();
  const load = useIntegrationsLoad();
  const stores = shopifyStores(rows);
  const branchName = (branch_id: string) =>
    branches.find((branch) => branch.branch_id === branch_id)
      ?.branch_name ?? "";
  const cardHeading = (integration_id: string) =>
    `[data-row="${integration_id}"] h3`;
  const store = useStoreActions({
    onRetried: (id) => focusNext(cardHeading(id)),
    onConnect: (integration, opener) => onConnect(opener, integration),
    onImportStarted: (id) => focusNext(cardHeading(id)),
    onImportRefused: (id) => focusNext(`[data-row="${id}"] [role="alert"]`),
  });

  if (backend && load.state !== "ready") {
    return (
      <ScreenLoad state={load.state} skeleton={<ListSkeleton />} errorText={loadError.text} retryLabel={loadError.tryAgain} onRetry={load.retry}>
        {null}
      </ScreenLoad>
    );
  }

  return (
    <>
      {stores.length === 0 ? (
        <NotConnected
          logo={<ProviderLogo provider="shopify" name={labels.shopify} className="h-9" />}
          title={notConnected.title}
          text={notConnected.text}
          points={notConnected.points}
          note={notConnected.note}
        >
          <Button type="button" data-slot="connect-open" className="h-10 px-5" onClick={(event) => onConnect(event.currentTarget)}>
            {card.connect}
          </Button>
        </NotConnected>
      ) : (
        stores.map((integration) => (
          <StoreCard
            key={integration.integration_id}
            integration={integration}
            branchName={branchName(integration.branch_id)}
            count={needsAttentionCount(rows, integration.integration_id)}
            mode="manage"
            actions={store.actions}
          />
        ))
      )}
      <LocationDialog state={store.location} onClose={store.closeLocation} />
      <DisconnectDialog
        state={store.dialog}
        pending={store.pending}
        onClose={store.closeDialog}
        onConfirm={store.confirmDisconnect}
      />
    </>
  );
}
