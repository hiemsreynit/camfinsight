import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeftIcon, ArrowRightIcon } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { articleText, guideArticles, guideBySlug } from "@/features/landing/guide-articles";
import { Container, liftButton, Pill, textLink } from "@/features/landing/parts";
import { cn } from "@/lib/utils";

export function generateStaticParams() {
  return guideArticles.map((guide) => ({ slug: guide.slug }));
}

export async function generateMetadata({ params }: PageProps<"/guides/[slug]">): Promise<Metadata> {
  const guide = guideBySlug((await params).slug);
  if (!guide) return {};
  return { title: `${guide.title} · CamFinSight`, description: guide.intro, openGraph: { title: guide.title, description: guide.intro } };
}

export default async function GuidePage({ params }: PageProps<"/guides/[slug]">) {
  const guide = guideBySlug((await params).slug);
  if (!guide) notFound();
  const next = guideArticles[(guideArticles.indexOf(guide) + 1) % guideArticles.length];
  return (
    <article className="py-12 sm:py-16">
      <Container className="max-w-3xl">
        <Link href="/#guides" className={cn(textLink, "inline-flex min-h-10 items-center gap-2 text-sm font-medium text-muted-foreground")}>
          <ArrowLeftIcon aria-hidden="true" className="size-4" />
          {articleText.back}
        </Link>
        <header className="mt-6 flex flex-col gap-4">
          <p className="flex flex-wrap items-center gap-2 text-xs">
            <Pill>{guide.topic}</Pill>
            <span className="rounded-full border bg-card px-3 py-1 text-muted-foreground">{guide.readTime}</span>
            <time className="text-muted-foreground">{guide.date}</time>
          </p>
          <h1 className="text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">{guide.title}</h1>
          <p className="text-lg leading-8 text-muted-foreground">{guide.intro}</p>
        </header>
        <div className="mt-10 flex flex-col gap-9">
          {guide.sections.map((section) => (
            <section key={section.heading} className="flex flex-col gap-3">
              <h2 className="text-xl font-semibold tracking-tight text-foreground">{section.heading}</h2>
              {section.paragraphs?.map((text) => (
                <p key={text} className="leading-7 text-foreground/85">
                  {text}
                </p>
              ))}
              {section.items ? (
                section.numbered ? (
                  <ol className="flex list-decimal flex-col gap-2 pl-6 leading-7 text-foreground/85 marker:font-semibold marker:text-primary">
                    {section.items.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ol>
                ) : (
                  <ul className="flex list-disc flex-col gap-2 pl-6 leading-7 text-foreground/85 marker:text-primary">
                    {section.items.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                )
              ) : null}
            </section>
          ))}
        </div>
        <div className="mt-12 flex flex-col gap-4 rounded-3xl border bg-card p-6 sm:p-8">
          <p className="text-lg font-medium text-foreground">{guide.closing}</p>
          <div className="flex flex-wrap items-center gap-3">
            <Link href="/sign-up" className={cn(buttonVariants(), liftButton, "h-11 rounded-full px-6")}>
              {articleText.startFree}
            </Link>
            <Link href="/sign-in" className={cn(textLink, "px-2 py-2 text-sm font-medium text-foreground")}>
              {articleText.signIn}
            </Link>
          </div>
        </div>
        <nav aria-label={articleText.next} className="mt-10 border-t pt-6">
          <p className="text-sm text-muted-foreground">{articleText.next}</p>
          <Link href={`/guides/${next.slug}`} className={cn(textLink, "mt-1 inline-flex min-h-10 items-center gap-2 text-lg font-semibold text-foreground")}>
            {next.title}
            <ArrowRightIcon aria-hidden="true" className="size-5" />
          </Link>
        </nav>
      </Container>
    </article>
  );
}
