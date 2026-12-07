// Shared looks of the authentication screens, so every screen reads the same
export const headingClass = "text-3xl font-semibold tracking-tight text-foreground";
export const subheadingClass = "mt-2 text-base text-muted-foreground";
export const linkClass =
  "rounded-sm font-medium text-primary dark:text-accent-foreground underline-offset-4 outline-none hover:underline focus-visible:underline focus-visible:ring-3 focus-visible:ring-ring/50";
/** A link that stands on its own line or in a row of its own: at least 40 px high (`ui-components.md`) */
export const touchLinkClass = "inline-flex min-h-10 items-center";
/** A link inside a sentence: its hit area grows without moving the text */
export const inlineLinkClass = "py-2.5";
/** A link that can't be followed right now (while a submit is pending) */
export const mutedLinkClass = "pointer-events-none text-muted-foreground";
