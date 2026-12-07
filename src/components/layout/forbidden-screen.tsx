"use client";

import { useEffect, useRef } from "react";
import { ShieldAlertIcon } from "lucide-react";
import { shellContent as t } from "./shell-content";

export function ForbiddenScreen() {
  const heading = useRef<HTMLHeadingElement>(null);
  // Focus lands on the heading when nothing else holds it, as every screen's arrival does
  useEffect(() => {
    if (document.activeElement === document.body) heading.current?.focus();
  }, []);
  return (
    <div data-slot="forbidden" className="flex flex-col items-center gap-3 px-4 py-16 text-center wrap-anywhere">
      <span aria-hidden="true" className="flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
        <ShieldAlertIcon className="size-6" />
      </span>
      <h1 ref={heading} tabIndex={-1} className="text-xl font-semibold outline-none">
        {t.forbidden}
      </h1>
    </div>
  );
}
