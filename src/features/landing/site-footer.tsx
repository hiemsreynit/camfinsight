import { ArrowUpRightIcon } from "lucide-react";
import Link from "next/link";
import { Logo } from "@/components/shared/logo";
import { footer, landmarks, siteName } from "./content";
import { Container, textLink } from "./parts";

function FooterLink({ label, href }: { label: string; href: string }) {
  const className = `${textLink} inline-block py-1 text-sm text-foreground md:text-base`;
  return href.startsWith("/") ? (
    <Link href={href} className={className}>
      {label}
    </Link>
  ) : (
    <a href={href} className={className}>
      {label}
    </a>
  );
}

const WORDMARK = { width: 1000, height: 122, baseline: 123, fontSize: 149 };

export function SiteFooter() {
  return (
    <footer className="overflow-hidden border-t bg-card">
      <Container className="grid gap-10 pt-14 pb-10 md:grid-cols-[1fr_auto] md:gap-24">
        <div className="flex flex-col items-start gap-4">
          <Logo name={siteName} />
          <p className="max-w-64 text-sm text-muted-foreground">{footer.tagline}</p>
        </div>
        <nav aria-label={landmarks.footer} className="grid grid-cols-2 gap-x-8 gap-y-8 sm:grid-cols-3 md:gap-x-16">
          {footer.columns.map((column) => (
            <div key={column.title} className="flex flex-col gap-3">
              <h2 className="text-sm font-normal text-muted-foreground">{column.title}</h2>
              <ul className="flex flex-col">
                {column.links.map((link) => (
                  <li key={link.label}>
                    <FooterLink label={link.label} href={link.href} />
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
      </Container>

      <Container>
        <div className="flex flex-wrap items-center justify-between gap-4 border-t py-6 text-sm">
          <p className="text-muted-foreground">{footer.copyright}</p>
          <a href="#top" className={`${textLink} inline-flex items-center gap-1 py-1 text-foreground`}>
            {footer.backToTop}
            <ArrowUpRightIcon className="size-4" aria-hidden="true" />
          </a>
        </div>
      </Container>

      <div className="relative">
        <svg
          aria-hidden="true"
          focusable="false"
          viewBox={`0 0 ${WORDMARK.width} ${WORDMARK.height}`}
          className="mx-auto mt-2 block h-auto w-[min(calc((100%-2rem)*1.05),calc(100%-0.5rem))] text-foreground sm:w-[min(calc((100%-3rem)*1.05),72.45rem,calc(100%-0.5rem))] print:hidden"
        >
          <text
            x="0"
            y={WORDMARK.baseline}
            textLength={WORDMARK.width}
            lengthAdjust="spacingAndGlyphs"
            fontSize={WORDMARK.fontSize}
            fill="currentColor"
            className="font-heading font-semibold [fill-opacity:0.06] dark:[fill-opacity:0.08]"
          >
            {footer.wordmark}
          </text>
        </svg>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 backdrop-blur-[3px] [mask-image:linear-gradient(to_top,black,transparent)] print:hidden"
        />
      </div>
    </footer>
  );
}
