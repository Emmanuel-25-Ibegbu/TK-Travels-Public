// Attacks the access rules with two signed-in users and a logged-out visitor.
//
// The real SQL files in this folder run in a throwaway in-memory Postgres, so
// no live data is touched. Only the parts Supabase normally provides (roles,
// auth.uid() and the storage tables) are small stand-ins, set up below.
import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import { beforeAll, describe, expect, it } from 'vitest'

const ALICE = '11111111-1111-4111-8111-111111111111'
const BOB = '22222222-2222-4222-8222-222222222222'

const STAND_INS = `
  create role anon nologin;
  create role authenticated nologin;
  create schema auth;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable
    as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create schema storage;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets (id), name text);
  create function storage.foldername(name text) returns text[] language sql immutable
    as $$ select (string_to_array(name, '/'))[1 : cardinality(string_to_array(name, '/')) - 1] $$;
  alter table storage.objects enable row level security;
  grant usage on schema public, auth, storage to anon, authenticated;
  grant all on storage.objects to anon, authenticated;
  -- Worst case: every new table starts wide open, so the SQL files must close it.
  alter default privileges in schema public grant all on tables to anon, authenticated;
  insert into auth.users values ('${ALICE}'), ('${BOB}');
`

const sqlFile = (name: string) => readFileSync(new URL(name, import.meta.url), 'utf8')

async function database(files: string[]) {
  const db = new PGlite()
  await db.exec(STAND_INS)
  for (const file of files) await db.exec(sqlFile(file))
  return db
}

/** Runs one statement as a signed-in user, or as a logged-out visitor when user is null. */
async function runAs(db: PGlite, user: string | null, sql: string) {
  return db.transaction(async (tx) => {
    await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [user ?? ''])
    await tx.exec(`set local role ${user ? 'authenticated' : 'anon'}`)
    const result = await tx.query(sql)
    return { rows: result.rows, changed: result.affectedRows ?? 0 }
  })
}

const ALL_FILES = ['001_trips.sql', '002_cities_people_profile.sql', '003_keep_alive.sql', '004_checklist_same_owner.sql']
const ALICE_CITY = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'

// For each table: a row Alice owns, and a harmless edit to try on it.
const TABLES = {
  trips: { columns: 'country, entry_date', values: `'FR', '2030-01-01'`, edit: `note = 'changed'` },
  cities: { columns: 'id, name', values: `'${ALICE_CITY}', 'Sample city'`, edit: `notes = 'changed'` },
  checklist_items: { columns: 'city_id, category, title', values: `'${ALICE_CITY}', 'Transit', 'Sample item'`, edit: `notes = 'changed'` },
  people: { columns: 'name', values: `'Sample Contact'`, edit: `notes = 'changed'` },
  preferences: { columns: 'display_name', values: `'Sample User'`, edit: `food = 'changed'` },
}

describe('access rules, with every SQL file applied', () => {
  let db: PGlite
  beforeAll(async () => {
    db = await database(ALL_FILES)
    for (const [table, t] of Object.entries(TABLES)) {
      await runAs(db, ALICE, `insert into public.${table} (${t.columns}) values (${t.values})`)
    }
    await runAs(db, ALICE, `insert into storage.objects (bucket_id, name) values ('avatars', '${ALICE}/photo.jpg')`)
  }, 60_000)

  describe.each(Object.entries(TABLES))('%s', (table, t) => {
    it('the owner can read their own row', async () => {
      expect((await runAs(db, ALICE, `select * from public.${table}`)).rows).toHaveLength(1)
    })

    it('another signed-in user sees nothing', async () => {
      expect((await runAs(db, BOB, `select * from public.${table}`)).rows).toHaveLength(0)
    })

    it('another signed-in user cannot change or delete it', async () => {
      expect((await runAs(db, BOB, `update public.${table} set ${t.edit}`)).changed).toBe(0)
      expect((await runAs(db, BOB, `delete from public.${table}`)).changed).toBe(0)
      expect((await runAs(db, ALICE, `select * from public.${table}`)).rows).toHaveLength(1)
    })

    it('another signed-in user cannot add a row in the owner’s name', async () => {
      const columns = t.columns.replace(/^id, /, '')
      const values = t.columns.startsWith('id, ') ? t.values.replace(/^'[^']*', /, '') : t.values
      await expect(runAs(db, BOB, `insert into public.${table} (user_id, ${columns}) values ('${ALICE}', ${values})`)).rejects.toThrow(
        /row-level security/,
      )
    })

    it('the owner cannot hand their row to someone else', async () => {
      await expect(runAs(db, ALICE, `update public.${table} set user_id = '${BOB}'`)).rejects.toThrow(/row-level security/)
    })

    it('a logged-out visitor is refused every action', async () => {
      for (const sql of [
        `select * from public.${table}`,
        `insert into public.${table} (${t.columns}) values (${t.values})`,
        `update public.${table} set ${t.edit}`,
        `delete from public.${table}`,
      ]) {
        await expect(runAs(db, null, sql)).rejects.toThrow(/permission denied/)
      }
    })
  })

  it('profile photos: another signed-in user cannot see, replace, delete or add files in the owner’s folder', async () => {
    const mine = `from storage.objects where bucket_id = 'avatars'`
    expect((await runAs(db, ALICE, `select * ${mine}`)).rows).toHaveLength(1)
    expect((await runAs(db, BOB, `select * ${mine}`)).rows).toHaveLength(0)
    expect((await runAs(db, BOB, `update storage.objects set name = '${BOB}/photo.jpg'`)).changed).toBe(0)
    expect((await runAs(db, BOB, `delete ${mine}`)).changed).toBe(0)
    await expect(
      runAs(db, BOB, `insert into storage.objects (bucket_id, name) values ('avatars', '${ALICE}/other.jpg')`),
    ).rejects.toThrow(/row-level security/)
    expect((await runAs(db, null, `select * ${mine}`)).rows).toHaveLength(0)
  })

  it('the photo bucket is private', async () => {
    expect((await db.query(`select public from storage.buckets where id = 'avatars'`)).rows).toEqual([{ public: false }])
  })
})

describe('finding F-01: attaching an item to another user’s city', () => {
  const attack = `insert into public.checklist_items (city_id, category, title) values ('${ALICE_CITY}', 'Transit', 'Planted by Bob')`
  const addCity = `insert into public.cities (id, name) values ('${ALICE_CITY}', 'Sample city')`

  it('before the fix (files 001 and 002 only), the database accepts it', async () => {
    const db = await database(ALL_FILES.slice(0, 2))
    await runAs(db, ALICE, addCity)
    expect((await runAs(db, BOB, attack)).changed).toBe(1)
  }, 60_000)

  it('after the fix (file 004), the database refuses it', async () => {
    const db = await database(ALL_FILES)
    await runAs(db, ALICE, addCity)
    await expect(runAs(db, BOB, attack)).rejects.toThrow(/checklist_items_city_same_owner/)
  }, 60_000)
})
