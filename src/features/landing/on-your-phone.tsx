import { onYourPhone, sectionIds } from "./content";
import { Container, MutedHeading, Pill } from "./parts";
import { PhoneStage } from "./phone-rise";

export function OnYourPhone() {
  return (
    <section
      id={sectionIds.onYourPhone}
      aria-labelledby="on-your-phone-title"
      className="scroll-mt-20 overflow-clip py-16 sm:py-20"
    >
      <Container className="flex flex-col items-center gap-10 sm:gap-12">
        <div data-reveal className="flex max-w-2xl flex-col items-center gap-4 text-center">
          <Pill>{onYourPhone.pill}</Pill>
          <MutedHeading id="on-your-phone-title" content={onYourPhone.heading} className="text-3xl sm:text-5xl" />
          <p className="text-muted-foreground">{onYourPhone.body}</p>
        </div>
        <PhoneStage />
      </Container>
    </section>
  );
}
