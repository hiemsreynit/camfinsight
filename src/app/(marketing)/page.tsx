import type { Metadata } from "next";
import { pageMetadata } from "@/features/landing/content";
import { Cta } from "@/features/landing/cta";
import { Features } from "@/features/landing/features";
import { Guides } from "@/features/landing/guides";
import { Hero } from "@/features/landing/hero";
import { IntegrationsStrip } from "@/features/landing/integrations-strip";
import { OnYourPhone } from "@/features/landing/on-your-phone";
import { RevealController } from "@/features/landing/reveal-controller";
import { Roles } from "@/features/landing/roles";

export const metadata: Metadata = {
  title: pageMetadata.title,
  description: pageMetadata.description,
  openGraph: { title: pageMetadata.title, description: pageMetadata.description },
};

export default function LandingPage() {
  return (
    <>
      <Hero />
      <IntegrationsStrip />
      <Features />
      <Roles />
      <OnYourPhone />
      <Guides />
      <Cta />
      <RevealController />
    </>
  );
}
