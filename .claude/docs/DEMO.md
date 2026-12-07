# Demo mode

`DEMO_MODE=1` runs the web UI with **no backend**. Every gateway call is answered in-process by a sample backend in
`src/demo/`, so the app can be deployed alone (for a portfolio or a showcase) with realistic data and working actions.
With `DEMO_MODE` unset, none of this code runs and the app talks to `GATEWAY_URL` as usual.

## Run it

```bash
DEMO_MODE=1 pnpm dev                 # http://localhost:3000
DEMO_MODE=1 pnpm build && DEMO_MODE=1 pnpm start
```

`GATEWAY_URL` is not needed. Set `DEMO_MODE` both at build time and at run time: the sign-in and sign-up pages are
prerendered with the demo choices in them.

Visitors don't have to sign in. In demo mode the proxy sends a signed-out visitor who opens any app page (or
`/sign-up`, where the landing page's "Get started" points) to `/demo`. That route (`src/app/demo/route.ts`) signs them
in as the Business Owner and returns them to the page they asked for. `/demo?role=manager` opens the Branch Manager
view instead, and the user menu has "View as Branch Manager" / "View as Business Owner" to switch roles. The
sign-in page stays available, with one-click demo buttons, or sign in by hand:

| Account | Email | Password | Sees |
|---|---|---|---|
| Business Owner | `owner@demo.camfinsight.app` | `Demo1234!` | All branches, settings, integrations |
| Branch Manager | `manager@demo.camfinsight.app` | `Demo1234!` | The Kampot branch only |

Sign-up, email verification, password reset, Google sign-in and email change answer "Not available in the demo".

## How it works

```
server action / route → lib/api/client.ts → gateway.ts gatewayFetch()
                                                 ├─ DEMO_MODE unset → fetch(GATEWAY_URL/api/v1/...)
                                                 └─ DEMO_MODE=1     → demoFetch() in src/demo (no network)
```

- `gatewayFetch` (in `src/lib/api/gateway.ts`) is the only switch. `advisor-stream.ts`, the storage proxy and the Shopify
  callback use it too. In demo mode `gatewayUrl()` returns a placeholder host, so file links go through `/api/storage`
  and back into `demoFetch` (`/demo-files/...`).
- `src/demo/index.ts`: `demoFetch` matches the path to a handler and wraps the result in the gateway envelope
  `{ success, code, message, data }`, or `{ success: false, code, message }` for a `DemoError`.
- `src/demo/core/`: `router.ts` (routes with `:params`; the most specific match wins), `http.ts` (errors, paging),
  `store.ts` (sandboxes), `session.ts` (tokens), `jobs.ts` (`/ai/jobs/{id}` polling), `files.ts` (uploads and
  generated sample PDFs/images), `util.ts` (stable ids, seeded random, relative dates).
- `src/demo/seed/core.ts`: the shared sample data, a fictional mini-mart chain ("Riverside Mini Mart", 4 branches, 26
  items, 12 customers, 13 months of income/spending). Dates are relative to today, so the data always looks current.
- `src/demo/domains/*.ts`: one file per backend domain (identity, sales, items, banking, finance, insights,
  advisor-reports, integrations). Each one registers its endpoints and keeps its records with `domainState`.

**Sandboxes.** Each sign-in makes a new sandbox id, which is inside the demo token. That visitor's changes stay in their
own copy of the data, in server memory. Nobody else sees them. A sandbox is dropped at sign-out, after 6 idle hours, or
when the server restarts; the visitor then just sees fresh sample data. No database and no secrets are needed.

**Hosting.** Any Node host works. A single long-running instance (one container on Render, Railway, Fly.io or a VM;
the repo's `Dockerfile` with `ENV DEMO_MODE=1`) keeps a visitor's changes for their whole visit. On serverless hosts
(Vercel, Netlify) requests can land on different instances, each with its own memory, so a change may seem to reset
now and then. Reading works the same everywhere.

## Adding or fixing an endpoint

A gateway call with no handler answers 404 "This part of the demo isn't available" and logs
`[demo] no handler for METHOD /path` on the server. To add one, register it in the matching `src/demo/domains/<x>.ts`.
Return exactly the `T` that the caller's `api<T>()` in `src/lib/api/` expects. Read that file's normalizers: several
callers refuse incomplete rows.
