import { useMemo, useState } from 'react'
import { Banner, Card, Disclaimer, Icon, PrimaryButton, StatusChip, ZONE_BG } from '../components/ui'
import { countryName, flag } from '../data/countries'
import { sameCity, type Person } from '../data/places'
import {
  historyGaps,
  summarize,
  toDay,
  zoneOf,
  type ISODate,
  type PerVisitSummary,
  type RollingSummary,
  type Trip,
} from '../engine'
import { daysFrom, fmtDate, fmtRange, plural } from '../lib/format'

const DISMISS_KEY = 'tk.dismissedGapSince'

function readDismissed(): string | null {
  try {
    return localStorage.getItem(DISMISS_KEY)
  } catch {
    return null
  }
}

export default function Home({
  trips,
  loading,
  today,
  onAddTrip,
  people,
  onOpenPeople,
  onCheckDates,
}: {
  trips: Trip[]
  loading: boolean
  today: ISODate
  onAddTrip: () => void
  people: Person[]
  onOpenPeople: (city: string) => void
  onCheckDates: () => void
}) {
  const s = useMemo(() => summarize(trips, today), [trips, today])
  const gaps = useMemo(() => historyGaps(trips, today), [trips, today])
  const [dismissed, setDismissed] = useState(readDismissed)

  if (loading) return <p className="px-1 text-ink-soft">Loading your trips…</p>

  if (trips.length === 0) {
    return (
      <div className="space-y-4">
        <Card>
          <p className="text-lg font-bold text-ink">Start with your trips</p>
          <p className="mt-1 text-ink-soft">
            Log where you have been and where you are going. The app then counts your Schengen, UK and Ireland days.
          </p>
          <PrimaryButton type="button" onClick={onAddTrip} className="mt-4 w-full">
            <Icon name="add" /> Add your first trip
          </PrimaryButton>
        </Card>
        <Disclaimer />
      </div>
    )
  }

  const upcoming = trips
    .filter((t) => toDay(t.entryDate) > toDay(today))
    .sort((a, b) => a.entryDate.localeCompare(b.entryDate))
    .slice(0, 3)

  return (
    <div className="space-y-4">
      {gaps.firstLogged && (
        <Banner tone="info" icon="history">
          Trips before <b>{fmtDate(gaps.firstLogged)}</b> are not logged. Schengen days count back to{' '}
          <b>{fmtDate(gaps.lookBackTo)}</b>, so add any trips from then for an accurate count.
        </Banner>
      )}
      {gaps.lastLogged && dismissed !== gaps.lastLogged && (
        <Banner tone="info" icon="history">
          <div className="flex items-start justify-between gap-2">
            <span>
              Nothing is logged since <b>{fmtDate(gaps.lastLogged)}</b>. If you have been to Schengen, the UK or
              Ireland since then, add it.
            </span>
            <button
              type="button"
              aria-label="Hide this message"
              onClick={() => {
                try {
                  localStorage.setItem(DISMISS_KEY, gaps.lastLogged!)
                } catch {
                  /* private mode: just hide for now */
                }
                setDismissed(gaps.lastLogged)
              }}
            >
              <Icon name="close" className="!text-[20px]" />
            </button>
          </div>
        </Banner>
      )}

      <SchengenCard s={s.schengen as RollingSummary} onCheckDates={onCheckDates} />

      <div className="grid grid-cols-1 gap-4 min-[420px]:grid-cols-2">
        <VisitCard s={s.uk as PerVisitSummary} today={today} />
        <VisitCard s={s.ireland as PerVisitSummary} today={today} />
      </div>

      {upcoming.length > 0 && (
        <Card>
          <h2 className="text-xs font-bold tracking-[0.12em] text-ink-soft uppercase">Up next</h2>
          <ul className="mt-2 divide-y divide-line">
            {upcoming.map((t) => (
              <li key={t.id} className="flex items-center gap-3 py-2.5">
                <span className={`h-8 w-1.5 rounded-full opacity-40 ${ZONE_BG[zoneOf(t.country)]}`} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-bold text-ink">
                    {flag(t.country)} {t.city ? `${t.city}, ` : ''}
                    {countryName(t.country)}
                  </span>
                  <span className="block text-sm text-ink-soft">{fmtRange(t.entryDate, t.exitDate)}</span>
                  {t.city && people.some((p) => sameCity(p.city, t.city)) && (
                    <button
                      type="button"
                      onClick={() => onOpenPeople(t.city!)}
                      className="mt-1 flex items-center gap-1 text-sm font-bold text-brand"
                    >
                      <Icon name="group" className="!text-[16px]" />
                      {plural(people.filter((p) => sameCity(p.city, t.city)).length, 'person', 'people')} in {t.city}
                    </button>
                  )}
                </span>
                <span className="shrink-0 rounded-full bg-highlight px-2.5 py-1 text-xs font-bold text-brand">
                  in {plural(daysFrom(today, t.entryDate), 'day')}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Disclaimer />
    </div>
  )
}

function Ring({ used, max }: { used: number; max: number }) {
  const r = 52
  const c = 2 * Math.PI * r
  const frac = Math.min(1, used / max)
  const over = used > max
  return (
    <svg viewBox="0 0 120 120" className="h-32 w-32 shrink-0" role="img" aria-label={`${used} of ${max} days used`}>
      <circle cx="60" cy="60" r={r} fill="none" stroke="#FFF7E6" strokeOpacity="0.25" strokeWidth="10" />
      <circle
        cx="60"
        cy="60"
        r={r}
        fill="none"
        stroke={over ? '#FDECEC' : '#FFF7E6'}
        strokeWidth="10"
        strokeLinecap="round"
        strokeDasharray={`${frac * c} ${c}`}
        transform="rotate(-90 60 60)"
      />
    </svg>
  )
}

/** The main status card: solid magenta, like the reference design's "Hot Deal" card. */
function SchengenCard({ s, onCheckDates }: { s: RollingSummary; onCheckDates: () => void }) {
  return (
    <section className="rounded-3xl bg-brand p-5 text-white">
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-bold">
          <span className="h-2.5 w-2.5 rounded-full bg-cream" /> {s.name}
        </h2>
        <span className="rounded-full bg-white px-2.5 py-1">
          <StatusChip status={s.status} />
        </span>
      </div>

      <div className="mt-3 flex items-center gap-4">
        <div className="relative">
          <Ring used={s.used} max={s.maxDays} />
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-4xl font-bold">{s.left}</span>
            <span className="text-xs font-bold tracking-wide text-cream/80 uppercase">days left</span>
          </div>
        </div>
        <dl className="min-w-0 space-y-2 text-sm">
          <div>
            <dt className="text-cream/80">Used</dt>
            <dd className="text-lg font-bold">
              {s.used} <span className="text-sm font-medium text-cream/80">/ {s.maxDays} days</span>
            </dd>
          </div>
          <div>
            <dt className="text-cream/80">Window</dt>
            <dd className="font-medium">{fmtRange(s.windowStart, s.windowEnd)}</dd>
          </div>
        </dl>
      </div>

      <div className="mt-4 space-y-2">
        {s.overBy > 0 && (
          <Banner tone="over" icon="error">
            Over the limit by <b>{plural(s.overBy, 'day')}</b>.
          </Banner>
        )}
        {s.inZoneToday && s.mustLeaveBy && (
          <p className="flex items-start gap-2 rounded-2xl bg-white/15 p-3 text-sm font-medium">
            <Icon name="event" className="!text-[20px]" />
            <span>
              In Schengen now. If you stay, leave by <b>{fmtDate(s.mustLeaveBy)}</b>.
            </span>
          </p>
        )}
        <p className="flex items-start gap-2 text-sm text-cream/90">
          <Icon name="schedule" className="!text-[18px]" />
          {s.nextFreeUp ? (
            <span>
              Next day frees up on <b className="text-white">{fmtDate(s.nextFreeUp.date)}</b>
              {s.nextFreeUp.days > 1 ? ` (then ${s.nextFreeUp.days - 1} more, one a day)` : ''}.
            </span>
          ) : (
            <span>No Schengen days in the last {s.windowDays} days.</span>
          )}
        </p>
      </div>

      <button
        type="button"
        onClick={onCheckDates}
        className="mt-4 flex items-center gap-1.5 rounded-full bg-white px-4 py-2.5 text-sm font-bold text-brand"
      >
        <Icon name="fact_check" className="!text-[20px]" /> Check new dates
      </button>
    </section>
  )
}

function VisitCard({ s, today }: { s: PerVisitSummary; today: ISODate }) {
  const v = s.currentVisit
  const next = s.nextVisit
  return (
    <Card className="flex flex-col">
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-bold text-ink">
          <span className={`h-2.5 w-2.5 rounded-full ${ZONE_BG[s.zone]}`} /> {s.name}
        </h2>
      </div>
      <p className="mt-0.5 text-xs text-ink-soft">{s.limitLabel}</p>

      {v ? (
        <div className="mt-3">
          <p className="text-2xl font-bold text-ink">
            Day {v.daysSoFar}
            <span className="text-sm font-medium text-ink-soft"> of this visit</span>
          </p>
          <p className="mt-1 text-sm text-ink-soft">
            Last allowed day <b className="text-ink">{fmtDate(v.lastAllowedDay)}</b> (
            {v.daysLeft >= 0 ? `${plural(v.daysLeft, 'day')} left` : `${plural(-v.daysLeft, 'day')} over`})
          </p>
        </div>
      ) : (
        <p className="mt-3 text-sm text-ink-soft">Not there now.</p>
      )}

      {next && (
        <p className="mt-2 text-sm text-ink-soft">
          Next visit {fmtRange(next.start, next.end)}
          {next.fits ? '' : `: too long, leave by ${fmtDate(next.lastAllowedDay)}`}.
        </p>
      )}

      {s.daysInInfoWindow !== null && (
        <p className="mt-2 text-sm text-ink-soft">
          {plural(s.daysInInfoWindow, 'day')} in the last 12 months{' '}
          <span className="text-xs">(for information)</span>
        </p>
      )}

      <div className="mt-auto pt-3">
        <StatusChip status={s.status} />
      </div>
      <span className="sr-only">As of {fmtDate(today)}</span>
    </Card>
  )
}
