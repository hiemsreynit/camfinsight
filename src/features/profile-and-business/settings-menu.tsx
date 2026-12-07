"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BellIcon, BriefcaseIcon, FileTextIcon, LockIcon, PlugIcon, UserIcon, type LucideIcon } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { ALL_ROLES, canSee, rolesFor } from "@/lib/permissions";
import { useCurrentUser, useShellBusiness } from "@/components/layout/use-current-user";
import type { RoleName } from "@/lib/types/authentication";
import { cn } from "@/lib/utils";
import { fill, frame, labels, menu } from "./content";

type Item = { label: string; href: string; icon: LucideIcon; allowed_roles: readonly RoleName[] };
type Group = { label: string; items: Item[] };

const groups: Group[] = [
  {
    label: menu.account,
    items: [
      { label: menu.profile, href: "/settings/profile", icon: UserIcon, allowed_roles: ALL_ROLES },
      { label: menu.security, href: "/settings/security", icon: LockIcon, allowed_roles: ALL_ROLES },
      { label: menu.notifications, href: "/settings/notifications", icon: BellIcon, allowed_roles: ALL_ROLES },
    ],
  },
  {
    label: menu.business,
    items: [
      { label: menu.businessItem, href: "/settings/business", icon: BriefcaseIcon, allowed_roles: rolesFor("business_settings") },
      { label: menu.invoiceTemplate, href: "/settings/invoices", icon: FileTextIcon, allowed_roles: rolesFor("business_settings") },
      { label: menu.integrations, href: "/settings/integrations", icon: PlugIcon, allowed_roles: rolesFor("integrations") },
    ],
  },
];

const isCurrent = (href: string, pathname: string) => pathname === href || pathname.startsWith(`${href}/`);

function MenuLink({ item, pathname }: { item: Item; pathname: string }) {
  const Icon = item.icon;
  const current = isCurrent(item.href, pathname);
  return (
    <Link
      href={item.href}
      aria-current={current ? "page" : undefined}
      className={cn(
        "flex h-10 shrink-0 items-center gap-3 rounded-lg px-3 text-sm whitespace-nowrap outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
        current ? "bg-accent font-medium text-accent-foreground" : "text-sidebar-foreground hover:bg-muted",
      )}
    >
      <Icon aria-hidden="true" className="size-5 shrink-0" />
      {item.label}
    </Link>
  );
}

export function SettingsFrame({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const user = useCurrentUser();
  const business = useShellBusiness();
  const owner = canSee(user, rolesFor("business_settings"));

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-3xl font-semibold">{frame.title}</h1>
        {user === null ? (
          <Skeleton className="mt-2 h-5 w-full max-w-md" />
        ) : (
          <p className="mt-1 text-sm text-muted-foreground">{owner ? fill(frame.subtitleOwner, { business_name: business.business_name }) : frame.subtitleManager}</p>
        )}
      </div>
      <div className="grid min-w-0 items-start gap-6 lg:grid-cols-[15rem_minmax(0,1fr)]">
        <nav aria-label={labels.settingsMenu} className="min-w-0 rounded-xl border bg-card p-2 lg:sticky lg:top-22 lg:p-3">
          <ul className="flex gap-1 overflow-x-auto lg:flex-col lg:gap-5 lg:overflow-visible">
            {groups.map((group) => {
              if (user !== null && !group.items.some((item) => canSee(user, item.allowed_roles))) return null;
              return (
                <li key={group.label} className="flex items-center gap-1 lg:block">
                  <p className="hidden px-3 pb-1 text-xs font-medium text-muted-foreground lg:block">{group.label}</p>
                  <ul className="flex gap-1 lg:flex-col">
                    {group.items.map((item) => {
                      const everyone = item.allowed_roles.length === ALL_ROLES.length;
                      // Not read yet: what depends on the role is a skeleton
                      if (user === null && !everyone) {
                        return (
                          <li key={item.href}>
                            <Skeleton className="h-10 w-32 lg:w-full" />
                          </li>
                        );
                      }
                      if (user !== null && !canSee(user, item.allowed_roles)) return null;
                      return (
                        <li key={item.href}>
                          <MenuLink item={item} pathname={pathname} />
                        </li>
                      );
                    })}
                  </ul>
                </li>
              );
            })}
          </ul>
        </nav>
        <div className="min-w-0">{children}</div>
      </div>
    </div>
  );
}
