import { ArrowRightIcon } from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { hero, sectionIds } from "./content";
import { FloatingCards } from "./floating-cards";
import { Container, Illustration, liftButton, MutedHeading, StrongText } from "./parts";

export function Hero() {
  return (
    <section id={sectionIds.top} className="relative overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-40 -right-40 size-[36rem] rounded-full bg-highlight/10 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(var(--border)_1px,transparent_1px)] [mask-image:radial-gradient(ellipse_70%_60%_at_65%_40%,black,transparent)] bg-[size:24px_24px] opacity-70"
      />
      <Container className="relative grid items-center gap-12 py-12 sm:py-16 lg:grid-cols-[1.15fr_1fr] lg:py-24">
        <div className="flex min-w-0 flex-col items-start gap-6">
          <p className="landing-rise inline-flex items-center gap-2 rounded-full border bg-card py-1 pr-3 pl-1 text-sm text-foreground">
            <span className="shrink-0 rounded-full bg-highlight px-2 py-0.5 text-xs font-medium whitespace-nowrap text-highlight-foreground">
              {hero.badge}
            </span>
            {hero.badgeText}
          </p>

          <MutedHeading
            as="h1"
            content={hero.headline}
            className="landing-rise max-w-xl text-4xl leading-[1.1] [--landing-delay:80ms] sm:text-5xl xl:text-6xl"
          />

          <p className="landing-rise max-w-md text-base text-muted-foreground [--landing-delay:160ms] sm:text-lg">
            {hero.subhead}
          </p>

          <div className="landing-rise flex flex-wrap gap-3 [--landing-delay:240ms]">
            <Link href="/sign-up" className={cn(buttonVariants(), liftButton, "h-auto! min-h-12 max-w-full rounded-full px-6 py-2 text-base whitespace-normal!")}>
              {hero.primaryCta}
              <ArrowRightIcon aria-hidden="true" />
            </Link>
            <a
              href="#features"
              className={cn(buttonVariants({ variant: "outline" }), liftButton, "h-auto! min-h-12 max-w-full rounded-full px-6 py-2 text-base whitespace-normal!")}
            >
              {hero.secondaryCta}
            </a>
          </div>

          <p className="landing-rise text-sm text-muted-foreground [--landing-delay:320ms]">
            <StrongText text={hero.proof.text} strong={hero.proof.strong} />
          </p>
        </div>

        <div className="relative mx-auto w-full max-w-md px-6 sm:px-0 lg:max-w-lg">
          <div className="landing-fade relative mx-auto w-[70%] sm:w-[62%] lg:w-[20.75rem]">
            <Illustration
              content={hero.illustration}
              variant="bare"
              preload
              sizes="(min-width: 1024px) 20.75rem, 70vw"
            />
          </div>
          <FloatingCards />
        </div>
      </Container>
    </section>
  );
}
