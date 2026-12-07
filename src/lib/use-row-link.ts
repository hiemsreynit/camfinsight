"use client";

import { useRouter } from "next/navigation";
import { useCallback } from "react";

/** What a click must not turn into a navigation: the row's own controls */
const OWN_CONTROLS = "a,button,input,select,textarea,label,[role=menuitem],[role=checkbox],[role=switch],[data-no-row-link]";

/**
 * Props that make a table row (or a card) open `href` when it is clicked anywhere. The row's own links, buttons,
 * inputs and menus keep their behaviour; a menu or dialog opened from the row (rendered in a portal, outside the
 * row) never navigates; selecting text doesn't either; Ctrl or ⌘ opens a new tab. Keyboard users keep the row's
 * name link, so nothing is reachable only with a mouse.
 */
export function useRowLink() {
  const router = useRouter();
  return useCallback(
    (href: string) => ({
      onClick: (event: React.MouseEvent<HTMLElement>) => {
        if (event.defaultPrevented || event.button !== 0) return;
        const target = event.target as HTMLElement;
        if (!event.currentTarget.contains(target) || target.closest(OWN_CONTROLS)) return;
        if (window.getSelection()?.toString()) return;
        if (event.metaKey || event.ctrlKey) {
          window.open(href, "_blank", "noopener");
          return;
        }
        router.push(href);
      },
      className: "cursor-pointer",
    }),
    [router],
  );
}
