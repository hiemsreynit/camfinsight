"use client";

import { MenuIcon, XIcon } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ThemeToggle } from "@/components/shared/theme-toggle";
import { Button } from "@/components/ui/button";
import { Sheet, SheetClose, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { nav } from "./content";
import { liftButton } from "./parts";

export function PhoneMenu() {
  const [open, setOpen] = useState(false);
  // The section to go to once the panel has finished closing
  const pendingHash = useRef<string | null>(null);

  useEffect(() => {
    const media = window.matchMedia("(min-width: 768px)");
    const onChange = (event: MediaQueryListEvent) => {
      if (event.matches) setOpen(false);
    };
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  function onOpenChangeComplete(isOpen: boolean) {
    if (isOpen || pendingHash.current === null) return;
    const target = pendingHash.current; // "/#section": the links work from the guides too
    pendingHash.current = null;
    const hash = target.slice(1);
    if (window.location.pathname === "/" && window.location.hash === hash) {
      document.querySelector(hash)?.scrollIntoView();
    } else {
      window.location.assign(target);
    }
  }

  return (
    <div className="no-js:hidden md:hidden">
      <Sheet open={open} onOpenChange={setOpen} onOpenChangeComplete={onOpenChangeComplete}>
        <SheetTrigger
          render={<Button type="button" variant="outline" size="icon-lg" className={liftButton} aria-label={nav.openMenu} />}
        >
          <MenuIcon aria-hidden="true" />
        </SheetTrigger>
        <SheetContent side="right" showCloseButton={false} className="gap-4 p-4">
          <SheetHeader className="flex-row items-center justify-between p-0">
            <SheetTitle>{nav.menuTitle}</SheetTitle>
            <SheetClose
              render={<Button type="button" variant="ghost" size="icon-lg" aria-label={nav.closeMenu} />}
            >
              <XIcon aria-hidden="true" />
            </SheetClose>
          </SheetHeader>
          <nav aria-label={nav.menuTitle}>
            <ul className="flex flex-col">
              {nav.links.map((link) => (
                <li key={link.href}>
                  <a
                    href={link.href}
                    onClick={(event) => {
                      event.preventDefault();
                      pendingHash.current = link.href;
                      setOpen(false);
                    }}
                    className="flex min-h-11 items-center rounded-lg px-2 text-base text-foreground hover:bg-muted focus-visible:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                  >
                    {link.label}
                  </a>
                </li>
              ))}
              <li>
                <Link
                  href="/sign-in"
                  className="flex min-h-11 items-center rounded-lg px-2 text-base text-foreground hover:bg-muted focus-visible:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                >
                  {nav.login}
                </Link>
              </li>
            </ul>
          </nav>
          <div className="mt-auto border-t pt-4">
            <ThemeToggle labels={{ toDark: nav.themeToDark, toLight: nav.themeToLight }} buttonClassName={liftButton} showLabel />
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
