import { describe, expect, it } from 'vitest'
import { createBarMotion, isSettled, nearestTab, playIcon, settleBar, stepBar, type IconMove } from './tabBarMotion'

/** Plays one icon for a second at the given frame rate and records one value per frame. */
function film(move: IconMove, read: (i: ReturnType<typeof createBarMotion>['icons'][number]) => number, fps = 60) {
  const m = createBarMotion(1)
  playIcon(m.icons[0], move)
  return Array.from({ length: fps }, () => {
    stepBar(m, 1 / fps, false, null)
    return read(m.icons[0])
  })
}

describe('bottom bar movement', () => {
  it('flies the plane forward first, then back past its spot', () => {
    const path = film('fly', (i) => i.fly.at)
    expect(Math.max(...path)).toBeGreaterThan(7)
    expect(Math.min(...path)).toBeLessThan(-1)
    expect(path.indexOf(Math.max(...path))).toBeLessThan(path.indexOf(Math.min(...path)))
  })

  it('squats the city first, then jumps it up', () => {
    const height = film('build', (i) => i.build.at)
    expect(Math.min(...height)).toBeLessThan(-0.3)
    expect(Math.max(...height)).toBeGreaterThan(0.12)
    expect(height.indexOf(Math.min(...height))).toBeLessThan(height.indexOf(Math.max(...height)))
  })

  it('draws the tick from nothing to complete, and never backwards', () => {
    const ink = film('tick', (i) => i.ink)
    expect(ink[0]).toBeLessThan(0)
    expect(ink.at(-1)).toBe(1)
    expect(ink.every((v, n) => n === 0 || v >= ink[n - 1])).toBe(true)
  })

  it('looks the same on a fast screen as on a normal one', () => {
    const normal = Math.max(...film('fly', (i) => i.fly.at, 60))
    const fast = Math.max(...film('fly', (i) => i.fly.at, 120))
    expect(Math.abs(normal - fast)).toBeLessThan(0.3)
  })

  it('brings the oval to the chosen tab with only a small overshoot, then stops', () => {
    const m = createBarMotion(5)
    m.target = 200
    let furthest = 0
    for (let n = 0; n < 120; n++) {
      stepBar(m, 1 / 60, false, null)
      furthest = Math.max(furthest, m.oval.at)
    }
    expect(furthest).toBeLessThan(220)
    expect(m.oval.at).toBeCloseTo(200, 0)
    expect(isSettled(m)).toBe(true)
  })

  it('does not fling anything after a long pause', () => {
    const m = createBarMotion(5)
    m.target = 300
    stepBar(m, 30, true, 0)
    expect(Math.abs(m.oval.at)).toBeLessThan(300)
  })

  it('can put everything in place at once, for people who turn motion off', () => {
    const m = createBarMotion(5)
    m.target = 90
    playIcon(m.icons[2], 'tick')
    settleBar(m)
    expect(m.oval.at).toBe(90)
    expect(m.icons[2].ink).toBe(1)
    expect(isSettled(m)).toBe(true)
  })

  it('picks the tab closest to the finger, including past either end', () => {
    const centres = [40, 110, 180, 250, 320]
    expect([-50, 70, 80, 250, 900].map((x) => nearestTab(centres, x))).toEqual([0, 0, 1, 3, 4])
  })
})
