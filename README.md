# CamFinSight: AI financial copilot for retail SMEs

CamFinSight helps owners of multi-branch shops in Cambodia track money, stock and sales in US dollars and riel. It
also gives them AI answers, monthly reports and revenue forecasts. This repository holds its web app, built with
Next.js 16, React 19, TypeScript and Tailwind CSS v4.

**Live demo:** _add your Vercel link here_. You don't need an account: the demo opens on a sample business with
three branches, "Riverside Mini Mart", and every page works on sample data.

> CamFinSight was built by a team in the 14th Generation Advanced Course. The full system has this web app, an API
> gateway and four services (identity, sales, finance, AI). This repository is the web app only. It can run without
> those services, as a self-contained demo (see [Demo mode](#demo-mode)).

## What it does

| Area | Screens |
| --- | --- |
| Daily work | Dashboard, items and stock across branches, sales and invoices, customers, banking statements |
| Financial records | Bills and supplier payments, receipts, categories and rules, bank reconciliation with owner sign-off |
| AI | Advisor chat (streamed answers with charts), monthly reports with AI insights, revenue forecast and what-if plans |
| Settings | Profile, business, branches and managers, notifications, integrations (Shopify, Bakong KHQR, WeBill365) |

It has two roles. A **Business Owner** sees every branch. A **Branch Manager** sees only their own branch. In the
demo, use the user menu (top right) to switch between them.

## My part

_Describe what you built, for example the screens, features or parts of the design you owned, and the demo mode._

## Team

Built together with Vuththana, Limhai12-OB, Chhorn Vechey, GorosXD and SokryPES.

## Demo mode

`DEMO_MODE=1` runs the app with no backend. Every request the app would send to the API gateway is answered inside
the app by a sample backend (`src/demo/`). It keeps a private copy of the sample data for each visitor, so a
visitor's changes are seen by nobody else.

- Visitors go straight into the app as the Business Owner; there is no sign-up. `/demo?role=manager` opens the
  Branch Manager view.
- The AI features (advisor, forecasts, report insights, voice invoices, receipt reading) give pre-written answers
  built from the sample figures.
- Without `DEMO_MODE`, the app calls the real gateway at `GATEWAY_URL`.

Details: [.claude/docs/DEMO.md](.claude/docs/DEMO.md).

## Run it

Requires Node.js 20.9 or later and pnpm 12.15.0 (`npm install -g pnpm@12.15.0`).

```bash
pnpm install
DEMO_MODE=1 pnpm dev          # http://localhost:3000
```

Production build:

```bash
DEMO_MODE=1 pnpm build
DEMO_MODE=1 pnpm start
```

Or with Docker (the image runs the demo):

```bash
docker build -t camfinsight .
docker run -p 3000:3000 camfinsight
```

On Vercel, set the environment variable `DEMO_MODE` to `1`.

## Tech stack

| Area | Technology |
| --- | --- |
| Framework | Next.js 16 (App Router, Turbopack, Cache Components), React 19, TypeScript (strict) |
| UI | Tailwind CSS v4, shadcn components on Base UI, lucide icons, recharts, motion, dnd-kit |
| Architecture | The Next.js server talks to the API gateway on the browser's behalf. The session is kept in httpOnly cookies, so the browser never sees a token |
| Quality | ESLint 9, Playwright end-to-end and logic tests |

## Project structure

```
src/
├── app/          # Pages: landing, sign-in, the signed-in app; API route handlers
├── features/     # One folder per feature (dashboard, banking, sales, items, advisor, ...)
├── components/   # App layout, shared pieces, UI building blocks
├── lib/          # Gateway client, session, money and date formatting, permissions
├── demo/         # Demo mode: the sample backend and its data
└── proxy.ts      # Sign-in check and session refresh
e2e/              # Playwright tests
```

| Command | What it does |
| --- | --- |
| `pnpm dev` | Start the dev server |
| `pnpm build` | Production build (also checks types) |
| `pnpm lint` | ESLint |
| `pnpm test:logic` | Logic tests (no server needed) |
