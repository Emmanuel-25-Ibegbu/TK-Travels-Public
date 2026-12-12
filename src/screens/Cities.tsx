import { useMemo, useState, type FormEvent } from 'react'
import { CountrySelect } from '../components/CountrySelect'
import { Banner, Card, Icon, inputCls, labelCls, PrimaryButton } from '../components/ui'
import { countryName, flag } from '../data/countries'
import {
  categoriesOf,
  mapSearchUrl,
  safeUrl,
  sameCity,
  type ChecklistItem,
  type City,
  type Person,
  type Preferences,
} from '../data/places'
import type { TableApi } from '../data/table'
import { toDay, type ISODate, type Trip } from '../engine'
import { errorText } from '../lib/demo'
import { fmtRange, plural } from '../lib/format'
import { buildSweepPrompt } from '../lib/sweep'

interface Props {
  trips: Trip[]
  today: ISODate
  cities: TableApi<City>
  items: TableApi<ChecklistItem>
  people: Person[]
  prefs: Preferences
  onOpenPeople: (city: string) => void
}

export default function Cities(props: Props) {
  const [openId, setOpenId] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const open = props.cities.rows.find((c) => c.id === openId)

  if (open) return <CityDetail {...props} city={open} onBack={() => setOpenId(null)} />

  return (
    <div className="space-y-4">
      {adding ? (
        <CityForm
          initial={{ name: '' }}
          onCancel={() => setAdding(false)}
          onSave={async (c) => {
            const saved = await props.cities.save(c)
            setAdding(false)
            setOpenId(saved.id ?? null)
          }}
        />
      ) : (
        <PrimaryButton type="button" onClick={() => setAdding(true)} className="w-full">
          <Icon name="add" /> Add a city
        </PrimaryButton>
      )}

      {props.cities.error && (
        <Banner tone="over" icon="error">
          {props.cities.error}
        </Banner>
      )}

      {!props.cities.loading && props.cities.rows.length === 0 && !adding && (
        <Card>
          <p className="font-bold text-ink">No city plans yet</p>
          <p className="mt-1 text-sm text-ink-soft">
            Add a city to plan it with your checklist: hairdresser, coffee and coworking, restaurants and more.
          </p>
        </Card>
      )}

      <ul className="space-y-2">
        {props.cities.rows.map((c) => {
          const items = props.items.rows.filter((i) => i.cityId === c.id)
          const done = items.filter((i) => i.done).length
          const nextTrip = upcomingTrip(props.trips, c.name, props.today)
          const peopleHere = props.people.filter((p) => sameCity(p.city, c.name)).length
          return (
            <li key={c.id}>
              <button
                type="button"
                onClick={() => setOpenId(c.id ?? null)}
                className="w-full rounded-2xl border border-line bg-card p-4 text-left"
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="truncate text-lg font-bold text-ink">
                    {c.country ? `${flag(c.country)} ` : ''}
                    {c.name}
                  </span>
                  <Icon name="chevron_right" className="text-ink-soft" />
                </span>
                <span className="mt-1 block text-sm text-ink-soft">
                  {nextTrip ? fmtRange(nextTrip.entryDate, nextTrip.exitDate) : 'No dates yet'}
                  {c.neighborhood ? ` · ${c.neighborhood}` : ''}
                </span>
                <span className="mt-2 flex flex-wrap gap-2 text-xs font-bold">
                  <span className="rounded-full bg-highlight px-2.5 py-1 text-brand">
                    {done}/{items.length} done
                  </span>
                  {peopleHere > 0 && (
                    <span className="rounded-full border border-line px-2.5 py-1 text-ink-soft">
                      {plural(peopleHere, 'person', 'people')}
                    </span>
                  )}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

/** The trip to this city that is happening now or next, else the most recent one. */
function upcomingTrip(trips: Trip[], city: string, today: ISODate): Trip | undefined {
  const t = toDay(today)
  const matching = trips.filter((tr) => sameCity(tr.city, city))
  const current = matching
    .filter((tr) => !tr.exitDate || toDay(tr.exitDate) >= t)
    .sort((a, b) => a.entryDate.localeCompare(b.entryDate))
  return current[0] ?? matching.sort((a, b) => b.entryDate.localeCompare(a.entryDate))[0]
}

function CityDetail({ city, onBack, ...p }: Props & { city: City; onBack: () => void }) {
  const [editingCity, setEditingCity] = useState(false)
  const [copied, setCopied] = useState(false)
  const [sweepText, setSweepText] = useState<string | null>(null)
  const items = p.items.rows.filter((i) => i.cityId === city.id)
  const categories = useMemo(() => {
    const base = categoriesOf(p.prefs)
    const extra = [...new Set(items.map((i) => i.category))].filter((c) => !base.includes(c))
    return [...base, ...extra]
  }, [p.prefs, items])
  const trips = p.trips
    .filter((t) => sameCity(t.city, city.name))
    .sort((a, b) => a.entryDate.localeCompare(b.entryDate))
  const peopleHere = p.people.filter((x) => sameCity(x.city, city.name))
  const next = upcomingTrip(p.trips, city.name, p.today)

  async function sweep() {
    const text = buildSweepPrompt({
      city: city.name,
      country: city.country ? countryName(city.country) : undefined,
      neighborhood: city.neighborhood,
      dates: next ? fmtRange(next.entryDate, next.exitDate) : undefined,
      categories,
      hotelBrands: p.prefs.hotelBrands,
      food: p.prefs.food,
      workSpots: p.prefs.workSpots,
      otherNotes: p.prefs.otherNotes,
    })
    setSweepText(text)
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
    } catch {
      setCopied(false) // the text box below lets the user copy it by hand
    }
  }

  return (
    <div className="space-y-4">
      <button type="button" onClick={onBack} className="flex items-center gap-1 text-sm font-bold text-brand">
        <Icon name="arrow_back" className="!text-[18px]" /> All cities
      </button>

      {editingCity ? (
        <CityForm
          initial={city}
          onCancel={() => setEditingCity(false)}
          onSave={async (c) => {
            await p.cities.save(c)
            setEditingCity(false)
          }}
          onDelete={async () => {
            await p.cities.remove(city.id!)
            await p.items.refresh()
            onBack()
          }}
        />
      ) : (
        <Card>
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h2 className="text-2xl font-bold text-ink">
                {city.country ? `${flag(city.country)} ` : ''}
                {city.name}
              </h2>
              <p className="text-sm text-ink-soft">
                {[city.country && countryName(city.country), city.neighborhood].filter(Boolean).join(' · ') ||
                  'No details yet'}
              </p>
            </div>
            <button type="button" onClick={() => setEditingCity(true)} aria-label="Edit city" className="text-ink-soft">
              <Icon name="edit" />
            </button>
          </div>
          {city.notes && <p className="mt-2 text-sm whitespace-pre-line text-ink">{city.notes}</p>}

          <div className="mt-3 space-y-1 text-sm text-ink-soft">
            {trips.length ? (
              trips.map((t) => (
                <p key={t.id} className="flex items-center gap-1.5">
                  <Icon name="flight_takeoff" className="!text-[16px]" /> {fmtRange(t.entryDate, t.exitDate)}
                </p>
              ))
            ) : (
              <p>No trips logged for this city yet. Add one in Trips with the city name to link it here.</p>
            )}
          </div>

          {peopleHere.length > 0 && (
            <button
              type="button"
              onClick={() => p.onOpenPeople(city.name)}
              className="mt-3 flex items-center gap-1.5 text-sm font-bold text-brand"
            >
              <Icon name="group" className="!text-[18px]" /> {plural(peopleHere.length, 'person', 'people')} in {city.name}
            </button>
          )}
        </Card>
      )}

      <Card>
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-bold text-ink">Sweep this city</h3>
          <Icon name="auto_awesome" className="text-gold" />
        </div>
        <p className="mt-1 text-sm text-ink-soft">
          Builds a research request from this city, your checklist and your preferences. Paste it into Claude.ai.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <PrimaryButton type="button" onClick={sweep}>
            <Icon name="content_copy" className="!text-[20px]" /> {copied ? 'Copied' : 'Copy request'}
          </PrimaryButton>
          <a
            href="https://claude.ai/new"
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-1 rounded-full border border-line px-4 py-3 font-bold text-brand"
          >
            Open Claude.ai <Icon name="open_in_new" className="!text-[18px]" />
          </a>
        </div>
        {sweepText && (
          <textarea
            readOnly
            value={sweepText}
            rows={6}
            onFocus={(e) => e.currentTarget.select()}
            className={`${inputCls} mt-3 text-sm`}
            aria-label="Research request"
          />
        )}
      </Card>

      <section className="space-y-3">
        <h3 className="px-1 text-xs font-bold tracking-[0.12em] text-ink-soft uppercase">
          Checklist · {items.filter((i) => i.done).length}/{items.length} done
        </h3>
        {p.items.error && (
          <Banner tone="over" icon="error">
            {p.items.error}
          </Banner>
        )}
        {categories.map((cat) => (
          <CategoryBlock
            key={cat}
            category={cat}
            city={city}
            items={items.filter((i) => i.category === cat)}
            api={p.items}
          />
        ))}
      </section>
    </div>
  )
}

function CategoryBlock({
  category,
  city,
  items,
  api,
}: {
  category: string
  city: City
  items: ChecklistItem[]
  api: TableApi<ChecklistItem>
}) {
  const [editing, setEditing] = useState<ChecklistItem | null>(null)
  const blank: ChecklistItem = { cityId: city.id!, category, title: '', done: false }

  return (
    <Card className="!p-4">
      <div className="flex items-center justify-between gap-2">
        <h4 className="font-bold text-ink">{category}</h4>
        {!editing && (
          <button
            type="button"
            onClick={() => setEditing(blank)}
            className="flex items-center gap-0.5 text-sm font-bold text-brand"
          >
            <Icon name="add" className="!text-[18px]" /> Add
          </button>
        )}
      </div>

      {items.length === 0 && !editing && <p className="mt-1 text-sm text-ink-soft">Nothing yet.</p>}

      <ul className="mt-2 space-y-2">
        {items.map((i) =>
          editing?.id === i.id ? null : (
            <li key={i.id} className="flex items-start gap-3">
              <input
                type="checkbox"
                checked={i.done}
                onChange={() => void api.save({ ...i, done: !i.done })}
                aria-label={`Done: ${i.title}`}
                className="mt-1 h-5 w-5 shrink-0 accent-brand"
              />
              <div className="min-w-0 flex-1">
                <p className={`font-medium ${i.done ? 'text-ink-soft line-through' : 'text-ink'}`}>{i.title}</p>
                {i.notes && <p className="text-sm whitespace-pre-line text-ink-soft">{i.notes}</p>}
                <p className="mt-1 flex flex-wrap gap-3 text-sm font-bold">
                  <a
                    href={safeUrl(i.mapUrl) ?? mapSearchUrl(`${i.title} ${city.name}`)}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-0.5 text-brand"
                  >
                    <Icon name="map" className="!text-[16px]" /> {i.mapUrl ? 'Map' : 'Find on map'}
                  </a>
                  {safeUrl(i.websiteUrl) && (
                    <a
                      href={safeUrl(i.websiteUrl)}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center gap-0.5 text-brand"
                    >
                      <Icon name="language" className="!text-[16px]" /> Website
                    </a>
                  )}
                </p>
              </div>
              <button type="button" onClick={() => setEditing(i)} aria-label={`Edit ${i.title}`} className="text-ink-soft">
                <Icon name="edit" className="!text-[20px]" />
              </button>
            </li>
          ),
        )}
      </ul>

      {editing && (
        <ItemForm
          initial={editing}
          onCancel={() => setEditing(null)}
          onSave={async (item) => {
            await api.save(item)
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
      )}
    </Card>
  )
}

function useSubmit() {
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const run = async (fn: () => Promise<void>, what = 'save') => {
    setBusy(true)
    setProblem(null)
    try {
      await fn()
    } catch (e) {
      setProblem(`Could not ${what}. ${errorText(e)}`)
      setBusy(false)
    }
  }
  return { busy, problem, setProblem, run }
}

function ItemForm({
  initial,
  onSave,
  onCancel,
  onDelete,
}: {
  initial: ChecklistItem
  onSave: (i: ChecklistItem) => Promise<void>
  onCancel: () => void
  onDelete?: () => Promise<void>
}) {
  const [item, setItem] = useState(initial)
  const { busy, problem, setProblem, run } = useSubmit()
  const set = (patch: Partial<ChecklistItem>) => setItem((i) => ({ ...i, ...patch }))

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!item.title.trim()) return setProblem('Add a name.')
    if (item.mapUrl && !safeUrl(item.mapUrl)) return setProblem('The map link should start with https://')
    if (item.websiteUrl && !safeUrl(item.websiteUrl)) return setProblem('The website should start with https://')
    void run(() => onSave(item))
  }

  return (
    <form onSubmit={submit} className="mt-3 space-y-3 rounded-2xl border border-line bg-cream/40 p-3">
      <input
        autoFocus
        value={item.title}
        onChange={(e) => set({ title: e.target.value })}
        placeholder="Name"
        aria-label="Name"
        className={inputCls}
      />
      <textarea
        value={item.notes ?? ''}
        onChange={(e) => set({ notes: e.target.value })}
        placeholder="Notes (optional)"
        aria-label="Notes"
        rows={2}
        className={inputCls}
      />
      <input
        value={item.mapUrl ?? ''}
        onChange={(e) => set({ mapUrl: e.target.value })}
        placeholder="Map link (optional)"
        aria-label="Map link"
        inputMode="url"
        className={inputCls}
      />
      <input
        value={item.websiteUrl ?? ''}
        onChange={(e) => set({ websiteUrl: e.target.value })}
        placeholder="Website (optional)"
        aria-label="Website"
        inputMode="url"
        className={inputCls}
      />
      {problem && (
        <Banner tone="over" icon="error">
          {problem}
        </Banner>
      )}
      <div className="flex flex-wrap gap-2">
        <PrimaryButton type="submit" disabled={busy}>
          {busy ? 'Saving…' : 'Save'}
        </PrimaryButton>
        <button type="button" onClick={onCancel} className="rounded-full border border-line px-4 font-bold text-ink-soft">
          Cancel
        </button>
        {onDelete && (
          <button
            type="button"
            disabled={busy}
            onClick={() => window.confirm('Delete this item?') && void run(onDelete, 'delete')}
            className="ml-auto flex items-center gap-1 rounded-full px-3 font-bold text-over"
          >
            <Icon name="delete" className="!text-[20px]" /> Delete
          </button>
        )}
      </div>
    </form>
  )
}

function CityForm({
  initial,
  onSave,
  onCancel,
  onDelete,
}: {
  initial: City
  onSave: (c: City) => Promise<void>
  onCancel: () => void
  onDelete?: () => Promise<void>
}) {
  const [city, setCity] = useState(initial)
  const { busy, problem, setProblem, run } = useSubmit()
  const set = (patch: Partial<City>) => setCity((c) => ({ ...c, ...patch }))

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!city.name.trim()) return setProblem('Add the city name.')
    void run(() => onSave(city))
  }

  return (
    <Card>
      <form onSubmit={submit} className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-ink">{initial.id ? 'Edit city' : 'Add a city'}</h2>
          <button type="button" onClick={onCancel} aria-label="Close" className="text-ink-soft">
            <Icon name="close" />
          </button>
        </div>
        <label className="block">
          <span className={labelCls}>City</span>
          <input
            autoFocus
            value={city.name}
            onChange={(e) => set({ name: e.target.value })}
            placeholder="e.g. Valencia"
            className={`${inputCls} mt-1.5`}
          />
        </label>
        <div>
          <label htmlFor="city-country" className={labelCls}>
            Country <span className="font-normal text-ink-soft">(optional)</span>
          </label>
          <div className="mt-1.5">
            <CountrySelect id="city-country" value={city.country ?? ''} onChange={(country) => set({ country })} />
          </div>
        </div>
        <label className="block">
          <span className={labelCls}>
            Area or address <span className="font-normal text-ink-soft">(optional)</span>
          </span>
          <input
            value={city.neighborhood ?? ''}
            onChange={(e) => set({ neighborhood: e.target.value })}
            placeholder="Where you are staying"
            className={`${inputCls} mt-1.5`}
          />
        </label>
        <label className="block">
          <span className={labelCls}>
            Notes <span className="font-normal text-ink-soft">(optional)</span>
          </span>
          <textarea
            value={city.notes ?? ''}
            onChange={(e) => set({ notes: e.target.value })}
            rows={3}
            className={`${inputCls} mt-1.5`}
          />
        </label>
        <p className="text-xs text-ink-soft">
          Trips and people link to a city by its name, so use the same spelling in Trips and People.
        </p>
        {problem && (
          <Banner tone="over" icon="error">
            {problem}
          </Banner>
        )}
        <div className="flex gap-3">
          <PrimaryButton type="submit" disabled={busy} className="flex-1">
            {busy ? 'Saving…' : 'Save city'}
          </PrimaryButton>
          {onDelete && (
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                window.confirm('Delete this city and its whole checklist? This cannot be undone.') &&
                void run(onDelete, 'delete')
              }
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
