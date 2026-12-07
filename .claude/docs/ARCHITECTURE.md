# Architecture

## Request flow
```
Browser (React client components)
   |  server action call / page request (httpOnly cookies lv_access, lv_refresh ride along)
   v
Next.js server (this repo, :3000) = the BFF
   |  src/proxy.ts            -> redirects, token refresh
   |  RSC / server actions    -> features/*/actions.ts -> lib/api/*.ts -> lib/api/client.ts
   |  GET {GATEWAY_URL}/api/v1/...   Authorization: Bearer <lv_access>
   v
API Gateway (:8080)
   |-- identity-service :8081  /auth, /users, /businesses, /branches, /notifications
   |-- sales-service    :8082  /items, /sales
   |-- finance-service  :8083  /dashboard, /bank-statements, /financial-records, /reports, /integrations
   '-- ai-import-service :8000 /ai/...  (separate repo)
```
Browser code never calls the gateway. Route handlers fetch it on the server (Google callback, Shopify callback, storage proxy):
`src/app/api/integrations/shopify/callback/route.ts` and `src/app/api/storage/[...path]/route.ts`
(streams signed file links through the app, 401 without the access cookie).

## Session and token refresh
- Cookies (`src/lib/session/cookies.ts`): `lv_access` and `lv_refresh`, httpOnly, `sameSite: lax`, `path: /`,
  `secure` in production unless `SESSION_COOKIE_SECURE=false`. Access `maxAge` is `expires_in - 15` s.
- `signInAction` (`lib/session/actions.ts`) calls `signIn`, then `store.set(cookie)` for `sessionCookies(tokens)`.
- `proxy.ts` flow per request:
  1. `/sign-in?reason=SESSION_EXPIRED|SESSION_REVOKED|ACCOUNT_DEACTIVATED`: clear both cookies, continue.
  2. No cookies: protected prefixes redirect to `/sign-in`; others continue.
  3. Cookies present on a signed-out-only route (`/`, `/sign-in`, `/sign-up`, `/forgot-password`, `/verify-email`,
     `/accept-invitation/*`): redirect to `/dashboard`.
  4. Access cookie present, or no refresh cookie, or no `GATEWAY_URL`: continue.
  5. Only refresh cookie left: `POST /auth/refresh`; on success set new cookies on the request (so server code in
     this same request sees them) and on the response.
  6. `ApiError` with an ended reason, or 401/403/`UNAUTHENTICATED`: clear cookies, redirect to sign-in with a reason.
     Any other failure continues without refresh.
- `components/layout/session-gate.tsx` (`SessionGate`, in `(app)/layout.tsx`) calls `getMe()` and redirects by
  state (`destinationFor`): deleted business -> `/restore-business`, unverified -> `/verify-email`, forced change
  -> `/change-password`, no business -> `/business-setup`. It then provides `SessionUserProvider`; client code
  reads the user with `useSessionUser()` / `useCurrentUser()`.
- Sign-out ends the session in `endSessionAction` and the caller leaves with `freshPage(SIGN_IN_PATH)` (full
  load) after `forgetUserState()` clears per-user sessionStorage.

## Data layer pattern
1. `src/lib/api/<domain>.ts` (`import "server-only"`): types of the request/response and one function per endpoint,
   built on `api<T>(path, { method, body })`. Paths exclude `/api/v1`. Paths starting `/ai/` and `/reports/` get a
   180 s timeout, others 30 s.
2. `gateway.ts`: `callGateway`, `callGatewayWithMessage` (returns `{ data, message }` for server-worded toasts),
   `callGatewayBinary`, `gatewayUrl()`, `ApiError`, error codes `NETWORK_ERROR`, `INTERNAL_ERROR`. It unwraps the
   `{ success, code, message, data }` envelope; a non-2xx becomes `ApiError`.
3. `client.ts`: `api`, `apiWithMessage`, `apiBinary` read `lv_access` from `cookies()` and pass it as the token.
4. `src/features/<feature>/actions.ts` (`"use server"`): one `...Action` per operation, wrapping the lib call in a
   local `answer()` / `attempt()` helper returning `ActionResult`: 4xx `ApiError` -> `{ ok: false, code, message }`;
   `DEPENDENCY_UNAVAILABLE` passes through; anything else -> `UNAVAILABLE` / `INTERNAL_ERROR` with a generic text.
5. Client code calls the action and branches on `result.ok`; it shows `notify(...)` toasts or inline field errors.
`lib/api/paging.ts` `fetchRemainingPages` reads the remaining pages of a list concurrently (6 at a time).
`viewer-business.ts` `getBusinessForViewer` hides the fact that business settings are owner-only (a manager gets
id, name and the KHR rate from the branch ledger).

## Rows providers and screen loading
`src/app/(app)/layout.tsx` nests providers (outer to inner): `BusinessRowsProvider`, `FinanceRowsProvider`,
`NavCountsProvider`, `ItemRowsProvider`, `SalesRowsProvider`, `BankingRowsProvider`, `NotificationRowsProvider`,
`AdvisorRowsProvider`, `ReportRowsProvider`, `IntegrationRowsProvider`, inside `Suspense` + `SessionGate`.
Each is a client context holding rows in state:
- It starts from empty rows and `load: "loading"`, and loads in a `useEffect` once `useSessionUser()` is set.
- Loading calls the feature's list actions (e.g. `SalesRowsProvider`: customers, all invoice pages, all payment
  pages, 100 rows a page, `Promise.all`). Any failed result sets `rows` empty, `load: "error"` and shows a
  `notify` error toast.
- It exposes `{ rows, update, reload, ready, load }`; `update` applies pure functions from `<x>-rows.ts` so
  screens edit the local copy after a successful action. `use<X>Rows()` throws outside the provider.
- Detail pages add hooks such as `useInvoiceDetail(id)` returning `"loading" | "ready" | "error" | "missing"`
  (`missing` for NOT_FOUND/FORBIDDEN/ACCESS_DENIED).
- Screens render `ScreenLoad` (`components/shared/screen-load.tsx`): `state="loading"` shows the skeleton with
  `aria-busy`, `"error"` shows an `EmptyState` with a retry `Button` wired to the provider's `reload`.

## Data without a gateway
There is no sample or mock data layer in this code (no `lib/mock`, no fallback branch). `README.md` states that
production screens need the gateway and a session and that a backend failure must not fall back to local records.
Without `GATEWAY_URL`: `proxy.ts` skips refresh, `gatewayUrl()` is `""`, every call throws `ApiError(0,
"NETWORK_ERROR")`, and providers show their error state. The pure `logic.spec.ts` Playwright files test
`rules.ts`/`figures.ts` functions without a server, which is the way to run logic with no backend.

## Next 16 specifics
`next.config.ts` sets `cacheComponents` and `partialPrefetching`; pages export `instant = false` (66 files) so a
protected route waits for the session check. Server actions accept bodies up to 11 MB (receipt files, 10 MB max).
`StaleDeployGuard` + `lib/stale-deploy.ts` reload once onto the new version when a tab calls a server action the
new deploy no longer has.
