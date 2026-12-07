"use client";

import { Loader2Icon, StoreIcon, UserRoundIcon } from "lucide-react";
import { useState } from "react";
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from "@/lib/demo-mode";
import { setFlashToast } from "@/lib/flash-toast";
import { HOME_PATH } from "@/lib/session/cookies";
import { signInAction } from "@/lib/session/actions";
import { freshPage } from "@/lib/session/fresh-page";
import { cn } from "@/lib/utils";
import { demo, fill, toasts } from "./content";

type Role = keyof typeof DEMO_ACCOUNTS;

/** One-click sign-in with the published demo accounts (demo mode only). */
export function DemoAccounts({ onRefused, className }: { onRefused: (code: string) => void; className?: string }) {
  const [pending, setPending] = useState<Role | null>(null);

  async function enter(role: Role) {
    if (pending) return;
    setPending(role);
    const answer = await signInAction(DEMO_ACCOUNTS[role].email, DEMO_PASSWORD);
    if (answer.ok) {
      setFlashToast(toasts.signedIn);
      freshPage(HOME_PATH);
      return;
    }
    setPending(null);
    onRefused(answer.code);
  }

  const choices: { role: Role; label: string; hint: string; icon: typeof StoreIcon }[] = [
    { role: "owner", label: demo.owner, hint: demo.ownerHint, icon: StoreIcon },
    { role: "manager", label: demo.manager, hint: demo.managerHint, icon: UserRoundIcon },
  ];

  return (
    <section aria-labelledby="demo-heading" className={cn("rounded-xl border border-primary/25 bg-primary/5 p-4", className)}>
      <h2 id="demo-heading" className="text-sm font-semibold text-foreground">
        {demo.heading}
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">{demo.body}</p>
      <div className="mt-3 grid gap-2">
        {choices.map(({ role, label, hint, icon: Icon }) => (
          <button
            key={role}
            type="button"
            onClick={() => enter(role)}
            disabled={pending !== null}
            aria-busy={pending === role || undefined}
            className="flex min-h-12 items-center gap-3 rounded-lg border border-border bg-background px-3 py-2 text-left outline-none transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-60"
          >
            <span className="grid size-8 shrink-0 place-items-center rounded-md bg-primary/10 text-primary">
              {pending === role ? (
                <Loader2Icon aria-hidden="true" className="size-4 motion-safe:animate-spin" />
              ) : (
                <Icon aria-hidden="true" className="size-4" />
              )}
            </span>
            <span className="flex flex-col">
              <span className="text-sm font-medium text-foreground">{pending === role ? demo.signingIn : label}</span>
              <span className="text-xs text-muted-foreground">{hint}</span>
            </span>
          </button>
        ))}
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        {fill(demo.credentials, { email: DEMO_ACCOUNTS.owner.email, password: DEMO_PASSWORD })}
      </p>
    </section>
  );
}
