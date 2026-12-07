---
name: verify-ui
description: Check a web-ui change before saying it is done - type-check, lint, build, logic tests, and a Playwright look at the page. Use after any code change in src/, before a commit or a pull request.
---

# Verify a UI change

Run from the repo root, in this order; stop and fix at the first failure.

1. `git status` and `git diff` - confirm only intended files changed; no `.env*`, no `pnpm-lock.yaml` edits.
2. Type-check: `npx tsc --noEmit`.
3. Lint: `pnpm lint`. Fix warnings you introduced; do not disable rules or grow `eslint.config.mjs` (CI refuses a config over 5 KB).
4. Logic tests, no server: `pnpm test:logic`. If you added a `logic.spec.ts`, make sure its path is in `playwright.logic.config.ts`.
5. Build (also type-checks, needs the gateway URL for server rendering): `GATEWAY_URL=http://localhost:8080 pnpm build`.
   If it fails on stale types: `rm -rf .next` and rebuild.
6. E2E: `pnpm test:e2e` for the whole suite, or one file:
   `pnpm exec playwright test e2e/<feature>/<file>.spec.ts --project=desktop` (and `--project=phone`).
   A server already on :3100 is reused; stop it if it serves old code. Chromium once: `pnpm exec playwright install chromium`.
7. Look at the page (signed-in screens need the backend and a login):
   - Start `GATEWAY_URL=http://localhost:8080 pnpm dev`, open `http://localhost:3000/<route>`.
   - With the Playwright MCP tools: `browser_navigate`, `browser_snapshot` (check headings, labels, roles),
     `browser_take_screenshot`, `browser_console_messages` (no errors), `browser_resize` to ~390 px wide for the phone layout.
   - Check: loading skeleton then data, error state with Try again (stop the gateway), empty state, a
     `BRANCH_MANAGER` account (locked branch, owner-only pages show `ForbiddenScreen`), dark mode
     (toggle the theme), keyboard focus order and visible focus rings, toast text.
   - Landing page needs no login: `e2e/landing-page/*.spec.ts` already covers layout, theme, no-js, hydration.
8. Report what ran and what did not (for example "live screens not checked: no backend"). Never claim a screen
   works from a build alone.

Before pushing: run the `sdd:check-secrets` skill. Push only with the user's approval, to a branch, then open a PR into `main`.
