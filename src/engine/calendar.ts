/** Which zone(s) each calendar day was spent in, for the month view. */
import { fromDay, toDay, type ISODate } from './dates'
import { visaRules, zoneOf, type VisaRules, type ZoneOrOther } from './rules'
import { tripRange, type Trip } from './trips'

const ORDER: ZoneOrOther[] = ['schengen', 'uk', 'ireland', 'other']

/** Map of ISO date → zones spent there that day (a travel day can have two). Only days in [from, to]. */
export function zonesByDay(
  trips: readonly Trip[],
  from: ISODate,
  to: ISODate,
  today: ISODate,
  rules: VisaRules = visaRules,
): Map<ISODate, ZoneOrOther[]> {
  const a = toDay(from)
  const b = toDay(to)
  const byDay = new Map<number, Set<ZoneOrOther>>()
  for (const trip of trips) {
    const r = tripRange(trip, today)
    if (!r) continue
    const zone = zoneOf(trip.country, rules)
    for (let d = Math.max(r[0], a); d <= Math.min(r[1], b); d++) {
      if (!byDay.has(d)) byDay.set(d, new Set())
      byDay.get(d)!.add(zone)
    }
  }
  const out = new Map<ISODate, ZoneOrOther[]>()
  for (const [d, zones] of byDay) out.set(fromDay(d), ORDER.filter((z) => zones.has(z)))
  return out
}

/** How many days in [from, to] were spent in each zone (a day in two zones counts for both). */
export function zoneDayCounts(map: Map<ISODate, ZoneOrOther[]>): Record<ZoneOrOther, number> {
  const counts: Record<ZoneOrOther, number> = { schengen: 0, uk: 0, ireland: 0, other: 0 }
  for (const zones of map.values()) for (const z of zones) counts[z]++
  return counts
}
