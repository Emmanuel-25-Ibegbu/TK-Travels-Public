import { describe, expect, it } from 'vitest'
import { safeUrl } from './links'
import { buildSweepPrompt } from './sweep'

describe('Sweep this city prompt', () => {
  it('includes the city, categories and saved preferences', () => {
    const p = buildSweepPrompt({
      city: 'Valencia',
      country: 'Spain',
      categories: ['Coffee and coworking', 'Restaurants'],
      food: 'Bib Gourmand over Michelin stars',
      workSpots: 'Public work areas with strong Wi-Fi',
    })
    expect(p).toContain('stay in Valencia, Spain.')
    expect(p).toContain('- Coffee and coworking')
    expect(p).toContain('- Food: Bib Gourmand over Michelin stars')
    expect(p).toContain('Airbnb search link')
  })

  it('says when no preferences are saved', () => {
    expect(buildSweepPrompt({ city: 'Dublin', categories: [] })).toContain('(none saved yet)')
  })
})

describe('links on checklist items', () => {
  it('only allows web links', () => {
    expect(safeUrl('https://example.com/x')).toBe('https://example.com/x')
    expect(safeUrl('example.com')).toBe('https://example.com')
    expect(safeUrl('javascript:alert(1)')).toBeUndefined()
    expect(safeUrl('  ')).toBeUndefined()
  })
})
