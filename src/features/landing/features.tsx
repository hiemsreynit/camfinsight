import { cn } from "@/lib/utils";
import { features, sectionIds } from "./content";
import { Container, Illustration, liftCard, MutedHeading, Pill, pointIcons } from "./parts";

export function Features() {
  return (
    <section
      id={sectionIds.features}
      aria-labelledby="features-title"
      data-reveal
      className="scroll-mt-20 py-16 sm:py-20"
    >
      <Container className="flex flex-col items-center gap-12 sm:gap-14">
        <div className="flex max-w-2xl flex-col items-center gap-4 text-center">
          <Pill>{features.pill}</Pill>
          <MutedHeading id="features-title" content={features.heading} className="text-3xl sm:text-4xl" />
          <p className="text-muted-foreground">{features.subhead}</p>
        </div>

        <ol className="flex w-full max-w-5xl flex-col gap-6">
          {features.items.map((item, index) => (
            <li
              key={item.number}
              data-reveal-item
              className={cn(
                "grid items-center gap-8 rounded-3xl border bg-card p-5 sm:p-10 md:grid-cols-2",
                liftCard,
              )}
            >
              <div className="flex flex-col items-start gap-5">
                <span className="font-numeric rounded-full bg-accent px-2.5 py-0.5 text-xs text-accent-foreground">
                  {item.number}
                </span>
                <h3 className="text-2xl font-semibold tracking-tight text-balance text-foreground">{item.title}</h3>
                <p className="text-muted-foreground">{item.body}</p>
                <ul className="flex flex-col gap-3">
                  {item.points.map((point) => {
                    const Icon = pointIcons[point.icon];
                    return (
                      <li key={point.text} className="flex items-start gap-3 text-sm text-foreground">
                        <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-md bg-muted">
                          <Icon className="size-3" aria-hidden="true" />
                        </span>
                        {point.text}
                      </li>
                    );
                  })}
                </ul>
              </div>
              <Illustration
                content={item.illustration}
                variant="framed"
                sizes="(min-width: 1024px) 28rem, (min-width: 768px) 40vw, 90vw"
                className={cn(index % 2 === 1 && "md:-order-1")}
              />
            </li>
          ))}
        </ol>
      </Container>
    </section>
  );
}
