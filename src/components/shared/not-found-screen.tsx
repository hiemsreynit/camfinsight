"use client";

import Link from "next/link";
import { SearchXIcon } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useFocusOnArrival } from "@/lib/use-focus";

export function NotFoundScreen({ title, text, href, linkLabel, level = 1 }: { title: string; text?: string; href: string; linkLabel: string; level?: 1 | 2 }) {
  const root = useFocusOnArrival(level === 2 ? "h2" : "h1");
  const Heading = level === 2 ? "h2" : "h1";
  return (
    <div ref={root} className="flex flex-col items-center gap-3 px-4 py-16 text-center wrap-anywhere">
      <span aria-hidden="true" className="flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
        <SearchXIcon className="size-6" />
      </span>
      <Heading tabIndex={-1} className="text-xl font-semibold outline-none">
        {title}
      </Heading>
      {text ? <p className="max-w-md text-sm text-muted-foreground">{text}</p> : null}
      <Link href={href} className={cn(buttonVariants({ variant: "outline" }), "mt-2 h-10 px-4")}>
        {linkLabel}
      </Link>
    </div>
  );
}
