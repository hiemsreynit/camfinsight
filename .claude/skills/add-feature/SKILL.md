---
name: add-feature
description: Add a new screen or feature to web-ui end to end (route in src/app, feature folder, lib/api call, server action, types, nav, e2e test). Use when asked to build a new page or feature, not for a single endpoint (use add-api-call) or a single component (use add-shared-component).
---

# Add a feature

Behaviour, fields, messages and roles come from the docs (`ledgerai-project-docs`, requirement IDs such as `BRN-R03`),
not from guesses. If `docs/` is not checked out, ask for the spec before inventing text or rules.

1. Pick the feature name from the spec (folder `src/features/<feature>/`, kebab-case). Look at a similar feature,
   e.g. `item-management` (list + forms) or `notifications` (provider + list), and copy its shape.
2. Create the data layer first with the `add-api-call` skill: `src/lib/api/<domain>.ts`, types, and
   `src/features/<feature>/actions.ts`.
3. Create the feature files:
   - `content.ts`: `pageTitles` (`"<Title> · CamFinSight"`), user-facing texts, error texts; reuse `fill` from `@/lib/fill`.
   - `rules.ts`: `LIMITS` from the data dictionary and pure validators; `queries.ts` for list filters read from URL params.
   - `<feature>-screen.tsx` (client) using `ScreenLoad` with a skeleton, `KpiCard`, `StatusBadge`, `Money`, `notify`.
   - If the whole app needs the rows (counts, many screens), add `<feature>-rows-provider.tsx` + `<feature>-rows.ts`
     and mount it in `src/app/(app)/layout.tsx`; otherwise load in the screen through the action.
4. Add the route `src/app/(app)/<route>/page.tsx` (server component):
   ```tsx
   export const instant = false;
   export const metadata: Metadata = { title: pageTitles.<key> };
   export default function Page() { return <Suspense fallback={<Fallback />}><Screen /></Suspense>; }
   ```
   Owner-only pages wrap content in `<OwnerGate area="...">` (area from `src/lib/permissions.ts`; add a new `Area`
   and its `ALLOWED` entry there if needed). Dynamic segments: `[id]` folders as in `items/[itemId]/page.tsx`.
5. Protect the route: add the top-level prefix to `PROTECTED_PREFIXES` in `src/proxy.ts` if it is new.
6. Navigation: add an item to `src/components/layout/nav.ts` with `allowed_roles` (`ALL_ROLES` or `rolesFor(area)`)
   and its label in `shell-content.ts`.
7. Branch scope: for a `BRANCH_MANAGER` use `branchScope(user, wanted)` from `lib/permissions.ts`; never rely on the
   UI to hide data the service should refuse.
8. Money: `formatMoney` / `<Money>` / `parseMoney` from `@/lib/money`; never hand-format USD or KHR.
9. Tests in `e2e/<feature>/`: pure logic goes in `logic.spec.ts` (add its path to `testMatch` in
   `playwright.logic.config.ts`); each test name starts with the requirement ID, e.g. `test("BRN-R03 ...")`.
   No ID comments in production code.
10. Run the `verify-ui` skill (tsc, lint, build, page check) before reporting done.

Do not add a dependency (package request first) and do not import Radix.
