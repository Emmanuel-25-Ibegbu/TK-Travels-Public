/**
 * How the bottom bar moves, as plain numbers with no screen code.
 * Everything rides on small springs, stepped by real time, so it looks the
 * same on a 60 Hz and a 120 Hz phone.
 */

/** What each icon does when it is chosen. */
export type IconMove = 'bounce' | 'fly' | 'tick' | 'build'

interface Spring {
  at: number
  speed: number
}

export interface IconState {
  /** Squash and stretch: above 0 is wider and shorter. */
  bounce: Spring
  /** How far the plane is along its path, in pixels. */
  fly: Spring
  /** Height of the city: below 0 is squatting, above 0 is jumping. */
  build: Spring
  /** Seconds left of the squat. */
  squat: number
  /** How much of the tick is drawn, 0 to 1. Below 0 is a short wait. */
  ink: number
  /** A little larger while held. */
  size: number
}

export interface BarMotion {
  /** Centre of the oval, in pixels from the left of the bar. */
  oval: Spring
  /** Where the oval is heading. */
  target: number
  stretch: Spring
  /** The oval grows slightly while the bar is held. */
  grow: number
  icons: IconState[]
}

const still = (): Spring => ({ at: 0, speed: 0 })

export function createBarMotion(count: number): BarMotion {
  return {
    oval: still(),
    target: 0,
    stretch: still(),
    grow: 1,
    icons: Array.from({ length: count }, () => ({ bounce: still(), fly: still(), build: still(), squat: 0, ink: 1, size: 1 })),
  }
}

/** Starts an icon's own movement. */
export function playIcon(icon: IconState, move: IconMove) {
  if (move === 'fly') icon.fly.speed = 190
  else if (move === 'build') icon.squat = 0.14
  else icon.bounce.speed = 6
  if (move === 'tick') icon.ink = -0.15
}

function pull(s: Spring, target: number, stiffness: number, damping: number, dt: number) {
  s.speed += ((target - s.at) * stiffness - s.speed * damping) * dt
  s.at += s.speed * dt
}

const SLICES = 8
/** A long pause (a hidden tab, a slow phone) must not fling the springs. */
const LONGEST_STEP = 0.034

/** Moves everything forward by `seconds`. `lit` is the icon under the finger, if any. */
export function stepBar(m: BarMotion, seconds: number, held: boolean, lit: number | null) {
  const time = Math.min(Math.max(seconds, 0), LONGEST_STEP)
  const dt = time / SLICES
  for (let n = 0; n < SLICES; n++) {
    pull(m.oval, m.target, held ? 520 : 260, held ? 34 : 21, dt)
    pull(m.stretch, Math.min(Math.abs(m.oval.speed) / 3000, 0.2), 380, 20, dt)
    for (const icon of m.icons) {
      pull(icon.bounce, 0, 480, 9, dt)
      pull(icon.fly, 0, 150, 9, dt)
      icon.squat = Math.max(0, icon.squat - dt)
      pull(icon.build, icon.squat > 0 ? -0.36 : 0, 420, 11, dt)
      icon.ink = Math.min(1, icon.ink + dt / 0.38)
    }
  }
  const ease = 1 - Math.exp(-time * 18)
  m.grow += ((held ? 1.08 : 1) - m.grow) * ease
  m.icons.forEach((icon, i) => {
    icon.size += ((held && i === lit ? 1.12 : 1) - icon.size) * ease
  })
}

const quiet = (s: Spring, at: number, speed: number) => Math.abs(s.at) < at && Math.abs(s.speed) < speed

/** True once nothing is visibly moving, so the animation can stop. */
export function isSettled(m: BarMotion): boolean {
  return (
    Math.abs(m.target - m.oval.at) < 0.2 &&
    Math.abs(m.oval.speed) < 1 &&
    quiet(m.stretch, 0.003, 0.05) &&
    Math.abs(m.grow - 1) < 0.002 &&
    m.icons.every(
      (i) =>
        i.ink >= 1 &&
        i.squat === 0 &&
        Math.abs(i.size - 1) < 0.002 &&
        quiet(i.bounce, 0.003, 0.06) &&
        quiet(i.fly, 0.04, 0.5) &&
        quiet(i.build, 0.003, 0.06),
    )
  )
}

/** Puts everything exactly in place: at the end of a movement, or when the phone asks for less motion. */
export function settleBar(m: BarMotion) {
  Object.assign(m, createBarMotion(m.icons.length), { oval: { at: m.target, speed: 0 }, target: m.target })
}

/** The tab whose centre is closest to `x`. */
export function nearestTab(centres: number[], x: number): number {
  return centres.reduce((best, c, i) => (Math.abs(c - x) < Math.abs(centres[best] - x) ? i : best), 0)
}

/** A tap wobbles a few pixels, so it only counts as a slide after this much movement. */
export const SLIDE_AFTER = 8
/** Letting go this far above the bar keeps the page that was open. */
export const CANCEL_ABOVE = 80
