"use client";

import { useEffect, useLayoutEffect, useRef } from "react";

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

export function CountUp({ value }: { value: number }) {
  const shown = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const el = shown.current;
    if (!el || window.matchMedia(REDUCED_MOTION).matches || window.matchMedia("print").matches) return;
    if (el.getBoundingClientRect().top >= window.innerHeight * 0.85) el.textContent = "0";
  }, []);

  useEffect(() => {
    const el = shown.current;
    if (!el || window.matchMedia(REDUCED_MOTION).matches) return;
    const target = el.closest("dd") ?? el;

    let state: "waiting" | "running" | "done" = "waiting";
    let stop: (() => void) | null = null;

    const finish = () => {
      state = "done";
      stop?.();
      stop = null;
      el.textContent = String(value);
      observer.disconnect();
      window.removeEventListener("scroll", onScroll);
    };

    async function start() {
      state = "running";
      el!.textContent = "0";
      try {
        const { animate } = await import("motion");
        // Something asked for the final value while the module loaded
        if (state !== "running") return;
        const controls = animate(0, value, {
          duration: 1.2,
          ease: "easeOut",
          onUpdate: (latest: number) => {
            el!.textContent = String(Math.round(latest));
          },
          onComplete: finish,
        });
        stop = () => controls.stop();
      } catch {
        finish();
      }
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (state !== "waiting") return;
          if (entry.isIntersecting) {
            observer.disconnect();
            window.removeEventListener("scroll", onScroll);
            void start();
          } else if (entry.boundingClientRect.bottom < 0) {
            finish();
          }
        }
      },
      { rootMargin: "0px 0px -15% 0px", threshold: 0 },
    );
    observer.observe(target);

    let frame = 0;
    const onScroll = () => {
      if (frame || state !== "waiting") return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        if (state === "waiting" && target.getBoundingClientRect().bottom < 0) finish();
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });

    // Printing: the final value, whether the browser fires `beforeprint` or only switches media
    const printQuery = window.matchMedia("print");
    if (printQuery.matches) finish();
    const onPrintChange = (event: MediaQueryListEvent) => {
      if (event.matches) finish();
    };
    printQuery.addEventListener("change", onPrintChange);
    window.addEventListener("beforeprint", finish);

    return () => {
      printQuery.removeEventListener("change", onPrintChange);
      window.removeEventListener("beforeprint", finish);
      if (frame) cancelAnimationFrame(frame);
      finish();
    };
  }, [value]);

  return (
    <>
      <span ref={shown} aria-hidden="true" data-count-up={value}>
        {value}
      </span>
      <span className="sr-only">{value}</span>
    </>
  );
}
