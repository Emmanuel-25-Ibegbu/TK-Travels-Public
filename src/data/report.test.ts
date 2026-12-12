import { describe, expect, it } from 'vitest'
import type { ExportInput } from './export'
import { buildReport, reportTitle } from './report'

const now = new Date('2026-11-17T12:00:00')
const categories = ['Hairdresser', 'Coffee and coworking', 'Restaurants']

const input: ExportInput = {
  trips: [
    { id: 't3', country: 'US', entryDate: '2026-10-20', exitDate: null },
    { id: 't1', country: 'GB', city: 'London', entryDate: '2026-08-15', exitDate: '2026-10-03', note: 'Kensington' },
    { id: 't4', country: 'ES', city: 'Valencia', entryDate: '2027-01-10', exitDate: '2027-01-20' },
    { id: 't2', country: 'NL', city: 'Amsterdam', entryDate: '2026-10-03', exitDate: '2026-10-08' },
  ],
  cities: [
    { id: 'c2', name: 'Valencia', country: 'ES' },
    { id: 'c1', name: 'London', country: 'GB', neighborhood: 'Kensington' },
  ],
  checklistItems: [
    { id: 'i1', cityId: 'c1', category: 'Restaurants', title: 'Bistro', done: false, websiteUrl: 'https://example.com' },
    { id: 'i2', cityId: 'c1', category: 'Old category', title: 'Something', done: false },
    { id: 'i3', cityId: 'c1', category: 'Coffee and coworking', title: 'Café', done: true },
  ],
  people: [
    { id: 'p1', name: 'Zoe', isOrganization: false, city: 'London', email: 'z@example.com', phone: '123' },
    { id: 'p2', name: 'Adam', isOrganization: false },
    { id: 'p3', name: 'Acme', isOrganization: true, city: 'London', role: 'Host', company: 'Acme Ltd' },
  ],
  preferences: { displayName: 'Test Person', food: ' Bib Gourmand ', homeBase: '', avatarPath: 'x.jpg' },
}

const report = buildReport(input, categories, now)

describe('buildReport', () => {
  it('lists trips oldest first with full days, counting entry and exit days', () => {
    expect(report.trips.map((t) => t.place)).toEqual([
      'London, United Kingdom',
      'Amsterdam, Netherlands',
      'United States',
      'Valencia, Spain',
    ])
    expect(report.trips[0]).toMatchObject({ zone: 'UK', days: 50, note: 'Kensington', planned: false })
    expect(report.trips[1]).toMatchObject({ zone: 'Schengen', days: 6 })
  })

  it('counts an open trip up to today and marks future trips as planned', () => {
    expect(report.trips[2]).toMatchObject({ dates: 'Since Oct 20, 2026', days: 29, planned: false })
    expect(report.trips[3]).toMatchObject({ planned: true, days: 11 })
  })

  it('groups each city checklist in template order, with old categories last', () => {
    const london = report.cities[0]
    expect(london).toMatchObject({ name: 'London', country: 'United Kingdom', neighborhood: 'Kensington', done: 1, total: 3 })
    expect(london.groups.map((g) => g.category)).toEqual(['Coffee and coworking', 'Restaurants', 'Old category'])
    expect(london.groups[1].items[0]).toMatchObject({ title: 'Bistro', websiteUrl: 'https://example.com' })
    expect(report.cities[1]).toMatchObject({ name: 'Valencia', total: 0, groups: [] })
  })

  it('groups people by city, A to Z, with people without a city last', () => {
    expect(report.people.map((g) => g.city)).toEqual(['London', 'No city'])
    expect(report.people[0].people.map((p) => p.name)).toEqual(['Acme', 'Zoe'])
    expect(report.people[0].people[0]).toMatchObject({ isOrganization: true, work: 'Host, Acme Ltd' })
    expect(report.people[0].people[1].contact).toBe('z@example.com · 123')
  })

  it('shows only the preferences that are filled in, and the name in the title', () => {
    expect(report.preferences).toEqual([{ label: 'Food', value: 'Bib Gourmand' }])
    expect(report.title).toBe('Test Person: travel record')
    expect(report.exported).toBe('Nov 17, 2026')
  })

  it('keeps only web links, the same check the Cities screen uses', () => {
    const r = buildReport(
      {
        ...input,
        cities: [{ id: 'c1', name: 'London' }],
        checklistItems: [
          { id: 'x1', cityId: 'c1', category: 'Restaurants', title: 'A', done: false, mapUrl: 'javascript:alert(1)', websiteUrl: 'example.org/menu' },
          { id: 'x2', cityId: 'c1', category: 'Restaurants', title: 'B', done: false, mapUrl: 'data:text/html,hi', websiteUrl: ' https://example.com/b ' },
        ],
      },
      categories,
      now,
    )
    const [a, b] = r.cities[0].groups[0].items
    expect(a).toMatchObject({ mapUrl: undefined, websiteUrl: 'https://example.org/menu' })
    expect(b).toMatchObject({ mapUrl: undefined, websiteUrl: 'https://example.com/b' })
  })

  it('works with nothing saved yet', () => {
    const empty = buildReport({ trips: [], cities: [], checklistItems: [], people: [], preferences: {} }, categories, now)
    expect(empty).toMatchObject({ title: 'Travel record', trips: [], cities: [], people: [], preferences: [] })
  })
})

describe('reportTitle', () => {
  it('includes the date, so the saved PDF gets a useful name', () => {
    expect(reportTitle(now)).toBe('TK Travel 2026-11-17')
  })
})
