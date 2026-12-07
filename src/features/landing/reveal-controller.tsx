"use client";

import { useEffect, useLayoutEffect } from "react";

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

type MotionModule = typeof import("motion");

// Shows every section at once: used for reduced motion, a failed `motion` bundle, and printing.
function revealNow(section: HTMLElement) {
  section.setAttribute("data-revealed", "");
  section.querySelectorAll<HTMLElement>("[data-reveal-item]").forEach(clearItem);
}

function clearItem(item: HTMLElement) {
  item.style.removeProperty("opacity");
  item.style.removeProperty("transform");
}

export function RevealController() {
  useLayoutEffect(() => {
    if (window.matchMedia(REDUCED_MOTION).matches) return;
    const root = document.documentElement;
    const sections = Array.from(document.querySelectorAll<HTMLElement>("[data-reveal]"));

    for (const section of sections) {
      if (section.getBoundingClientRect().top < window.innerHeight) revealNow(section);
    }
    root.classList.add("motion-ready");
    return () => root.classList.remove("motion-ready");
  }, []);

  useEffect(() => {
    const reducedQuery = window.matchMedia(REDUCED_MOTION);
    if (reducedQuery.matches) return;
    const sections = Array.from(document.querySelectorAll<HTMLElement>("[data-reveal]"));

    // Started now so it's ready by the time the first section needs it
    const motionModule: Promise<MotionModule | null> = import("motion").catch(() => null);
    let active = true;

    async function reveal(section: HTMLElement) {
      const motion = await motionModule;
      if (!active || section.hasAttribute("data-revealed")) return;
      if (!motion) {
        revealNow(section);
        return;
      }
      const { animate, stagger } = motion;
      const items = Array.from(section.querySelectorAll<HTMLElement>("[data-reveal-item]"));
      const finish = () => items.forEach(clearItem);
      try {
        for (const item of items) {
          item.style.opacity = "0";
          item.style.transform = "translateY(24px)";
        }
        section.setAttribute("data-revealed", "");
        const rise = { duration: 0.5, ease: "easeOut" } as const;
        animate(section, { opacity: [0, 1], transform: ["translateY(24px)", "translateY(0px)"] }, rise);
        if (items.length > 0) {
          animate(
            items,
            { opacity: [0, 1], transform: ["translateY(24px)", "translateY(0px)"] },
            { ...rise, delay: stagger(0.08) },
          ).then(finish, finish);
        }
        window.setTimeout(finish, 2500);
      } catch {
        revealNow(section);
      }
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const section = entry.target as HTMLElement;
          if (section.hasAttribute("data-revealed")) {
            observer.unobserve(section);
          } else if (entry.isIntersecting) {
            observer.unobserve(section);
            void reveal(section);
          } else if (entry.boundingClientRect.top < 0) {
            // Jumped past it: show it at once
            observer.unobserve(section);
            revealNow(section);
          }
        }
      },
      // A section starts to reveal once its top is 15% of the screen above the bottom edge
      { rootMargin: "0px 0px -15% 0px", threshold: 0 },
    );
    for (const section of sections) {
      if (!section.hasAttribute("data-revealed")) observer.observe(section);
    }

    let frame = 0;
    const revealPassed = () => {
      frame = 0;
      for (const section of sections) {
        if (!section.hasAttribute("data-revealed") && section.getBoundingClientRect().bottom < 0) {
          observer.unobserve(section);
          revealNow(section);
        }
      }
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(revealPassed);
    };
    window.addEventListener("scroll", onScroll, { passive: true });

    const showAll = () => {
      document.documentElement.classList.remove("motion-ready");
      sections.forEach(revealNow);
    };
    // The visitor turned on reduced motion, or printed the page
    reducedQuery.addEventListener("change", showAll);
    window.addEventListener("beforeprint", showAll);

    return () => {
      active = false;
      observer.disconnect();
      window.removeEventListener("scroll", onScroll);
      if (frame) cancelAnimationFrame(frame);
      reducedQuery.removeEventListener("change", showAll);
      window.removeEventListener("beforeprint", showAll);
    };
  }, []);

  return null;
}
