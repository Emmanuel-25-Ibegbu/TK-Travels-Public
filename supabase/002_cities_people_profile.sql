-- TK Travel, database step 2: city plans + checklists, people, preferences, profile photo.
-- Run once in Supabase: SQL Editor → New query → paste all of this → Run.
-- Safe to run again. Needs step 1 (001_trips.sql) to have been run first.
--
-- Privacy: every table has Row Level Security with one rule:
-- "only rows where user_id is the signed-in person". The photo storage
-- bucket is private, and each person can only touch files in their own folder.

-- City plans (with or without dates; dates come from trips).
create table if not exists public.cities (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name          text not null,
  country       text check (country is null or country ~ '^[A-Z]{2}$'),
  neighborhood  text,                 -- e.g. "Old Town"
  notes         text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- Checklist items for a city. The category is stored by name, so removing a
-- category from the template never deletes items.
create table if not exists public.checklist_items (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  city_id      uuid not null references public.cities (id) on delete cascade,
  category     text not null,
  title        text not null,
  notes        text,
  map_url      text,
  website_url  text,
  done         boolean not null default false,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists checklist_items_city_idx on public.checklist_items (city_id);

-- People and organisations, by city.
create table if not exists public.people (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name            text not null,
  is_organization boolean not null default false,
  city            text,
  company         text,
  role            text,
  email           text,
  phone           text,
  notes           text,
  suggested_by    text,                -- "suggested introduction" from another contact
  last_contact    date,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists people_user_city_idx on public.people (user_id, city);

-- Preferences: one row per person.
create table if not exists public.preferences (
  user_id               uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  display_name          text,
  home_base             text,
  hotel_brands          text,
  food                  text,
  work_spots            text,
  other_notes           text,
  checklist_categories  text[],        -- empty = use the app's default template
  avatar_path           text,          -- file in the private "avatars" bucket
  updated_at            timestamptz not null default now()
);

-- Same privacy rule and updated_at trigger on every table above.
do $$
declare t text;
begin
  foreach t in array array['cities', 'checklist_items', 'people', 'preferences'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('drop policy if exists "Own rows only" on public.%I', t);
    execute format(
      'create policy "Own rows only" on public.%I for all to authenticated '
      'using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
    execute format('drop trigger if exists %I on public.%I', t || '_set_updated_at', t);
    execute format(
      'create trigger %I before update on public.%I for each row execute function public.set_updated_at()',
      t || '_set_updated_at', t);
  end loop;
end $$;

-- Private bucket for the profile photo (max 5 MB, images only).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

drop policy if exists "Own avatar: read" on storage.objects;
create policy "Own avatar: read" on storage.objects
  for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "Own avatar: add" on storage.objects;
create policy "Own avatar: add" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "Own avatar: change" on storage.objects;
create policy "Own avatar: change" on storage.objects
  for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "Own avatar: delete" on storage.objects;
create policy "Own avatar: delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
