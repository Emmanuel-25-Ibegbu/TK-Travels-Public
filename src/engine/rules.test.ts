import { describe, expect, it } from 'vitest'
import raw from '../../visa-rules.json'
import { parseRules, visaRules, zoneOf } from './rules'

const clone = () => JSON.parse(JSON.stringify(raw))

describe('visa-rules.json', () => {
  it('is valid', () => {
    expect(() => parseRules(raw)).not.toThrow()
  })

  it('lists the 29 Schengen members', () => {
    expect(visaRules.zones.schengen.countries).toHaveLength(29)
    expect(visaRules.zones.schengen.rule).toEqual({ type: 'rolling', maxDays: 90, windowDays: 180 })
  })

  it('maps countries to zones, including the edge cases from the brief', () => {
    expect(zoneOf('FR')).toBe('schengen')
    expect(zoneOf('fr')).toBe('schengen')
    expect(zoneOf('NL')).toBe('schengen')
    expect(zoneOf('BG')).toBe('schengen') // full member since Jan 2025
    expect(zoneOf('RO')).toBe('schengen') // full member since Jan 2025
    expect(zoneOf('CH')).toBe('schengen')
    expect(zoneOf('MC')).toBe('schengen') // Monaco counts in practice
    expect(zoneOf('SM')).toBe('schengen')
    expect(zoneOf('VA')).toBe('schengen')
    expect(zoneOf('GB')).toBe('uk')
    expect(zoneOf('IE')).toBe('ireland')
    expect(zoneOf('CY')).toBe('other') // not fully in Schengen
    expect(zoneOf('AD')).toBe('other') // Andorra is not in Schengen
    expect(zoneOf('GP')).toBe('other') // French overseas territory
    expect(zoneOf('US')).toBe('other')
  })
})

describe('parseRules catches editing mistakes', () => {
  it('rejects a country listed in two zones', () => {
    const r = clone()
    r.zones.uk.countries.push('FR')
    expect(() => parseRules(r)).toThrow(/FR is listed in both schengen and uk/)
  })

  it('rejects a country name instead of a code', () => {
    const r = clone()
    r.zones.schengen.countries.push('France')
    expect(() => parseRules(r)).toThrow(/"France"/)
  })

  it('rejects a per-visit rule with both days and months', () => {
    const r = clone()
    r.zones.uk.rule = { type: 'perVisit', maxDays: 180, maxMonths: 6 }
    expect(() => parseRules(r)).toThrow(/exactly one of maxDays or maxMonths/)
  })

  it('rejects a rolling rule with more days than the window', () => {
    const r = clone()
    r.zones.schengen.rule.maxDays = 200
    expect(() => parseRules(r)).toThrow(/cannot be larger/)
  })

  it('rejects a missing or unknown zone', () => {
    const missing = clone()
    delete missing.zones.ireland
    expect(() => parseRules(missing)).toThrow(/zones.ireland is missing/)

    const extra = clone()
    extra.zones.turkey = extra.zones.ireland
    expect(() => parseRules(extra)).toThrow(/zones.turkey/)
  })

  it('rejects a Schengen country in notInSchengen', () => {
    const r = clone()
    r.notInSchengen.FR = 'oops'
    expect(() => parseRules(r)).toThrow(/FR is listed in Schengen and in notInSchengen/)
  })
})
