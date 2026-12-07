"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export const FOCUS = {
  /** The form-level alert or notice */
  alert: "[data-tone]",
  /** The screen's heading, which has `tabIndex={-1}` */
  heading: "h1",
  /** The first of the code boxes */
  firstCodeBox: '[role="group"] input',
} as const;

export function useFocusAfterRender() {
  const root = useRef<HTMLDivElement>(null);
  const [request, setRequest] = useState<{ selector: string } | null>(null);

  useEffect(() => {
    if (request) root.current?.querySelector<HTMLElement>(request.selector)?.focus();
  }, [request]);

  const focusNext = useCallback((selector: string) => setRequest({ selector }), []);
  return { root, focusNext };
}

export function useArrivalFocus(selector: string = FOCUS.heading) {
  const { root, focusNext } = useFocusAfterRender();
  useEffect(() => {
    if (document.activeElement === document.body) focusNext(selector);
  }, [focusNext, selector]);
  return { root, focusNext };
}

/** The same, for a screen that has no later change of heading: only the root is needed */
export function useFocusOnArrival(selector: string = FOCUS.heading) {
  return useArrivalFocus(selector).root;
}
