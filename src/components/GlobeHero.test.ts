import { describe, expect, it } from 'vitest'
import { meridian, plane } from './GlobeHero'

const pos = (transform: string) => transform.match(/translate\(([-\d.]+) ([-\d.]+)\)/)!.slice(1).map(Number)

describe('sign-in globe animation', () => {
  it('moves the longitude lines as the globe turns', () => {
    const before = meridian(Math.PI / 6)!.d
    const after = meridian(Math.PI / 6 + 0.3)!.d
    expect(after).not.toBe(before)
  })

  it('hides longitude lines on the far side of the globe', () => {
    expect(meridian(Math.PI)).toBeNull()
    expect(meridian(0)).not.toBeNull()
  })

  it('flies the plane round the orbit, in front at the bottom', () => {
    const start = plane(0)
    const quarter = plane(Math.PI / 2)
    expect(pos(quarter.transform)).not.toEqual(pos(start.transform))
    expect(quarter.opacity).toBe(1) // lower half of the orbit is in front of the globe
  })

  it('hides the plane while it passes behind the globe', () => {
    expect(plane((3 * Math.PI) / 2).opacity).toBe(0) // top of the orbit, behind the globe
  })
})
