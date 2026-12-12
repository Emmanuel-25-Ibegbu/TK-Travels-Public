/**
 * Dashboard figures per zone, as of a given day ("today").
 * Only days up to and including today count as used; planned trips after
 * today are used to warn about upcoming visits.
 */
import { fromDay, toDay, type ISODate } from './dates'
import { firstRollingOverDay, lastAllowedDay, limitLabel, usedOn, visitsOf } from './limits'
import { visaRules, type PerVisitRule, type RollingRule, type VisaRules, type ZoneId } from './rules'
import { DayCounter, withStay, zoneDays, type Trip } from './trips'

export type ZoneStatus = 'ok' | 'careful' | 'over'

export interface RollingSummary {
  kind: 'rolling'
  zone: ZoneId
  name: string
  limitLabel: string
  maxDays: number
  windowDays: number
  /** Days used in the window ending today. */
  used: number
  left: number
  overBy: number
  windowStart: ISODate
  windowEnd: ISODate
  inZoneToday: boolean
  /** When in the zone today: the last day of the stay if the traveller did not leave. */
  mustLeaveBy: ISODate | null
  /** The next date on which a used day drops out of the window, and how many drop out in a row from then. */
  nextFreeUp: { date: ISODate; days: number } | null
  status: ZoneStatus
}

export interface VisitInfo {
  start: ISODate
  /** Last logged day of the visit (may be in the future if an exit date is planned). */
  end: ISODate
  lastAllowedDay: ISODate
  fits: boolean
}

export interface PerVisitSummary {
  kind: 'perVisit'
  zone: ZoneId
  name: string
  limitLabel: string
  inZoneToday: boolean
  currentVisit: (VisitInfo & { daysSoFar: number; daysLeft: number }) | null
  nextVisit: (VisitInfo & { days: number }) | null
  /** e.g. 365 for the UK "days in the last 12 months" figure; null if not shown. */
  infoWindowDays: number | null
  daysInInfoWindow: number | null
  status: ZoneStatus
}

export type ZoneSummary = RollingSummary | PerVisitSummary

function rollingSummary(
  zone: ZoneId,
  days: Set<number>,
  today: number,
  rule: RollingRule,
  rules: VisaRules,
): RollingSummary {
  const counter = new DayCounter(days)
  const used = usedOn(counter, today, rule)
  const windowStart = today - rule.windowDays + 1
  const inZoneToday = counter.has(today)

  let mustLeaveBy: ISODate | null = null
  if (inZoneToday && used <= rule.maxDays) {
    const staying = new DayCounter(withStay(days, today, today + rule.windowDays))
    const bad = firstRollingOverDay(staying, today, today + rule.windowDays, rule)
    if (bad !== null) mustLeaveBy = fromDay(bad - 1)
  }

  let nextFreeUp: RollingSummary['nextFreeUp'] = null
  for (let x = windowStart; x <= today; x++) {
    if (!counter.has(x)) continue
    let run = 1
    while (x + run <= today && counter.has(x + run)) run++
    nextFreeUp = { date: fromDay(x + rule.windowDays), days: run }
    break
  }

  const left = Math.max(0, rule.maxDays - used)
  const status: ZoneStatus =
    used > rule.maxDays ? 'over' : left <= rules.carefulWhenDaysLeftAtMost ? 'careful' : 'ok'

  return {
    kind: 'rolling',
    zone,
    name: rules.zones[zone].name,
    limitLabel: limitLabel(rule),
    maxDays: rule.maxDays,
    windowDays: rule.windowDays,
    used,
    left,
    overBy: Math.max(0, used - rule.maxDays),
    windowStart: fromDay(windowStart),
    windowEnd: fromDay(today),
    inZoneToday,
    mustLeaveBy,
    nextFreeUp,
    status,
  }
}

function perVisitSummary(
  zone: ZoneId,
  days: Set<number>,
  today: number,
  rule: PerVisitRule,
  rules: VisaRules,
): PerVisitSummary {
  const config = rules.zones[zone]
  const visits = visitsOf(days)
  const info = (v: [number, number]): VisitInfo => {
    const allowed = lastAllowedDay(v[0], rule)
    return { start: fromDay(v[0]), end: fromDay(v[1]), lastAllowedDay: fromDay(allowed), fits: v[1] <= allowed }
  }

  const current = visits.find(([s, e]) => s <= today && today <= e)
  const next = visits.find(([s]) => s > today)

  const currentVisit = current
    ? {
        ...info(current),
        daysSoFar: today - current[0] + 1,
        daysLeft: lastAllowedDay(current[0], rule) - today,
      }
    : null
  const nextVisit = next ? { ...info(next), days: next[1] - next[0] + 1 } : null

  let daysInInfoWindow: number | null = null
  if (config.infoWindowDays) {
    daysInInfoWindow = new DayCounter(days).countBetween(today - config.infoWindowDays + 1, today)
  }

  let status: ZoneStatus = 'ok'
  if (currentVisit) {
    if (currentVisit.daysLeft < 0) status = 'over'
    else if (currentVisit.daysLeft <= rules.carefulWhenDaysLeftAtMost || !currentVisit.fits) status = 'careful'
  } else if (nextVisit && !nextVisit.fits) {
    status = 'careful'
  }

  return {
    kind: 'perVisit',
    zone,
    name: config.name,
    limitLabel: limitLabel(rule),
    inZoneToday: Boolean(current),
    currentVisit,
    nextVisit,
    infoWindowDays: config.infoWindowDays ?? null,
    daysInInfoWindow,
    status,
  }
}

/** Dashboard figures for one zone. */
export function zoneSummary(
  trips: readonly Trip[],
  zone: ZoneId,
  today: ISODate,
  rules: VisaRules = visaRules,
): ZoneSummary {
  const days = zoneDays(trips, zone, today, rules)
  const t = toDay(today)
  const rule = rules.zones[zone].rule
  return rule.type === 'rolling'
    ? rollingSummary(zone, days, t, rule, rules)
    : perVisitSummary(zone, days, t, rule, rules)
}

/** Dashboard figures for every zone. */
export function summarize(
  trips: readonly Trip[],
  today: ISODate,
  rules: VisaRules = visaRules,
): Record<ZoneId, ZoneSummary> {
  return {
    schengen: zoneSummary(trips, 'schengen', today, rules),
    uk: zoneSummary(trips, 'uk', today, rules),
    ireland: zoneSummary(trips, 'ireland', today, rules),
  }
}
