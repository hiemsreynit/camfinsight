# Configuration

## Environment variables
Names come from `.env.example` (copy it to `.env`; never commit `.env`, never put secrets in `NEXT_PUBLIC_*`).
All are read on the server at request time.

| Variable | Example in `.env.example` | What it does |
|---|---|---|
| `GATEWAY_URL` | `http://localhost:8080` | API Gateway origin the BFF calls (`{GATEWAY_URL}/api/v1/...`). Server-only. `gatewayUrl()` also accepts `API_URL` or `BACKEND_URL` as fallbacks and strips a trailing `/api/v1`. Unset: every call fails with `NETWORK_ERROR`, `proxy.ts` skips token refresh, Shopify and Google callback handlers return 404. Set it at build and at run |
| `STORAGE_INTERNAL_URL` | `http://rustfs:9000` | Origin of the object storage as written in file URLs returned by services; URLs starting with it are rewritten to `/api/storage/...` by `normalizeStorageUrl` |
| `STORAGE_PUBLIC_URL` | `http://localhost:9000` | Where this server reaches the storage S3 API. Signed links are read there using the host of `STORAGE_INTERNAL_URL`. Empty: files are read through the gateway |
| `SESSION_COOKIE_SECURE` | commented out | Set to `false` only for a deployment without HTTPS: lets the `Secure` session cookies work over plain HTTP in production. Remove once HTTPS exists |

Read by tooling, not in `.env.example`: `PLAYWRIGHT_STORAGE_STATE` (path to a saved login for `e2e/live`, optional
for `playwright.config.ts`), `CI` (Playwright `forbidOnly` and one retry), `NODE_ENV` (cookie `Secure` flag).

## next.config.ts
| Setting | Effect |
|---|---|
| `logging.serverFunctions: false` | No server-function logs in the dev console |
| `cacheComponents: true`, `partialPrefetching: true` | Next 16 cache components; pages export `instant = false` to wait for the session |
| `experimental.serverActions.bodySizeLimit: "11mb"` | Receipt upload (10 MB) plus multipart framing |
| `turbopack.rules["*.css"]` | Runs CSS through `@tailwindcss/turbopack` |
| `redirects()` (non-permanent) | `/banking/accounts` -> `/banking`; `/banking/uncategorised` -> `/banking?tab=uncategorised`; `/banking/imports` -> `/banking?tab=imports`; `/monthly-reports/all` -> `/monthly-reports`; `/sales` -> `/sales/invoices`; `/financial-records` -> `/financial-records/bills`; `/finance/invoices[/:invoiceId]` -> `/sales/invoices[/:invoiceId]` |

## Proxy (`src/proxy.ts`)
Matcher: `["/((?!_next/static|_next/image|.*\\.[\\w]+$).*)"]`: every path except Next static assets, image
optimizer and any path ending in a file extension (`.png`, `.ico`, ...). API route handlers and pages both pass through it.

| List | Paths |
|---|---|
| `SIGNED_OUT_ONLY` | `/sign-in`, `/sign-up`, `/forgot-password`, `/verify-email` (plus `/` and prefix `/accept-invitation`) |
| `PROTECTED_PREFIXES` | `/dashboard`, `/banking`, `/sales`, `/items`, `/advisor`, `/forecasting`, `/monthly-reports`, `/branches`, `/financial-records`, `/notifications`, `/settings`, `/business-setup`, `/restore-business`, `/change-password` |

Constants in `lib/session/cookies.ts`: `ACCESS_COOKIE=lv_access`, `REFRESH_COOKIE=lv_refresh`, `HOME_PATH=/dashboard`,
`SIGN_IN_PATH=/sign-in`, ended reasons `SESSION_EXPIRED`, `SESSION_REVOKED`, `ACCOUNT_DEACTIVATED`.

## Other config files
| File | Notes |
|---|---|
| `tsconfig.json` | `strict`, alias `@/*` -> `./src/*`, `e2e` excluded from the type-check |
| `eslint.config.mjs` | Flat config: `eslint-config-next` core-web-vitals + typescript; ignores `.next`, `out`, `build`. Keep it small: CI refuses an `eslint.config.*` over 5 KB |
| `playwright.config.ts` | `testDir: e2e`, base URL `http://localhost:3100`, web server `pnpm build && pnpm start -p 3100` (300 s timeout, reused outside CI), projects `desktop` (1440x900) and `phone` (Pixel 7) |
| `playwright.logic.config.ts` | Only the `logic.spec.ts` files and `contracts/api-responses.spec.ts`, no web server |
| `components.json` | shadcn: style `base-nova`, CSS `src/app/globals.css`, no Tailwind config file, lucide icons |
| `pnpm-workspace.yaml` | `allowBuilds`: `sharp` and `unrs-resolver` build scripts disabled |
| `Jenkinsfile` | Security guard, lint, logic tests, docker build, GitOps tag bump (watches branch `setup/ci-01`) |
| `.gitignore` | Ignores `.env*` (except `.env.example`), `.next`, `test-results`, `.playwright-auth`, `AGENTS.md`, `.claude/settings.local.json` |
