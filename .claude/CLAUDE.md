# CLAUDE.md - ledgervision-web-ui (CamFinSight web UI)

## What this is
The only web front end of CamFinSight AI (FinSight), an AI financial copilot for SME retail stores (multi-branch,
USD/KHR). Its Next.js server is the BFF: it keeps the session in httpOnly cookies and calls the API Gateway
(`GATEWAY_URL`, `/api/v1/...`) with the user's token. It owns no data and no business rules; those come from the
services and from `ledgerai-project-docs` (the `docs/` submodule, not checked out here: flows, data dictionary,
TRD, TEAM-RULES). Behaviour, fields, messages and roles come from those docs, not from code guesses.

Roles: `BUSINESS_OWNER` (all branches) and `BRANCH_MANAGER` (one branch). Money is USD or KHR (riel).

## Stack and commands
Next.js 16 (App Router, Turbopack, `cacheComponents`, `partialPrefetching`), React 19, TypeScript strict,
Tailwind v4, shadcn `base-nova` on `@base-ui/react` (not Radix), recharts, motion, `@dnd-kit/react`, pnpm 12.15.0.

| Task | Command |
|---|---|
| Install | `pnpm install` |
| Dev server (:3000) | `GATEWAY_URL=http://localhost:8080 pnpm dev` |
| Demo, no backend (sample data) | `DEMO_MODE=1 pnpm dev` (see `.claude/docs/DEMO.md`) |
| Production build (also type-checks) | `pnpm build` (set `GATEWAY_URL` too) |
| Serve the build | `pnpm start` |
| Lint | `pnpm lint` |
| Type-check only | `npx tsc --noEmit` |
| Playwright e2e (builds, serves :3100) | `pnpm test:e2e` |
| Logic specs only (no server) | `pnpm test:logic` |
| Live specs (real backend, saved login) | `pnpm test:live` |
| Add a shadcn primitive | `pnpm dlx shadcn add <component>` |

Without `GATEWAY_URL` the BFF cannot reach any service: every gateway call throws `ApiError` `NETWORK_ERROR`
("GATEWAY_URL is not set in environment"). The only sample data is the opt-in demo backend in `src/demo/`
(`DEMO_MODE=1`, `.claude/docs/DEMO.md`); it never runs otherwise. Next 16 docs for the installed version are in `node_modules/next/dist/docs/`.

## Folder map
| Path | Responsible for |
|---|---|
| `src/app/(marketing)`, `(auth)`, `(onboarding)`, `(app)` | Route groups: landing, sign-in/up/verify/forgot/accept-invitation/change-password, business setup/restore, the signed-in app |
| `src/app/api/`, `src/app/auth/google/callback` | Route handlers: Shopify callback, storage proxy, invitation-link redirect, Google OAuth callback |
| `src/proxy.ts` | Auth gate and token refresh (not a role gate) |
| `src/demo/` | Demo mode only (`DEMO_MODE=1`): in-process sample backend answering every gateway call |
| `src/features/<feature>/` | Screens, dialogs, `actions.ts` (server actions), `content.ts` (texts), `rules.ts` (validation), `queries.ts`, rows providers |
| `src/lib/api/*.ts` | Data layer per domain, `server-only`; `gateway.ts` raw client, `client.ts` adds the token |
| `src/lib/session/` | Cookie names and options, session server actions, Google handshake, `session-user.tsx` |
| `src/lib/types/` | Shared TS types (one file per domain) |
| `src/lib/` (rest) | `money.ts`, `format.ts`, `permissions.ts`, `branch-selection.ts`, `theme.ts`, hooks `use-*.ts` |
| `src/components/ui/` | shadcn primitives on base-ui |
| `src/components/shared/` | Reusable pieces (StatusBadge, KpiCard, ScreenLoad, toaster, Money, TextField, PendingButton, charts/) |
| `src/components/layout/` | App shell, nav, SessionGate, OwnerGate, ForbiddenScreen, app-wide rows providers |
| `e2e/<feature>/` | Playwright specs; `e2e/live/` needs a real session |
| `src/app/globals.css` | Tailwind v4 config and design tokens (no `tailwind.config.js`) |

Import alias: `@/*` -> `src/*`.

## Architecture rules
- Browser code never sees a token or the gateway URL. Gateway calls live in `src/lib/api/*.ts`, which import
  `server-only`; client components reach them only through server actions in `features/<x>/actions.ts`.
- Use `api()` / `apiWithMessage()` / `apiBinary()` from `lib/api/client.ts` (adds the `lv_access` cookie as bearer).
  Use `callGateway` from `gateway.ts` only when there is no session yet (sign-in, refresh).
- Failures are `ApiError(status, code, message, data)`. Server actions catch it and return
  `{ ok: true, data } | { ok: false, code, message?, fields? }`; never throw to the client.
- `proxy.ts` redirects signed-out users from protected prefixes and refreshes an expired access token with the
  refresh cookie. Add a new protected top-level route to `PROTECTED_PREFIXES` there.
- Roles are enforced by the services; the UI only hides. `lib/permissions.ts` (`Area`, `canAccess`, `branchScope`)
  drives the nav (`components/layout/nav.ts`) and `OwnerGate`. A `BRANCH_MANAGER` is locked to `user.branch_id`.
- Every `(app)` page: `export const instant = false`, `metadata` from the feature's `content.ts` `pageTitles`,
  wrapped in `OwnerGate area="..."` when owner-only.
- App-wide data comes from rows providers mounted in `src/app/(app)/layout.tsx`; screens read them with
  `use<X>Rows()` and show `ScreenLoad` (skeleton, error with Try again).
- Money: `lib/money.ts` (`formatMoney`, `parseMoney`, `usdToKhr`, `toUsd`, `roundHalfUp`) and `<Money>`. USD has 2
  decimals, KHR none; never format money by hand.

## Conventions
- Components are base-ui, not Radix: do not import `@radix-ui/*` or use `asChild`; use `render={...}`.
- Tailwind v4: tokens and variants live in `src/app/globals.css`; dark mode is the `.dark` class on `<html>`.
- pnpm only. A new dependency needs a package request first (`package-requests/`, TEAM-RULES); do not `pnpm add`.
- Test names start with the requirement ID, e.g. `RCT-R61 ...`. Production code carries no ID comments.
- User-facing text goes in the feature's `content.ts`, validation in `rules.ts`.
- Never commit `.env*` (only `.env.example`) or secrets; run the `sdd:check-secrets` skill before any push.
- Branch off, open a pull request into `main`; never push to `main` or force-push; push only with user approval.
- Do not edit `pnpm-lock.yaml` by hand.

## Hooks (`.claude/settings.json`, scripts in `.claude/hooks/`)
`session_start.py` prints branch and dirty-file count at session start. `guard.py` (PreToolUse on file tools and
Bash) blocks reading/writing real `.env` files, force-push, push to `main`, `rm -rf` of repo/home. `secrets_scan.py`
(PreToolUse on Bash) blocks `git commit`/`git push` whose added lines contain secrets. Details: `.claude/docs/HOOKS.md`.

## Docs and skills
| Doc | Content |
|---|---|
| `.claude/docs/ARCHITECTURE.md` | Request flow, session, data layer, providers |
| `.claude/docs/FEATURES.md` | Feature folders, routes, endpoints |
| `.claude/docs/CONVENTIONS.md` | Component, form, a11y, naming, theming patterns |
| `.claude/docs/CONFIGURATION.md` | Env vars, next.config, proxy matcher |
| `.claude/docs/RUNBOOK.md` | Run, rebuild, e2e, common failures |
| `.claude/docs/HOOKS.md` | Hooks and how to test them |
| `.claude/docs/DEMO.md` | Demo mode: the in-process sample backend, demo accounts, hosting |

Skills in `.claude/skills/`: `add-feature`, `add-api-call`, `verify-ui`, `add-shared-component`. The `sdd` and
`sdd-web` plugins (marketplace `ledgerai`) add `/sdd:*` commands and web agents; see `README.md` for setup.
