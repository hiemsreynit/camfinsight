"use client";

import { toasts } from "@/features/authentication/content";
import { setFlashToast } from "@/lib/flash-toast";
import { usePathname, useRouter } from "next/navigation";
import { ChevronDownIcon, LogOutIcon, RepeatIcon, UserIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { UserAvatar } from "@/components/shared/user-avatar";
import { endSessionAction } from "@/lib/session/actions";
import { SIGN_IN_PATH } from "@/lib/session/cookies";
import { freshPage } from "@/lib/session/fresh-page";
import type { User } from "@/lib/types/authentication";
import { settingsHref } from "./nav";
import { shellContent as t } from "./shell-content";

/** `demo`: the app runs on sample data; the menu switches to the other demo role */
export function OwnerMenu({ user, demo = false }: { user: User; demo?: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const role = user.role_name === "BUSINESS_OWNER" ? t.businessOwner : t.branchManager;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" className="h-10 gap-2.5" />}>
        <UserAvatar name={user.user_name} picture={user.profile_picture} />
        <span className="sr-only flex-col text-left md:not-sr-only md:flex">
          <span className="text-sm leading-tight font-medium">{user.user_name}</span>
          <span className="text-xs leading-tight text-muted-foreground">{role}</span>
        </span>
        <ChevronDownIcon aria-hidden="true" className="hidden size-4 text-muted-foreground md:block" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-44">
        <DropdownMenuItem className="h-10" onClick={() => {
            if (pathname !== settingsHref) router.push(settingsHref);
          }}>
          <UserIcon aria-hidden="true" />
          {t.myProfile}
        </DropdownMenuItem>
        {demo ? (
          <DropdownMenuItem
            className="h-10"
            onClick={() => freshPage(user.role_name === "BUSINESS_OWNER" ? "/demo?role=manager" : "/demo?role=owner")}
          >
            <RepeatIcon aria-hidden="true" />
            {user.role_name === "BUSINESS_OWNER" ? t.demoViewAsManager : t.demoViewAsOwner}
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuItem
          className="h-10"
          onClick={() => {
            void endSessionAction().finally(() => {
              setFlashToast(toasts.signedOut);
              freshPage(SIGN_IN_PATH);
            });
          }}
        >
          <LogOutIcon aria-hidden="true" />
          {t.signOut}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
