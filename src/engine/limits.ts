/**
 * The two kinds of limit the app knows:
 *
 * - rolling (Schengen): at most `maxDays` days in any window of `windowDays`
 *   days. The window ends on the day being checked, so on day D it covers
 *   D-179 … D. A day spent on day X leaves the window on X + 180.
 * - perVisit (UK, Ireland): each continuous stretch in the zone is one visit,
 *   and a visit may last at most N days or N calendar months.
 */
import { addMonths } from './dates'
import type { PerVisitRule, RollingRule, ZoneRule } from './rules'
import type { DayCounter } from './trips'

// ---------- rolling ----------

/** Days used in the window that ends on `day`. */
export function usedOn(counter: DayCounter, day: number, rule: RollingRule): number {
  return counter.countBetween(day - rule.windowDays + 1, day)
}

/** First day in [from, to] that is spent in the zone and breaks the limit. */
export function firstRollingOverDay(
  counter: DayCounter,
  from: number,
  to: number,
  rule: RollingRule,
): number | null {
  for (let d = from; d <= to; d++) {
    if (counter.has(d) && usedOn(counter, d, rule) > rule.maxDays) return d
  }
  return null
}

// ---------- per visit ----------

/** Last day a visit starting on `visitStart` may last. */
export function lastAllowedDay(visitStart: number, rule: PerVisitRule): number {
  if (rule.maxDays !== undefined) return visitStart + rule.maxDays - 1
  // Cautious reading of "6 months": leave by the day before the same date 6 months later.
  return addMonths(visitStart, rule.maxMonths ?? 0) - 1
}

/** The continuous run of zone days that contains `start`…`end` (which must all be zone days). */
export function visitAround(days: ReadonlySet<number>, start: number, end: number): [number, number] {
  let first = start
  let last = end
  while (days.has(first - 1)) first--
  while (days.has(last + 1)) last++
  return [first, last]
}

/** All visits (continuous runs of days), in date order. */
export function visitsOf(days: ReadonlySet<number>): Array<[number, number]> {
  const sorted = [...days].sort((a, b) => a - b)
  const runs: Array<[number, number]> = []
  for (const d of sorted) {
    const lastRun = runs[runs.length - 1]
    if (lastRun && d === lastRun[1] + 1) lastRun[1] = d
    else runs.push([d, d])
  }
  return runs
}

// ---------- labels ----------

export function limitLabel(rule: ZoneRule): string {
  if (rule.type === 'rolling') return `${rule.maxDays} days in any ${rule.windowDays}`
  if (rule.maxDays !== undefined) return `${rule.maxDays} days per visit`
  return `${rule.maxMonths} months per visit`
}
