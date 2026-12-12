-- TK Travel, database step 3: a tiny "are you awake?" check.
-- Supabase's free plan pauses a project after 7 days with no activity.
-- The GitHub robot in .github/workflows/keep-alive.yml calls this twice a
-- week so the app never goes to sleep.
--
-- It reads no tables and only answers "awake", so it is safe to allow with
-- the public (publishable) key.
--
-- Run once in Supabase: SQL Editor → New query → paste all of this → Run.
-- Safe to run again.

create or replace function public.keep_alive()
returns text
language sql
stable
security invoker
set search_path = ''
as $$ select 'awake'::text $$;

revoke all on function public.keep_alive() from public;
grant execute on function public.keep_alive() to anon, authenticated;
