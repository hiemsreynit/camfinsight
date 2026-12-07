import { ArrowRightIcon, BarChart3Icon, SendIcon, SparklesIcon, UserPlusIcon, WalletIcon } from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { CountUp } from "./count-up";
import { cta, sectionIds } from "./content";
import { Container, liftButton, MutedHeading } from "./parts";

// Decorative icon tiles that float around the heading from 1024 px
function Tile({ className, children }: { className: string; children: React.ReactNode }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "absolute hidden size-11 items-center justify-center rounded-xl border-2 border-background shadow-lg lg:flex",
        className,
      )}
    >
      {children}
    </span>
  );
}

const chipClass =
  "inline-flex items-center gap-2 rounded-full border bg-card px-3 py-1.5 text-xs font-medium text-card-foreground shadow-sm lg:absolute";

export function Cta() {
  return (
    <section
      id={sectionIds.getStarted}
      aria-labelledby="cta-title"
      data-reveal
      className="scroll-mt-20 border-t bg-card/70"
    >
      <Container className="relative flex flex-col items-center gap-6 py-16 text-center sm:py-20">
        <Tile className="top-20 left-24 -rotate-6 bg-primary text-primary-foreground">
          <SparklesIcon className="size-5" />
        </Tile>
        <Tile className="top-8 left-1/3 bg-highlight text-highlight-foreground">
          <WalletIcon className="size-5" />
        </Tile>
        <Tile className="top-14 right-24 rotate-6 bg-primary text-primary-foreground">
          <BarChart3Icon className="size-5" />
        </Tile>

        <MutedHeading id="cta-title" content={cta.heading} className="text-4xl sm:text-6xl" />
        <p className="max-w-lg text-muted-foreground">{cta.body}</p>
        <Link href="/sign-up" className={cn(buttonVariants(), liftButton, "h-auto! min-h-12 max-w-full rounded-full px-6 py-2 text-base whitespace-normal!")}>
          {cta.button}
          <ArrowRightIcon aria-hidden="true" />
        </Link>

        <div className="flex flex-wrap justify-center gap-3 lg:contents">
          <p className={cn(chipClass, "lg:bottom-24 lg:left-6")}>
            <SendIcon className="size-3.5 text-highlight" aria-hidden="true" />
            {cta.chips.telegram}
          </p>
          <p className={cn(chipClass, "lg:right-6 lg:bottom-28")}>
            <UserPlusIcon className="size-3.5 text-highlight" aria-hidden="true" />
            {cta.chips.invited}
          </p>
        </div>
      </Container>

      <Container>
        <dl className="grid grid-cols-2 gap-y-4 border-t py-10 lg:grid-cols-4">
          {cta.stats.map((stat) => (
            <div
              key={stat.label}
              data-reveal-item
              className="flex flex-col-reverse items-center justify-end gap-2 px-4 py-4 text-center lg:border-l lg:first:border-l-0"
            >
              <dt className="text-sm text-muted-foreground">{stat.label}</dt>
              <dd className="font-numeric text-4xl tracking-tight text-foreground sm:text-5xl">
                <CountUp value={stat.value} />
              </dd>
            </div>
          ))}
        </dl>
      </Container>
    </section>
  );
}
