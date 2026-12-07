"use client";

import { ProviderLogo } from "../shopify-integration/provider-logo";
import { useMemo, useRef, useState } from "react";
import { Fresh } from "@/components/shared/fresh";
import { NotConnected } from "@/components/shared/not-connected";
import { ScreenLoad } from "@/components/shared/screen-load";
import { notify } from "@/components/shared/toaster";
import { Button } from "@/components/ui/button";
import { orderBranches } from "@/lib/branch-helpers";
import { useArrivalFocus } from "@/lib/use-focus";
import { useTransientDialog } from "@/lib/use-transient-dialog";
import { CardSkeleton } from "../webill365-integration/skeletons";
import { disconnectBakongAction } from "./actions";
import { ChannelPreference } from "./channel-preference";
import { ConnectDialog, type ConnectState } from "./connect-dialog";
import { ConnectionCard } from "./connection-card";
import { connectDialog, intro, labels, loadError, notConnected } from "./content";
import { DisconnectDialog, type DisconnectState } from "./disconnect-dialog";
import { useBakongLoad } from "./use-bakong-load";

export function BakongScreen() {
  return (
    <Fresh>
      <Screen />
    </Fresh>
  );
}

function Screen() {
  const { root } = useArrivalFocus("h2");
  const load = useBakongLoad();
  const { connection, setConnection, branches: allBranches } = load;
  const activeBranches = useMemo(() => orderBranches(allBranches.filter((branch) => branch.is_active)), [allBranches]);
  const branchName = (branch_id?: string | null) => allBranches.find((branch) => branch.branch_id === branch_id)?.branch_name ?? "";
  const connected = connection !== null && connection.status !== "NOT_CONNECTED" && connection.status !== "DISCONNECTED";

  const [connect, setConnect] = useTransientDialog<ConnectState>(null);
  const [disconnect, setDisconnect] = useTransientDialog<DisconnectState>(null);
  const [disconnecting, setDisconnecting] = useState(false);
  const requests = useRef(0);

  function confirmDisconnect() {
    setDisconnecting(true);
    void disconnectBakongAction().then((answer) => {
      setDisconnecting(false);
      setDisconnect(null);
      if (answer.ok) setConnection(answer.data);
      else notify({ title: answer.message, tone: "error" });
    });
  }

  return (
    <div ref={root} className="flex flex-col gap-6" data-screen="bakong">
      <div className="flex flex-col gap-3">
        <h2 tabIndex={-1} className="flex min-h-10 min-w-0 items-center text-xl font-semibold outline-none">
          <ProviderLogo provider="bakong" name={labels.bakong} className="h-10" />
        </h2>
      </div>
      <ScreenLoad state={load.state} skeleton={<CardSkeleton />} errorText={loadError.text} retryLabel={loadError.tryAgain} onRetry={load.retry}>
        {connected && connection ? (
          <>
            <ConnectionCard
              connection={connection}
              branchName={branchName(connection.branch_id)}
              busy={disconnecting}
              onEdit={(opener) => setConnect({ key: ++requests.current, opener, edit: connection })}
              onDisconnect={(opener) => setDisconnect({ opener })}
            />
            {connection.webill_connected ? <ChannelPreference connection={connection} onSaved={setConnection} /> : null}
          </>
        ) : (
          <NotConnected
            logo={<ProviderLogo provider="bakong" name={labels.bakong} className="h-10" />}
            title={notConnected.title}
            text={intro.text}
            points={notConnected.points}
            note={notConnected.note}
          >
            <Button type="button" data-slot="connect-open" className="h-10 px-5" onClick={(event) => setConnect({ key: ++requests.current, opener: event.currentTarget, edit: null })}>
              {connectDialog.open}
            </Button>
          </NotConnected>
        )}
      </ScreenLoad>
      <ConnectDialog state={connect} branches={activeBranches} onClose={() => setConnect(null)} onConnected={setConnection} />
      <DisconnectDialog state={disconnect} pending={disconnecting} onClose={() => setDisconnect(null)} onConfirm={confirmDisconnect} />
    </div>
  );
}
