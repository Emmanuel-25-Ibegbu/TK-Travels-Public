import { useState, type FormEvent } from 'react'
import { CountrySelect } from '../components/CountrySelect'
import { MonthCalendar } from '../components/MonthCalendar'
import { Banner, Card, Icon, inputCls, labelCls, PrimaryButton, ZONE_BG, ZONE_LABEL, ZONE_TEXT } from '../components/ui'
import { countryName, flag } from '../data/countries'
import { errorText, type TripsApi } from '../data/trips'
import { toDay, tripRange, validateTrip, zoneOf, type ISODate, type Trip } from '../engine'
import { fmtRange, plural } from '../lib/format'

const EMPTY: Trip = { country: '', entryDate: '', exitDate: null, city: '', note: '' }

export default function Trips({
  api,
  today,
  initialAdding = false,
}: {
  api: TripsApi
  today: ISODate
  /** Open the "Add a trip" form straight away (e.g. from the Home tab). */
  initialAdding?: boolean
}) {
  const [editing, setEditing] = useState<Trip | null>(initialAdding ? EMPTY : null)
  const [view, setView] = useState<'list' | 'calendar'>('list')

  const groups = groupTrips(api.trips, today)

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 rounded-full border border-line bg-card p-1" role="tablist">
        {(['list', 'calendar'] as const).map((v) => (
          <button
            key={v}
            type="button"
            role="tab"
            aria-selected={view === v}
            onClick={() => setView(v)}
            className={`flex items-center justify-center gap-1.5 rounded-full py-2 text-sm font-bold ${
              view === v ? 'bg-highlight text-brand' : 'text-ink-soft'
            }`}
          >
            <Icon name={v === 'list' ? 'list' : 'calendar_month'} className="!text-[20px]" />
            {v === 'list' ? 'List' : 'Calendar'}
          </button>
        ))}
      </div>

      {view === 'calendar' && <MonthCalendar trips={api.trips} today={today} />}

      {view === 'list' && editing ? (
        <TripForm
          key={editing.id ?? 'new'}
          initial={editing}
          onCancel={() => setEditing(null)}
          onSave={async (t) => {
            await api.save(t)
            setEditing(null)
          }}
          onDelete={
            editing.id
              ? async () => {
                  await api.remove(editing.id!)
                  setEditing(null)
                }
              : undefined
          }
        />
      ) : view === 'list' ? (
        <PrimaryButton type="button" onClick={() => setEditing(EMPTY)} className="w-full">
          <Icon name="add" /> Add a trip
        </PrimaryButton>
      ) : null}

      {api.error && (
        <Banner tone="over" icon="error">
          {api.error}
        </Banner>
      )}

      {view === 'list' && !api.loading && api.trips.length === 0 && !editing && (
        <Card>
          <p className="font-bold text-ink">No trips yet</p>
          <p className="mt-1 text-sm text-ink-soft">
            Add where you have been and where you are going. Day counts for Schengen, the UK and Ireland update
            straight away.
          </p>
        </Card>
      )}

      {groups.map(
        (g) =>
          view === 'list' &&
          g.trips.length > 0 && (
            <section key={g.title} className="space-y-2">
              <h2 className="px-1 text-xs font-bold tracking-[0.12em] text-ink-soft uppercase">{g.title}</h2>
              <ul className="space-y-2">
                {g.trips.map((t) => (
                  <TripRow key={t.id} trip={t} today={today} future={g.future} onEdit={() => setEditing(t)} />
                ))}
              </ul>
            </section>
          ),
      )}
    </div>
  )
}

function groupTrips(trips: Trip[], today: ISODate) {
  const now: Trip[] = []
  const upcoming: Trip[] = []
  const past: Trip[] = []
  const tDay = toDay(today)
  for (const t of trips) {
    const r = tripRange(t, today)
    if (!r) continue
    const [s, e] = r
    if (s > tDay) upcoming.push(t)
    else if (e >= tDay) now.push(t)
    else past.push(t)
  }
  upcoming.sort((a, b) => a.entryDate.localeCompare(b.entryDate))
  return [
    { title: 'Now', trips: now, future: false },
    { title: 'Upcoming', trips: upcoming, future: true },
    { title: 'Past', trips: past, future: false },
  ]
}

function TripRow({ trip, today, future, onEdit }: { trip: Trip; today: ISODate; future: boolean; onEdit: () => void }) {
  const zone = zoneOf(trip.country)
  const r = tripRange(trip, today)
  const days = r ? r[1] - r[0] + 1 : 0
  return (
    <li>
      <button
        type="button"
        onClick={onEdit}
        className="flex w-full items-stretch gap-3 rounded-2xl border border-line bg-card p-3 text-left"
      >
        <span className={`w-1.5 shrink-0 rounded-full ${ZONE_BG[zone]} ${future ? 'opacity-40' : ''}`} />
        <span className="min-w-0 flex-1">
          <span className="flex items-center justify-between gap-2">
            <span className="truncate font-bold text-ink">
              {flag(trip.country)} {trip.city ? `${trip.city}, ` : ''}
              {countryName(trip.country)}
            </span>
            <span className={`shrink-0 text-xs font-bold ${ZONE_TEXT[zone]}`}>{ZONE_LABEL[zone]}</span>
          </span>
          <span className="mt-0.5 block text-sm text-ink-soft">
            {fmtRange(trip.entryDate, trip.exitDate)} · {plural(days, 'day')}
            {trip.exitDate === null ? ' so far' : ''}
          </span>
          {trip.note && <span className="mt-1 block truncate text-sm text-ink-soft italic">{trip.note}</span>}
        </span>
        <Icon name="edit" className="self-center text-ink-soft !text-[20px]" />
      </button>
    </li>
  )
}

function TripForm({
  initial,
  onSave,
  onCancel,
  onDelete,
}: {
  initial: Trip
  onSave: (t: Trip) => Promise<void>
  onCancel: () => void
  onDelete?: () => Promise<void>
}) {
  const [trip, setTrip] = useState<Trip>(initial)
  const [stillHere, setStillHere] = useState(initial.id ? initial.exitDate === null : false)
  const [busy, setBusy] = useState(false)
  const [problems, setProblems] = useState<string[]>([])

  const set = (patch: Partial<Trip>) => setTrip((t) => ({ ...t, ...patch }))

  async function submit(e: FormEvent) {
    e.preventDefault()
    const candidate: Trip = { ...trip, exitDate: stillHere ? null : trip.exitDate || null }
    const found = validateTrip(candidate)
    if (!stillHere && !candidate.exitDate) found.push('Add an exit date, or tick "Still here".')
    setProblems(found)
    if (found.length) return
    setBusy(true)
    try {
      await onSave(candidate)
    } catch (err) {
      setProblems([`Could not save. ${errorText(err)}`])
      setBusy(false)
    }
  }

  async function remove() {
    if (!onDelete || !window.confirm('Delete this trip? This cannot be undone.')) return
    setBusy(true)
    try {
      await onDelete()
    } catch (err) {
      setProblems([`Could not delete. ${errorText(err)}`])
      setBusy(false)
    }
  }

  return (
    <Card>
      <form onSubmit={submit} className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-ink">{initial.id ? 'Edit trip' : 'Add a trip'}</h2>
          <button type="button" onClick={onCancel} className="text-ink-soft" aria-label="Close">
            <Icon name="close" />
          </button>
        </div>

        <div>
          <label htmlFor="trip-country" className={labelCls}>
            Country
          </label>
          <div className="mt-1.5">
            <CountrySelect id="trip-country" required value={trip.country} onChange={(country) => set({ country })} />
          </div>
        </div>

        <label className="block">
          <span className={labelCls}>
            City <span className="font-normal text-ink-soft">(optional)</span>
          </span>
          <input
            value={trip.city ?? ''}
            onChange={(e) => set({ city: e.target.value })}
            className={`${inputCls} mt-1.5`}
            placeholder="e.g. London"
          />
        </label>

        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className={labelCls}>Entry date</span>
            <input
              type="date"
              required
              value={trip.entryDate}
              onChange={(e) => set({ entryDate: e.target.value })}
              className={`${inputCls} mt-1.5 px-3`}
            />
          </label>
          <label className="block">
            <span className={labelCls}>Exit date</span>
            <input
              type="date"
              disabled={stillHere}
              value={stillHere ? '' : (trip.exitDate ?? '')}
              min={trip.entryDate || undefined}
              onChange={(e) => set({ exitDate: e.target.value || null })}
              className={`${inputCls} mt-1.5 px-3 disabled:opacity-50`}
            />
          </label>
        </div>

        <label className="flex items-center gap-2 text-sm font-medium text-ink">
          <input
            type="checkbox"
            checked={stillHere}
            onChange={(e) => setStillHere(e.target.checked)}
            className="h-5 w-5 accent-brand"
          />
          Still here (no exit date yet)
        </label>
        <p className="-mt-2 text-xs text-ink-soft">Entry and exit days both count as full days.</p>

        <label className="block">
          <span className={labelCls}>
            Note <span className="font-normal text-ink-soft">(optional)</span>
          </span>
          <textarea
            value={trip.note ?? ''}
            onChange={(e) => set({ note: e.target.value })}
            rows={2}
            className={`${inputCls} mt-1.5`}
          />
        </label>

        {problems.length > 0 && (
          <Banner tone="over" icon="error">
            {problems.map((p) => (
              <p key={p}>{p}</p>
            ))}
          </Banner>
        )}

        <div className="flex gap-3">
          <PrimaryButton type="submit" disabled={busy} className="flex-1">
            {busy ? 'Saving…' : 'Save trip'}
          </PrimaryButton>
          {onDelete && (
            <button
              type="button"
              onClick={remove}
              disabled={busy}
              className="flex items-center gap-1 rounded-full border border-line px-4 font-bold text-over"
            >
              <Icon name="delete" className="!text-[20px]" /> Delete
            </button>
          )}
        </div>
      </form>
    </Card>
  )
}
