"use client";

import { BarChart3Icon, CircleCheckIcon } from "lucide-react";
import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import { hero } from "./content";

const cardClass = "flex items-center gap-3 rounded-xl border bg-card p-3 text-card-foreground shadow-lg";

const AMPLITUDE = 6;
const LOOPS = [
  { duration: 4.5, delay: 0 },
  { duration: 5, delay: 0.8 },
  { duration: 5.5, delay: 1.6 },
];

function FloatingCard({ className, children }: { className: string; children: React.ReactNode }) {
  return (
    <div className={cn("landing-fade absolute hidden sm:block", className)}>
      <div data-float className={cardClass}>
        {children}
      </div>
    </div>
  );
}

export function FloatingCards() {
  const group = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (reduced.matches) return;
    const cards = Array.from(group.current?.querySelectorAll<HTMLElement>("[data-float]") ?? []);
    let stopAll = () => {};
    let active = true;

    import("motion")
      .then(({ animate }) => {
        if (!active) return;
        const loops = cards.map((card, index) => {
          const { duration, delay } = LOOPS[index % LOOPS.length];
          // From rest, so a card doesn't jump when the loop starts
          return animate(card, { y: [0, -AMPLITUDE] }, {
            duration,
            delay,
            ease: "easeInOut",
            repeat: Infinity,
            repeatType: "reverse",
          });
        });
        stopAll = () => loops.forEach((loop) => loop.stop());
      })
      .catch(() => {
        // The cards just stay still
      });

    // The visitor turned on reduced motion while the page was open
    const onChange = () => {
      if (reduced.matches) {
        stopAll();
        cards.forEach((card) => card.style.removeProperty("transform"));
      }
    };
    reduced.addEventListener("change", onChange);
    return () => {
      active = false;
      reduced.removeEventListener("change", onChange);
      stopAll();
    };
  }, []);

  const { revenue, runway, reconciliation } = hero.cards;
  return (
    <div ref={group} className="contents">
      <FloatingCard className="top-[22%] -left-[4%]">
        <span className="flex size-8 items-center justify-center rounded-lg bg-accent text-accent-foreground" aria-hidden="true">
          <BarChart3Icon className="size-4" />
        </span>
        <span className="flex flex-col text-xs text-muted-foreground">
          {revenue.label}
          <span className="font-numeric text-sm text-foreground">
            {revenue.value} <span className="text-xs text-highlight">{revenue.change}</span>
          </span>
        </span>
      </FloatingCard>
      <FloatingCard className="top-[8%] -right-[4%]">
        <span className="size-8 rounded-full bg-radial from-primary/40 to-primary" aria-hidden="true" />
        <span className="flex flex-col text-xs text-muted-foreground">
          {runway.label}
          <span className="font-numeric text-sm text-foreground">{runway.value}</span>
        </span>
      </FloatingCard>
      <FloatingCard className="bottom-[12%] left-0">
        <CircleCheckIcon className="size-4 text-highlight" aria-hidden="true" />
        <span className="text-sm font-medium text-foreground">{reconciliation}</span>
      </FloatingCard>
    </div>
  );
}
