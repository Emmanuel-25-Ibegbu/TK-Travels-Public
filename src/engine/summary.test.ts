import { describe, expect, it } from 'vitest'
import { summarize, zoneSummary, type PerVisitSummary, type RollingSummary } from './summary'
import type { Trip } from './trips'

const trip = (country: string, entryDate: string, exitDate: string | null): Trip => ({
  country,
  entryDate,
  exitDate,
})
const schengen = (trips: Trip[], today: string) => zoneSummary(trips, 'schengen', today) as RollingSummary
const uk = (trips: Trip[], today: string) => zoneSummary(trips, 'uk', today) as PerVisitSummary

describe('Schengen 90/180 dashboard', () => {
  it('drops a day out of the window exactly 180 days later', () => {
    const trips = [trip('FR', '2026-01-01', '2026-01-01')]
    expect(schengen(trips, '2026-06-29').used).toBe(1) // window 2026-01-01 … 2026-06-29
    expect(schengen(trips, '2026-06-30').used).toBe(0) // window 2026-01-02 … 2026-06-30
    expect(schengen(trips, '2026-06-30').windowStart).toBe('2026-01-02')
  })

  it('allows exactly 90 days (0 left, careful) and flags day 91 as over', () => {
    const at90 = schengen([trip('FR', '2026-01-01', '2026-03-31')], '2026-03-31')
    expect(at90).toMatchObject({ used: 90, left: 0, overBy: 0, status: 'careful' })

    const at91 = schengen([trip('FR', '2026-01-01', '2026-04-01')], '2026-04-01')
    expect(at91).toMatchObject({ used: 91, left: 0, overBy: 1, status: 'over' })
  })

  it('does not count planned future trips as used', () => {
    const s = schengen([trip('FR', '2026-12-01', '2026-12-10')], '2026-11-04')
    expect(s).toMatchObject({ used: 0, left: 90, status: 'ok', nextFreeUp: null })
  })

  it('says when the next used day frees up', () => {
    const s = schengen([trip('FR', '2026-01-01', '2026-03-31')], '2026-04-15')
    expect(s.used).toBe(90)
    expect(s.nextFreeUp).toEqual({ date: '2026-06-30', days: 90 })
  })

  it('works out the last day of a stay when the traveller is in Schengen now', () => {
    const s = schengen([trip('FR', '2026-01-01', null)], '2026-01-10')
    expect(s).toMatchObject({ used: 10, left: 80, inZoneToday: true, mustLeaveBy: '2026-03-31' })
  })

  it('handles a window that crosses a leap day', () => {
    // 2028 is a leap year: 1 Jan – 30 Mar 2028 is 90 days.
    const s = schengen([trip('IT', '2028-01-01', '2028-03-30')], '2028-03-30')
    expect(s).toMatchObject({ used: 90, left: 0 })
  })

  it('counts days across separate trips inside one window', () => {
    const trips = [
      trip('ES', '2026-02-01', '2026-02-28'), // 28
      trip('PT', '2026-04-01', '2026-04-30'), // 30
      trip('GR', '2026-06-01', '2026-06-20'), // 20
    ]
    expect(schengen(trips, '2026-07-01').used).toBe(78)
    // 1 Feb leaves the window on 31 Jul.
    expect(schengen(trips, '2026-07-31').used).toBe(77)
  })
})

describe('UK and Ireland per-visit dashboard', () => {
  it('joins back-to-back UK trips into one visit', () => {
    const trips = [trip('GB', '2026-08-15', '2026-10-03'), trip('GB', '2026-10-03', '2026-10-20')]
    const s = uk(trips, '2026-10-10')
    expect(s.currentVisit).toMatchObject({
      start: '2026-08-15',
      end: '2026-10-20',
      lastAllowedDay: '2027-02-14',
      daysSoFar: 57,
      fits: true,
    })
    expect(s.status).toBe('ok')
  })

  it('starts a new visit after leaving the UK', () => {
    const trips = [
      trip('GB', '2026-08-15', '2026-10-03'),
      trip('NL', '2026-10-03', '2026-10-08'),
      trip('GB', '2026-10-08', '2026-10-11'),
    ]
    const s = uk(trips, '2026-10-09')
    expect(s.currentVisit).toMatchObject({ start: '2026-10-08', daysSoFar: 2 })
    expect(s.daysInInfoWindow).toBe(50 + 2)
  })

  it('warns about a planned UK visit that is too long', () => {
    const s = uk([trip('GB', '2027-01-10', '2027-07-20')], '2026-11-04')
    expect(s.nextVisit).toMatchObject({ start: '2027-01-10', lastAllowedDay: '2027-07-09', fits: false })
    expect(s.status).toBe('careful')
  })

  it('flags an Irish visit over 90 days', () => {
    const s = zoneSummary([trip('IE', '2027-01-01', null)], 'ireland', '2027-04-01') as PerVisitSummary
    expect(s.currentVisit).toMatchObject({ daysSoFar: 91, daysLeft: -1 })
    expect(s.status).toBe('over')
  })
})

describe("Sample itinerary (London, Amsterdam, Edinburgh, Dublin), seen on 4 Nov 2026", () => {
  const trips = [
    trip('GB', '2026-08-15', '2026-10-03'), // London
    trip('NL', '2026-10-03', '2026-10-08'), // Amsterdam
    trip('GB', '2026-10-08', '2026-10-11'), // Edinburgh
    trip('IE', '2026-10-11', '2026-10-14'), // Dublin
  ]
  const all = summarize(trips, '2026-11-04')

  it('Schengen: 6 used, 84 left, first days free up on 1 Apr 2027', () => {
    expect(all.schengen).toMatchObject({
      used: 6,
      left: 84,
      status: 'ok',
      inZoneToday: false,
      nextFreeUp: { date: '2027-04-01', days: 6 },
    })
  })

  it('UK: 54 days in the last 12 months, not there now', () => {
    expect(all.uk).toMatchObject({ inZoneToday: false, currentVisit: null, daysInInfoWindow: 54 })
  })

  it('Ireland: not there now', () => {
    expect(all.ireland).toMatchObject({ inZoneToday: false, currentVisit: null, status: 'ok' })
  })
})
