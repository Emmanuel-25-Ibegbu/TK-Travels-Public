/**
 * Calendar-date helpers for the day engine.
 *
 * Dates are stored as ISO strings ('2026-10-03'). Internally we turn them into
 * "day numbers" (whole days since 1970-01-01, counted in UTC) so that day
 * arithmetic is plain integer maths with no time zones or daylight saving.
 */

export type ISODate = string

const MS_PER_DAY = 86_400_000
const ISO_RE = /^(\d{4})-(\d{2})-(\d{2})$/

export function isIsoDate(value: string): boolean {
  return tryToDay(value) !== null
}

function tryToDay(iso: string): number | null {
  const m = ISO_RE.exec(iso)
  if (!m) return null
  const y = Number(m[1])
  const mo = Number(m[2]) - 1
  const d = Number(m[3])
  const t = Date.UTC(y, mo, d)
  const back = new Date(t)
  if (back.getUTCFullYear() !== y || back.getUTCMonth() !== mo || back.getUTCDate() !== d) {
    return null // e.g. 2026-02-30
  }
  return t / MS_PER_DAY
}

/** '2026-10-03' → day number. Throws on anything that is not a real calendar date. */
export function toDay(iso: ISODate): number {
  const day = tryToDay(iso)
  if (day === null) throw new Error(`Not a valid date (expected YYYY-MM-DD): "${iso}"`)
  return day
}

/** Day number → '2026-10-03'. */
export function fromDay(day: number): ISODate {
  return new Date(day * MS_PER_DAY).toISOString().slice(0, 10)
}

/**
 * Same day-of-month N months later. If that month is shorter, use its last day
 * (Aug 31 + 6 months = Feb 28/29).
 */
export function addMonths(day: number, months: number): number {
  const dt = new Date(day * MS_PER_DAY)
  const total = dt.getUTCMonth() + months
  const y = dt.getUTCFullYear() + Math.floor(total / 12)
  const m = ((total % 12) + 12) % 12
  const lastOfMonth = new Date(Date.UTC(y, m + 1, 0)).getUTCDate()
  return Date.UTC(y, m, Math.min(dt.getUTCDate(), lastOfMonth)) / MS_PER_DAY
}

/** Today's date on the device's own clock and time zone, as an ISO string. */
export function todayIso(now: Date = new Date()): ISODate {
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}
