import { describe, expect, it } from 'vitest'
import { normalize, searchCountries } from './countries'

const first = (q: string) => searchCountries(q)[0]?.code

describe('country search', () => {
  it('finds countries by the start of their name', () => {
    expect(first('fra')).toBe('FR')
    expect(first('Spa')).toBe('ES')
    expect(first('nether')).toBe('NL')
  })

  it('finds countries by their 2-letter code', () => {
    expect(first('de')).toBe('DE')
    expect(first('GB')).toBe('GB')
  })

  it('finds countries by other names people use', () => {
    expect(first('holland')).toBe('NL')
    expect(first('england')).toBe('GB')
    expect(first('uk')).toBe('GB')
    expect(first('usa')).toBe('US')
    expect(first('czech republic')).toBe('CZ')
    expect(first('canaries')).toBe('ES')
    expect(first('madeira')).toBe('PT')
  })

  it('ignores accents and capitals', () => {
    expect(first('reunion')).toBe('RE')
    expect(first('CURACAO')).toBe('CW')
    expect(normalize('São Tomé & Príncipe')).toBe('sao tome and principe')
  })

  it('matches words inside a name', () => {
    expect(searchCountries('kingdom').map((c) => c.code)).toContain('GB')
    expect(searchCountries('zealand').map((c) => c.code)).toContain('NZ')
  })

  it('returns nothing for nonsense and everything for an empty box', () => {
    expect(searchCountries('qqqzz')).toEqual([])
    expect(searchCountries('').length).toBeGreaterThan(200)
  })
})
