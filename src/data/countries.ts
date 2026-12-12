/** Country list for pickers. Names come from the browser (Intl), so no big name table is needed. */
import { visaRules, zoneOf } from '../engine'

const CODES = (
  'AD AE AF AG AI AL AM AO AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BW BY BZ ' +
  'CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM ' +
  'FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GT GU GW GY HK HN HR HT HU ID IE IL IM IN IQ IR IS IT JE JM ' +
  'JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO ' +
  'MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT ' +
  'PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TG TH TJ TK TL ' +
  'TM TN TO TR TT TV TW TZ UA UG US UY UZ VA VC VE VG VI VN VU WF WS XK YE YT ZA ZM ZW'
).split(' ')

let displayNames: Intl.DisplayNames | null = null
try {
  displayNames = new Intl.DisplayNames(['en'], { type: 'region' })
} catch {
  displayNames = null
}

export function countryName(code: string): string {
  const c = code.toUpperCase()
  try {
    return displayNames?.of(c) ?? c
  } catch {
    return c
  }
}

/** 🇫🇷-style flag from a 2-letter code (shows as letters on systems without flag emoji). */
export function flag(code: string): string {
  return code
    .toUpperCase()
    .replace(/[A-Z]/g, (ch) => String.fromCodePoint(0x1f1e6 + ch.charCodeAt(0) - 65))
}

export interface Country {
  code: string
  name: string
}

const byName = (a: Country, b: Country) => a.name.localeCompare(b.name)
const all: Country[] = CODES.map((code) => ({ code, name: countryName(code) })).sort(byName)

/** Grouped for a <select>: Schengen first, then UK & Ireland, then everything else. */
export const COUNTRY_GROUPS: Array<{ label: string; countries: Country[] }> = [
  { label: 'Schengen Area', countries: all.filter((c) => zoneOf(c.code) === 'schengen') },
  { label: 'UK and Ireland', countries: all.filter((c) => zoneOf(c.code) === 'uk' || zoneOf(c.code) === 'ireland') },
  { label: 'Other countries', countries: all.filter((c) => zoneOf(c.code) === 'other') },
]

// ---------- search ----------

/** Other names people type, so "Holland", "England" or "Canaries" still find the right country. */
const ALIASES: Record<string, string[]> = {
  GB: ['uk', 'great britain', 'britain', 'england', 'scotland', 'wales', 'northern ireland'],
  NL: ['holland'],
  US: ['usa', 'america', 'united states of america'],
  CZ: ['czech republic'],
  TR: ['turkey'],
  CI: ['ivory coast'],
  MK: ['macedonia'],
  MM: ['burma'],
  SZ: ['swaziland'],
  CV: ['cabo verde'],
  AE: ['uae', 'emirates', 'dubai'],
  KR: ['korea'],
  VA: ['vatican', 'holy see'],
  RU: ['russian federation'],
  CD: ['drc', 'democratic republic of the congo'],
  CG: ['republic of the congo'],
  TL: ['east timor'],
  IE: ['eire'],
  DE: ['deutschland'],
  ES: ['espana', 'canary islands', 'canaries', 'tenerife', 'mallorca', 'majorca', 'ibiza'],
  PT: ['madeira', 'azores'],
  GR: ['crete'],
  IT: ['sicily', 'sardinia'],
  FR: ['corsica'],
  MO: ['macau'],
}

/** Lower case, no accents, "&" → "and", "St." → "saint", so "reunion" finds "Réunion". */
export function normalize(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/\bst\.?\s/g, 'saint ')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

const searchable = all.map((c) => ({
  country: c,
  name: normalize(c.name),
  aliases: (ALIASES[c.code] ?? []).map(normalize),
}))

/**
 * Countries matching what was typed, best first:
 * exact 2-letter code, exact name or other name ("uk" → United Kingdom, not
 * Ukraine), then names starting with it, then a word or other name starting
 * with it, then anywhere in the name.
 */
export function searchCountries(query: string): Country[] {
  const q = normalize(query)
  if (!q) return all
  const scored: Array<{ c: Country; score: number }> = []
  for (const s of searchable) {
    let score = -1
    if ((q.length === 2 && s.country.code.toLowerCase() === q) || s.aliases.includes(q) || s.name === q) score = 0
    else if (s.name.startsWith(q)) score = 1
    else if (s.name.split(' ').some((w) => w.startsWith(q)) || s.aliases.some((a) => a.startsWith(q))) score = 2
    else if (s.name.includes(q) || s.aliases.some((a) => a.includes(q))) score = 3
    if (score >= 0) scored.push({ c: s.country, score })
  }
  return scored.sort((a, b) => a.score - b.score || byName(a.c, b.c)).map((x) => x.c)
}

/** One-line hint shown under a country picker. */
export function zoneHint(code: string): string {
  if (!code) return ''
  const zone = zoneOf(code)
  const note = visaRules.notInSchengen[code.toUpperCase()]
  if (zone === 'schengen') return 'Counts toward Schengen (90 days in any 180).'
  if (zone === 'uk') return 'Counts toward the UK (up to 6 months per visit).'
  if (zone === 'ireland') return 'Counts toward Ireland (up to 90 days per visit).'
  return note ?? 'No day limit tracked for this country.'
}
