import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type PointerEvent, type ReactNode, type Ref } from 'react'
import { CANCEL_ABOVE, SLIDE_AFTER, createBarMotion, isSettled, nearestTab, playIcon, settleBar, stepBar } from '../lib/tabBarMotion'
import { TABS, type TabId } from '../lib/tabs'

const OVAL_WIDTH = 52
const wantsLessMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * The floating bottom bar. Tap an icon to open its page, or hold and slide:
 * the oval follows the finger, the name shows above it, and the page opens on
 * letting go. Letting go well above the bar keeps the page that was open.
 */
export function TabBar({ current, currentLabel, onOpen }: { current: TabId | null; currentLabel: string; onOpen: (id: TabId) => void }) {
  const open = TABS.findIndex((t) => t.id === current) // -1 on Profile, which has no tab

  // What is drawn: the tab under the finger, and whether the name shows.
  const [over, setOver] = useState<number | null>(null)
  const [sliding, setSliding] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const lit = over ?? open

  // What moves: changed on every frame, so it stays out of React.
  const [motion] = useState(() => createBarMotion(TABS.length))
  const press = useRef({ held: false, sliding: false, cancelling: false, startX: 0, lit: open, endedAt: -Infinity })
  const frame = useRef(0)
  const lastTime = useRef(0)
  const bar = useRef<HTMLDivElement>(null)
  const oval = useRef<HTMLDivElement>(null)
  const name = useRef<HTMLDivElement>(null)
  const plane = useRef<SVGPathElement>(null)
  const tick = useRef<SVGPathElement>(null)

  const buttons = () => Array.from(bar.current!.querySelectorAll('button'))
  const centres = () => buttons().map((b) => b.offsetLeft + b.offsetWidth / 2)

  function draw() {
    const { at: x } = motion.oval
    const s = motion.stretch.at
    oval.current!.style.transform = `translateX(${x - OVAL_WIDTH / 2}px) scale(${motion.grow * (1 + s)}, ${motion.grow * (1 - s * 0.55)})`

    bar.current!.querySelectorAll<SVGElement>('button > svg').forEach((svg, i) => {
      const { size, bounce, build } = motion.icons[i]
      svg.style.transform =
        TABS[i].move === 'build'
          ? `translateY(${-Math.max(0, build.at) * 12}px) scale(${size * (1 - build.at * 0.45)}, ${size * (1 + build.at)})`
          : `scale(${size * (1 + bounce.at)}, ${size * (1 - bounce.at)})`
      if (TABS[i].move === 'fly') {
        const p = motion.icons[i].fly.at
        plane.current!.setAttribute('transform', `translate(${p * 41} ${-p * 14}) rotate(${-p * 0.9} 450 -500)`)
      }
      if (TABS[i].move === 'tick') {
        const drawn = Math.max(0, motion.icons[i].ink)
        tick.current!.style.strokeDashoffset = String((1 - drawn) ** 2)
        tick.current!.style.opacity = drawn > 0 ? '1' : '0'
      }
    })

    const room = bar.current!.offsetWidth - name.current!.offsetWidth
    name.current!.style.transform = `translateX(${Math.max(0, Math.min(room, x - name.current!.offsetWidth / 2))}px)`
  }

  function animate(now: number) {
    stepBar(motion, (now - lastTime.current) / 1000, press.current.held, press.current.held ? press.current.lit : null)
    lastTime.current = now
    if (wantsLessMotion()) settleBar(motion)
    if (press.current.held || !isSettled(motion)) {
      frame.current = requestAnimationFrame(animate)
    } else {
      settleBar(motion)
      frame.current = 0
    }
    draw()
  }

  function run() {
    if (frame.current) return
    lastTime.current = performance.now()
    frame.current = requestAnimationFrame(animate)
  }

  /** Lights a tab and plays its icon. `passing` adds a light tick on phones that can vibrate. */
  function light(i: number, passing = false) {
    press.current.lit = i
    setOver(i)
    if (i >= 0 && !wantsLessMotion()) playIcon(motion.icons[i], TABS[i].move)
    if (passing && 'vibrate' in navigator) navigator.vibrate(10)
  }

  function follow(e: PointerEvent) {
    const p = press.current
    const box = bar.current!.getBoundingClientRect()
    const away = e.clientY < box.top - CANCEL_ABOVE
    const mids = centres()

    if (!p.sliding && (away || Math.abs(e.clientX - p.startX) > SLIDE_AFTER)) {
      p.sliding = true
      setSliding(true)
    }
    if (away !== p.cancelling) {
      p.cancelling = away
      setCancelling(away)
      if (away) light(open, true)
    }
    if (!away) {
      const x = Math.max(mids[0], Math.min(mids[mids.length - 1], e.clientX - box.left))
      motion.target = x
      const i = nearestTab(mids, x)
      if (i !== p.lit) light(i, true)
    } else if (open >= 0) {
      motion.target = mids[open]
    }
    run()
  }

  function start(e: PointerEvent<HTMLDivElement>) {
    if (!e.isPrimary || e.button !== 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    const mids = centres()
    const i = nearestTab(mids, e.clientX - bar.current!.getBoundingClientRect().left)
    press.current = { held: true, sliding: false, cancelling: false, startX: e.clientX, lit: i, endedAt: press.current.endedAt }
    if (open < 0) motion.oval = { at: mids[i], speed: 0 } // nothing was lit, so start under the finger
    light(i)
    follow(e)
  }

  function finish(e: PointerEvent, interrupted = false) {
    const p = press.current
    if (!p.held) return
    const chosen = interrupted || p.cancelling ? open : p.lit
    press.current = { ...p, held: false, sliding: false, cancelling: false, lit: chosen, endedAt: e.timeStamp }
    setOver(null)
    setSliding(false)
    setCancelling(false)
    if (chosen >= 0) motion.target = centres()[chosen]
    if (!interrupted && !p.cancelling) onOpen(TABS[chosen].id)
    run()
  }

  /** Keyboards and screen readers send a click without a press. A press has already opened the page. */
  function click(e: MouseEvent, id: TabId) {
    if (e.timeStamp - press.current.endedAt > 500) onOpen(id)
  }

  // The page can also change from elsewhere, such as "Check new dates" on Home.
  useEffect(() => {
    if (open < 0) {
      press.current.lit = -1
      return
    }
    motion.target = centres()[open]
    if (press.current.lit !== open) {
      press.current.lit = open
      if (!wantsLessMotion()) playIcon(motion.icons[open], TABS[open].move)
    }
    run()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the open page changes
  }, [open])

  // Put the oval in place before the first paint, and again when the bar changes width.
  useLayoutEffect(() => {
    const place = () => {
      const i = press.current.lit
      if (press.current.held || i < 0) return
      motion.target = centres()[i]
      settleBar(motion)
      draw()
    }
    place()
    const watch = new ResizeObserver(place)
    watch.observe(bar.current!)
    return () => {
      watch.disconnect()
      cancelAnimationFrame(frame.current)
      frame.current = 0
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the bar appears
  }, [])

  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-10 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <div
        ref={bar}
        onPointerDown={start}
        onPointerMove={(e) => press.current.held && follow(e)}
        onPointerUp={(e) => finish(e)}
        onPointerCancel={(e) => finish(e, true)}
        onContextMenu={(e) => press.current.held && e.preventDefault()}
        className="relative mx-auto flex max-w-md touch-none rounded-[30px] bg-ink px-1.5 pt-[9px] pb-[7px] shadow-[0_8px_24px_rgba(43,26,36,0.28)] select-none [-webkit-touch-callout:none]"
      >
        <div
          ref={oval}
          aria-hidden="true"
          className={`pointer-events-none absolute top-[9px] left-0 h-7 w-[52px] rounded-full bg-brand ${lit < 0 ? 'opacity-0' : ''}`}
        />
        <div
          ref={name}
          aria-hidden="true"
          className={`pointer-events-none absolute bottom-[calc(100%+26px)] left-0 rounded-full border-2 border-cream px-4 py-1.5 text-[17px] leading-[22px] font-bold whitespace-nowrap text-white shadow-[0_4px_16px_rgba(43,26,36,0.3)] transition-opacity duration-100 ${
            sliding ? 'opacity-100' : 'opacity-0'
          } ${cancelling ? 'bg-ink' : 'bg-brand'}`}
        >
          {cancelling ? `Stay on ${currentLabel}` : TABS[Math.max(lit, 0)].label}
        </div>
        {TABS.map((t, i) => (
          <button
            key={t.id}
            type="button"
            onClick={(e) => click(e, t.id)}
            aria-current={t.id === current ? 'page' : undefined}
            className={`relative flex min-w-0 flex-1 flex-col items-center rounded-2xl text-[11px] leading-[14px] font-bold hover:filter-none focus-visible:outline-white active:transform-none active:filter-none ${
              i === lit ? 'text-white' : 'text-cream/75'
            }`}
          >
            <TabIcon id={t.id} planeRef={plane} tickRef={tick} />
            {t.label}
          </button>
        ))}
      </div>
    </nav>
  )
}

/**
 * The same five Material Symbols the app used before (Google, Apache 2.0), as
 * shapes, so the plane can leave its runway and the tick can draw itself.
 */
function TabIcon({ id, planeRef, tickRef }: { id: TabId; planeRef: Ref<SVGPathElement>; tickRef: Ref<SVGPathElement> }) {
  const shapes: Record<TabId, ReactNode> = {
    home: <path d="M240-200h120v-240h240v240h120v-360L480-740 240-560v360Zm-80 80v-480l320-240 320 240v480H520v-240h-80v240H160Z" />,
    trips: (
      <>
        <path d="M120-120v-80h720v80H120Z" />
        <path
          ref={planeRef}
          d="M194-320 80-514l62-12 70 62 192-52-162-274 78-24 274 246 200-54q32-9 58 12t26 56q0 22-13.5 39T830-492L194-320Z"
        />
      </>
    ),
    check: (
      <>
        <path d="M160-120q-33 0-56.5-23.5T80-200v-560q0-33 23.5-56.5T160-840h640q33 0 56.5 23.5T880-760v560q0 33-23.5 56.5T800-120H160Zm0-80h640v-560H160v560Zm40-80h200v-80H200v80Zm0-160h200v-80H200v80Zm0-160h200v-80H200v80Z" />
        <path ref={tickRef} d="M497-501 582-416 752-587" pathLength={1} fill="none" stroke="currentColor" strokeWidth={80} strokeDasharray="1 2" />
      </>
    ),
    cities: (
      <path d="M120-120v-560h240v-80l120-120 120 120v240h240v400H120Zm80-80h80v-80h-80v80Zm0-160h80v-80h-80v80Zm0-160h80v-80h-80v80Zm240 320h80v-80h-80v80Zm0-160h80v-80h-80v80Zm0-160h80v-80h-80v80Zm0-160h80v-80h-80v80Zm240 480h80v-80h-80v80Zm0-160h80v-80h-80v80Z" />
    ),
    people: (
      <path d="M40-160v-112q0-34 17.5-62.5T104-378q62-31 126-46.5T360-440q66 0 130 15.5T616-378q29 15 46.5 43.5T680-272v112H40Zm720 0v-120q0-44-24.5-84.5T666-434q51 6 96 20.5t84 35.5q36 20 55 44.5t19 53.5v120H760ZM360-480q-66 0-113-47t-47-113q0-66 47-113t113-47q66 0 113 47t47 113q0 66-47 113t-113 47Zm400-160q0 66-47 113t-113 47q-11 0-28-2.5t-28-5.5q27-32 41.5-71t14.5-81q0-42-14.5-81T544-792q14-5 28-6.5t28-1.5q66 0 113 47t47 113ZM120-240h480v-32q0-11-5.5-20T580-306q-54-27-109-40.5T360-360q-56 0-111 13.5T140-306q-9 5-14.5 14t-5.5 20v32Zm240-320q33 0 56.5-23.5T440-640q0-33-23.5-56.5T360-720q-33 0-56.5 23.5T280-640q0 33 23.5 56.5T360-560Z" />
    ),
  }
  return (
    // The city grows from its ground line, the others from their middle.
    <svg
      viewBox="0 -960 960 960"
      aria-hidden="true"
      className={`mt-[3px] mb-1.5 block h-[22px] w-[22px] overflow-visible fill-current ${id === 'cities' ? 'origin-[50%_87.5%]' : 'origin-center'}`}
    >
      {shapes[id]}
    </svg>
  )
}
