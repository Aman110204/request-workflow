# CONTRACT.md — shared source of truth (do NOT change without the integrator)

Project: Next.js (App Router) + TypeScript + Zod. In-memory storage. Request-approval workflow with role-based access.
Naming: the entity is `RequestItem` (avoids clash with the global `Request`). Path alias: `@/` -> `src/`.

## Roles, statuses, actions
- Roles: `Creator`, `Reviewer`
- Statuses: `Draft`, `Submitted`, `Approved`, `Rejected`, `Cancelled`
- Actions: `submit`, `approve`, `reject`, `cancel`

## Transition table (single source of truth, lives in `src/lib/domain/transitions.ts`)
| action  | allowed from        | to        | role     |
|---------|---------------------|-----------|----------|
| submit  | Draft               | Submitted | Creator  |
| approve | Submitted           | Approved  | Reviewer |
| reject  | Submitted           | Rejected  | Reviewer |
| cancel  | Draft, Submitted    | Cancelled | Creator  |
Approved, Rejected, Cancelled are terminal. Cancel is NOT allowed from Approved (nor Rejected/Cancelled: documented assumption).

## Auth (simulated; documented as an assumption in README)
Every request sends headers `x-user-id` (non-empty string) and `x-user-role` (`Creator` | `Reviewer`).
Missing/invalid -> 401 `UNAUTHENTICATED`.
Seed users the UI offers: `creator-1`, `creator-2` (Creator), `reviewer-1` (Reviewer).

## Check order inside the service (always this order)
1. Resource exists, else 404 `NOT_FOUND`
2. Visibility: Creator sees only own requests; Reviewer sees only non-Draft. Not visible -> 404 `NOT_FOUND`
3. Role allowed for the action, else 403 `FORBIDDEN`
4. Creator acting on someone else's request -> 403 `FORBIDDEN`
5. Transition valid from current status, else 409 `INVALID_TRANSITION`
   message format: `Cannot <action> a request that is <Status>`

## API
All responses JSON. Success: `{ "data": ... }`. Error: `{ "error": { "code", "message", "details?" } }`.

| Method | Path                              | Who      | Body                         | Success                  |
|--------|-----------------------------------|----------|------------------------------|--------------------------|
| POST   | /api/requests                     | Creator  | `{title, description}`       | 201 `{data: RequestItem}` (status Draft) |
| GET    | /api/requests?status=<Status>     | any      | -                            | 200 `{data: RequestItem[]}` (scoped per visibility rule; optional status filter) |
| GET    | /api/requests/:id                 | any      | -                            | 200 `{data: RequestItem}` |
| POST   | /api/requests/:id/transition      | any      | `{action}`                   | 200 `{data: RequestItem}` |

Error codes -> HTTP: `VALIDATION_ERROR` 400, `UNAUTHENTICATED` 401, `FORBIDDEN` 403, `NOT_FOUND` 404, `INVALID_TRANSITION` 409, `INTERNAL_ERROR` 500.
Validation: title trimmed, 1-100 chars; description trimmed, 1-1000 chars; action in the enum; unknown extra fields rejected (`.strict()`). `details` = Zod `flatten()` output. Malformed JSON -> 400 `VALIDATION_ERROR`. Bad `?status=` -> 400.

## Domain exports (Agent A implements, Agent B imports) — `src/lib/domain/service.ts`
```ts
createRequest(actor: Actor, input: CreateRequestInput): RequestItem
listRequests(actor: Actor, filter?: { status?: Status }): RequestItem[]
getRequest(actor: Actor, id: string): RequestItem
transitionRequest(actor: Actor, id: string, action: Action): RequestItem
```
Also exported: `src/lib/domain/transitions.ts` -> `TRANSITIONS`, `validateTransition(current, action, actor): Status`, and `src/lib/store.ts` -> `resetStore()` (tests only).
All failures throw `DomainError` (see `src/lib/domain/errors.ts`). The domain never imports Next.js or Zod and never touches HTTP.

## File ownership (never edit files you don't own)
- Agent A: `src/lib/domain/**` (except `errors.ts`), `src/lib/store.ts`, tests in `src/lib/domain/__tests__/`
- Agent B: `src/app/api/**`, `src/lib/validation/**`, `src/lib/http/**`
- Agent C: `src/app/page.tsx`, `src/app/layout.tsx`, `src/app/globals.css`, `src/components/**`, `src/lib/client/**`, `README.md`
- Integrator: `src/types.ts`, `src/lib/domain/errors.ts`, `package.json`, configs, `scripts/**`

## Addendum: RequestItem fields and activity history
`RequestItem` = `{ id, title, description, status, createdBy, createdAt, updatedAt, history }`.
`history` is `HistoryEntry[]` (oldest first): `{ action: Action | "create", from: Status | null, to: Status, by, role, at }`.
One entry is written on create and one on every successful transition. Failed attempts write nothing. See `src/types.ts`.

## Addendum 2: storage, category/priority, stats and extraction
- `RequestItem` also has `category` (`Hardware|Software|Access|Travel|Finance|Other`, default `Other`) and `priority` (`Low|Medium|High`, default `Medium`). Both are optional on create.
- Storage sits behind `RequestStore` (`src/lib/store`). `applyTransition(id, from, to, entry)` is a conditional, transactional update that returns `null` when the status is no longer `from`; the service then reports `409 INVALID_TRANSITION` with the current status.
- All domain service functions are async.
- `GET /api/stats` returns `{ total, byStatus, byCategory, byPriority, recent[] }` scoped by the same visibility rules as listing.
- `GET /api/extract` returns `{ enabled }`. `POST /api/extract` takes `{ text }` and returns a validated `{ title, description, category, priority }` draft; Creators only; it never writes.
- New error codes: `RATE_LIMITED` 429, `LLM_ERROR` 502, `LLM_UNAVAILABLE` 503.
