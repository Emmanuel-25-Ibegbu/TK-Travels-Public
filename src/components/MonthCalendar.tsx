import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameMonth,
  parseISO,
  startOfMonth,
  startOfWeek,
} from 'date-fns'
import { useMemo, useState, type CSSProperties } from 'react'
import { zoneDayCounts, zonesByDay, type ISODate, type Trip, type ZoneOrOther } from '../engine'
import { Card, Icon, ZONE_LABEL } from './ui'

const HEX: Record<ZoneOrOther, string> = {
  schengen: '#801352',
  uk: '#1E4E8C',
  ireland: '#0F766E',
  other: '#7A6F69',
}
const ZONES: ZoneOrOther[] = ['schengen', 'uk', 'ireland', 'other']
const iso = (d: Date) => format(d, 'yyyy-MM-dd')

/** Background for a day: solid zone colour for past days, a light tint for planned days, split for travel days. */
function dayStyle(zones: ZoneOrOther[], future: boolean): CSSProperties {
  if (zones.length === 0) return {}
  const colours = zones.map((z) => (future ? `${HEX[z]}33` : HEX[z]))
  if (colours.length === 1) return { background: colours[0] }
  const step = 100 / colours.length
  const stops = colours.map((c, i) => `${c} ${i * step}% ${(i + 1) * step}%`).join(', ')
  return { background: `linear-gradient(135deg, ${stops})` }
}

export function MonthCalendar({ trips, today }: { trips: Trip[]; today: ISODate }) {
  const [offset, setOffset] = useState(0)
  const month = addMonths(startOfMonth(parseISO(today)), offset)
  const from = iso(startOfMonth(month))
  const to = iso(endOfMonth(month))
  const map = useMemo(() => zonesByDay(trips, from, to, today), [trips, from, to, today])
  const counts = zoneDayCounts(map)
  const days = eachDayOfInterval({ start: startOfWeek(startOfMonth(month)), end: endOfWeek(endOfMonth(month)) })

  return (
    <Card>
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => setOffset((o) => o - 1)}
          aria-label="Previous month"
          className="rounded-full p-1.5 text-ink-soft"
        >
          <Icon name="chevron_left" />
        </button>
        <div className="text-center">
          <h2 className="text-lg font-bold text-ink">{format(month, 'MMMM yyyy')}</h2>
          {offset !== 0 && (
            <button type="button" onClick={() => setOffset(0)} className="text-xs font-bold text-brand">
              Back to this month
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={() => setOffset((o) => o + 1)}
          aria-label="Next month"
          className="rounded-full p-1.5 text-ink-soft"
        >
          <Icon name="chevron_right" />
        </button>
      </div>

      <div className="mt-3 grid grid-cols-7 gap-1 text-center text-xs font-bold text-ink-soft" aria-hidden="true">
        {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => (
          <span key={i}>{d}</span>
        ))}
      </div>

      <div className="mt-1 grid grid-cols-7 gap-1" role="grid" aria-label={format(month, 'MMMM yyyy')}>
        {days.map((d) => {
          const key = iso(d)
          if (!isSameMonth(d, month)) return <span key={key} />
          const zones = map.get(key) ?? []
          const future = key > today
          const isToday = key === today
          const solid = zones.length > 0 && !future
          const label = `${format(d, 'MMM d')}: ${zones.length ? zones.map((z) => ZONE_LABEL[z]).join(' and ') : 'nothing logged'}${future && zones.length ? ' (planned)' : ''}`
          return (
            <span
              key={key}
              role="gridcell"
              aria-label={label}
              title={label}
              style={dayStyle(zones, future)}
              className={`flex aspect-square items-center justify-center rounded-xl text-sm font-bold ${
                solid ? 'text-white' : zones.length ? 'text-ink' : 'bg-cream/60 text-ink-soft'
              } ${isToday ? 'ring-2 ring-ink ring-offset-1' : ''}`}
            >
              {format(d, 'd')}
            </span>
          )
        })}
      </div>

      <ul className="mt-4 flex flex-wrap gap-2">
        {ZONES.map((z) => (
          <li key={z} className="flex items-center gap-1.5 rounded-full border border-line px-2.5 py-1 text-xs font-bold text-ink">
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: HEX[z] }} />
            {ZONE_LABEL[z]} {counts[z]}
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-ink-soft">
        Days this month. Lighter colours are planned trips; split squares are travel days that count for both places.
      </p>
    </Card>
  )
}
