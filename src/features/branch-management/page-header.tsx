"use client";

import Link from "next/link";
import { PlusIcon, UserPlusIcon } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { header } from "./content";

export function PageHeader({ page, onInvite }: { page: "branches" | "managers"; onInvite?: (opener: HTMLElement) => void }) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0">
        <h1 tabIndex={-1} className="text-2xl font-semibold outline-none">
          {header.title}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">{header.subtitle}</p>
      </div>
      {page === "branches" ? (
        <Link href="/branches/new" className={cn(buttonVariants(), "h-10 px-4")}>
          <PlusIcon aria-hidden="true" />
          {header.addBranch}
        </Link>
      ) : (
        <Button className="h-10 px-4" onClick={(event) => onInvite?.(event.currentTarget)}>
          <UserPlusIcon aria-hidden="true" />
          {header.inviteManager}
        </Button>
      )}
    </div>
  );
}
