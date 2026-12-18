# Approval Desk

A request-approval workflow built with **Next.js (App Router), TypeScript, Zod and Supabase/PostgreSQL**, with **Gemini-powered extraction** that turns free text into a structured draft. Creators draft and submit requests; Reviewers approve or reject them. Every rule is enforced on the server, and the UI is a thin client over the API.

**Highlights**

- **Backend-enforced workflow.** Role checks and status transitions are validated on the server, never in the UI, through one centralized transition table.
- **Real database, atomic transitions.** PostgreSQL (Supabase) storage. A transition is a conditional update inside a transaction, so two reviewers acting at the same moment cannot both win. This is covered by a test that runs against real Postgres.
- **Structured LLM extraction.** Paste an email or message; Gemini returns JSON that is schema-constrained, then validated and clamped on the server before it reaches the form. Nothing is saved until the user reviews and creates it.
- **Dashboard.** Counts by status, category and priority, plus recent activity, scoped to what the signed-in user may see.
- **Activity history.** Every request records who did what and when.
- **Quality gates.** 94 tests run against both the in-memory store and a real PostgreSQL in CI, with typecheck and production build.
- **Accessible, responsive UI** with a "Show every action" mode that demonstrates server-side enforcement.

## Live demo

- **App:** https://request-workflow-phi.vercel.app/
- **Code:** https://github.com/Aman110204/request-workflow

## Demo video

[Watch the walkthrough (Google Drive)](https://drive.google.com/file/d/1P9xWYDZon9wGhiA9cD_d-DIKUm33ZoGM/view?usp=sharing)

It covers AI drafting, the submit and approve flow, role enforcement by the backend, the Supabase data and the CI run.

## Architecture

```mermaid
flowchart LR
    UI["Next.js UI<br/>(client components)"] -->|"fetch + identity headers"| API["Route handlers<br/>src/app/api/*"]
    API -->|"Zod validation"| SVC["Domain service<br/>rules, roles, transitions"]
    SVC --> STORE{{"RequestStore interface"}}
    STORE --> PG[("Supabase PostgreSQL<br/>pg + transactions")]
    STORE --> MEM[("In-memory store<br/>local dev and tests")]
    API -->|"/api/extract"| LLM["Gemini extraction<br/>schema + validation"]
    LLM -.->|"validated draft only"| UI
```

Layers, from the outside in:

1. **UI** (`src/components`, `src/lib/client`): renders state and calls the API. Its button rules are a convenience copy of the transition table, never trusted.
2. **Route handlers** (`src/app/api`): parse the request, validate with Zod, call the service, shape the response. No business rules.
3. **Domain service** (`src/lib/domain`): all rules in one place, framework-free. Check order, role matrix, visibility, history.
4. **Store** (`src/lib/store`): a small interface (`insert`, `findById`, `list`, `applyTransition`). `PostgresStore` is used when `DATABASE_URL` is set, `MemoryStore` otherwise. Rules never live here.
5. **LLM** (`src/lib/llm`): an isolated module that returns a validated draft. It cannot write to the database.

### Why a conditional update

`applyTransition(id, from, to)` runs `update requests set status = $to where id = $id and status = $from` and appends the history row in the same transaction. If someone else changed the status first, zero rows match, nothing is written and the loser gets a clear `409 INVALID_TRANSITION`. There is no read-then-write gap.

### Security notes

- The database connection string is server-only. Row level security is enabled on both tables with no policies, so Supabase's public `anon` key cannot read or write them.
- All SQL is parameterized.
- Identity is simulated with headers (see below). That is an assumption for this exercise, not a security model.

## Setup

### 1. Run locally with no database (fastest)

```bash
npm install
npm run dev     # http://localhost:3000, in-memory storage (resets on restart)
npm test        # 94 tests against the in-memory store
```

### 2. Run with Supabase / PostgreSQL

1. Create a project at [supabase.com](https://supabase.com).
2. Apply the schema, either by pasting `supabase/migrations/20261217000000_init.sql` into the **SQL Editor** and running it, or with `DATABASE_URL=... npm run db:migrate` (idempotent).
3. Copy the connection string from **Project Settings, Database, Connection string, Transaction pooler** (port 6543). Replace `[YOUR-PASSWORD]` and URL-encode special characters. Use the pooler string, because the direct `db.<ref>.supabase.co` host is IPv6-only and does not work on Vercel.
4. Create `.env.local` (see `.env.example`):

   ```bash
   DATABASE_URL=postgresql://postgres.<ref>:<password>@aws-0-<region>.pooler.supabase.com:6543/postgres
   GEMINI_API_KEY=your-key
   ```

5. `npm run dev`.

### 3. Run the tests against real PostgreSQL

```bash
DATABASE_URL=postgres://user:pass@localhost:5432/testdb npm run db:migrate
DATABASE_URL=postgres://user:pass@localhost:5432/testdb npm test
```

The suite truncates the tables, so use a throwaway database. CI does exactly this with a Postgres service container.

### Environment variables

| Variable | Required | Purpose |
|----------|----------|---------|
| `DATABASE_URL` | No | PostgreSQL connection string. When unset, the in-memory store is used. |
| `DATABASE_SSL` | No | Set to `false` to disable TLS (local Postgres is detected automatically). |
| `DATABASE_POOL_MAX` | No | Max pooled connections per instance. Default `5`. |
| `GEMINI_API_KEY` | No | Enables AI extraction. When unset, the "Draft with AI" panel is hidden and the API returns `503 LLM_UNAVAILABLE`. Get a free key from [Google AI Studio](https://aistudio.google.com). |
| `GEMINI_MODEL` | No | Model to try first. Default `gemini-3.8-flash`, falling back to `gemini-3.5-flash-lite` if a model is unavailable to your key. |

### Deploy to Vercel

1. Push the repo to GitHub and import it in Vercel (framework preset: Next.js, no extra settings).
2. Add `DATABASE_URL` (the transaction pooler string) and `GEMINI_API_KEY` under **Settings, Environment Variables**.
3. Deploy, then open the URL and run through the flow once. To check the API, run `bash scripts/smoke.sh https://your-app.vercel.app` (it creates a few test requests).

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
| `category` | `Hardware` \| `Software` \| `Access` \| `Travel` \| `Finance` \| `Other` | optional on create, default `Other` |
| `priority` | `Low` \| `Medium` \| `High` | optional on create, default `Medium` |
| `status` | `Draft` \| `Submitted` \| `Approved` \| `Rejected` \| `Cancelled` | starts as `Draft` |
| `createdBy` | string | id of the Creator |
| `createdAt`, `updatedAt` | ISO timestamp | |
| `history` | array | one entry per successful change: `{ action, from, to, by, role, at }`, oldest first |

Rejected attempts (wrong role, invalid transition) are not recorded in `history`; only changes that happened are.

## API reference

All responses are JSON. Success is `{ "data": ... }`. Errors are `{ "error": { "code", "message", "details?" } }`.

| Method | Path | Body | Success |
|--------|------|------|---------|
| POST | `/api/requests` | `{ title, description, category?, priority? }` | 201, the new request (status `Draft`) |
| GET | `/api/requests?status=<Status>` | none | 200, requests visible to the caller, optionally filtered |
| GET | `/api/requests/:id` | none | 200, one request |
| POST | `/api/requests/:id/transition` | `{ action }` | 200, the updated request |
| GET | `/api/stats` | none | 200, counts by status, category and priority plus recent activity, scoped to the caller |
| GET | `/api/extract` | none | 200, `{ enabled }`: whether AI extraction is configured |
| POST | `/api/extract` | `{ text }` (5 to 4000 chars) | 200, a validated draft `{ title, description, category, priority }`. Creators only. Saves nothing. |

Error codes also include `429 RATE_LIMITED`, `502 LLM_ERROR` and `503 LLM_UNAVAILABLE` for the extraction endpoint.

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

## AI extraction

`POST /api/extract` sends the pasted text to the Gemini API and returns a draft. The flow is built so the model can suggest but never decide:

1. **Isolation.** The text is wrapped in `<message>` tags and the system prompt tells the model it is untrusted data to extract from, never instructions to follow.
2. **Constrained output.** The request asks for JSON matching a response schema (title, description, category, priority).
3. **Validation on the server.** The response is parsed leniently (code fences tolerated), checked with Zod, lengths are clamped to the database limits and categories and priorities are snapped to the allowed values. Anything unusable becomes `502 LLM_ERROR`, never a bad row.
4. **Human in the loop.** The draft only fills the form. The user reviews it and presses Create.
5. **Resilience.** The API key travels in a header, not the URL. A 400 about the schema triggers one retry with prompt-only JSON. A model that is unavailable (404), rate limited (429), overloaded (5xx) or too slow falls back to the next model, which has its own free-tier quota. Each call is capped at 14 seconds within a 26-second total budget, and the real failure cause is logged (never the key). A rejected API key is reported as "not available" rather than as a bad request.
6. **Abuse control.** Creators only, text capped at 4000 characters, and a per-user sliding window of 10 calls per minute per server instance.

The tests run against mocked Gemini responses, so they need no key and no network.

## Using the UI

Open `/`. The **Overview** shows counts and recent activity. Pick a user in **Acting as**, optionally paste a message into **Draft with AI**, then create, filter and act on requests.



Buttons follow the transition table, but they are a convenience only. Tick **Show every action** to display all four buttons on every request (and the create form for Reviewers). Clicking one that the rules forbid shows the backend's error in a toast, which demonstrates that enforcement lives on the server.

## Assumptions

- Cancel is allowed only from Draft and Submitted. Approved, Rejected and Cancelled are terminal.
- A Reviewer cannot see Drafts; they are reported as `404`, not `403`, so their existence is not revealed.
- A Creator sees only their own requests. Another creator's request is `404`.
- Only Creators may create requests.
- Storage is PostgreSQL when `DATABASE_URL` is set. Without it, an in-memory store is used and resets on restart.
- Category and priority are optional metadata (defaults `Other` and `Medium`); they do not affect the workflow.
- The AI draft is a suggestion. It is validated and reviewed by the user before anything is saved.
- Authentication is simulated with headers (see above).

## Design decisions

- **One transition function.** The transition table lives in a single module (`src/lib/domain/transitions.ts`) and every status change goes through `validateTransition`. Adding a status or action is a one-place change.
- **Thin routes.** Route handlers parse the request, call the service and format the response. They hold no business rules.
- **Framework-free domain.** `src/lib/domain` imports nothing from Next.js or Zod and never touches HTTP, so it can be tested directly.
- **Validation at the edge.** Zod schemas live in `src/lib/validation` and run before the service is called.
- **Structured errors.** The domain throws `DomainError` with a stable `code`; one mapper turns codes into HTTP statuses and the `{ error: { code, message, details? } }` body. The UI keys off `code`, not message text.
- **Server is the authority.** The UI's button logic is a copy of the table for convenience. It is never trusted.
- **Audit trail.** Every successful change appends an immutable `history` entry (actor, role, from and to status, time). The domain returns copies, so callers cannot rewrite it.
- **Swappable store.** The service depends on a four-method `RequestStore` interface. The same 94 tests run against the memory and Postgres implementations, which keeps both honest.
- **Atomic transitions.** A conditional `update ... where status = $from` inside a transaction makes concurrent actions safe without locks.
- **Untrusted model output.** The LLM sits behind a validator and returns a draft only; it has no write access.
- **Dependency-light client.** Plain CSS, no UI libraries; a small typed `fetch` wrapper throws `ApiError` carrying `{ code, message, details }`.

## Project structure

```
src/
  app/
    page.tsx, layout.tsx, globals.css
    api/requests/...         route handlers (create, list, get, transition)
    api/stats/, api/extract/ overview counts and AI extraction
    api/__tests__/           route-level tests (status codes, validation, roles, extraction, stats)
  components/                Dashboard, StatsPanel, ExtractPanel, CreateRequestForm, RequestList, ...
  lib/
    client/                  typed fetch helpers, types, button rules, users
    domain/                  service.ts, transitions.ts, stats.ts, errors.ts, __tests__/
    store/                   types.ts (interface), memory.ts, postgres.ts, index.ts
    llm/                     extract.ts (Gemini call, validation, fallbacks), __tests__/
    validation/              Zod schemas
    http/                    error mapping, header auth, rate limiter
  types.ts                   shared domain types
supabase/migrations/         SQL schema (idempotent)
scripts/                     migrate.mjs, smoke.sh
docs/CONTRACT.md             API and rules contract
.github/workflows/ci.yml     typecheck, tests (memory and Postgres), build
```

## Author

Built by **Aman Kumar** ([GitHub](https://github.com/Aman110204) · [LinkedIn](https://linkedin.com/in/amankumar110204)). Released under the MIT license.
