/**
 * One small hook for every "list of rows" table (cities, checklist items,
 * people): load all, save one (insert or update), delete one.
 * Row Level Security in Supabase limits every call to the signed-in user.
 */
import { useCallback, useEffect, useState } from 'react'
import { errorText, isDemo } from '../lib/demo'
import { supabase } from '../lib/supabase'

export type Row = Record<string, unknown>

export interface TableSpec<T extends { id?: string }> {
  table: string
  columns: string
  orderBy: string
  ascending?: boolean
  fromRow: (r: Row) => T
  toRow: (item: T) => Row
  /** Sample rows for laptop demo mode only. */
  demo: () => T[]
}

const demoStores = new Map<string, unknown[]>()

function db() {
  if (!supabase) throw new Error('Not connected to Supabase.')
  return supabase
}

export function useTable<T extends { id?: string }>(spec: TableSpec<T>) {
  const [rows, setRows] = useState<T[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const list = useCallback(async (): Promise<T[]> => {
    if (isDemo) {
      if (!demoStores.has(spec.table)) demoStores.set(spec.table, spec.demo())
      return [...(demoStores.get(spec.table) as T[])]
    }
    const { data, error: err } = await db()
      .from(spec.table)
      .select(spec.columns)
      .order(spec.orderBy, { ascending: spec.ascending ?? true })
    if (err) throw err
    return (data as unknown as Row[]).map(spec.fromRow)
  }, [spec])

  const refresh = useCallback(async () => {
    try {
      setError(null)
      setRows(await list())
    } catch (e) {
      setError(`Could not load ${spec.table.replace('_', ' ')}. ${errorText(e)}`)
    } finally {
      setLoading(false)
    }
  }, [list, spec.table])

  useEffect(() => {
    void refresh()
  }, [refresh])

  /** Insert (no id) or update (with id). Returns the saved item, including its new id. */
  const save = useCallback(
    async (item: T): Promise<T> => {
      let saved: T
      if (isDemo) {
        const store = demoStores.get(spec.table) as T[]
        saved = item.id ? item : { ...item, id: `demo-${Date.now()}-${Math.random().toString(36).slice(2, 7)}` }
        demoStores.set(
          spec.table,
          item.id ? store.map((r) => (r.id === item.id ? saved : r)) : [...store, saved],
        )
      } else {
        const q = item.id
          ? db().from(spec.table).update(spec.toRow(item)).eq('id', item.id)
          : db().from(spec.table).insert(spec.toRow(item))
        const { data, error: err } = await q.select(spec.columns).single()
        if (err) throw err
        saved = spec.fromRow(data as unknown as Row)
      }
      await refresh()
      return saved
    },
    [spec, refresh],
  )

  const remove = useCallback(
    async (id: string) => {
      if (isDemo) {
        demoStores.set(
          spec.table,
          (demoStores.get(spec.table) as T[]).filter((r) => r.id !== id),
        )
      } else {
        const { error: err } = await db().from(spec.table).delete().eq('id', id)
        if (err) throw err
      }
      await refresh()
    },
    [spec.table, refresh],
  )

  return { rows, loading, error, save, remove, refresh }
}

export type TableApi<T extends { id?: string }> = ReturnType<typeof useTable<T>>

/** Text column helpers: empty strings are stored as NULL. */
export const str = (v: unknown): string | undefined => (typeof v === 'string' && v !== '' ? v : undefined)
export const nul = (v: string | undefined | null): string | null => (v && v.trim() ? v.trim() : null)
