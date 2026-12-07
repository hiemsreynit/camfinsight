"use client";

import { MoonIcon, SunIcon } from "lucide-react";
import { useEffect, useLayoutEffect } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { applyTheme, currentTheme, readTheme, switchTheme, systemTheme, THEME_KEY } from "@/lib/theme";

export function ThemeToggle({
  labels,
  showLabel = false,
  className,
  buttonClassName,
}: {
  labels: { toDark: string; toLight: string };
  showLabel?: boolean;
  className?: string;
  buttonClassName?: string;
}) {
  useLayoutEffect(() => {
    applyTheme(readTheme() ?? systemTheme());
  }, []);

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onSystemChange = () => {
      if (readTheme() === null) applyTheme(systemTheme());
    };
    // Another tab changed the choice
    const onStorage = (event: StorageEvent) => {
      if (event.key === THEME_KEY || event.key === null) applyTheme(readTheme() ?? systemTheme());
    };
    media.addEventListener("change", onSystemChange);
    window.addEventListener("storage", onStorage);
    return () => {
      media.removeEventListener("change", onSystemChange);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  function toggle(event: React.MouseEvent<HTMLButtonElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    switchTheme(currentTheme() === "dark" ? "light" : "dark", {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    });
  }

  const labelClass = showLabel ? "" : "sr-only";

  return (
    <span className={cn("no-js:hidden", showLabel && "block", className)}>
      <Button
        type="button"
        variant="ghost"
        size={showLabel ? "lg" : "icon-lg"}
        onClick={toggle}
        className={cn(buttonClassName, showLabel && "h-11 w-full justify-start gap-3 px-2 text-base")}
      >
        <MoonIcon aria-hidden="true" className={cn("dark:hidden", !showLabel && "size-5")} />
        <SunIcon aria-hidden="true" className={cn("hidden dark:block", !showLabel && "size-5")} />
        <span className={cn(labelClass, "dark:hidden")}>{labels.toDark}</span>
        <span className={cn(labelClass, "hidden dark:inline")}>{labels.toLight}</span>
      </Button>
    </span>
  );
}
