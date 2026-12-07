import Image from "next/image";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { guides, sectionIds } from "./content";
import { Container, liftCard, MutedHeading, Pill } from "./parts";

export function Guides() {
  return (
    <section
      id={sectionIds.guides}
      aria-labelledby="guides-title"
      data-reveal
      className="scroll-mt-20 py-16 sm:py-20"
    >
      <Container className="flex flex-col gap-10 sm:gap-12">
        <div className="mx-auto flex max-w-xl flex-col items-center gap-4 text-center">
          <Pill>{guides.pill}</Pill>
          <MutedHeading id="guides-title" content={guides.heading} className="text-3xl sm:text-4xl" />
          <p className="text-muted-foreground">{guides.body}</p>
        </div>
        <ul className="grid gap-6 md:grid-cols-3">
          {guides.cards.map((card) => (
            <li key={card.id} data-reveal-item>
              <article
                className={cn("relative flex h-full flex-col gap-4 overflow-hidden rounded-3xl border bg-card p-2.5", liftCard)}
              >
                <div className="relative aspect-724/540">
                  <Image
                    src={card.thumbnail.src}
                    alt=""
                    width={card.thumbnail.width}
                    height={card.thumbnail.height}
                    sizes="(min-width: 1152px) 22rem, (min-width: 768px) 30vw, 92vw"
                    loading="lazy"
                    className="h-auto w-full"
                  />
                  <p className="absolute top-0 left-0 flex flex-wrap gap-2 p-3 text-xs">
                    <span className="rounded-full bg-card px-3 py-1 font-semibold text-accent-foreground">
                      {card.topic}
                    </span>
                    <span className="rounded-full bg-card px-3 py-1 text-muted-foreground">{card.readTime}</span>
                  </p>
                </div>
                <div className="flex flex-col gap-1 px-2.5 pb-2.5">
                  <h3 className="text-lg font-semibold tracking-tight text-foreground">
                    {/* The whole card opens the guide: the link stretches over it, and is the only tab stop */}
                    <Link
                      href={`/guides/${card.slug}`}
                      className="rounded-md outline-none after:absolute after:inset-0 after:rounded-3xl focus-visible:after:ring-3 focus-visible:after:ring-ring/50"
                    >
                      {card.title}
                    </Link>
                  </h3>
                  <p className="text-sm text-muted-foreground">{card.date}</p>
                </div>
              </article>
            </li>
          ))}
        </ul>
      </Container>
    </section>
  );
}
