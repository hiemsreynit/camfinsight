"use client";

import { useMemo, useRef, useState } from "react";
import { Fresh } from "@/components/shared/fresh";
import { NotConnected } from "@/components/shared/not-connected";
import { ScreenLoad } from "@/components/shared/screen-load";
import { notify } from "@/components/shared/toaster";
import { Button } from "@/components/ui/button";
import { orderBranches } from "@/lib/branch-helpers";
import { useArrivalFocus } from "@/lib/use-focus";
import { useTransientDialog } from "@/lib/use-transient-dialog";
import { disconnectWebillAction } from "./actions";
import { AttentionSection } from "./attention-section";
import { ConnectDialog, type ConnectState } from "./connect-dialog";
import { ConnectionCard } from "./connection-card";
import { connectDialog, intro, labels, loadError, notConnected } from "./content";
import { DisconnectDialog, type DisconnectState } from "./disconnect-dialog";
import { ProviderLogo } from "./provider-logo";
import { ReplaceSecretDialog, type ReplaceState } from "./replace-secret-dialog";
import { CardSkeleton } from "./skeletons";
import { useWebillLoad } from "./use-webill-load";

export function WebillScreen() {
  return (
    <Fresh>
      <Screen />
    </Fresh>
  );
}

function Screen() {
  const { root, focusNext } = useArrivalFocus("h2");
  const load = useWebillLoad();
  const { connection, setConnection, branches: allBranches } = load;
  const activeBranches = useMemo(() => orderBranches(allBranches.filter((branch) => branch.is_active)), [allBranches]);
  const branchName = (branch_id: string) => allBranches.find((branch) => branch.branch_id === branch_id)?.branch_name ?? "";
  const connected = connection !== null && connection.status !== "DISCONNECTED";

  const [connect, setConnect] = useTransientDialog<ConnectState>(null);
  const [replace, setReplace] = useTransientDialog<ReplaceState>(null);
  const [disconnect, setDisconnect] = useTransientDialog<DisconnectState>(null);
  const [disconnecting, setDisconnecting] = useState(false);
  const requests = useRef(0);

  function confirmDisconnect() {
    setDisconnecting(true);
    void disconnectWebillAction().then((answer) => {
      setDisconnecting(false);
      setDisconnect(null);
      if (answer.ok) setConnection(answer.data);
      else notify({ title: answer.message, tone: "error" });
    });
  }

  return (
    <div ref={root} className="flex flex-col gap-6" data-screen="webill365">
      <div className="flex flex-col gap-3">
        <h2 tabIndex={-1} className="flex min-h-10 min-w-0 items-center text-xl font-semibold outline-none">
          <ProviderLogo provider="webill365" name={labels.webill365} className="h-7" />
        </h2>
      </div>
      <ScreenLoad state={load.state} skeleton={<CardSkeleton />} errorText={loadError.text} retryLabel={loadError.tryAgain} onRetry={load.retry}>
        {connected && connection ? (
          <ConnectionCard
            connection={connection}
            branchName={branchName(connection.branch_id)}
            busy={disconnecting}
            onReplace={(opener) => setReplace({ key: ++requests.current, opener })}
            onDisconnect={(opener) => setDisconnect({ opener })}
          />
        ) : (
          <NotConnected
            logo={<ProviderLogo provider="webill365" name={labels.webill365} className="h-8" />}
            title={notConnected.title}
            text={intro.text}
            points={notConnected.points}
            note={notConnected.note}
          >
            <Button type="button" data-slot="connect-open" className="h-10 px-5" onClick={(event) => setConnect({ key: ++requests.current, opener: event.currentTarget })}>
              {connectDialog.open}
            </Button>
          </NotConnected>
        )}
        <AttentionSection count={load.needsAttention} onResolved={() => focusNext("h2")} />
      </ScreenLoad>
      <ConnectDialog state={connect} branches={activeBranches} onClose={() => setConnect(null)} onConnected={setConnection} />
      <ReplaceSecretDialog state={replace} connection={connection} onClose={() => setReplace(null)} onReplaced={setConnection} />
      <DisconnectDialog state={disconnect} pending={disconnecting} onClose={() => setDisconnect(null)} onConfirm={confirmDisconnect} />
    </div>
  );
}
