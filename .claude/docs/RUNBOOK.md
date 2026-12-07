# Runbook

## Run locally with the gateway
1. Start the backend (identity-service infra, then each service; gateway on :8080). See the READMEs of
   `ledgervision-identity-service`, `-sales-service`, `-finance-service`.
2. `cp .env.example .env` (the file is gitignored; Claude must not read it).
3. `pnpm install`
4. `GATEWAY_URL=http://localhost:8080 pnpm dev`, then open http://localhost:3000.
5. Sign-in emails (verification codes) arrive in Mailpit at http://localhost:8025.

Production-like: `GATEWAY_URL=http://localhost:8080 pnpm build && GATEWAY_URL=http://localhost:8080 pnpm start`.
Google sign-in and the Shopify callback need extra setup described in the identity and finance READMEs.

## Run without the gateway
`pnpm dev` with no `GATEWAY_URL` starts, and public pages (landing, sign-in form) render. Every call that needs a
service fails with `NETWORK_ERROR`; signed-in screens show their error state. There is no sample data
(see `ARCHITECTURE.md`). To exercise logic without a backend, run `pnpm test:logic`.

## Rebuild when `.next` is stale
Symptoms: type errors about `.next/types`, routes that do not exist anymore, odd 404s after switching branches.
```
rm -rf .next
npx tsc --noEmit     # optional, quick type check
pnpm build           # also type-checks
```
`next-env.d.ts` and `*.tsbuildinfo` are generated and gitignored.

## Playwright e2e
| Command | What runs |
|---|---|
| `pnpm test:e2e` | Builds and serves on :3100 (reuses a server already on :3100 when not in CI), runs `e2e/` in projects `desktop` and `phone` |
| `pnpm exec playwright install chromium` | One-time browser install (needed first) |
| `pnpm exec playwright test e2e/landing-page/page.spec.ts --project=desktop` | One spec file, one project |
| `pnpm test:logic` | Only the pure `logic.spec.ts` and contract specs; no server |
| `pnpm test:live` | `e2e/live`, real backend; skipped unless `PLAYWRIGHT_STORAGE_STATE` is set |

Live setup (test account only, specs are read-only):
`npx playwright codegen --save-storage=.playwright-auth/state.json http://localhost:3100/sign-in`, then
`PLAYWRIGHT_STORAGE_STATE=.playwright-auth/state.json GATEWAY_URL=... pnpm test:live`.
Reports: `playwright-report/` (HTML) and `test-results/`, both gitignored.

## Common failures
| Symptom | Cause | Fix |
|---|---|---|
| "GATEWAY_URL is not set in environment" / `NETWORK_ERROR`, empty screens | No `GATEWAY_URL` at dev/build/run time, or gateway down | Export it as in the commands above; check the gateway on :8080 |
| Sign-in succeeds but you land on `/sign-in` again (deployed over HTTP) | `Secure` session cookies are dropped over plain HTTP in production | Temporary `SESSION_COOKIE_SECURE=false`; remove once HTTPS exists |
| Sent back to `/sign-in?reason=SESSION_EXPIRED` | Refresh token rejected (401/403) by `proxy.ts` or `SessionGate` | Sign in again; cookies are cleared on that page |
| "Server Action ... was not found on the server" | Tab opened before a deploy | `StaleDeployGuard` reloads once; otherwise reload the tab |
| Receipt/file upload fails | Server actions accept 11 MB bodies; receipts are limited to 10 MB | Use a smaller file; check `next.config.ts` `bodySizeLimit` |
| Receipt/attachment images do not load | `STORAGE_INTERNAL_URL` / `STORAGE_PUBLIC_URL` wrong, so `/api/storage/...` fails | Set both as in `.env.example`; with `STORAGE_PUBLIC_URL` empty files go through the gateway |
| Shopify connect ends on `?error=CONNECT_NOT_CONFIRMED` | Callback could not reach the gateway or got no redirect | Check `GATEWAY_URL` at runtime (the handler uses `connection()`), and finance-service |
| Lists show only some rows | Services answer at most 100 rows per page; providers read every page | Use the provider's `reload`; add paging via `lib/api/paging.ts` for new lists |
| Build error importing `@radix-ui/*` or using `asChild` | Components are base-ui | Use `@base-ui/react` primitives and `render={...}` |
| `pnpm add` is asked/refused | New dependencies need a package request | File the request first (`package-requests/`, TEAM-RULES) |
| `docs/` is empty or missing | `ledgerai-project-docs` submodule not checked out | `git submodule update --init` (needs access to the docs repo) |
