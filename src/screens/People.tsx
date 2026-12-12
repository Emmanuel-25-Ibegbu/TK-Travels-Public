import { useMemo, useState, type FormEvent } from 'react'
import { Banner, Card, Icon, inputCls, labelCls, PrimaryButton } from '../components/ui'
import { sameCity, type City, type Person } from '../data/places'
import type { TableApi } from '../data/table'
import { errorText } from '../lib/demo'
import { fmtDate } from '../lib/format'

const EMPTY: Person = { name: '', isOrganization: false }

export default function People({
  api,
  cities,
  initialCity,
}: {
  api: TableApi<Person>
  cities: City[]
  initialCity?: string
}) {
  const [city, setCity] = useState<string>(initialCity ?? '')
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState<Person | null>(null)

  const cityNames = useMemo(() => {
    const names = new Map<string, string>()
    for (const p of api.rows) if (p.city) names.set(p.city.trim().toLowerCase(), p.city.trim())
    for (const c of cities) names.set(c.name.trim().toLowerCase(), c.name.trim())
    return [...names.values()].sort((a, b) => a.localeCompare(b))
  }, [api.rows, cities])

  const q = query.trim().toLowerCase()
  const shown = api.rows.filter(
    (p) =>
      (!city || sameCity(p.city, city)) &&
      (!q || [p.name, p.company, p.role, p.notes, p.suggestedBy].some((f) => f?.toLowerCase().includes(q))),
  )

  const groups = new Map<string, Person[]>()
  for (const p of shown) {
    const key = p.city?.trim() || 'No city'
    groups.set(key, [...(groups.get(key) ?? []), p])
  }

  return (
    <div className="space-y-4">
      {editing ? (
        <PersonForm
          key={editing.id ?? 'new'}
          initial={editing}
          cityNames={cityNames}
          onCancel={() => setEditing(null)}
          onSave={async (p) => {
            await api.save(p)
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
      ) : (
        <PrimaryButton type="button" onClick={() => setEditing({ ...EMPTY, city: city || undefined })} className="w-full">
          <Icon name="person_add" /> Add a person
        </PrimaryButton>
      )}

      {api.error && (
        <Banner tone="over" icon="error">
          {api.error}
        </Banner>
      )}

      <div className="space-y-3">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search names, companies, notes"
          aria-label="Search people"
          className={inputCls}
        />
        {cityNames.length > 0 && (
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1" role="group" aria-label="Filter by city">
            {['', ...cityNames].map((c) => (
              <button
                key={c || 'all'}
                type="button"
                onClick={() => setCity(c)}
                aria-pressed={sameCity(city, c) || (!city && !c)}
                className={`shrink-0 rounded-full border px-3.5 py-1.5 text-sm font-bold ${
                  sameCity(city, c) || (!city && !c)
                    ? 'border-brand bg-highlight text-brand'
                    : 'border-line bg-card text-ink-soft'
                }`}
              >
                {c || 'All'}
              </button>
            ))}
          </div>
        )}
      </div>

      {!api.loading && api.rows.length === 0 && !editing && (
        <Card>
          <p className="font-bold text-ink">No people yet</p>
          <p className="mt-1 text-sm text-ink-soft">
            Add contacts by city. They show up on upcoming trips to that city.
          </p>
        </Card>
      )}
      {api.rows.length > 0 && shown.length === 0 && <p className="px-1 text-sm text-ink-soft">No matches.</p>}

      {[...groups.entries()].map(([name, list]) => (
        <section key={name} className="space-y-2">
          <h2 className="px-1 text-xs font-bold tracking-[0.12em] text-ink-soft uppercase">
            {name} · {list.length}
          </h2>
          <ul className="space-y-2">
            {list.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => setEditing(p)}
                  className="flex w-full items-start gap-3 rounded-2xl border border-line bg-card p-3 text-left"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-highlight text-brand">
                    <Icon name={p.isOrganization ? 'apartment' : 'person'} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-bold text-ink">{p.name}</span>
                    {(p.role || p.company) && (
                      <span className="block truncate text-sm text-ink-soft">
                        {[p.role, p.company].filter(Boolean).join(', ')}
                      </span>
                    )}
                    {p.suggestedBy && (
                      <span className="mt-1 inline-block rounded-full bg-cream px-2 py-0.5 text-xs font-bold text-ink-soft">
                        Suggested by {p.suggestedBy}
                      </span>
                    )}
                    {p.notes && <span className="mt-1 line-clamp-2 block text-sm text-ink-soft">{p.notes}</span>}
                    {p.lastContact && (
                      <span className="mt-1 block text-xs text-ink-soft">Last contact {fmtDate(p.lastContact)}</span>
                    )}
                  </span>
                  <Icon name="edit" className="text-ink-soft !text-[20px]" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

function PersonForm({
  initial,
  cityNames,
  onSave,
  onCancel,
  onDelete,
}: {
  initial: Person
  cityNames: string[]
  onSave: (p: Person) => Promise<void>
  onCancel: () => void
  onDelete?: () => Promise<void>
}) {
  const [p, setP] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const set = (patch: Partial<Person>) => setP((x) => ({ ...x, ...patch }))

  async function run(fn: () => Promise<void>, what: string) {
    setBusy(true)
    setProblem(null)
    try {
      await fn()
    } catch (e) {
      setProblem(`Could not ${what}. ${errorText(e)}`)
      setBusy(false)
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!p.name.trim()) return setProblem('Add a name.')
    void run(() => onSave(p), 'save')
  }

  const field = (label: string, key: keyof Person, extra: Record<string, string> = {}) => (
    <label className="block">
      <span className={labelCls}>
        {label} <span className="font-normal text-ink-soft">(optional)</span>
      </span>
      <input
        value={(p[key] as string | undefined) ?? ''}
        onChange={(e) => set({ [key]: e.target.value } as Partial<Person>)}
        className={`${inputCls} mt-1.5`}
        {...extra}
      />
    </label>
  )

  return (
    <Card>
      <form onSubmit={submit} className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-ink">{initial.id ? 'Edit' : 'Add a person'}</h2>
          <button type="button" onClick={onCancel} aria-label="Close" className="text-ink-soft">
            <Icon name="close" />
          </button>
        </div>

        <label className="block">
          <span className={labelCls}>Name</span>
          <input autoFocus value={p.name} onChange={(e) => set({ name: e.target.value })} className={`${inputCls} mt-1.5`} />
        </label>
        <label className="flex items-center gap-2 text-sm font-medium text-ink">
          <input
            type="checkbox"
            checked={p.isOrganization}
            onChange={(e) => set({ isOrganization: e.target.checked })}
            className="h-5 w-5 accent-brand"
          />
          This is an organisation, not a person
        </label>

        <label className="block">
          <span className={labelCls}>
            City <span className="font-normal text-ink-soft">(optional)</span>
          </span>
          <input
            value={p.city ?? ''}
            onChange={(e) => set({ city: e.target.value })}
            list="known-cities"
            className={`${inputCls} mt-1.5`}
            placeholder="e.g. London"
          />
          <datalist id="known-cities">
            {cityNames.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </label>
        {field('Company or organisation', 'company')}
        {field('Role', 'role')}
        {field('Email', 'email', { type: 'email', inputMode: 'email', autoComplete: 'off' })}
        {field('Phone', 'phone', { type: 'tel', inputMode: 'tel', autoComplete: 'off' })}
        {field('Suggested by', 'suggestedBy', { placeholder: 'Who introduced or suggested them' })}
        <label className="block">
          <span className={labelCls}>
            Last contact <span className="font-normal text-ink-soft">(optional)</span>
          </span>
          <input
            type="date"
            value={p.lastContact ?? ''}
            onChange={(e) => set({ lastContact: e.target.value || undefined })}
            className={`${inputCls} mt-1.5`}
          />
        </label>
        <label className="block">
          <span className={labelCls}>
            Notes <span className="font-normal text-ink-soft">(optional)</span>
          </span>
          <textarea value={p.notes ?? ''} onChange={(e) => set({ notes: e.target.value })} rows={3} className={`${inputCls} mt-1.5`} />
        </label>

        {(p.email || p.phone) && initial.id && (
          <p className="flex flex-wrap gap-4 text-sm font-bold">
            {p.email && (
              <a href={`mailto:${p.email}`} className="flex items-center gap-1 text-brand">
                <Icon name="mail" className="!text-[18px]" /> Email
              </a>
            )}
            {p.phone && (
              <a href={`tel:${p.phone}`} className="flex items-center gap-1 text-brand">
                <Icon name="call" className="!text-[18px]" /> Call
              </a>
            )}
          </p>
        )}

        {problem && (
          <Banner tone="over" icon="error">
            {problem}
          </Banner>
        )}
        <div className="flex gap-3">
          <PrimaryButton type="submit" disabled={busy} className="flex-1">
            {busy ? 'Saving…' : 'Save'}
          </PrimaryButton>
          {onDelete && (
            <button
              type="button"
              disabled={busy}
              onClick={() => window.confirm('Delete this contact?') && void run(onDelete, 'delete')}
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
