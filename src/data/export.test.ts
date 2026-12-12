import { describe, expect, it } from 'vitest'
import { buildExport, exportFileName, type ExportInput } from './export'

const input: ExportInput = {
  trips: [
    { id: 't2', country: 'NL', city: 'Amsterdam', entryDate: '2026-10-03', exitDate: '2026-10-08' },
    { id: 't1', country: 'GB', city: 'London', entryDate: '2026-08-15', exitDate: '2026-10-03' },
  ],
  cities: [
    { id: 'c1', name: 'London', country: 'GB' },
    { id: 'c2', name: 'Valencia', country: 'ES' },
  ],
  checklistItems: [
    { id: 'i1', cityId: 'c1', category: 'Restaurants', title: 'A bistro', done: false },
    { id: 'i2', cityId: 'c1', category: 'Coffee and coworking', title: 'A café', done: true },
  ],
  people: [{ id: 'p1', name: 'A Contact', isOrganization: false, city: 'London' }],
  preferences: { displayName: 'Test Person', food: 'Bib Gourmand', avatarPath: 'uid/avatar.jpg' },
}

describe('buildExport', () => {
  const now = new Date('2026-11-17T10:00:00Z')
  const out = buildExport(input, now)

  it('counts everything and stamps the time', () => {
    expect(out.counts).toEqual({ trips: 2, cities: 2, checklistItems: 2, people: 1 })
    expect(out.exportedAt).toBe('2026-11-17T10:00:00.000Z')
  })

  it('lists trips oldest first, without database ids', () => {
    expect(out.trips.map((t) => t.city)).toEqual(['London', 'Amsterdam'])
    expect(out.trips[0]).not.toHaveProperty('id')
  })

  it('puts checklist items under their city', () => {
    expect(out.cities[0].checklist.map((i) => i.title)).toEqual(['A bistro', 'A café'])
    expect(out.cities[1].checklist).toEqual([])
    expect(out.cities[0].checklist[0]).not.toHaveProperty('cityId')
    expect(out).not.toHaveProperty('otherChecklistItems')
  })

  it('keeps items whose city is missing instead of dropping them', () => {
    const lost = buildExport({ ...input, checklistItems: [{ cityId: 'gone', category: 'Transit', title: 'Bus pass', done: false }] }, now)
    expect(lost.otherChecklistItems).toHaveLength(1)
  })

  it('leaves out the photo path but keeps the preferences', () => {
    expect(out.preferences).toEqual({ displayName: 'Test Person', food: 'Bib Gourmand' })
  })

  it('works with nothing saved yet', () => {
    const empty = buildExport({ trips: [], cities: [], checklistItems: [], people: [], preferences: {} }, now)
    expect(empty.counts).toEqual({ trips: 0, cities: 0, checklistItems: 0, people: 0 })
  })
})

describe('exportFileName', () => {
  it('names the file with the date', () => {
    expect(exportFileName(new Date(2026, 10, 17))).toBe('tk-travel-export-2026-11-17.json')
  })
})
