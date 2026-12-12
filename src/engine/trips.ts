/**
 * Turns logged trips into the set of calendar days spent in each zone.
 *
 * Counting rules (from the project brief):
 * - Entry and exit days both count as full days.
 * - A day spent partly in two zones counts for both (each zone has its own set).
 * - Two trips in the same zone that share a day only count that day once.
 * - No exit date means "still here": the trip counts up to and including today.
 */
import { toDay, type ISODate } from './dates'
import { zoneOf, visaRules, type VisaRules, type ZoneOrOther } from './rules'

export interface Trip {
  id?: string
  /** 2-letter country code, e.g. 'FR'. */
  country: string
  entryDate: ISODate
  /** null = still there. */
  exitDate: ISODate | null
  city?: string
  note?: string
}

/** Problems with a trip as typed in a form; empty list = fine. */
export function validateTrip(trip: Trip): string[] {
  const problems: string[] = []
  if (!/^[A-Za-z]{2}$/.test(trip.country.trim())) problems.push('Choose a country.')
  let entry: number | null = null
  try {
    entry = toDay(trip.entryDate)
  } catch {
    problems.push('Entry date is not a valid date.')
  }
  if (trip.exitDate !== null) {
    try {
      const exit = toDay(trip.exitDate)
      if (entry !== null && exit < entry) problems.push('Exit date is before the entry date.')
    } catch {
      problems.push('Exit date is not a valid date.')
    }
  }
  return problems
}

/** First and last day number of a trip, or null if the trip is invalid. */
export function tripRange(trip: Trip, today: ISODate): [number, number] | null {
  if (validateTrip(trip).length > 0) return null
  const start = toDay(trip.entryDate)
  const end = trip.exitDate === null ? Math.max(start, toDay(today)) : toDay(trip.exitDate)
  return [start, end]
}

/** Every day number spent in `zone`, across all trips. */
export function zoneDays(
  trips: readonly Trip[],
  zone: ZoneOrOther,
  today: ISODate,
  rules: VisaRules = visaRules,
): Set<number> {
  const days = new Set<number>()
  for (const trip of trips) {
    if (zoneOf(trip.country, rules) !== zone) continue
    const range = tripRange(trip, today)
    if (!range) continue
    for (let d = range[0]; d <= range[1]; d++) days.add(d)
  }
  return days
}

/** Adds every day from `start` to `end` (inclusive) to a copy of `days`. */
export function withStay(days: ReadonlySet<number>, start: number, end: number): Set<number> {
  const out = new Set(days)
  for (let d = start; d <= end; d++) out.add(d)
  return out
}

/**
 * Fast "how many of these days fall between a and b" lookups.
 * Keeps the days sorted and uses binary search.
 */
export class DayCounter {
  private readonly sorted: number[]

  constructor(days: Iterable<number>) {
    this.sorted = [...new Set(days)].sort((x, y) => x - y)
  }

  /** Number of days d with a <= d <= b. */
  countBetween(a: number, b: number): number {
    if (b < a) return 0
    return this.lowerBound(b + 1) - this.lowerBound(a)
  }

  has(day: number): boolean {
    const i = this.lowerBound(day)
    return this.sorted[i] === day
  }

  get last(): number | null {
    return this.sorted.length ? this.sorted[this.sorted.length - 1] : null
  }

  /** Index of the first stored day >= x. */
  private lowerBound(x: number): number {
    let lo = 0
    let hi = this.sorted.length
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (this.sorted[mid] < x) lo = mid + 1
      else hi = mid
    }
    return lo
  }
}
