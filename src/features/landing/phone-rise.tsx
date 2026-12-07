"use client";

import Image from "next/image";
import { useEffect, useLayoutEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import { onYourPhone } from "./content";

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

export function PhoneStage() {
  const stage = useRef<HTMLDivElement>(null);
  const { alt, width, height, items } = onYourPhone.phones;

  useLayoutEffect(() => {
    const el = stage.current;
    if (!el || window.matchMedia(REDUCED_MOTION).matches) return;
    const deepLink = window.location.hash.length > 1 && window.location.hash.slice(1) === el.closest("section")?.id;
    if (deepLink || el.getBoundingClientRect().top < window.innerHeight) el.setAttribute("data-risen", "");
    document.documentElement.classList.add("phones-ready");
    return () => document.documentElement.classList.remove("phones-ready");
  }, []);

  useEffect(() => {
    const el = stage.current;
    const reducedQuery = window.matchMedia(REDUCED_MOTION);
    if (!el || reducedQuery.matches) return;
    const phones = Array.from(el.querySelectorAll<HTMLElement>("[data-phone]"));
    let active = true;

    const showNow = () => {
      el.setAttribute("data-risen", "");
      phones.forEach((phone) => phone.style.removeProperty("transform"));
    };

    async function rise() {
      let motion: typeof import("motion") | null = null;
      try {
        motion = await import("motion");
      } catch {
        motion = null;
      }
      if (!active || el!.hasAttribute("data-risen")) return;
      if (!motion) {
        showNow();
        return;
      }
      try {
        // Each phone starts just below the section's lower edge, which clips it
        const sectionBottom = el!.closest("section")!.getBoundingClientRect().bottom;
        const starts = phones.map((phone) => sectionBottom - phone.getBoundingClientRect().top + 8);
        phones.forEach((phone, index) => {
          phone.style.transform = `translateY(${starts[index]}px)`;
        });
        el!.setAttribute("data-risen", "");
        const finish = () => phones.forEach((phone) => phone.style.removeProperty("transform"));
        const animations = phones.map((phone, index) =>
          motion.animate(
            phone,
            { transform: [`translateY(${starts[index]}px)`, "translateY(0px)"] },
            { duration: 0.8, ease: "easeOut", delay: phone.hasAttribute("data-middle") ? 0 : 0.15 },
          ),
        );
        Promise.all(animations.map((animation) => animation.finished)).then(finish, finish);
        window.setTimeout(finish, 2500);
      } catch {
        showNow();
      }
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            observer.disconnect();
            void rise();
          }
        }
      },
      { rootMargin: "0px 0px -15% 0px", threshold: 0 },
    );
    observer.observe(el);

    let frame = 0;
    const onScroll = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        if (!el.hasAttribute("data-risen") && el.getBoundingClientRect().bottom < 0) {
          observer.disconnect();
          showNow();
        }
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });

    // Printing, or reduced motion turned on while the page is open
    const onShowAll = () => {
      document.documentElement.classList.remove("phones-ready");
      showNow();
    };
    reducedQuery.addEventListener("change", onShowAll);
    window.addEventListener("beforeprint", onShowAll);

    return () => {
      active = false;
      observer.disconnect();
      window.removeEventListener("scroll", onScroll);
      reducedQuery.removeEventListener("change", onShowAll);
      window.removeEventListener("beforeprint", onShowAll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <div
      ref={stage}
      role="img"
      aria-label={alt}
      data-phone-stage
      className="relative aspect-[1844/1358] w-full max-w-4xl"
    >
      {items.map((item) => (
        <Image
          key={item.src}
          src={item.src}
          alt=""
          width={item.width}
          height={item.height}
          sizes="(min-width: 1024px) 24rem, 42vw"
          loading="lazy"
          data-phone
          data-middle={item.middle ? "" : undefined}
          className={cn("absolute h-auto", item.middle && "z-10")}
          style={{
            left: `${(item.x / width) * 100}%`,
            top: `${(item.y / height) * 100}%`,
            width: `${(item.width / width) * 100}%`,
          }}
        />
      ))}
    </div>
  );
}
