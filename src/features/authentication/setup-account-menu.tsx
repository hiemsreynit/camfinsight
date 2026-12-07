"use client";

import { ChevronDownIcon, LogOutIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { UserAvatar } from "@/components/shared/user-avatar";
import { setFlashToast } from "@/lib/flash-toast";
import { endSessionAction } from "@/lib/session/actions";
import { SIGN_IN_PATH } from "@/lib/session/cookies";
import { freshPage } from "@/lib/session/fresh-page";
import { businessSetup, toasts } from "./content";

/**
 * Who is signed in while the business is being set up, and the way out. There is no app to go to yet, so the menu has the one
 * thing a person here may need: sign out (to use another account, or to stop for now).
 */
export function SetupAccountMenu({ userName, picture }: { userName: string; picture?: string | null }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" className="h-10 gap-2.5" />}>
        <UserAvatar name={userName} picture={picture} />
        <span className="sr-only flex-col text-left md:not-sr-only md:flex">
          <span className="text-sm leading-tight font-medium">{userName}</span>
          <span className="text-xs leading-tight text-muted-foreground">{businessSetup.ownerRole}</span>
        </span>
        <ChevronDownIcon aria-hidden="true" className="hidden size-4 text-muted-foreground md:block" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-44">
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
          {businessSetup.signOut}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
