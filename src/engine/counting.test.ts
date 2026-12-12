import { describe, expect, it } from 'vitest'
import { validateTrip, zoneDays, type Trip } from './trips'

const trip = (country: string, entryDate: string, exitDate: string | null): Trip => ({
  country,
  entryDate,
  exitDate,
})
const TODAY = '2026-11-04'

describe('turning trips into days', () => {
  it('counts entry and exit days as full days', () => {
    expect(zoneDays([trip('FR', '2026-01-01', '2026-01-10')], 'schengen', TODAY).size).toBe(10)
  })

  it('counts a same-day trip as one day', () => {
    expect(zoneDays([trip('FR', '2026-01-01', '2026-01-01')], 'schengen', TODAY).size).toBe(1)
  })

  it('counts a day spent in two zones for both', () => {
    const trips = [trip('FR', '2026-03-01', '2026-03-05'), trip('GB', '2026-03-05', '2026-03-10')]
    expect(zoneDays(trips, 'schengen', TODAY).size).toBe(5)
    expect(zoneDays(trips, 'uk', TODAY).size).toBe(6)
  })

  it('does not double count a day shared by two Schengen trips', () => {
    const trips = [trip('FR', '2026-03-01', '2026-03-10'), trip('DE', '2026-03-10', '2026-03-15')]
    expect(zoneDays(trips, 'schengen', TODAY).size).toBe(15)
  })

  it('counts a trip with no exit date up to and including today', () => {
    expect(zoneDays([trip('FR', '2026-11-01', null)], 'schengen', TODAY).size).toBe(4)
  })

  it('keeps the UK and Ireland separate from Schengen and from each other', () => {
    const trips = [trip('GB', '2026-10-08', '2026-10-11'), trip('IE', '2026-10-11', '2026-10-14')]
    expect(zoneDays(trips, 'schengen', TODAY).size).toBe(0)
    expect(zoneDays(trips, 'uk', TODAY).size).toBe(4)
    expect(zoneDays(trips, 'ireland', TODAY).size).toBe(4)
  })

  it('ignores a trip whose exit is before its entry, and explains why', () => {
    const bad = trip('FR', '2026-03-10', '2026-03-01')
    expect(zoneDays([bad], 'schengen', TODAY).size).toBe(0)
    expect(validateTrip(bad)).toEqual(['Exit date is before the entry date.'])
    expect(validateTrip(trip('FR', '2026-03-01', null))).toEqual([])
  })
})
