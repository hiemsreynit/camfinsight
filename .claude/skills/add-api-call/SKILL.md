---
name: add-api-call
description: Add one gateway endpoint call to web-ui - a function in src/lib/api, its types, and the server action that client code calls, with ApiError handling. Use when a screen needs data or a mutation from a backend endpoint.
---

# Add an API call

Flow: `lib/api/<domain>.ts` (server-only) -> `features/<feature>/actions.ts` (`"use server"`) -> client component.
The browser never calls the gateway and never sees the token.

1. Confirm the endpoint, request and response shape, and error codes in the docs (`docs/api/`, data dictionary) or
   the service's Swagger. Paths are written without `/api/v1` (`gateway.ts` adds it).
2. Open the matching file in `src/lib/api/` (items, sales, banking, financial-records, branches, business, auth,
   notifications, ...). Create a new `<domain>.ts` only for a new domain; start it with `import "server-only";`.
3. Add types next to the call (wire shape, `snake_case`) or in `src/lib/types/<domain>.ts` if several features share them.
4. Add the function using `api` from `./client` (adds the bearer from the `lv_access` cookie):
   ```ts
   export const getThing = (id: string) => api<ThingResponse>(`/things/${encodeURIComponent(id)}`);
   export const createThing = (body: ThingRequest) => api<ThingResponse>("/things", { method: "POST", body });
   ```
   - Query strings: reuse the file's `buildQuery(params)`.
   - Need the server's own message for a toast: `apiWithMessage` (returns `{ data, message }`).
   - File download: `apiBinary`. Upload: pass a `FormData` body (content type is left to fetch).
   - Lists of many pages: `fetchRemainingPages` from `lib/api/paging.ts`.
   - `/ai/*` and `/reports/*` get a 180 s timeout automatically; others 30 s.
5. Add the action in `src/features/<feature>/actions.ts` using the file's `answer()` / `attempt()` helper so it
   returns `ActionResult` (`{ ok: true, data }` or `{ ok: false, code, message }`) and never throws. `ApiError` with
   status 4xx becomes `{ ok: false, code, message, data }`; `DEPENDENCY_UNAVAILABLE` passes through; the rest maps to
   a generic code. Import `ApiError` from `@/lib/api/client` or `@/lib/api/gateway` only when you must branch on it.
   ```ts
   export async function getThingAction(id: string) { return answer(() => getThing(id)); }
   ```
6. In the client component: `const r = await getThingAction(id); if (!r.ok) { notify({ title: ..., text: r.message, tone: "error" }); return; }`.
   Map `r.code` to texts in the feature's `content.ts`; for `VALIDATION_FAILED` use `fields` for per-field errors.
7. Session errors (401, ended reasons) are handled by `proxy.ts` / `SessionGate`; do not redirect in the action.
8. If the rows live in a provider, update them with a pure function from `<x>-rows.ts` through `update(...)` or call `reload()`.
9. Run `npx tsc --noEmit` and `pnpm lint`. For response parsing logic add a spec in `e2e/contracts/api-responses.spec.ts`
   (named with the requirement ID).

Never read `.env` to find the gateway URL; it is `GATEWAY_URL` (see `.claude/docs/CONFIGURATION.md`).
