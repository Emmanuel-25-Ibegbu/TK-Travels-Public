/** Reading and writing trips in Supabase. Row Level Security limits every call to the signed-in user's rows. */
import { useCallback, useEffect, useState } from 'react'
import type { Trip } from '../engine'
import { errorText, isDemo } from '../lib/demo'
import { supabase } from '../lib/supabase'

export { errorText }

interface TripRow {
  id: string
  country: string
  city: string | null
  entry_date: string
  exit_date: string | null
  note: string | null
}

const COLUMNS = 'id,country,city,entry_date,exit_date,note'

const fromRow = (r: TripRow): Trip => ({
  id: r.id,
  country: r.country,
  city: r.city ?? undefined,
  entryDate: r.entry_date,
  exitDate: r.exit_date,
  note: r.note ?? undefined,
})

const toRow = (t: Trip) => ({
  country: t.country.trim().toUpperCase(),
  city: t.city?.trim() || null,
  entry_date: t.entryDate,
  exit_date: t.exitDate,
  note: t.note?.trim() || null,
})

function db() {
  if (!supabase) throw new Error('Not connected to Supabase.')
  return supabase
}

export async function listTrips(): Promise<Trip[]> {
  const { data, error } = await db().from('trips').select(COLUMNS).order('entry_date', { ascending: false })
  if (error) throw error
  return (data as TripRow[]).map(fromRow)
}

export async function saveTrip(trip: Trip): Promise<void> {
  const row = toRow(trip)
  const { error } = trip.id
    ? await db().from('trips').update(row).eq('id', trip.id)
    : await db().from('trips').insert(row)
  if (error) throw error
}

export async function deleteTrip(id: string): Promise<void> {
  const { error } = await db().from('trips').delete().eq('id', id)
  if (error) throw error
}

/**
 * Laptop-only demo data (localhost/?demo), made-up trips kept in memory.
 * `import.meta.env.DEV` is false on the live site, so none of this ships.
 */
const DEMO_TRIPS: Trip[] = [
  { id: 'd1', country: 'PT', city: 'Lisbon', entryDate: '2026-06-01', exitDate: '2026-06-20' },
  { id: 'd2', country: 'GB', city: 'London', entryDate: '2026-08-15', exitDate: '2026-10-03' },
  { id: 'd3', country: 'NL', city: 'Amsterdam', entryDate: '2026-10-03', exitDate: '2026-10-08' },
  { id: 'd4', country: 'IE', city: 'Dublin', entryDate: '2026-10-11', exitDate: '2026-10-14' },
  { id: 'd5', country: 'ES', city: 'Valencia', entryDate: '2027-01-10', exitDate: '2027-02-20', note: 'Sample planned trip' },
]
let demoStore: Trip[] = DEMO_TRIPS

async function demoList() {
  return [...demoStore].sort((a, b) => b.entryDate.localeCompare(a.entryDate))
}

/** All trips plus save/delete, shared by the Home, Trips and Check tabs. */
export function useTrips() {
  const [trips, setTrips] = useState<Trip[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    try {
      setError(null)
      setTrips(isDemo ? await demoList() : await listTrips())
    } catch (e) {
      setError(`Could not load trips. ${errorText(e)}`)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const save = useCallback(
    async (trip: Trip) => {
      if (isDemo) {
        demoStore = trip.id
          ? demoStore.map((t) => (t.id === trip.id ? trip : t))
          : [...demoStore, { ...trip, id: `d${Date.now()}` }]
      } else {
        await saveTrip(trip)
      }
      await refresh()
    },
    [refresh],
  )

  const remove = useCallback(
    async (id: string) => {
      if (isDemo) demoStore = demoStore.filter((t) => t.id !== id)
      else await deleteTrip(id)
      await refresh()
    },
    [refresh],
  )

  return { trips, loading, error, save, remove, refresh }
}

export type TripsApi = ReturnType<typeof useTrips>
