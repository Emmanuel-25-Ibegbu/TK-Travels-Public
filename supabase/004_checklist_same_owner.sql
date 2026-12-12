-- TK Travel, database step 4: a checklist item can only belong to a city with the same owner.
-- Run once in Supabase: SQL Editor → New query → paste all of this → Run.
-- Safe to run again. Needs steps 1 and 2 to have been run first.
--
-- Why: checklist_items.city_id pointed at cities(id) only. Foreign key checks
-- ignore Row Level Security, so a signed-in user who knew the random ID of
-- someone else's city could have attached their own item to it. They could
-- never see that city, but the owner deleting the city would have deleted
-- the stranger's item too.
--
-- Fix: the link now uses the city ID and the owner together. An item's
-- user_id must match its city's user_id, or the database refuses the row.
-- This holds for every write, whoever makes it.

do $$
begin
  -- A foreign key needs a unique target, so make (id, user_id) unique on cities.
  -- id is already unique on its own, so this never rejects existing rows.
  if not exists (select 1 from pg_constraint where conname = 'cities_id_user_id_key') then
    alter table public.cities add constraint cities_id_user_id_key unique (id, user_id);
  end if;

  -- If any existing item already points at another owner's city, the script
  -- stops here with an error naming checklist_items_city_same_owner, and
  -- nothing changes. Run only the final query below to see how many items.
  if not exists (select 1 from pg_constraint where conname = 'checklist_items_city_same_owner') then
    alter table public.checklist_items
      add constraint checklist_items_city_same_owner
      foreign key (city_id, user_id) references public.cities (id, user_id) on delete cascade;
  end if;
end $$;

-- Check. Expected: rule_in_place = 1, items_on_other_owners_cities = 0.
select
  (select count(*) from pg_constraint where conname = 'checklist_items_city_same_owner') as rule_in_place,
  (select count(*)
     from public.checklist_items i
     join public.cities c on c.id = i.city_id
    where c.user_id <> i.user_id) as items_on_other_owners_cities;
