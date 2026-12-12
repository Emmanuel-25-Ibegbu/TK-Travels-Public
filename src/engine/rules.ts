/**
 * Loads and checks visa-rules.json, and maps a country to its zone.
 *
 * parseRules() is strict on purpose: if someone edits the JSON by hand and
 * makes a mistake, the tests (and so the deploy) fail with a clear message
 * instead of the app silently counting days wrong.
 */
import rawRules from '../../visa-rules.json'

export const ZONE_IDS = ['schengen', 'uk', 'ireland'] as const
export type ZoneId = (typeof ZONE_IDS)[number]
export type ZoneOrOther = ZoneId | 'other'

export interface RollingRule {
  type: 'rolling'
  /** Most days allowed inside any window. */
  maxDays: number
  /** Window length in days, ending on the day being checked. */
  windowDays: number
}

export interface PerVisitRule {
  type: 'perVisit'
  /** Limit per visit in days (Ireland: 90)... */
  maxDays?: number
  /** ...or in calendar months (UK: 6). Exactly one of the two is set. */
  maxMonths?: number
}

export type ZoneRule = RollingRule | PerVisitRule

export interface ZoneConfig {
  name: string
  rule: ZoneRule
  countries: string[]
  countsInPractice?: string[]
  /** Optional "days in the last N days" figure shown as information only. */
  infoWindowDays?: number
  notes?: string[]
}

export interface VisaRules {
  lastReviewed: string
  passport: string
  carefulWhenDaysLeftAtMost: number
  zones: Record<ZoneId, ZoneConfig>
  notInSchengen: Record<string, string>
  toVerify: string[]
}

const COUNTRY_RE = /^[A-Z]{2}$/

function fail(msg: string): never {
  throw new Error(`visa-rules.json: ${msg}`)
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

function positiveInt(v: unknown, where: string): number {
  if (typeof v !== 'number' || !Number.isInteger(v) || v <= 0) {
    fail(`${where} must be a whole number above 0 (got ${JSON.stringify(v)})`)
  }
  return v
}

function countryList(v: unknown, where: string): string[] {
  if (!Array.isArray(v)) fail(`${where} must be a list of country codes`)
  for (const c of v) {
    if (typeof c !== 'string' || !COUNTRY_RE.test(c)) {
      fail(`${where} has "${String(c)}", which is not a 2-letter uppercase country code like "FR"`)
    }
  }
  return v as string[]
}

function parseRule(v: unknown, where: string): ZoneRule {
  if (!isObject(v)) fail(`${where} is missing`)
  if (v.type === 'rolling') {
    const maxDays = positiveInt(v.maxDays, `${where}.maxDays`)
    const windowDays = positiveInt(v.windowDays, `${where}.windowDays`)
    if (maxDays > windowDays) fail(`${where}.maxDays cannot be larger than windowDays`)
    return { type: 'rolling', maxDays, windowDays }
  }
  if (v.type === 'perVisit') {
    const hasDays = v.maxDays !== undefined
    const hasMonths = v.maxMonths !== undefined
    if (hasDays === hasMonths) fail(`${where} needs exactly one of maxDays or maxMonths`)
    return hasDays
      ? { type: 'perVisit', maxDays: positiveInt(v.maxDays, `${where}.maxDays`) }
      : { type: 'perVisit', maxMonths: positiveInt(v.maxMonths, `${where}.maxMonths`) }
  }
  fail(`${where}.type must be "rolling" or "perVisit"`)
}

export function parseRules(raw: unknown): VisaRules {
  if (!isObject(raw)) fail('the file must contain one JSON object')
  if (!isObject(raw.zones)) fail('"zones" is missing')
  const zonesRaw = raw.zones

  const seen = new Map<string, string>()
  const zones = {} as Record<ZoneId, ZoneConfig>
  for (const id of ZONE_IDS) {
    const z = zonesRaw[id]
    if (!isObject(z)) fail(`zones.${id} is missing`)
    if (typeof z.name !== 'string' || !z.name) fail(`zones.${id}.name is missing`)
    const countries = countryList(z.countries, `zones.${id}.countries`)
    const inPractice =
      z.countsInPractice === undefined ? [] : countryList(z.countsInPractice, `zones.${id}.countsInPractice`)
    for (const c of [...countries, ...inPractice]) {
      const other = seen.get(c)
      if (other) fail(`country ${c} is listed in both ${other} and ${id}`)
      seen.set(c, id)
    }
    zones[id] = {
      name: z.name,
      rule: parseRule(z.rule, `zones.${id}.rule`),
      countries,
      countsInPractice: inPractice,
      infoWindowDays:
        z.infoWindowDays === undefined ? undefined : positiveInt(z.infoWindowDays, `zones.${id}.infoWindowDays`),
      notes: Array.isArray(z.notes) ? z.notes.map(String) : [],
    }
  }
  for (const key of Object.keys(zonesRaw)) {
    if (!(ZONE_IDS as readonly string[]).includes(key)) {
      fail(`zones.${key} is not a zone the app knows (expected ${ZONE_IDS.join(', ')})`)
    }
  }

  const notInSchengen: Record<string, string> = {}
  if (raw.notInSchengen !== undefined) {
    if (!isObject(raw.notInSchengen)) fail('"notInSchengen" must be an object of code → note')
    for (const [code, note] of Object.entries(raw.notInSchengen)) {
      if (!COUNTRY_RE.test(code)) fail(`notInSchengen has "${code}", which is not a 2-letter country code`)
      if (seen.get(code) === 'schengen') fail(`${code} is listed in Schengen and in notInSchengen`)
      notInSchengen[code] = String(note)
    }
  }

  const careful =
    raw.carefulWhenDaysLeftAtMost === undefined
      ? 14
      : raw.carefulWhenDaysLeftAtMost === 0
        ? 0
        : positiveInt(raw.carefulWhenDaysLeftAtMost, 'carefulWhenDaysLeftAtMost')

  return {
    lastReviewed: typeof raw.lastReviewed === 'string' ? raw.lastReviewed : '',
    passport: typeof raw.passport === 'string' ? raw.passport : 'US',
    carefulWhenDaysLeftAtMost: careful,
    zones,
    notInSchengen,
    toVerify: Array.isArray(raw.toVerify) ? raw.toVerify.map(String) : [],
  }
}

/** The rules shipped with the app (from visa-rules.json). */
export const visaRules: VisaRules = parseRules(rawRules)

/** Which zone a country's days count toward. Unknown countries are 'other'. */
export function zoneOf(country: string, rules: VisaRules = visaRules): ZoneOrOther {
  const code = country.trim().toUpperCase()
  for (const id of ZONE_IDS) {
    const z = rules.zones[id]
    if (z.countries.includes(code) || z.countsInPractice?.includes(code)) return id
  }
  return 'other'
}
