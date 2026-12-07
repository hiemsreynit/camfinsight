import Link from "next/link";
import { Logo } from "@/components/shared/logo";
import { ThemeToggle } from "@/components/shared/theme-toggle";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { landmarks, nav, siteName } from "./content";
import { NavShell } from "./nav-shell";
import { Container, liftButton, textLink } from "./parts";
import { PhoneMenu } from "./phone-menu";

const themeLabels = { toDark: nav.themeToDark, toLight: nav.themeToLight };

export function SiteNav() {
  return (
    <NavShell>
      <Container>
        <nav aria-label={landmarks.main} className="flex min-h-16 flex-wrap items-center justify-between gap-x-4 gap-y-1 py-1 max-[399px]:gap-x-2 md:gap-x-6">
          <Link href="/#top" aria-label={nav.homeLabel} className={`${textLink} -mx-1 px-1 py-1`}>
            <Logo name={siteName} className="max-[399px]:text-base" />
          </Link>

          <ul className="hidden items-center gap-8 text-sm text-muted-foreground md:flex">
            {nav.links.map((link) => (
              <li key={link.href}>
                <a href={link.href} className={textLink}>
                  {link.label}
                </a>
              </li>
            ))}
          </ul>

          <div className="flex max-w-full items-center gap-2 md:gap-3">
            <div className="hidden md:block">
              <ThemeToggle labels={themeLabels} buttonClassName={liftButton} />
            </div>
            <Link href="/sign-in" className={`${textLink} hidden px-2 py-2 text-sm text-foreground md:block`}>
              {nav.login}
            </Link>
            <Link href="/sign-up" className={cn(buttonVariants(), liftButton, "h-auto! min-h-10 max-w-full min-w-0 shrink! rounded-full px-5 py-1.5 whitespace-normal! max-[399px]:px-4")}>
              {nav.getStarted}
            </Link>
            <PhoneMenu />
          </div>
        </nav>

        <div className="hidden flex-wrap items-center gap-x-6 gap-y-1 pb-3 text-sm text-muted-foreground no-js:max-md:flex">
          {nav.links.map((link) => (
            <a key={link.href} href={link.href} className={`${textLink} py-2`}>
              {link.label}
            </a>
          ))}
          <Link href="/sign-in" className={`${textLink} py-2 text-foreground`}>
            {nav.login}
          </Link>
        </div>
      </Container>
    </NavShell>
  );
}
