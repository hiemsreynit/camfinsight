import {
  BarChart3Icon,
  CalendarDaysIcon,
  CameraIcon,
  CircleCheckIcon,
  FileTextIcon,
  LayersIcon,
  SparklesIcon,
  type LucideIcon,
} from "lucide-react";
import Image from "next/image";
import { cn } from "@/lib/utils";
import type { IconName, Illustration as IllustrationContent, MutedText } from "./content";

/** Buttons and button-styled links: lift 2 px on hover and on keyboard focus. */
export const liftButton =
  "duration-200 ease-out motion-reduce:transition-none motion-reduce:duration-0 pointer-fine:hover:-translate-y-0.5 pointer-fine:hover:shadow-md focus-visible:-translate-y-0.5 focus-visible:shadow-md";

/** Cards: lift 4 px on hover only. Cards are not interactive and take no tab stop. */
export const liftCard =
  "transition-[translate,box-shadow] duration-200 ease-out motion-reduce:transition-none motion-reduce:duration-0 pointer-fine:hover:-translate-y-1 pointer-fine:hover:shadow-lg";

/** Text links: change color and underline on hover and on keyboard focus, never lift. */
export const textLink =
  "rounded-sm underline-offset-4 outline-none transition-colors duration-200 motion-reduce:transition-none motion-reduce:duration-0 hover:text-foreground hover:underline focus-visible:text-foreground focus-visible:underline focus-visible:ring-3 focus-visible:ring-ring/50";

export const pointIcons: Record<IconName, LucideIcon> = {
  camera: CameraIcon,
  layers: LayersIcon,
  check: CircleCheckIcon,
  calendar: CalendarDaysIcon,
  chart: BarChart3Icon,
  sparkles: SparklesIcon,
  file: FileTextIcon,
};

export function Container({ className, ...props }: React.ComponentProps<"div">) {
  return <div className={cn("mx-auto w-full max-w-6xl px-4 sm:px-6", className)} {...props} />;
}

export function Pill({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-2 rounded-full border bg-card px-3 py-1 text-xs font-medium text-foreground",
        className,
      )}
    >
      <span className="size-1.5 rounded-full bg-primary" aria-hidden="true" />
      {children}
    </span>
  );
}

export function MutedHeading({
  content,
  as: Tag = "h2",
  id,
  className,
}: {
  content: MutedText;
  as?: "h1" | "h2";
  id?: string;
  className?: string;
}) {
  const { text, muted } = content;
  const split = text.lastIndexOf(muted);
  return (
    <Tag id={id} className={cn("font-semibold tracking-tight text-balance text-foreground", className)}>
      {split === -1 ? (
        text
      ) : (
        <>
          {text.slice(0, split)}
          <span className="block text-muted-foreground">{text.slice(split)}</span>
        </>
      )}
    </Tag>
  );
}

// A line of text with one phrase in strong type (the hero's proof line)
export function StrongText({ text, strong, className }: { text: string; strong: string; className?: string }) {
  const at = text.indexOf(strong);
  if (at === -1) return <span className={className}>{text}</span>;
  return (
    <span className={className}>
      {text.slice(0, at)}
      <strong className="font-semibold text-foreground">{strong}</strong>
      {text.slice(at + strong.length)}
    </span>
  );
}

export function Illustration({
  content,
  variant,
  sizes,
  preload = false,
  className,
  imageClassName,
}: {
  content: IllustrationContent;
  variant: "framed" | "bare";
  sizes: string;
  preload?: boolean;
  className?: string;
  imageClassName?: string;
}) {
  return (
    <div
      data-illustration={variant}
      className={cn(
        "text-sm text-foreground",
        variant === "framed" && "overflow-hidden rounded-2xl border bg-card",
        className,
      )}
    >
      <Image
        src={content.src}
        alt={content.alt}
        width={content.width}
        height={content.height}
        sizes={sizes}
        preload={preload}
        loading={preload ? undefined : "lazy"}
        className={cn("h-auto w-full", imageClassName)}
      />
    </div>
  );
}
