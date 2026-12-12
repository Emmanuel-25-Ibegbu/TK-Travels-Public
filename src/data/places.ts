/** Cities + checklists, people, and preferences (see supabase/002_cities_people_profile.sql). */
import { useCallback, useEffect, useState } from 'react'
import { DEMO_USER_ID, errorText, isDemo } from '../lib/demo'
import { safeUrl } from '../lib/links'
import { supabase } from '../lib/supabase'
import { nul, str, useTable, type Row, type TableSpec } from './table'

// ---------- types ----------

export interface City {
  id?: string
  name: string
  country?: string
  neighborhood?: string
  notes?: string
}

export interface ChecklistItem {
  id?: string
  cityId: string
  category: string
  title: string
  notes?: string
  mapUrl?: string
  websiteUrl?: string
  done: boolean
}

export interface Person {
  id?: string
  name: string
  isOrganization: boolean
  city?: string
  company?: string
  role?: string
  email?: string
  phone?: string
  notes?: string
  suggestedBy?: string
  lastContact?: string
}

export interface Preferences {
  displayName?: string
  homeBase?: string
  hotelBrands?: string
  food?: string
  workSpots?: string
  otherNotes?: string
  checklistCategories?: string[]
  avatarPath?: string
}

/** The checklist template from the brief. The user can add and remove categories in their profile. */
export const DEFAULT_CATEGORIES = [
  'Hairdresser',
  'Nail salon',
  'Private cook',
  'Cleaner',
  'Coffee and coworking',
  'Restaurants',
  'Airbnbs',
  'Groceries',
  'Transit',
  'Things to do / events',
  'Day trips',
]

export const categoriesOf = (p: Preferences) =>
  p.checklistCategories && p.checklistCategories.length ? p.checklistCategories : DEFAULT_CATEGORIES

export { mapSearchUrl, safeUrl, sameCity } from '../lib/links'

// ---------- table specs (module constants so hooks stay stable) ----------

const citySpec: TableSpec<City> = {
  table: 'cities',
  columns: 'id,name,country,neighborhood,notes',
  orderBy: 'name',
  fromRow: (r: Row) => ({
    id: String(r.id),
    name: String(r.name),
    country: str(r.country),
    neighborhood: str(r.neighborhood),
    notes: str(r.notes),
  }),
  toRow: (c) => ({
    name: c.name.trim(),
    country: c.country ? c.country.toUpperCase() : null,
    neighborhood: nul(c.neighborhood),
    notes: nul(c.notes),
  }),
  demo: () => !import.meta.env.DEV ? [] : [
    { id: 'c1', name: 'London', country: 'GB', neighborhood: 'Sample neighbourhood' },
    { id: 'c2', name: 'Valencia', country: 'ES', notes: 'Sample city plan with no dates yet' },
  ],
}

const itemSpec: TableSpec<ChecklistItem> = {
  table: 'checklist_items',
  columns: 'id,city_id,category,title,notes,map_url,website_url,done',
  orderBy: 'created_at',
  fromRow: (r: Row) => ({
    id: String(r.id),
    cityId: String(r.city_id),
    category: String(r.category),
    title: String(r.title),
    notes: str(r.notes),
    mapUrl: str(r.map_url),
    websiteUrl: str(r.website_url),
    done: Boolean(r.done),
  }),
  toRow: (i) => ({
    city_id: i.cityId,
    category: i.category,
    title: i.title.trim(),
    notes: nul(i.notes),
    map_url: nul(safeUrl(i.mapUrl)),
    website_url: nul(safeUrl(i.websiteUrl)),
    done: i.done,
  }),
  demo: () => !import.meta.env.DEV ? [] : [
    { id: 'i1', cityId: 'c1', category: 'Coffee and coworking', title: 'Sample café', done: true },
    { id: 'i2', cityId: 'c1', category: 'Restaurants', title: 'Sample bistro', notes: 'Bib Gourmand', done: false },
  ],
}

const personSpec: TableSpec<Person> = {
  table: 'people',
  columns: 'id,name,is_organization,city,company,role,email,phone,notes,suggested_by,last_contact',
  orderBy: 'name',
  fromRow: (r: Row) => ({
    id: String(r.id),
    name: String(r.name),
    isOrganization: Boolean(r.is_organization),
    city: str(r.city),
    company: str(r.company),
    role: str(r.role),
    email: str(r.email),
    phone: str(r.phone),
    notes: str(r.notes),
    suggestedBy: str(r.suggested_by),
    lastContact: str(r.last_contact),
  }),
  toRow: (p) => ({
    name: p.name.trim(),
    is_organization: p.isOrganization,
    city: nul(p.city),
    company: nul(p.company),
    role: nul(p.role),
    email: nul(p.email),
    phone: nul(p.phone),
    notes: nul(p.notes),
    suggested_by: nul(p.suggestedBy),
    last_contact: p.lastContact || null,
  }),
  demo: () => !import.meta.env.DEV ? [] : [
    { id: 'p1', name: 'Sample Contact', isOrganization: false, city: 'London', company: 'Example Ltd', notes: 'Met at a demo' },
    { id: 'p2', name: 'Sample Studio', isOrganization: true, city: 'London' },
    { id: 'p3', name: 'Second Sample', isOrganization: false, city: 'London', suggestedBy: 'Sample Contact' },
  ],
}

export const useCities = () => useTable(citySpec)
export const useChecklistItems = () => useTable(itemSpec)
export const usePeople = () => useTable(personSpec)

// ---------- preferences (one row per user) ----------

const prefsFromRow = (r: Row): Preferences => ({
  displayName: str(r.display_name),
  homeBase: str(r.home_base),
  hotelBrands: str(r.hotel_brands),
  food: str(r.food),
  workSpots: str(r.work_spots),
  otherNotes: str(r.other_notes),
  checklistCategories: Array.isArray(r.checklist_categories) ? (r.checklist_categories as string[]) : undefined,
  avatarPath: str(r.avatar_path),
})

const prefsToRow = (p: Preferences) => ({
  display_name: nul(p.displayName),
  home_base: nul(p.homeBase),
  hotel_brands: nul(p.hotelBrands),
  food: nul(p.food),
  work_spots: nul(p.workSpots),
  other_notes: nul(p.otherNotes),
  checklist_categories: p.checklistCategories?.length ? p.checklistCategories : null,
  avatar_path: nul(p.avatarPath),
})

let demoPrefs: Preferences = {}

export async function currentUserId(): Promise<string> {
  if (isDemo) return DEMO_USER_ID
  const id = (await supabase?.auth.getSession())?.data.session?.user.id
  if (!id) throw new Error('Not signed in.')
  return id
}

export function usePreferences() {
  const [prefs, setPrefs] = useState<Preferences>({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    try {
      setError(null)
      if (isDemo) {
        setPrefs(demoPrefs)
      } else {
        const { data, error: err } = await supabase!.from('preferences').select('*').maybeSingle()
        if (err) throw err
        setPrefs(data ? prefsFromRow(data as Row) : {})
      }
    } catch (e) {
      setError(`Could not load preferences. ${errorText(e)}`)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const save = useCallback(
    async (patch: Partial<Preferences>) => {
      const next = { ...prefs, ...patch }
      if (isDemo) {
        demoPrefs = next
      } else {
        const user_id = await currentUserId()
        const { error: err } = await supabase!
          .from('preferences')
          .upsert({ user_id, ...prefsToRow(next) }, { onConflict: 'user_id' })
        if (err) throw err
      }
      setPrefs(next)
    },
    [prefs],
  )

  return { prefs, loading, error, save, refresh }
}

export type PrefsApi = ReturnType<typeof usePreferences>
