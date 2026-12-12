/**
 * Sign-in hero: a magenta panel with a curved bottom edge, a line-drawn globe
 * that slowly spins, a plane flying round a dotted orbit (passing behind the
 * globe), and zone labels pointing at the globe, so anyone who opens the app
 * sees straight away that it is about travel day limits.
 *
 * Pure SVG, no image files or libraries. The spin is a real globe projection:
 * each longitude line is drawn where it would appear on a turning sphere.
 * People whose device asks for reduced motion get the still picture.
 */
import { useEffect, useRef } from 'react'

const CREAM = '#FFF7E6'
const CX = 170
const CY = 125
const R = 70
const ORBIT_RX = 122
const ORBIT_RY = 34
const TILT = (-14 * Math.PI) / 180
const MERIDIANS = 12 // one every 30° of longitude
const SPIN_SECONDS = 24 // one full turn of the globe
const ORBIT_SECONDS = 9 // one lap of the plane

/** Where a longitude line appears on the spinning globe (null = on the far side). */
export function meridian(lon: number): { d: string; opacity: number } | null {
  const front = Math.cos(lon)
  if (front <= 0) return null
  const side = Math.sin(lon)
  const rx = Math.max(0.01, R * Math.abs(side))
  return {
    d: `M ${CX} ${CY - R} A ${rx.toFixed(2)} ${R} 0 0 ${side >= 0 ? 1 : 0} ${CX} ${CY + R}`,
    opacity: 0.18 + 0.45 * front,
  }
}

/** Plane position, heading and visibility at a point on the tilted orbit. */
export function plane(theta: number): { transform: string; opacity: number } {
  const lx = ORBIT_RX * Math.cos(theta)
  const ly = ORBIT_RY * Math.sin(theta)
  const x = CX + lx * Math.cos(TILT) - ly * Math.sin(TILT)
  const y = CY + lx * Math.sin(TILT) + ly * Math.cos(TILT)
  const dx = -ORBIT_RX * Math.sin(theta)
  const dy = ORBIT_RY * Math.cos(theta)
  const hx = dx * Math.cos(TILT) - dy * Math.sin(TILT)
  const hy = dx * Math.sin(TILT) + dy * Math.cos(TILT)
  const angle = (Math.atan2(hy, hx) * 180) / Math.PI + 90 // the icon points up
  // Upper half of the orbit is behind the globe: fade out while the globe covers it.
  const behind = Math.sin(theta) < 0
  const distance = Math.hypot(x - CX, y - CY)
  const opacity = behind ? Math.min(1, Math.max(0, (distance - R) / 10)) : 1
  return {
    transform: `translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${angle.toFixed(1)}) scale(0.95) translate(-12 -12)`,
    opacity,
  }
}

const PLANE_START = 0 // right-hand side of the orbit, in front
const START_MERIDIANS = Array.from({ length: MERIDIANS }, (_, i) => meridian((i / MERIDIANS) * 2 * Math.PI))
const START_PLANE = plane(PLANE_START)

// Front half of the orbit, drawn over the globe so the plane's path wraps around it.
const ORBIT_FRONT = (() => {
  const p = (t: number) => {
    const lx = ORBIT_RX * Math.cos(t)
    const ly = ORBIT_RY * Math.sin(t)
    return [CX + lx * Math.cos(TILT) - ly * Math.sin(TILT), CY + lx * Math.sin(TILT) + ly * Math.cos(TILT)]
  }
  const [x0, y0] = p(0)
  const [x1, y1] = p(Math.PI)
  return `M ${x0.toFixed(2)} ${y0.toFixed(2)} A ${ORBIT_RX} ${ORBIT_RY} -14 0 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`
})()

// Material Symbols "flight" shape (Apache 2.0), 24×24, pointing up.
const PLANE_PATH =
  'M21 16v-2l-8-5V3.5c0-.83-.67-1.5-1.5-1.5S10 2.67 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z'

const CHIPS = [
  { label: 'Schengen 90/180', colour: '#801352', style: { top: '4%', right: '0%' } },
  { label: 'UK', colour: '#1E4E8C', style: { top: '29%', left: '0%' } },
  { label: 'Ireland', colour: '#0F766E', style: { bottom: '9%', left: '3%' } },
]

export function GlobeHero() {
  const meridianRefs = useRef<Array<SVGPathElement | null>>([])
  const planeRef = useRef<SVGGElement | null>(null)

  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    let frame = 0
    const start = performance.now()
    const tick = (now: number) => {
      const t = (now - start) / 1000
      const spin = (t / SPIN_SECONDS) * 2 * Math.PI
      meridianRefs.current.forEach((el, i) => {
        if (!el) return
        const m = meridian((i / MERIDIANS) * 2 * Math.PI + spin)
        if (m) {
          el.setAttribute('d', m.d)
          el.setAttribute('stroke-opacity', m.opacity.toFixed(2))
          el.style.display = ''
        } else {
          el.style.display = 'none'
        }
      })
      const p = plane(PLANE_START + (t / ORBIT_SECONDS) * 2 * Math.PI)
      planeRef.current?.setAttribute('transform', p.transform)
      planeRef.current?.setAttribute('opacity', p.opacity.toFixed(2))
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [])

  return (
    <div
      className="relative overflow-hidden bg-brand px-6 pt-[max(2rem,env(safe-area-inset-top))] pb-12 text-white"
      style={{ borderBottomLeftRadius: '50% 12%', borderBottomRightRadius: '50% 12%' }}
    >
      <p className="text-xs font-bold tracking-[0.16em] text-cream/80 uppercase">TK Travel</p>
      <h1 className="mt-2 text-[34px] leading-[1.1] font-bold">
        Your travel days,
        <br />
        sorted.
      </h1>

      <div className="relative mx-auto mt-5 aspect-[4/3] w-full max-w-[340px]" aria-hidden="true">
        <svg viewBox="0 0 320 240" className="absolute inset-0 h-full w-full">
          <defs>
            <clipPath id="globe-clip">
              <circle cx={CX} cy={CY} r={R} />
            </clipPath>
          </defs>

          {/* whole orbit, behind the globe */}
          <ellipse
            cx={CX}
            cy={CY}
            rx={ORBIT_RX}
            ry={ORBIT_RY}
            transform={`rotate(-14 ${CX} ${CY})`}
            fill="none"
            stroke={CREAM}
            strokeOpacity="0.35"
            strokeWidth="1.5"
            strokeDasharray="4 6"
          />

          {/* globe: fixed latitude lines, spinning longitude lines */}
          <circle cx={CX} cy={CY} r={R} fill={CREAM} fillOpacity="0.12" />
          <g clipPath="url(#globe-clip)" fill="none" stroke={CREAM} strokeWidth="1.5">
            <g strokeOpacity="0.5">
              <path d="M100 125 Q170 140 240 125" />
              <path d="M106 90 Q170 102 234 90" />
              <path d="M106 160 Q170 172 234 160" />
              <path d="M126 66 Q170 74 214 66" />
              <path d="M126 184 Q170 192 214 184" />
            </g>
            {START_MERIDIANS.map((m, i) => (
              <path
                key={i}
                ref={(el) => {
                  meridianRefs.current[i] = el
                }}
                d={m?.d ?? ''}
                strokeOpacity={m?.opacity ?? 0}
                style={m ? undefined : { display: 'none' }}
              />
            ))}
          </g>
          <circle cx={CX} cy={CY} r={R} fill="none" stroke={CREAM} strokeWidth="2.5" />

          {/* front half of the orbit, over the globe */}
          <path
            d={ORBIT_FRONT}
            fill="none"
            stroke={CREAM}
            strokeOpacity="0.55"
            strokeWidth="1.5"
            strokeDasharray="4 6"
          />

          {/* dotted pointers from the labels to places on the globe */}
          <g fill="none" stroke={CREAM} strokeWidth="1.5" strokeDasharray="3 4" strokeOpacity="0.9">
            <path d="M238 38 Q214 62 184 96" />
            <path d="M54 84 Q104 70 150 86" />
            <path d="M60 188 Q92 130 136 94" />
          </g>
          <g stroke={CREAM} strokeWidth="2">
            <circle className="globe-pulse" cx="184" cy="97" r="6" fill={CREAM} />
            <circle cx="184" cy="97" r="2.5" fill="#801352" stroke="none" />
            <circle className="globe-pulse [animation-delay:0.8s]" cx="151" cy="86" r="5" fill="#1E4E8C" />
            <circle className="globe-pulse [animation-delay:1.6s]" cx="136" cy="94" r="5" fill="#0F766E" />
          </g>

          {/* the plane */}
          <g ref={planeRef} transform={START_PLANE.transform} opacity={START_PLANE.opacity}>
            <path d={PLANE_PATH} fill={CREAM} />
          </g>
        </svg>

        {CHIPS.map((c) => (
          <span
            key={c.label}
            className="absolute flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-[11px] font-bold whitespace-nowrap text-ink shadow-sm"
            style={c.style}
          >
            <span className="h-2 w-2 rounded-full" style={{ background: c.colour }} />
            {c.label}
          </span>
        ))}
      </div>
    </div>
  )
}
