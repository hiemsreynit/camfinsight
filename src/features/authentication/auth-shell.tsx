import Link from "next/link";
import Image from "next/image";
import { Logo } from "@/components/shared/logo";
import { ThemeToggle } from "@/components/shared/theme-toggle";
import { cn } from "@/lib/utils";
import { leftPanel, product, themeLabels } from "./content";
import { Fresh } from "@/components/shared/fresh";
import { FlashToast } from "@/components/layout/flash-toast";
import { shellContent } from "@/components/layout/shell-content";
import { Toaster } from "@/components/shared/toaster";

function LogoLink() {
  return (
    <Link
      href="/"
      aria-label={product.homeLabel}
      className="-mx-1 rounded-md px-1 py-2 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <Logo name={product.name} />
    </Link>
  );
}

function ThemeSwitch() {
  return <ThemeToggle labels={themeLabels} buttonClassName="size-10" />;
}

function LeftPanel({ copy }: { copy: keyof typeof leftPanel }) {
  const { heading, body } = leftPanel[copy];
  return (
    <aside
      data-left-panel
      className="relative hidden overflow-hidden bg-primary text-white [container-type:size] lg:sticky lg:top-0 lg:block lg:h-svh lg:w-[56%] lg:shrink-0"
    >
      <Image
        src="/auth/panel-background.png"
        alt=""
        fill
        priority
        sizes="(min-width: 1024px) 56vw, 0px"
        className="object-cover"
      />
      <div className="absolute top-1/2 left-1/2 aspect-[690/794] w-[min(71.4cqw,78.2cqh)] -translate-x-1/2 -translate-y-1/2">
        <Image
          data-panel-cards
          src="/auth/panel-cards.png"
          alt=""
          width={1380}
          height={1389}
          priority
          sizes="(min-width: 1024px) 40vw, 0px"
          className="absolute inset-x-0 top-0 h-auto w-full"
        />
        <div className="absolute inset-x-0 top-[84.2%] text-center">
          <p className="mx-auto max-w-[64%] text-[clamp(1.25rem,3.1cqw,1.875rem)] leading-tight font-semibold text-balance">{heading}</p>
          <p className="mx-auto mt-[3%] max-w-[76%] text-[clamp(0.8125rem,1.65cqw,1rem)] leading-normal text-white/80 text-pretty">{body}</p>
        </div>
      </div>
    </aside>
  );
}

type PanelShell = {
  layout: "panel";
  panel: keyof typeof leftPanel;
  /** A shorter page (less padding, a wider card) for a form that should fit a laptop screen without scrolling */
  compact?: boolean;
};
type SingleShell = {
  layout: "single";
  /** Setup's card is 760 px wide, the others 520 px */
  wide?: boolean;
  /** At the left of the top bar, after the logo (the owner chip) */
  topStart?: React.ReactNode;
  /** At the right of the top bar, before the toggle */
  topEnd?: React.ReactNode;
  /** At the far right of the top bar, after the toggle (the signed-in person's menu) */
  account?: React.ReactNode;
  bare?: boolean;
  /** Less padding above and below the content, for a form that should fit a laptop screen without scrolling */
  tight?: boolean;
};

/** Every authentication screen can show toasts, and the one a previous page left for it (`lib/flash-toast.ts`) */
export function AuthShell(props: (PanelShell | SingleShell) & { children: React.ReactNode }) {
  return (
    <Toaster closeLabel={shellContent.close}>
      <FlashToast />
      <AuthLayout {...props} />
    </Toaster>
  );
}

function AuthLayout(props: (PanelShell | SingleShell) & { children: React.ReactNode }) {
  if (props.layout === "panel") {
    return (
      <div className="flex min-h-svh flex-1 flex-col lg:flex-row">
        <LeftPanel copy={props.panel} />
        <div className="flex min-w-0 flex-1 flex-col">
          <header className={cn("flex items-center justify-between gap-4 px-4 sm:px-10", props.compact ? "pt-3 lg:pt-4" : "pt-6 lg:pt-8")}>
            <LogoLink />
            <ThemeSwitch />
          </header>
          <main
            id="main"
            tabIndex={-1}
            className={cn("flex flex-1 items-center justify-center px-4 outline-none sm:px-10", props.compact ? "py-3" : "py-10")}
          >
            <div className={cn("w-full", props.compact ? "max-w-120" : "max-w-100")}>
              <Fresh>{props.children}</Fresh>
            </div>
          </main>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-svh flex-1 flex-col bg-background">
      <header className="flex min-h-16 items-center justify-between gap-4 border-b bg-background px-4 py-2 sm:px-10">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-2 sm:gap-x-6">
          {props.bare ? <Logo name={product.name} /> : <LogoLink />}
          {props.topStart}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {props.topEnd}
          {props.bare ? null : <ThemeSwitch />}
          {props.account}
        </div>
      </header>
      <main id="main" tabIndex={-1} className={cn("flex flex-1 flex-col items-center px-4 outline-none", props.tight ? "py-5 sm:py-6" : "py-8 sm:py-14")}>
        <div className={cn("w-full", props.wide ? "max-w-190" : "max-w-130")}>
          <Fresh>{props.children}</Fresh>
        </div>
      </main>
    </div>
  );
}

/** The bordered card of the single-column screens */
export function AuthCard({ className, ...props }: React.ComponentProps<"div">) {
  return <div className={cn("rounded-xl border bg-card p-5 sm:p-8", className)} {...props} />;
}
