# Conventions

## Components
- `src/components/ui/` holds shadcn primitives (style `base-nova`, `components.json`) built on `@base-ui/react`,
  never Radix. Composition uses base-ui's `render={<Component />}` prop (see `select.tsx`, `combobox.tsx`,
  toaster close button), not `asChild`. Add one with `pnpm dlx shadcn add <component>`.
- `src/components/shared/` holds app-level pieces, each a small named export:

| Component | Use |
|---|---|
| `StatusBadge` (`tone`: success, info, warning, neutral, danger) | Status pill: coloured dot plus text; text stays foreground so contrast holds |
| `KpiCard` (+ `KpiRowSkeleton`) | Label, big figure (`font-numeric`), unit, icon, note line; `data-slot="kpi-card"` |
| `ScreenLoad` + `useScreenLoad` + `LoadState` | `"loading" | "error" | "ready"`: skeleton, error `EmptyState` with retry, or children inside `app-stagger` |
| `notify({ title, text, tone })` from `toaster.tsx` | Toast (`success`, `warning`, `error`); mounted once via `Toaster`; error tone is `priority: high` |
| `Money` | Renders `formatMoney(amount, currency)` with `font-numeric tabular-nums` |
| `TextField`, `RequiredMark`, `PasswordField`, `PasswordChecklist` | Labelled input on `Field.Root` with error, hint, success, trailing button |
| `PendingButton` | Submit button with `pending`/`pendingLabel`, sets `aria-busy` |
| `EmptyState`, `WarningNotice`, `Pager`, `SearchBox`, `FilterMenu`, `BranchFilter`, `AppDialog`, `charts/*` | Lists, notices, paging, filters, dialogs, recharts wrappers (`hidden-table.tsx` gives charts a table alternative) |

- There is no currency switch: `lib/branch-selection.ts` fixes the display currency to USD and only stores the
  selected branch (sessionStorage key `selected_branch`, read with `useSyncExternalStore`). Currency is per record.
- Feature-local fields exist where a feature needs them, e.g. `ChoiceField` (a base-ui `Select` in a `Field`) in
  `features/item-management/` and `features/financial-records/`.

## Texts, rules, queries
- `features/<f>/content.ts`: all user-facing strings (`pageTitles`, `answers`, `fieldErrors`) and `fill()` from
  `lib/fill.ts` for `{placeholder}` substitution. Page titles end with ` · CamFinSight`.
- `features/<f>/rules.ts`: `LIMITS` (max lengths copied from the data dictionary, commented with the column),
  pure validators returning a message or `undefined` (`textError`, `emailError`), money/quantity helpers in integers.
- `features/<f>/queries.ts`: pure list filtering, sorting and view parsing from URL params (`itemView(params)`).
- `<x>-rows.ts`: the rows type plus pure functions that return new rows, applied through the provider's `update`.

## Forms and validation
- Client components keep field state, validate with `rules.ts` on submit, show errors under each field (`error`
  prop, `aria-invalid`), and call `focusFirstInvalid(form, errors)` (`lib/form-utils.ts`).
- Submit through a server action; on `{ ok: false }`, map `code` to a message from `content.ts`, and use `fields`
  from `VALIDATION_FAILED` for per-field text. Success: `notify({ title })`, then update provider rows or navigate.
- Required fields show `RequiredMark` (hidden from screen readers) and set `aria-required`.
- Amounts: parse with `parseMoney` / `parseNumber`, convert with `toUsd`/`toKhr`/`convert`, round with
  `roundHalfUp`; display with `formatMoney` or `<Money>`. Dates and times: `lib/format.ts` (Phnom Penh day helpers).

## Accessibility patterns in use
- Loading regions set `aria-busy="true"`; decorative icons `aria-hidden="true"`.
- Errors in forms use `role="alert"`; notices use `role="status"`.
- Arrival focus: screens with no focused element move focus to the heading (`tabIndex={-1}`), as `ForbiddenScreen` does.
- Touch targets: inputs `h-10`/`h-12`, icon buttons `size-10`; hover motion wrapped in `pointer-fine:` and
  `motion-safe:` / `motion-reduce:` variants; animations only inside `prefers-reduced-motion: no-preference`.
- Charts ship a hidden data table (`charts/hidden-table.tsx`).
- `useHydrated` and `no-js` variant keep server-rendered pages usable before hydration (landing e2e `no-js.spec.ts`).

## Naming and imports
- Files `kebab-case.tsx`; components `PascalCase`; hooks `use-*.ts`; server actions end in `Action`.
- Use the alias `@/...`; no deep relative paths across features. Within a feature, `./` is used.
- Types in `src/lib/types/<domain>.ts` are shared; API wire types live next to the call in `lib/api/<domain>.ts`.
- API fields stay `snake_case` as the services send them (`invoice_id`, `branch_id`).
- Requirement IDs (`RCT-R61`, `LND-...`, `FCS-...`) start the e2e test names; no ID comments in production code.

## Dark mode and tokens
- Tokens are CSS variables in `src/app/globals.css` (`:root` and `.dark`, oklch), mapped to Tailwind colors in
  `@theme inline` (`--color-success`, `--color-chart-3`, ...). Use semantic classes (`bg-card`, `text-muted-foreground`,
  `text-destructive`), not raw colors.
- `.dark` is set on `<html>` by `themeScript` (`lib/theme.ts`, inline in `app/layout.tsx`) from localStorage key
  `theme`, else the system preference. A `@media (prefers-color-scheme: dark)` block covers pages before JS
  (`:root:not(.js)`); keep it in sync with `.dark`. The `dark:` variant is a `@custom-variant` in the same file.
- Fonts: Poppins (`font-sans`), Kantumruy Pro for Khmer fallback, Mulish for figures (`font-numeric`).
