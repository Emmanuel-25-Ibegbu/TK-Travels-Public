import { describe, expect, it } from 'vitest'
import { zoneDayCounts, zonesByDay } from './calendar'
import type { Trip } from './trips'

const trip = (country: string, entryDate: string, exitDate: string | null): Trip => ({ country, entryDate, exitDate })

describe('calendar month view', () => {
  const sample = [
    trip('GB', '2026-08-15', '2026-10-03'),
    trip('NL', '2026-10-03', '2026-10-08'),
    trip('GB', '2026-10-08', '2026-10-11'),
    trip('IE', '2026-10-11', '2026-10-14'),
  ]

  it('colours travel days with both zones, in a fixed order', () => {
    const oct = zonesByDay(sample, '2026-10-01', '2026-10-31', '2026-11-04')
    expect(oct.get('2026-10-02')).toEqual(['uk'])
    expect(oct.get('2026-10-03')).toEqual(['schengen', 'uk'])
    expect(oct.get('2026-10-08')).toEqual(['schengen', 'uk'])
    expect(oct.get('2026-10-11')).toEqual(['uk', 'ireland'])
    expect(oct.get('2026-10-15')).toBeUndefined()
  })

  it('only includes days inside the month asked for', () => {
    const aug = zonesByDay(sample, '2026-08-01', '2026-08-31', '2026-11-04')
    expect(aug.size).toBe(17) // 15–31 Aug
  })

  it('counts days per zone for the month summary', () => {
    const oct = zonesByDay(sample, '2026-10-01', '2026-10-31', '2026-11-04')
    expect(zoneDayCounts(oct)).toEqual({ schengen: 6, uk: 3 + 4, ireland: 4, other: 0 })
  })

  it('shows an open trip up to today only', () => {
    const now = zonesByDay([trip('US', '2026-11-01', null)], '2026-11-01', '2026-11-30', '2026-11-04')
    expect(now.size).toBe(4)
  })
})
