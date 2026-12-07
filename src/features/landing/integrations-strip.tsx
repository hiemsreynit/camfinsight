import Image from "next/image";
import { integrations, sectionIds } from "./content";
import { Container } from "./parts";

const LOGO_DIR = "/landing/integrations";

function Wordmark({
  file,
  name,
  width,
  height,
}: {
  file: string;
  name: string;
  width: number;
  height: number;
}) {
  return (
    <>
      <Image
        src={`${LOGO_DIR}/${file}.svg`}
        alt=""
        width={width}
        height={height}
        unoptimized
        className="dark:hidden"
      />
      <Image
        src={`${LOGO_DIR}/${file}-dark.svg`}
        alt=""
        width={width}
        height={height}
        unoptimized
        className="hidden dark:block"
      />
      <span className="sr-only">{name}</span>
    </>
  );
}

// Telegram's logo is the mark alone, so its name is set as text beside it
const logos: Record<(typeof integrations.items)[number], React.ReactNode> = {
  Shopify: <Wordmark file="shopify" name="Shopify" width={115} height={36} />,
  WeBill365: <Wordmark file="webill365" name="WeBill365" width={143} height={24} />,
  Telegram: (
    <span className="flex items-center gap-2 text-xl font-semibold text-foreground">
      <Image src={`${LOGO_DIR}/telegram.svg`} alt="" width={32} height={32} unoptimized />
      Telegram
    </span>
  ),
};

export function IntegrationsStrip() {
  return (
    <section
      id={sectionIds.integrations}
      aria-labelledby="integrations-title"
      data-reveal
      className="scroll-mt-20 py-12"
    >
      <Container className="flex flex-col items-center gap-6">
        <h2 id="integrations-title" className="text-center text-sm font-normal text-muted-foreground">
          {integrations.title}
        </h2>
        <ul className="flex flex-wrap items-center justify-center gap-x-10 gap-y-4">
          {integrations.items.map((name) => (
            <li key={name} data-reveal-item className="flex items-center">
              {logos[name]}
            </li>
          ))}
        </ul>
      </Container>
    </section>
  );
}
