-- Request-approval workflow schema (Supabase / PostgreSQL).
-- Idempotent: safe to run more than once.

create table if not exists public.requests (
  seq         bigint generated always as identity,
  id          uuid primary key default gen_random_uuid(),
  title       text not null check (char_length(title) between 1 and 100),
  description text not null check (char_length(description) between 1 and 1000),
  category    text not null default 'Other'
              check (category in ('Hardware','Software','Access','Travel','Finance','Other')),
  priority    text not null default 'Medium'
              check (priority in ('Low','Medium','High')),
  status      text not null default 'Draft'
              check (status in ('Draft','Submitted','Approved','Rejected','Cancelled')),
  created_by  text not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table if not exists public.request_history (
  id          bigint generated always as identity primary key,
  request_id  uuid not null references public.requests (id) on delete cascade,
  action      text not null check (action in ('create','submit','approve','reject','cancel')),
  from_status text check (from_status in ('Draft','Submitted','Approved','Rejected','Cancelled')),
  to_status   text not null check (to_status in ('Draft','Submitted','Approved','Rejected','Cancelled')),
  actor_id    text not null,
  actor_role  text not null check (actor_role in ('Creator','Reviewer')),
  at          timestamptz not null default now()
);

create unique index if not exists requests_seq_idx on public.requests (seq);
create index if not exists requests_created_by_idx on public.requests (created_by);
create index if not exists requests_status_idx on public.requests (status);
create index if not exists request_history_request_idx on public.request_history (request_id, id);

-- The app talks to Postgres from the server only. Enabling row level security with
-- no policies blocks the public Supabase API keys (anon / authenticated) from these
-- tables; the server's database role bypasses RLS.
alter table public.requests enable row level security;
alter table public.request_history enable row level security;
