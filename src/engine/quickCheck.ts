/**
 * Quick check: "If I go to <country> from <entry> to <exit>, is that OK?"
 *
 * Answers with one of:
 * - ok               — fits, with how many days to spare at the tightest point
 * - over             — over by N days (N = days to cut from the end), the latest
 *                      exit that would fit, and the earliest entry date on which
 *                      the whole stay fits
 * - later-trip-over  — the stay itself fits but pushes an already planned trip
 *                      over the limit
 * - no-limit         — the country is not in a tracked zone
 *
 * All logged trips count, including planned future ones.
 */
import { fromDay, toDay, type ISODate } from './dates'
import {
  firstRollingOverDay,
  lastAllowedDay,
  limitLabel,
  usedOn,
  visitAround,
} from './limits'
import { visaRules, zoneOf, type PerVisitRule, type RollingRule, type VisaRules, type ZoneOrOther } from './rules'
import { DayCounter, withStay, zoneDays, type Trip } from './trips'

export type CheckStatus = 'ok' | 'over' | 'later-trip-over' | 'no-limit'

export interface QuickCheckInput {
  country: string
  entryDate: ISODate
  exitDate: ISODate
}

export interface QuickCheckResult {
  zone: ZoneOrOther
  zoneName: string
  status: CheckStatus
  limitLabel: string | null
  /** Length of the proposed stay, entry and exit days included. */
  stayDays: number
  /** Rolling: most days used in any window during the stay. Per visit: length of the whole visit. */
  peakUsed: number | null
  /** When ok: how many more days would still fit at the tightest point. */
  daysToSpare: number | null
  /** When over: how many days to cut from the end of the stay. */
  overBy: number | null
  /** When over: the last exit date that fits with this entry date (null if even day 1 is over). */
  latestExit: ISODate | null
  /** Earliest entry date (on or after the one asked about) on which the whole stay fits. */
  earliestEntry: ISODate | null
  /** True when the stay is longer than the limit allows on any dates. */
  neverFits: boolean
  /** When later-trip-over: the first planned day that would go over. */
  laterTripOverOn: ISODate | null
  /** Plain-language notes to show under the answer. */
  notes: string[]
}

interface Verdict {
  ok: boolean
  /** First day of the stay that breaks the limit. */
  firstBadInStay: number | null
  /** First already-planned day after the stay that this stay pushes over. */
  laterBad: number | null
  peakUsed: number
  daysToSpare: number
}

function rollingVerdict(existing: Set<number>, entry: number, exit: number, rule: RollingRule): Verdict {
  const union = new DayCounter(withStay(existing, entry, exit))
  const before = new DayCounter(existing)

  let peak = 0
  for (let d = entry; d <= exit; d++) peak = Math.max(peak, usedOn(union, d, rule))
  const firstBadInStay = firstRollingOverDay(union, entry, exit, rule)

  // Planned days after the stay are affected until the stay leaves their window.
  let laterBad: number | null = null
  for (let d = exit + 1; d <= exit + rule.windowDays - 1; d++) {
    if (!union.has(d)) continue
    if (usedOn(union, d, rule) > rule.maxDays && usedOn(before, d, rule) <= rule.maxDays) {
      laterBad = d
      break
    }
  }
  return {
    ok: firstBadInStay === null && laterBad === null,
    firstBadInStay,
    laterBad,
    peakUsed: peak,
    daysToSpare: rule.maxDays - peak,
  }
}

function perVisitVerdict(existing: Set<number>, entry: number, exit: number, rule: PerVisitRule): Verdict {
  const union = withStay(existing, entry, exit)
  const [first, last] = visitAround(union, entry, exit)
  const allowed = lastAllowedDay(first, rule)
  const visitDays = last - first + 1
  if (last <= allowed) {
    return { ok: true, firstBadInStay: null, laterBad: null, peakUsed: visitDays, daysToSpare: allowed - last }
  }
  const firstBad = allowed + 1
  return {
    ok: false,
    firstBadInStay: firstBad <= exit ? Math.max(firstBad, entry) : null,
    laterBad: firstBad > exit ? firstBad : null,
    peakUsed: visitDays,
    daysToSpare: allowed - last,
  }
}

export function quickCheck(
  trips: readonly Trip[],
  input: QuickCheckInput,
  today: ISODate,
  rules: VisaRules = visaRules,
): QuickCheckResult {
  const entry = toDay(input.entryDate)
  const exit = toDay(input.exitDate)
  if (exit < entry) throw new Error('Exit date is before the entry date.')

  const zone = zoneOf(input.country, rules)
  const stayDays = exit - entry + 1
  const notes: string[] = []
  const hint = rules.notInSchengen[input.country.trim().toUpperCase()]

  if (zone === 'other') {
    if (hint) notes.push(hint)
    return {
      zone,
      zoneName: 'Other',
      status: 'no-limit',
      limitLabel: null,
      stayDays,
      peakUsed: null,
      daysToSpare: null,
      overBy: null,
      latestExit: null,
      earliestEntry: null,
      neverFits: false,
      laterTripOverOn: null,
      notes: notes.length ? notes : ['No day limit is tracked for this country.'],
    }
  }

  const config = rules.zones[zone]
  const rule = config.rule
  if (zone !== 'schengen' && hint) notes.push(hint)
  if (trips.some((t) => t.exitDate === null && zoneOf(t.country, rules) === zone)) {
    notes.push('A trip with no exit date is counted up to today only.')
  }

  const existing = zoneDays(trips, zone, today, rules)
  const verdictFor = (e: number, x: number): Verdict =>
    rule.type === 'rolling' ? rollingVerdict(existing, e, x, rule) : perVisitVerdict(existing, e, x, rule)

  const v = verdictFor(entry, exit)

  // Earliest entry on/after the requested one where the full stay fits.
  let earliest: number | null = v.ok ? entry : null
  let neverFits = false
  if (!v.ok) {
    if (rule.type === 'rolling' && stayDays > rule.maxDays) {
      neverFits = true
    } else {
      let lastExisting = entry
      for (const d of existing) if (d > lastExisting) lastExisting = d
      // Past this point the stay no longer touches any logged day, so it must fit
      // if it ever can. (Per-visit month limits vary slightly by month, hence +366.)
      const horizon = lastExisting + (rule.type === 'rolling' ? rule.windowDays + 1 : 2 + 366)
      for (let e = entry + 1; e <= horizon; e++) {
        if (verdictFor(e, e + stayDays - 1).ok) {
          earliest = e
          break
        }
      }
      if (earliest === null) neverFits = true
    }
  }

  let status: CheckStatus = 'ok'
  let overBy: number | null = null
  let latestExit: ISODate | null = null
  if (v.firstBadInStay !== null) {
    status = 'over'
    overBy = exit - v.firstBadInStay + 1
    latestExit = v.firstBadInStay > entry ? fromDay(v.firstBadInStay - 1) : null
  } else if (v.laterBad !== null) {
    status = 'later-trip-over'
  }

  return {
    zone,
    zoneName: config.name,
    status,
    limitLabel: limitLabel(rule),
    stayDays,
    peakUsed: v.peakUsed,
    daysToSpare: status === 'ok' ? v.daysToSpare : null,
    overBy,
    latestExit,
    earliestEntry: earliest === null ? null : fromDay(earliest),
    neverFits,
    laterTripOverOn: v.laterBad === null ? null : fromDay(v.laterBad),
    notes,
  }
}
