import { describe, expect, it } from 'vitest'
import { addMonths, fromDay, isIsoDate, toDay, todayIso } from './dates'

describe('dates', () => {
  it('round-trips ISO dates', () => {
    for (const d of ['2026-01-01', '2026-10-03', '2028-02-29', '2099-12-31']) {
      expect(fromDay(toDay(d))).toBe(d)
    }
  })

  it('rejects dates that do not exist', () => {
    expect(isIsoDate('2026-02-29')).toBe(false) // 2026 is not a leap year
    expect(isIsoDate('2028-02-29')).toBe(true)
    expect(isIsoDate('2026-13-01')).toBe(false)
    expect(isIsoDate('3 Oct 2026')).toBe(false)
    expect(() => toDay('2026-04-31')).toThrow()
  })

  it('is not thrown off by daylight saving changes', () => {
    // Clocks change in Europe on 29 Mar 2026 and 25 Oct 2026.
    expect(toDay('2026-03-30') - toDay('2026-03-28')).toBe(2)
    expect(toDay('2026-10-26') - toDay('2026-10-24')).toBe(2)
  })

  it('adds calendar months, clamping to the end of shorter months', () => {
    expect(fromDay(addMonths(toDay('2026-08-15'), 6))).toBe('2027-02-15')
    expect(fromDay(addMonths(toDay('2026-08-31'), 6))).toBe('2027-02-28')
    expect(fromDay(addMonths(toDay('2027-08-31'), 6))).toBe('2028-02-29')
    expect(fromDay(addMonths(toDay('2026-11-30'), 3))).toBe('2027-02-28')
  })

  it('reads today from the local clock', () => {
    expect(todayIso(new Date(2026, 10, 4, 23, 30))).toBe('2026-11-04')
  })
})
