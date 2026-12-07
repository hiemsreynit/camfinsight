"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowDownIcon } from "lucide-react";
import { Fresh } from "@/components/shared/fresh";
import { Button } from "@/components/ui/button";
import { NotFoundScreen } from "@/components/shared/not-found-screen";
import { useTransientDialog } from "@/lib/use-transient-dialog";
import { useFrame } from "./advisor-frame";
import { useAdvisorRows } from "./advisor-rows-provider";
import { PageSkeleton } from "./advisor-skeleton";
import { AssistantMessage } from "./answer-card";
import { Composer } from "./composer";
import { notFound, thread } from "./content";
import { messagesOf, sessionOf } from "./queries";
import { ReferencesPanel, type PanelState } from "./references-panel";
import { useAsk } from "./use-ask";
import { useChatScroll } from "./use-chat-scroll";
import { UserTurn } from "./user-turn";
import { useSessions } from "./use-sessions";
import { WorkingTurn } from "./working-turn";

export function Conversation({ session_id }: { session_id: string }) {
  return (
    <Fresh>
      <Screen route_id={session_id} />
    </Fresh>
  );
}

function Screen({ route_id }: { route_id: string }) {
  const frame = useFrame();
  const { viewer, sessions } = useSessions();
  const {
    rows,
    working,
    started,
    clearStarted,
    stop,
    finished,
    ensureSessionMessages,
    isSessionLoading,
    resolveSession,
  } = useAdvisorRows();
  // The address keeps the temporary id of a new chat; its rows carry the saved one
  const session_id = resolveSession(route_id);
  const asker = useAsk(session_id);
  const router = useRouter();
  const [startedHere] = useState(() => started === session_id);
  const session = sessionOf(sessions, session_id);
  const [panel, setPanel] = useTransientDialog<PanelState>(null);
  const [seen, setSeen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (started === session_id) clearStarted();
  }, [started, session_id, clearStarted]);

  useEffect(() => {
    if (frame.ready && viewer.ready && session && !startedHere) {
      ensureSessionMessages(session_id);
    }
  }, [frame.ready, viewer.ready, session, session_id, startedHere, ensureSessionMessages]);

  if (session && !seen) setSeen(true);

  const mine = working !== null && working.session_id === session_id ? working : null;
  const loading = !frame.ready || !viewer.ready || isSessionLoading(session_id);
  const { atBottom, toBottom } = useChatScroll({ scroller, content, ready: !loading && session !== undefined, conversation: session_id, active: mine !== null });

  if (loading) return <PageSkeleton />;
  if (!session) {
    if (seen || leaving) return null;
    return <NotFoundScreen level={2} title={notFound.title} href="/advisor" linkLabel={notFound.link} />;
  }

  const all = messagesOf(rows.chat_messages, session_id);
  // While an edited question is answered, the messages after it are on their way out
  const editedAt = mine?.edited && mine.replaces ? all.findIndex((message) => message.message_id === mine.replaces) : -1;
  const messages = editedAt >= 0 ? all.slice(0, editedAt + 1) : all;
  const panelMessage = panel ? messages.find((message) => message.message_id === panel.message_id) : undefined;

  function onStop() {
    const result = stop();
    if (result?.first_turn) {
      setLeaving(true);
      router.replace("/advisor");
    }
  }

  return (
    <div data-slot="conversation" data-session={session_id} className="flex min-h-0 flex-1 flex-col gap-3 rounded-xl border bg-card pb-3 sm:pb-4">
      {/* Only the messages scroll; the composer stays below them, as in a chat app */}
      <div className="relative min-h-0 flex-1">
        {/* The edges fade instead of cutting a message in half; the padding keeps the first and last clear */}
        <div
          ref={scroller}
          data-slot="conversation-scroll"
          className="relative h-full overflow-y-auto overscroll-contain [mask-image:linear-gradient(to_bottom,transparent,black_1.25rem,black_calc(100%-1.25rem),transparent)] print:h-auto print:overflow-visible print:[mask-image:none]"
        >
          <div ref={content} className="mx-auto flex w-full max-w-5xl flex-col gap-8 px-4 pt-6 pb-5 sm:px-6 2xl:max-w-6xl">
            {messages.map((message) =>
              mine && mine.replaces === message.message_id ? (
                <WorkingTurn key={message.message_id} work={mine} onStop={onStop} />
              ) : (
                <div key={message.message_id} className="flex flex-col gap-3">
                  <UserTurn message={message} asker={asker} />
                  {/* The answer rises in as it replaces the working line (the question was already there) */}
                  <div className="app-rise">
                    <AssistantMessage
                      message={message}
                      asker={asker}
                      onOpenReference={(owner, index, opener) => setPanel({ message_id: owner.message_id, index, opener })}
                    />
                  </div>
                </div>
              ),
            )}
            {mine && mine.replaces === null ? <WorkingTurn work={mine} onStop={onStop} /> : null}
          </div>
        </div>
        {atBottom ? null : (
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label={thread.toLatest}
            title={thread.toLatest}
            onClick={() => toBottom(window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth")}
            className="absolute bottom-3 left-1/2 size-10 -translate-x-1/2 rounded-full bg-card shadow-md print:hidden"
          >
            <ArrowDownIcon aria-hidden="true" />
          </Button>
        )}
      </div>
      <div className="mx-auto w-full max-w-5xl shrink-0 px-4 sm:px-6 2xl:max-w-6xl">
        <Composer asker={asker} focusOnMount={startedHere} />
      </div>
      <Announcer session_id={session_id} finished={finished} />
      <ReferencesPanel
        state={panelMessage ? panel : null}
        message={panelMessage}
        onChoose={(index) => panel && setPanel({ ...panel, index })}
        onClose={() => setPanel(null)}
      />
    </div>
  );
}

function Announcer({ session_id, finished }: { session_id: string; finished: { n: number; session_id: string; text: string } }) {
  const [text, setText] = useState("");
  const baseline = useRef(finished.n);
  const latest = useRef(finished.n);
  useEffect(() => {
    latest.current = finished.n;
  });
  useEffect(() => {
    baseline.current = latest.current;
  }, []);
  useEffect(() => {
    if (finished.n > baseline.current && finished.session_id === session_id) {
      baseline.current = finished.n;
      setText(finished.text);
    }
  }, [finished, session_id]);
  return (
    <div role="status" aria-live="polite" data-slot="announcer" className="sr-only">
      {text}
    </div>
  );
}
