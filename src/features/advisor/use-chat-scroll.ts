"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";

/** How close to the bottom (px) still counts as "at the latest message" */
const NEAR_BOTTOM = 24;

/**
 * Chat-app scrolling for a conversation that scrolls inside its own box, as in ChatGPT, Gemini or Claude:
 * - a conversation opens at its latest message;
 * - while the view is at the bottom it stays there as the content grows (a streaming answer, a chart
 *   that lays out, a taller composer);
 * - scrolling up lets the user read: nothing pulls them back down until they return to the bottom,
 *   press "Scroll to latest" (`toBottom`) or send a new question (`active` turns true);
 * - `atBottom` is false while the user reads further up, for the "Scroll to latest" button.
 *
 * `ready` is false while the conversation is still a skeleton (no scroller yet); `conversation` names it,
 * so opening another one starts at its bottom again.
 */
export function useChatScroll({
  scroller,
  content,
  ready,
  conversation,
  active,
}: {
  scroller: React.RefObject<HTMLElement | null>;
  content: React.RefObject<HTMLElement | null>;
  ready: boolean;
  conversation: string;
  active: boolean;
}) {
  const pinned = useRef(true);
  const lastTop = useRef(0);
  const [atBottom, setAtBottom] = useState(true);

  function toBottom(behavior: ScrollBehavior = "auto") {
    const el = scroller.current;
    if (!el) return;
    pinned.current = true;
    el.scrollTo({ top: el.scrollHeight, behavior });
  }

  // A conversation opens at its latest message, before it is painted
  useLayoutEffect(() => {
    if (!ready) return;
    const el = scroller.current;
    if (!el) return;
    pinned.current = true;
    el.scrollTo({ top: el.scrollHeight });
    lastTop.current = el.scrollTop;
  }, [ready, conversation, scroller]);

  // Scrolling up leaves the bottom; coming back to it follows again
  useEffect(() => {
    const el = scroller.current;
    if (!ready || !el) return;
    const onScroll = () => {
      const gap = el.scrollHeight - el.scrollTop - el.clientHeight;
      if (gap <= NEAR_BOTTOM) pinned.current = true;
      else if (el.scrollTop < lastTop.current - 2) pinned.current = false;
      lastTop.current = el.scrollTop;
      setAtBottom(gap <= NEAR_BOTTOM);
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, [ready, scroller]);

  // While pinned, any growth of the content (or shrink of the box) keeps the latest message in view
  useEffect(() => {
    const el = scroller.current;
    const inner = content.current;
    if (!ready || !el || !inner) return;
    const observer = new ResizeObserver(() => {
      if (pinned.current) el.scrollTo({ top: el.scrollHeight });
    });
    observer.observe(inner);
    observer.observe(el);
    return () => observer.disconnect();
  }, [ready, conversation, scroller, content]);

  // A question that is sent brings the view back to the bottom and follows its answer
  useEffect(() => {
    const el = scroller.current;
    if (!active || !el) return;
    pinned.current = true;
    el.scrollTo({ top: el.scrollHeight });
  }, [active, scroller]);

  return { atBottom, toBottom };
}
