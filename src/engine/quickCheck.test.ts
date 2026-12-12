import { describe, expect, it } from 'vitest'
import { quickCheck } from './quickCheck'
import type { Trip } from './trips'

const trip = (country: string, entryDate: string, exitDate: string | null): Trip => ({
  country,
  entryDate,
  exitDate,
})
const TODAY = '2026-11-04'

describe('quick check: Schengen', () => {
  it('says OK with days to spare', () => {
    const r = quickCheck([], { country: 'FR', entryDate: '2026-12-01', exitDate: '2026-12-10' }, TODAY)
    expect(r).toMatchObject({
      zone: 'schengen',
      status: 'ok',
      stayDays: 10,
      peakUsed: 10,
      daysToSpare: 80,
      earliestEntry: '2026-12-01',
    })
  })

  it('allows exactly 90 days', () => {
    const r = quickCheck([], { country: 'IT', entryDate: '2027-01-01', exitDate: '2027-03-31' }, TODAY)
    expect(r).toMatchObject({ status: 'ok', stayDays: 90, daysToSpare: 0 })
  })

  it('says a 91-day stay never fits', () => {
    const r = quickCheck([], { country: 'IT', entryDate: '2027-01-01', exitDate: '2027-04-01' }, TODAY)
    expect(r).toMatchObject({
      status: 'over',
      overBy: 1,
      latestExit: '2027-03-31',
      neverFits: true,
      earliestEntry: null,
    })
  })

  it('counts earlier trips: over by 14, latest exit and earliest entry', () => {
    // 60 days already used (1 Jan – 1 Mar 2026), then a 44-day stay.
    const trips = [trip('FR', '2026-01-01', '2026-03-01')]
    const r = quickCheck(trips, { country: 'IT', entryDate: '2026-03-10', exitDate: '2026-04-22' }, TODAY)
    expect(r).toMatchObject({
      status: 'over',
      stayDays: 44,
      peakUsed: 104,
      overBy: 14,
      latestExit: '2026-04-08',
      earliestEntry: '2026-05-31',
      neverFits: false,
    })
  })

  it('finds the first day a fresh stay is allowed after using all 90', () => {
    const trips = [trip('FR', '2026-01-01', '2026-03-31')]
    const tooSoon = quickCheck(trips, { country: 'ES', entryDate: '2026-06-29', exitDate: '2026-06-29' }, TODAY)
    expect(tooSoon).toMatchObject({ status: 'over', overBy: 1, latestExit: null, earliestEntry: '2026-06-30' })

    // From 30 Jun one old day drops out for every new day, so a full 90 fits.
    const full = quickCheck(trips, { country: 'ES', entryDate: '2026-06-30', exitDate: '2026-09-27' }, TODAY)
    expect(full).toMatchObject({ status: 'ok', stayDays: 90, daysToSpare: 0 })
  })

  it('warns when a stay pushes an already planned trip over the limit', () => {
    const trips = [trip('FR', '2026-06-01', '2026-08-29')] // 90 planned days
    const r = quickCheck(trips, { country: 'ES', entryDate: '2026-04-01', exitDate: '2026-04-10' }, TODAY)
    expect(r).toMatchObject({ status: 'later-trip-over', overBy: null, laterTripOverOn: '2026-08-20' })
  })

  it("uses the sample history: 6 days used in Oct 2026", () => {
    const trips = [
      trip('GB', '2026-08-15', '2026-10-03'),
      trip('NL', '2026-10-03', '2026-10-08'),
      trip('GB', '2026-10-08', '2026-10-11'),
      trip('IE', '2026-10-11', '2026-10-14'),
    ]
    const fits = quickCheck(trips, { country: 'FR', entryDate: '2026-11-10', exitDate: '2027-01-31' }, TODAY)
    expect(fits).toMatchObject({ status: 'ok', stayDays: 83, peakUsed: 89, daysToSpare: 1 })

    const over = quickCheck(trips, { country: 'FR', entryDate: '2026-11-10', exitDate: '2027-02-05' }, TODAY)
    expect(over).toMatchObject({
      status: 'over',
      stayDays: 88,
      overBy: 4,
      latestExit: '2027-02-01',
      earliestEntry: '2027-01-07',
    })
  })

  it('notes that an open trip is counted up to today only', () => {
    const r = quickCheck([trip('FR', '2026-11-01', null)], { country: 'DE', entryDate: '2026-12-01', exitDate: '2026-12-05' }, TODAY)
    expect(r.notes).toContain('A trip with no exit date is counted up to today only.')
    expect(r.peakUsed).toBe(4 + 5)
  })
})

describe('quick check: UK and Ireland', () => {
  it('flags a UK stay over 6 months, which never fits', () => {
    const r = quickCheck([], { country: 'GB', entryDate: '2027-01-10', exitDate: '2027-07-20' }, TODAY)
    expect(r).toMatchObject({
      zone: 'uk',
      status: 'over',
      overBy: 11,
      latestExit: '2027-07-09',
      neverFits: true,
      earliestEntry: null,
    })
  })

  it('treats a stay straight after the current visit as the same visit', () => {
    const trips = [trip('GB', '2026-08-15', null)] // still in the UK on 4 Nov
    const r = quickCheck(trips, { country: 'GB', entryDate: '2026-11-05', exitDate: '2027-03-01' }, TODAY)
    expect(r).toMatchObject({
      status: 'over',
      overBy: 15,
      latestExit: '2027-02-14',
      // Leaving for at least one day starts a new visit.
      earliestEntry: '2026-11-06',
    })
  })

  it('allows 90 days in Ireland and flags 91', () => {
    const ok = quickCheck([], { country: 'IE', entryDate: '2027-01-01', exitDate: '2027-03-31' }, TODAY)
    expect(ok).toMatchObject({ zone: 'ireland', status: 'ok', daysToSpare: 0 })
    const over = quickCheck([], { country: 'IE', entryDate: '2027-01-01', exitDate: '2027-04-01' }, TODAY)
    expect(over).toMatchObject({ status: 'over', overBy: 1, latestExit: '2027-03-31', neverFits: true })
  })
})

describe('quick check: other countries', () => {
  it('has no limit for untracked countries, with a hint for Schengen look-alikes', () => {
    const cy = quickCheck([], { country: 'CY', entryDate: '2027-01-01', exitDate: '2027-06-30' }, TODAY)
    expect(cy.status).toBe('no-limit')
    expect(cy.notes[0]).toMatch(/Cyprus/)

    const us = quickCheck([], { country: 'US', entryDate: '2027-01-01', exitDate: '2027-01-05' }, TODAY)
    expect(us).toMatchObject({ zone: 'other', status: 'no-limit' })
  })

  it('rejects an exit before the entry', () => {
    expect(() => quickCheck([], { country: 'FR', entryDate: '2027-01-05', exitDate: '2027-01-01' }, TODAY)).toThrow()
  })
})
