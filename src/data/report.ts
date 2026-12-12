/**
 * "Export as PDF": turns everything saved into an easy-to-read report
 * (trips table, each city with its checklist, people by city, preferences).
 * The phone or laptop then saves it as a PDF through its own print screen.
 */
import { toDay, todayIso, zoneOf } from '../engine'
import { ZONE_LABEL } from '../components/ui'
import { fmtDate, fmtRange } from '../lib/format'
import { safeUrl } from '../lib/links'
import { countryName } from './countries'
import type { ExportInput } from './export'
import type { Preferences } from './places'

const PREF_LABELS: Array<[keyof Preferences, string]> = [
  ['homeBase', 'Home base'],
  ['hotelBrands', 'Hotels and brands'],
  ['food', 'Food'],
  ['workSpots', 'Places to work'],
  ['otherNotes', 'Other notes'],
]

const place = (city: string | undefined, code: string | undefined) =>
  [city, code ? countryName(code) : undefined].filter(Boolean).join(', ')

/**
 * @param categories the checklist template, in the order the app shows it;
 *   items under categories no longer in the template come after, A to Z.
 */
export function buildReport(input: ExportInput, categories: string[], now: Date = new Date()) {
  const today = todayIso(now)
  const name = input.preferences.displayName?.trim()

  const trips = [...input.trips]
    .sort((a, b) => a.entryDate.localeCompare(b.entryDate))
    .map((t) => {
      const planned = t.entryDate > today
      const last = t.exitDate ?? (planned ? null : today)
      return {
        dates: fmtRange(t.entryDate, t.exitDate),
        place: place(t.city, t.country),
        zone: ZONE_LABEL[zoneOf(t.country)],
        days: last ? toDay(last) - toDay(t.entryDate) + 1 : null,
        planned,
        note: t.note ?? '',
      }
    })

  const order = (category: string) => {
    const i = categories.indexOf(category)
    return i >= 0 ? i : categories.length
  }
  const cities = [...input.cities]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((c) => {
      const items = input.checklistItems.filter((i) => i.cityId === c.id)
      const names = [...new Set(items.map((i) => i.category))].sort(
        (a, b) => order(a) - order(b) || a.localeCompare(b),
      )
      return {
        name: c.name,
        country: c.country ? countryName(c.country) : '',
        neighborhood: c.neighborhood ?? '',
        notes: c.notes ?? '',
        done: items.filter((i) => i.done).length,
        total: items.length,
        groups: names.map((category) => ({
          category,
          items: items
            .filter((i) => i.category === category)
            .map(({ title, done, notes, mapUrl, websiteUrl }) => ({
              title,
              done,
              notes: notes ?? '',
              // Same check as the Cities screen: only web links, never javascript: or other schemes.
              mapUrl: safeUrl(mapUrl),
              websiteUrl: safeUrl(websiteUrl),
            })),
        })),
      }
    })

  const NO_CITY = 'No city'
  const byCity = new Map<string, ExportInput['people']>()
  for (const p of input.people) {
    const key = p.city?.trim() || NO_CITY
    byCity.set(key, [...(byCity.get(key) ?? []), p])
  }
  const people = [...byCity.entries()]
    .sort(([a], [b]) => (a === NO_CITY ? 1 : b === NO_CITY ? -1 : a.localeCompare(b)))
    .map(([city, list]) => ({
      city,
      people: [...list]
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((p) => ({
          name: p.name,
          isOrganization: p.isOrganization,
          work: [p.role, p.company].filter(Boolean).join(', '),
          contact: [p.email, p.phone].filter(Boolean).join(' · '),
          suggestedBy: p.suggestedBy ?? '',
          lastContact: p.lastContact ? fmtDate(p.lastContact) : '',
          notes: p.notes ?? '',
        })),
    }))

  const preferences = PREF_LABELS.flatMap(([key, label]) => {
    const value = input.preferences[key]
    return typeof value === 'string' && value.trim() ? [{ label, value: value.trim() }] : []
  })

  return {
    title: name ? `${name}: travel record` : 'Travel record',
    exported: fmtDate(today),
    trips,
    cities,
    people,
    preferences,
  }
}

export type Report = ReturnType<typeof buildReport>

/** Suggested PDF name (browsers use the page title). */
export const reportTitle = (now: Date = new Date()) => `TK Travel ${todayIso(now)}`
