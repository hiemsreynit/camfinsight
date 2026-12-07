import { Building2Icon, CheckIcon, UserIcon, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { roles, sectionIds } from "./content";
import { Container, liftCard, MutedHeading, Pill } from "./parts";

type RoleCard = {
  title: string;
  figure: string;
  figureLabel: string;
  body: string;
  points: string[];
  badge?: string;
};

function Card({ role, icon: Icon, featured = false }: { role: RoleCard; icon: LucideIcon; featured?: boolean }) {
  return (
    <article
      data-reveal-item
      className={cn(
        "flex flex-col gap-6 rounded-3xl border p-6 sm:p-8",
        featured
          ? "border-transparent bg-primary text-primary-foreground shadow-xl"
          : "bg-card text-card-foreground",
        liftCard,
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <span
          className={cn(
            "flex size-10 items-center justify-center rounded-xl",
            featured ? "bg-primary-foreground/15" : "bg-primary text-primary-foreground",
          )}
        >
          <Icon className="size-5" aria-hidden="true" />
        </span>
        {role.badge && (
          <span className="rounded-full bg-highlight px-2.5 py-0.5 text-xs font-medium text-highlight-foreground">
            {role.badge}
          </span>
        )}
      </div>
      <h3 className="text-sm font-medium">{role.title}</h3>
      <p className="flex flex-wrap items-baseline gap-x-2">
        <span className="font-numeric text-5xl tracking-tight">{role.figure}</span>
        <span className={cn("text-sm", !featured && "text-muted-foreground")}>{role.figureLabel}</span>
      </p>
      <p className={cn("max-w-md text-sm", !featured && "text-muted-foreground")}>{role.body}</p>
      <ul
        className={cn(
          "flex flex-col gap-3 border-t pt-6 text-sm",
          featured ? "border-primary-foreground/20" : "border-border",
        )}
      >
        {role.points.map((point) => (
          <li key={point} className="flex items-start gap-3">
            <span
              className={cn(
                "mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full",
                featured ? "bg-primary-foreground/20" : "bg-muted",
              )}
            >
              <CheckIcon className="size-2.5" aria-hidden="true" />
            </span>
            {point}
          </li>
        ))}
      </ul>
    </article>
  );
}

export function Roles() {
  return (
    <section
      id={sectionIds.roles}
      aria-labelledby="roles-title"
      data-reveal
      className="scroll-mt-20 border-y bg-card/70 py-16 sm:py-20"
    >
      <Container className="flex flex-col gap-10 sm:gap-12">
        <div className="flex flex-col items-start gap-5">
          <Pill>{roles.pill}</Pill>
          <MutedHeading
            id="roles-title"
            content={roles.heading}
            className="max-w-4xl text-3xl sm:text-5xl"
          />
        </div>
        <div className="grid gap-6 md:grid-cols-2">
          <Card role={roles.manager} icon={UserIcon} />
          <Card role={roles.owner} icon={Building2Icon} featured />
        </div>
      </Container>
    </section>
  );
}
