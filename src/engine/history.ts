/**
 * Spots gaps in the logged history that would make day counts wrong:
 * - trips older than the first logged one that fall inside the 180-day window
 * - nothing logged between the last trip and today
 */
import { fromDay, toDay, type ISODate } from './dates'
import { visaRules, type VisaRules } from './rules'
import { tripRange, type Trip } from './trips'

export interface HistoryGaps {
  /** First logged day, when it is later than the start of the Schengen window. */
  firstLogged: ISODate | null
  /** Start of the Schengen window ending today (how far back counts look). */
  lookBackTo: ISODate
  /** Last logged day before today, when nothing covers today and nothing is logged after it up to today. */
  lastLogged: ISODate | null
}

export function historyGaps(trips: readonly Trip[], today: ISODate, rules: VisaRules = visaRules): HistoryGaps {
  const t = toDay(today)
  const rule = rules.zones.schengen.rule
  const windowDays = rule.type === 'rolling' ? rule.windowDays : 180
  const lookBack = t - windowDays + 1

  let first: number | null = null
  let lastPastEnd: number | null = null
  let coversToday = false
  for (const trip of trips) {
    const r = tripRange(trip, today)
    if (!r) continue
    if (first === null || r[0] < first) first = r[0]
    if (r[0] <= t && r[1] >= t) coversToday = true
    if (r[0] <= t) {
      const end = Math.min(r[1], t)
      if (lastPastEnd === null || end > lastPastEnd) lastPastEnd = end
    }
  }

  return {
    firstLogged: first !== null && first > lookBack ? fromDay(first) : null,
    lookBackTo: fromDay(lookBack),
    lastLogged: !coversToday && lastPastEnd !== null && lastPastEnd < t ? fromDay(lastPastEnd) : null,
  }
}
