# Approval Desk

A request-approval workflow built with Next.js (App Router), TypeScript and Zod. Creators draft and submit requests; Reviewers approve or reject them. Every rule is enforced on the server, and the UI is a thin client over the API.

**Highlights**

- Backend-enforced workflow: role checks and status transitions are validated on the server, never in the UI
- One centralized transition table and function, with structured errors and correct HTTP status codes
- Per-request **activity history** (who did what, and when) shown in the UI
- 57 automated tests (domain rules and HTTP routes) and a GitHub Actions pipeline running typecheck, tests and build
- Accessible, responsive UI with a "Show every action" mode that demonstrates server-side enforcement

- Stack: Next.js, strict TypeScript, Zod (API layer only), plain CSS
- Storage: in-memory (resets on restart)
- Entity name: `RequestItem` (avoids clashing with the global `Request`)

## Setup

```bash
npm install
npm run dev     # http://localhost:3000
npm test        # domain and API route tests
npm run build   # production build
```

## Auth simulation (assumption)

There is no real authentication. Every API call must send two headers:

| Header | Value |
|--------|-------|
| `x-user-id` | any non-empty string |
| `x-user-role` | `Creator` or `Reviewer` |

Missing or invalid headers return `401 UNAUTHENTICATED`. The UI offers three seed users, `creator-1`, `creator-2` (Creator) and `reviewer-1` (Reviewer), through a switcher whose choice is saved in `localStorage`. In a real system the identity would come from a verified session or token, never from client-supplied headers.

## Workflow

| Action  | Allowed from     | Result    | Role     |
|---------|------------------|-----------|----------|
| submit  | Draft            | Submitted | Creator  |
| approve | Submitted        | Approved  | Reviewer |
| reject  | Submitted        | Rejected  | Reviewer |
| cancel  | Draft, Submitted | Cancelled | Creator  |

Approved, Rejected and Cancelled are terminal.

```mermaid
stateDiagram-v2
    [*] --> Draft: create (Creator)
    Draft --> Submitted: submit (Creator)
    Draft --> Cancelled: cancel (Creator)
    Submitted --> Approved: approve (Reviewer)
    Submitted --> Rejected: reject (Reviewer)
    Submitted --> Cancelled: cancel (Creator)
    Approved --> [*]
    Rejected --> [*]
    Cancelled --> [*]
```

### Check order

The service always checks in this order, so the first failing check decides the response:

1. Request exists, otherwise `404 NOT_FOUND`
2. Request is visible to the caller, otherwise `404 NOT_FOUND`
3. Role may perform the action, otherwise `403 FORBIDDEN`
4. A Creator is acting on their own request, otherwise `403 FORBIDDEN`
5. Transition is valid from the current status, otherwise `409 INVALID_TRANSITION` with the message `Cannot <action> a request that is <Status>`

## Data model

| Field | Type | Notes |
|-------|------|-------|
| `id` | string (UUID) | |
| `title` | string | 1 to 100 characters, trimmed |
| `description` | string | 1 to 1000 characters, trimmed |
| `status` | `Draft` \| `Submitted` \| `Approved` \| `Rejected` \| `Cancelled` | starts as `Draft` |
| `createdBy` | string | id of the Creator |
| `createdAt`, `updatedAt` | ISO timestamp | |
| `history` | array | one entry per successful change: `{ action, from, to, by, role, at }`, oldest first |

Rejected attempts (wrong role, invalid transition) are not recorded in `history`; only changes that happened are.

## API reference

All responses are JSON. Success is `{ "data": ... }`. Errors are `{ "error": { "code", "message", "details?" } }`.

| Method | Path | Body | Success |
|--------|------|------|---------|
| POST | `/api/requests` | `{ title, description }` | 201, the new request (status `Draft`) |
| GET | `/api/requests?status=<Status>` | none | 200, requests visible to the caller, optionally filtered |
| GET | `/api/requests/:id` | none | 200, one request |
| POST | `/api/requests/:id/transition` | `{ action }` | 200, the updated request |

Validation: `title` is trimmed, 1-100 characters; `description` is trimmed, 1-1000 characters; `action` is one of `submit`, `approve`, `reject`, `cancel`. Unknown fields are rejected. `details` on a validation error is Zod's `flatten()` output.

The examples below assume the dev server on `localhost:3000`. Set `ID` to the `id` returned by the create call.

### Create a request

```bash
curl -i -X POST http://localhost:3000/api/requests \
  -H 'content-type: application/json' \
  -H 'x-user-id: creator-1' -H 'x-user-role: Creator' \
  -d '{"title":"New laptop","description":"Replace my 2019 machine"}'
```

### List requests

```bash
# Everything the caller may see
curl -i http://localhost:3000/api/requests \
  -H 'x-user-id: creator-1' -H 'x-user-role: Creator'

# Filtered by status
curl -i 'http://localhost:3000/api/requests?status=Submitted' \
  -H 'x-user-id: reviewer-1' -H 'x-user-role: Reviewer'
```

### Get one request

```bash
curl -i http://localhost:3000/api/requests/$ID \
  -H 'x-user-id: creator-1' -H 'x-user-role: Creator'
```

### Transition a request

```bash
# Creator submits
curl -i -X POST http://localhost:3000/api/requests/$ID/transition \
  -H 'content-type: application/json' \
  -H 'x-user-id: creator-1' -H 'x-user-role: Creator' \
  -d '{"action":"submit"}'

# Reviewer approves (use "reject" to reject)
curl -i -X POST http://localhost:3000/api/requests/$ID/transition \
  -H 'content-type: application/json' \
  -H 'x-user-id: reviewer-1' -H 'x-user-role: Reviewer' \
  -d '{"action":"approve"}'
```

### Error cases

**400 `VALIDATION_ERROR`: invalid body** (`details.fieldErrors` names the fields)

```bash
curl -i -X POST http://localhost:3000/api/requests \
  -H 'content-type: application/json' \
  -H 'x-user-id: creator-1' -H 'x-user-role: Creator' \
  -d '{"title":"   ","description":"x","extra":true}'
```

**400 `VALIDATION_ERROR`: malformed JSON**

```bash
curl -i -X POST http://localhost:3000/api/requests \
  -H 'content-type: application/json' \
  -H 'x-user-id: creator-1' -H 'x-user-role: Creator' \
  -d '{not json'
```

**400 `VALIDATION_ERROR`: unknown status filter**

```bash
curl -i 'http://localhost:3000/api/requests?status=Nope' \
  -H 'x-user-id: creator-1' -H 'x-user-role: Creator'
```

**401 `UNAUTHENTICATED`: missing or invalid identity headers**

```bash
curl -i http://localhost:3000/api/requests
curl -i http://localhost:3000/api/requests -H 'x-user-id: creator-1' -H 'x-user-role: Admin'
```

**403 `FORBIDDEN`: role not allowed for the action** (a Creator approving)

```bash
curl -i -X POST http://localhost:3000/api/requests/$ID/transition \
  -H 'content-type: application/json' \
  -H 'x-user-id: creator-1' -H 'x-user-role: Creator' \
  -d '{"action":"approve"}'
```

**404 `NOT_FOUND`: unknown id, or not visible to the caller** (another creator's request, or a Draft seen by a Reviewer)

```bash
curl -i http://localhost:3000/api/requests/does-not-exist \
  -H 'x-user-id: creator-1' -H 'x-user-role: Creator'

curl -i http://localhost:3000/api/requests/$ID \
  -H 'x-user-id: creator-2' -H 'x-user-role: Creator'
```

**409 `INVALID_TRANSITION`: action not valid from the current status** (submitting an already submitted request)

```bash
curl -i -X POST http://localhost:3000/api/requests/$ID/transition \
  -H 'content-type: application/json' \
  -H 'x-user-id: creator-1' -H 'x-user-role: Creator' \
  -d '{"action":"submit"}'
# {"error":{"code":"INVALID_TRANSITION","message":"Cannot submit a request that is Submitted"}}
```

`500 INTERNAL_ERROR` is returned for unexpected failures; internals are not leaked in the message.

## Using the UI

Open `/`, pick a user in **Acting as**, then create, filter and act on requests. Buttons follow the transition table, but they are a convenience only. Tick **Show every action** to display all four buttons on every request (and the create form for Reviewers). Clicking one that the rules forbid shows the backend's error in a toast, which demonstrates that enforcement lives on the server.

## Assumptions

- Cancel is allowed only from Draft and Submitted. Approved, Rejected and Cancelled are terminal.
- A Reviewer cannot see Drafts; they are reported as `404`, not `403`, so their existence is not revealed.
- A Creator sees only their own requests. Another creator's request is `404`.
- Only Creators may create requests.
- Storage is in-memory and resets whenever the server restarts.
- Authentication is simulated with headers (see above).

## Design decisions

- **One transition function.** The transition table lives in a single module (`src/lib/domain/transitions.ts`) and every status change goes through `validateTransition`. Adding a status or action is a one-place change.
- **Thin routes.** Route handlers parse the request, call the service and format the response. They hold no business rules.
- **Framework-free domain.** `src/lib/domain` imports nothing from Next.js or Zod and never touches HTTP, so it can be tested directly.
- **Validation at the edge.** Zod schemas live in `src/lib/validation` and run before the service is called.
- **Structured errors.** The domain throws `DomainError` with a stable `code`; one mapper turns codes into HTTP statuses and the `{ error: { code, message, details? } }` body. The UI keys off `code`, not message text.
- **Server is the authority.** The UI's button logic is a copy of the table for convenience. It is never trusted.
- **Audit trail.** Every successful change appends an immutable `history` entry (actor, role, from and to status, time). The domain returns copies, so callers cannot rewrite it.
- **Dependency-light client.** Plain CSS, no UI libraries; a small typed `fetch` wrapper throws `ApiError` carrying `{ code, message, details }`.

## Project structure

```
src/
  app/
    page.tsx                 dashboard entry
    layout.tsx
    globals.css
    api/requests/...         route handlers
    api/__tests__/           route-level tests (status codes, validation, roles)
  components/                Dashboard, CreateRequestForm, RequestList, StatusBadge, ToastRegion, UserSwitcher, SiteFooter
  lib/
    client/                  api.ts (typed fetch), types.ts, actions.ts (button rules), users.ts
    domain/                  service.ts, transitions.ts, errors.ts, __tests__/
    validation/              Zod schemas
    http/                    error mapping, header auth
    store.ts                 in-memory store
  types.ts                   shared domain types
```

## Author

Built by **Aman Kumar** ([GitHub](https://github.com/Aman110204) · [LinkedIn](https://linkedin.com/in/amankumar110204)). Released under the MIT license.
