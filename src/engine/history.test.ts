import { describe, expect, it } from 'vitest'
import { historyGaps } from './history'
import type { Trip } from './trips'

const trip = (country: string, entryDate: string, exitDate: string | null): Trip => ({ country, entryDate, exitDate })

describe('missing-history banner', () => {
  const sample = [
    trip('GB', '2026-08-15', '2026-10-03'),
    trip('NL', '2026-10-03', '2026-10-08'),
    trip('GB', '2026-10-08', '2026-10-11'),
    trip('IE', '2026-10-11', '2026-10-14'),
  ]

  it("flags gaps in the sample history as of 4 Nov 2026: before 15 Aug (window back to 9 May) and after 14 Oct", () => {
    expect(historyGaps(sample, '2026-11-04')).toEqual({
      firstLogged: '2026-08-15',
      lookBackTo: '2026-05-09',
      lastLogged: '2026-10-14',
    })
  })

  it('stops flagging the start once history covers the whole window', () => {
    const more = [...sample, trip('US', '2026-04-01', '2026-08-14')]
    expect(historyGaps(more, '2026-11-04').firstLogged).toBeNull()
  })

  it('does not flag a gap while a trip covers today', () => {
    const now = [...sample, trip('US', '2026-10-14', null)]
    expect(historyGaps(now, '2026-11-04').lastLogged).toBeNull()
  })

  it('ignores future trips when looking for the last logged day', () => {
    const planned = [...sample, trip('FR', '2026-12-01', '2026-12-10')]
    expect(historyGaps(planned, '2026-11-04').lastLogged).toBe('2026-10-14')
  })

  it('has nothing to say about an empty log', () => {
    expect(historyGaps([], '2026-11-04')).toMatchObject({ firstLogged: null, lastLogged: null })
  })
})
