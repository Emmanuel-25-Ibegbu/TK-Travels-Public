/**
 * "Export all my data": one JSON file with everything the signed-in person
 * has saved. Supabase's free plan has no downloadable backups, so this is the
 * backup. The profile photo is not included.
 */
import { format } from 'date-fns'
import type { Trip } from '../engine'
import type { ChecklistItem, City, Person, Preferences } from './places'

export interface ExportInput {
  trips: Trip[]
  cities: City[]
  checklistItems: ChecklistItem[]
  people: Person[]
  preferences: Preferences
}

/** What the export button needs: the data, whether it has all loaded, and any load problem. */
export interface BackupSource {
  input: ExportInput
  ready: boolean
  problem: string | null
}

/** Drops the database ids, which mean nothing outside the app. */
function withoutId<T extends { id?: string }>(row: T): Omit<T, 'id'> {
  const { id: _id, ...rest } = row
  return rest
}

export function buildExport(input: ExportInput, now: Date = new Date()) {
  const { avatarPath: _photo, ...preferences } = input.preferences
  const cityIds = new Set(input.cities.map((c) => c.id))
  const orphanItems = input.checklistItems.filter((i) => !cityIds.has(i.cityId))
  return {
    app: 'TK Travel',
    format: 1,
    exportedAt: now.toISOString(),
    note: 'A copy of everything saved in TK Travel, except the profile photo. It contains personal details: keep it somewhere safe.',
    counts: {
      trips: input.trips.length,
      cities: input.cities.length,
      checklistItems: input.checklistItems.length,
      people: input.people.length,
    },
    trips: [...input.trips].sort((a, b) => a.entryDate.localeCompare(b.entryDate)).map(withoutId),
    cities: input.cities.map((c) => ({
      ...withoutId(c),
      checklist: input.checklistItems
        .filter((i) => i.cityId === c.id)
        .map(({ id: _id, cityId: _city, ...item }) => item),
    })),
    // Only if something ever points at a city that no longer exists, so nothing is lost.
    ...(orphanItems.length ? { otherChecklistItems: orphanItems.map(withoutId) } : {}),
    people: input.people.map(withoutId),
    preferences,
  }
}

export const exportFileName = (now: Date = new Date()) => `tk-travel-export-${format(now, 'yyyy-MM-dd')}.json`

/** Saves the file through the browser (a download on laptops, the share/save sheet on phones). */
export function downloadJson(data: unknown, fileName: string) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
