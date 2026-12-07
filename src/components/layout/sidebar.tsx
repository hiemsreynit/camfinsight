"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDownIcon, PanelLeftIcon, SettingsIcon } from "lucide-react";
import { Logo } from "@/components/shared/logo";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { ALL_ROLES, canSee } from "@/lib/permissions";
import { isSidebarCollapsed, setSidebarCollapsed, subscribeSidebarCollapsed } from "@/lib/sidebar-state";
import type { User } from "@/lib/types/authentication";
import { cn } from "@/lib/utils";
import { DisabledControl } from "./disabled-control";
import { isItemCurrent, nav, settingsHref, type NavItem } from "./nav";
import { shellContent as t } from "./shell-content";

export type SidebarCounts = {
  branches: number;
  managers: number;
  open_invoices: React.ReactNode;
  bank_accounts: number | null;
  uncategorised: number | null;
  bills: number;
  receipts: number;
  reconciliations: number;
};

const rowBase = "flex h-10 items-center gap-3 rounded-lg px-3 text-sm rail:justify-center rail:gap-0 rail:px-0";
const itemBase = `${rowBase} w-full`;
const itemFocus = "outline-none focus-visible:ring-3 focus-visible:ring-ring/50";
const countBadge = "rounded-md bg-card dark:bg-muted px-1.5 py-0.5 font-numeric text-xs tabular-nums text-muted-foreground rail:hidden";

/** An icon's name on hover and focus, only in the rail, where the label isn't on screen */
function RailTip({ label, rail, children }: { label: string; rail: boolean; children: React.ReactElement }) {
  return (
    <Tooltip disabled={!rail}>
      <TooltipTrigger render={children} />
      <TooltipContent side="right" sideOffset={8}>
        {label}
      </TooltipContent>
    </Tooltip>
  );
}

/** Settings at the foot of the sidebar (as in the design): current on every Settings page, for every role */
function SettingsLink({ pathname, onNavigate, rail }: { pathname: string; onNavigate?: () => void; rail: boolean }) {
  const current = pathname === "/settings" || pathname.startsWith("/settings/");
  return (
    <RailTip label={t.settings} rail={rail}>
      <Link
        href={settingsHref}
        onNavigate={onNavigate}
        aria-current={current ? "page" : undefined}
        className={cn(itemBase, itemFocus, current ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground" : "text-sidebar-foreground hover:bg-muted")}
      >
        <SettingsIcon aria-hidden="true" className="size-5 shrink-0" />
        <span className="rail:sr-only">{t.settings}</span>
      </Link>
    </RailTip>
  );
}

type EntryProps = { item: NavItem; counts: SidebarCounts; pathname: string; onNavigate?: () => void; rail: boolean };

function NavLink({ item, counts, pathname, onNavigate, rail, icon = false }: EntryProps & { icon?: boolean }) {
  const current = isItemCurrent(item, pathname);
  const Icon = item.icon;
  return (
    <RailTip label={item.label} rail={rail}>
      <Link
        href={item.href!}
        onNavigate={onNavigate}
        aria-current={current ? "page" : undefined}
        className={cn(itemBase, itemFocus, current ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground" : "text-sidebar-foreground hover:bg-muted")}
      >
        {icon ? <Icon aria-hidden="true" className="size-5 shrink-0" /> : null}
        <span className="min-w-0 flex-1 truncate rail:sr-only">{item.label}</span>
        {item.count === "open_invoices" ? (
          counts.open_invoices
        ) : item.count === "bills" || item.count === "receipts" || item.count === "reconciliations" ? (
          counts[item.count] > 0 ? (<span className={countBadge}>{counts[item.count]}</span>) : null
        ) : item.count && counts[item.count] !== null && !(item.count === "uncategorised" && counts[item.count] === 0) ? (
          <span className={countBadge}>{counts[item.count]}</span>
        ) : null}
      </Link>
    </RailTip>
  );
}

function DisabledChild({ item, counts }: { item: NavItem; counts: SidebarCounts }) {
  const raw = item.count ? counts[item.count] : 0;
  const badge = typeof raw === "number" ? raw : 0;
  return (
    <DisabledControl className={cn(itemBase, "font-normal")}>
      <span className="min-w-0 flex-1 truncate text-left">{item.label}</span>
      {badge > 0 ? <span className={countBadge}>{badge}</span> : null}
    </DisabledControl>
  );
}

function NavGroup({ item, user, counts, pathname, onNavigate, rail }: EntryProps & { user: User | null }) {
  const Icon = item.icon;
  const current = item.children!.some((child) => child.href !== undefined && isItemCurrent(child, pathname));
  const visible = item.children!.filter((child) => (user === null ? child.allowed_roles.length === ALL_ROLES.length : canSee(user, child.allowed_roles)));
  // Closed unless you're in it: only the current group opens, and it closes again when you leave it. Any group still
  // opens on click
  const [open, setOpen] = useState(current);
  const [wasCurrent, setWasCurrent] = useState(current);
  if (current !== wasCurrent) {
    setWasCurrent(current);
    setOpen(current);
  }
  return (
    <li>
      <Collapsible
        open={open && !rail}
        onOpenChange={(next) => {
          if (rail) {
            setSidebarCollapsed(false);
            setOpen(true);
          } else {
            setOpen(next);
          }
        }}
      >
        <RailTip label={item.label} rail={rail}>
          <CollapsibleTrigger
            className={cn(
              "group/trigger cursor-pointer hover:bg-muted",
              itemBase,
              itemFocus,
              "font-medium",
              current ? "text-primary rail:bg-sidebar-accent rail:text-sidebar-accent-foreground" : "text-sidebar-foreground",
            )}
          >
            <Icon aria-hidden="true" className="size-5 shrink-0" />
            <span className="flex-1 text-left rail:sr-only">{item.label}</span>
            <ChevronDownIcon aria-hidden="true" className="size-4 text-muted-foreground transition-transform group-data-panel-open/trigger:rotate-180 motion-reduce:transition-none rail:hidden" />
          </CollapsibleTrigger>
        </RailTip>
        <CollapsibleContent className="h-(--collapsible-panel-height) overflow-hidden transition-[height] duration-200 ease-out data-ending-style:h-0 data-starting-style:h-0 motion-reduce:transition-none rail:hidden">
          <ul className="ml-5 flex flex-col gap-0.5 border-l py-1 pr-1 pl-3">
            {visible.map((child) => (
              <li key={child.label}>
                {child.href ? <NavLink item={child} counts={counts} pathname={pathname} onNavigate={onNavigate} rail={false} /> : <DisabledChild item={child} counts={counts} />}
              </li>
            ))}
          </ul>
        </CollapsibleContent>
      </Collapsible>
    </li>
  );
}

function NavEntry({ user, ...entry }: EntryProps & { user: User | null }) {
  const { item, rail } = entry;
  const Icon = item.icon;
  if (item.children) {
    if (!canSee(user, item.allowed_roles)) {
      return user === null ? <Skeleton className="h-10 w-full rounded-lg" /> : null;
    }
    return <NavGroup {...entry} user={user} />;
  }
  if (item.hrefFor) {
    if (user === null) return <li><Skeleton className="h-10 w-full rounded-lg" /></li>;
    if (!canSee(user, item.allowed_roles)) return null;
    return (
      <li>
        <NavLink {...entry} item={{ ...item, href: item.hrefFor(user) }} icon />
      </li>
    );
  }
  // An item that doesn't depend on the role shows before the user is read; one that does, only to its roles
  if (user !== null && !canSee(user, item.allowed_roles)) return null;
  if (item.href) {
    return (
      <li>
        <NavLink {...entry} icon />
      </li>
    );
  }
  return (
    <li>
      <RailTip label={item.label} rail={rail}>
        <DisabledControl className={cn(itemBase, "font-normal")}>
          <Icon aria-hidden="true" className="size-5 shrink-0" />
          <span className="flex-1 text-left rail:sr-only">{item.label}</span>
          {item.chevron ? <ChevronDownIcon aria-hidden="true" className="size-4 rail:hidden" /> : null}
        </DisabledControl>
      </RailTip>
    </li>
  );
}

export function Sidebar({
  user,
  counts,
  onNavigate,
  inSheet = false,
}: {
  user: User | null;
  counts: SidebarCounts;
  onNavigate?: () => void;
  /** In the phone sheet, whose own close button takes the collapse button's corner and which has no rail */
  inSheet?: boolean;
}) {
  const pathname = usePathname();
  const collapsed = useSyncExternalStore(subscribeSidebarCollapsed, isSidebarCollapsed, () => false);
  const rail = collapsed && !inSheet;
  return (
    <TooltipProvider>
      <div data-slot="sidebar" className="flex h-full flex-col bg-sidebar text-sidebar-foreground">
        <div className="flex h-16 shrink-0 items-center justify-between px-5 rail:justify-center rail:px-0">
          <Link href="/dashboard" onNavigate={onNavigate} className={cn("rounded-md rail:hidden", itemFocus)}>
            <Logo name={t.product} />
          </Link>
          {inSheet ? null : (
            <RailTip label={t.expand} rail={rail}>
              <Button variant="ghost" size="icon" aria-label={rail ? t.expand : t.collapse} onClick={() => setSidebarCollapsed(!rail)} className="size-10 shrink-0 text-muted-foreground">
                <PanelLeftIcon aria-hidden="true" className="size-5" />
              </Button>
            </RailTip>
          )}
        </div>
        <nav className="flex-1 overflow-y-auto px-3 pb-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {nav.map((group) => (
            <div key={group.section} className="mt-4 first:mt-0">
              <p className="px-3 pb-1 text-sm font-medium text-muted-foreground rail:hidden">{group.section}</p>
              <ul className="flex flex-col gap-0.5">
                {group.items.map((item) => (
                  <NavEntry key={item.label} item={item} user={user} counts={counts} pathname={pathname} onNavigate={onNavigate} rail={rail} />
                ))}
              </ul>
            </div>
          ))}
        </nav>
        <div className="shrink-0 border-t p-3">
          <SettingsLink pathname={pathname} onNavigate={onNavigate} rail={rail} />
        </div>
      </div>
    </TooltipProvider>
  );
}
