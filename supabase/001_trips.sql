-- TK Travel, database step 1: the trip log.
-- Run once in Supabase: SQL Editor → New query → paste all of this → Run.
-- Safe to run again: it only creates what is missing.
--
-- Privacy: Row Level Security (RLS) is on, and every rule says
-- "only rows where user_id is the signed-in person". Visitors who are not
-- signed in get nothing at all.

create table if not exists public.trips (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  country     text not null check (country ~ '^[A-Z]{2}$'),   -- 2-letter code, e.g. FR
  city        text,
  entry_date  date not null,
  exit_date   date,                                             -- empty = still there
  note        text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint trips_exit_after_entry check (exit_date is null or exit_date >= entry_date)
);

create index if not exists trips_user_entry_idx on public.trips (user_id, entry_date);

-- Keep updated_at current on every edit.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trips_set_updated_at on public.trips;
create trigger trips_set_updated_at
  before update on public.trips
  for each row execute function public.set_updated_at();

-- Privacy rules.
alter table public.trips enable row level security;

revoke all on public.trips from anon;
grant select, insert, update, delete on public.trips to authenticated;

drop policy if exists "Own trips: read" on public.trips;
create policy "Own trips: read" on public.trips
  for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "Own trips: add" on public.trips;
create policy "Own trips: add" on public.trips
  for insert to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists "Own trips: change" on public.trips;
create policy "Own trips: change" on public.trips
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "Own trips: delete" on public.trips;
create policy "Own trips: delete" on public.trips
  for delete to authenticated
  using (user_id = (select auth.uid()));
