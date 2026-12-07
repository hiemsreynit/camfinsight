"use client";

import { useEffect, useRef } from "react";

export function NavShell({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const header = ref.current;
    if (!header) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      header.toggleAttribute("data-scrolled", window.scrollY > 8);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <header
      ref={ref}
      className="sticky top-0 z-40 border-b border-transparent bg-background transition-[background-color,border-color,box-shadow,backdrop-filter] duration-200 motion-reduce:transition-none motion-reduce:duration-0 data-scrolled:border-border data-scrolled:bg-background/80 data-scrolled:shadow-sm data-scrolled:backdrop-blur-md print:static"
    >
      {children}
    </header>
  );
}
