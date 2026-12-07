---
name: add-shared-component
description: Add a reusable UI piece to web-ui - a shadcn/base-ui primitive in components/ui or an app-level component in components/shared. Use when the same markup is needed in more than one feature, or when a design needs a primitive that is not in src/components/ui yet.
---

# Add a shared component

First decide where it goes.

| Need | Place |
|---|---|
| Generic primitive (button, select, dialog, tabs, ...) | `src/components/ui/` via shadcn |
| App-level piece used by 2+ features (badge, card, field, notice) | `src/components/shared/` |
| Used by one feature only | Keep it in `src/features/<feature>/` |

Check `src/components/ui/` and `src/components/shared/` for an existing one first (StatusBadge, KpiCard, ScreenLoad,
EmptyState, WarningNotice, TextField, PendingButton, Money, Pager, SearchBox, FilterMenu, AppDialog).

## A primitive
1. `pnpm dlx shadcn add <component>` (allowed without a prompt). Style is `base-nova`, so the result uses
   `@base-ui/react`; if the generated code imports `@radix-ui/*` or uses `asChild`, rewrite it to base-ui with
   `render={...}` (see `select.tsx`, `combobox.tsx`). Do not run `pnpm add`; a dependency the CLI would install needs a package request.
2. Keep `cva` variants and `cn` from the repo's existing files; check it renders in light and dark.

## An app-level component
1. Create `src/components/shared/<name>.tsx`, kebab-case file, named export, typed props. Add `"use client"` only
   if it uses state, effects or base-ui interactive parts.
2. Style with semantic tokens (`bg-card`, `text-muted-foreground`, `bg-destructive/10`, `font-numeric` for figures)
   from `src/app/globals.css`; no raw hex colors; `dark:` variant only when a token does not cover it.
3. Add `data-slot="<name>"` on the root (the repo uses it for CSS hooks and tests, e.g. `kpi-card`, `status-badge`).
4. Accessibility: decorative icons `aria-hidden="true"`; busy regions `aria-busy`; errors `role="alert"`, notices
   `role="status"`; touch targets at least `h-10` / `size-10`; hover motion behind `pointer-fine:` and `motion-safe:`.
5. Texts come in as props (the feature's `content.ts` owns wording); money through `<Money>` / `formatMoney`.
6. Use it in the feature, then run `npx tsc --noEmit`, `pnpm lint`, and the `verify-ui` skill for the screen.
7. If you replaced duplicated markup, update those call sites in the same change.
8. Add the component to the table in `.claude/docs/CONVENTIONS.md`.
