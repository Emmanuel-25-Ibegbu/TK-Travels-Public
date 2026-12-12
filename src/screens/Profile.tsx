import { useRef, useState, type FormEvent } from 'react'
import { Avatar } from '../components/Avatar'
import { PrintReport } from '../components/PrintReport'
import { Banner, Card, Icon, inputCls, labelCls, PrimaryButton } from '../components/ui'
import { buildExport, downloadJson, exportFileName, type BackupSource } from '../data/export'
import { buildReport, reportTitle } from '../data/report'
import { deletePhoto, uploadPhoto } from '../data/photo'
import { categoriesOf, DEFAULT_CATEGORIES, type Preferences, type PrefsApi } from '../data/places'
import { visaRules } from '../engine'
import { errorText } from '../lib/demo'
import { fmtDate } from '../lib/format'
import { supabase } from '../lib/supabase'

export default function Profile({
  api,
  backup,
  onDone,
}: {
  api: PrefsApi
  backup: BackupSource
  onDone: () => void
}) {
  return (
    <div className="space-y-4">
      <button type="button" onClick={onDone} className="flex items-center gap-1 text-sm font-bold text-brand">
        <Icon name="arrow_back" className="!text-[18px]" /> Back
      </button>
      {api.error && (
        <Banner tone="over" icon="error">
          {api.error}
        </Banner>
      )}
      {!api.loading && (
        <>
          <PhotoCard api={api} />
          <PrefsForm api={api} />
          <CategoriesCard api={api} />
          <ExportCard backup={backup} categories={categoriesOf(api.prefs)} />
        </>
      )}
      <Card>
        <p className="text-sm text-ink-soft">
          Visa rules last reviewed {visaRules.lastReviewed ? fmtDate(visaRules.lastReviewed) : 'not yet'}. Day counts are
          estimates: confirm entry rules with official sources before travel.
        </p>
        <button
          type="button"
          onClick={() => supabase?.auth.signOut()}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-full border border-line py-3 font-bold text-ink"
        >
          <Icon name="logout" /> Sign out
        </button>
      </Card>
    </div>
  )
}

function PhotoCard({ api }: { api: PrefsApi }) {
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  async function pick(file?: File) {
    if (!file) return
    setBusy(true)
    setProblem(null)
    try {
      const path = await uploadPhoto(file, api.prefs.avatarPath)
      await api.save({ avatarPath: path })
    } catch (e) {
      setProblem(`Could not upload the photo. ${errorText(e)}`)
    } finally {
      setBusy(false)
      if (input.current) input.current.value = ''
    }
  }

  async function remove() {
    if (!window.confirm('Remove your photo?')) return
    setBusy(true)
    setProblem(null)
    try {
      await deletePhoto(api.prefs.avatarPath)
      await api.save({ avatarPath: undefined })
    } catch (e) {
      setProblem(`Could not remove the photo. ${errorText(e)}`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card className="flex flex-col items-center text-center">
      <Avatar path={api.prefs.avatarPath} name={api.prefs.displayName} size={96} />
      <p className="mt-3 text-xl font-bold text-ink">{api.prefs.displayName || 'Your profile'}</p>
      {api.prefs.homeBase && <p className="text-sm text-ink-soft">{api.prefs.homeBase}</p>}
      <input
        ref={input}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => void pick(e.target.files?.[0])}
      />
      <div className="mt-3 flex gap-2">
        <PrimaryButton type="button" disabled={busy} onClick={() => input.current?.click()}>
          <Icon name="photo_camera" className="!text-[20px]" /> {busy ? 'Working…' : api.prefs.avatarPath ? 'Change photo' : 'Add a photo'}
        </PrimaryButton>
        {api.prefs.avatarPath && (
          <button
            type="button"
            disabled={busy}
            onClick={remove}
            className="rounded-full border border-line px-4 font-bold text-ink-soft"
          >
            Remove
          </button>
        )}
      </div>
      <p className="mt-2 text-xs text-ink-soft">Private: only you can see it. It is shrunk on your device before upload.</p>
      {problem && (
        <div className="mt-3 w-full text-left">
          <Banner tone="over" icon="error">
            {problem}
          </Banner>
        </div>
      )}
    </Card>
  )
}

const FIELDS: Array<{ key: keyof Preferences; label: string; hint: string; long?: boolean }> = [
  { key: 'displayName', label: 'Name', hint: 'Shown on your profile' },
  { key: 'homeBase', label: 'Home base', hint: 'e.g. New York' },
  { key: 'hotelBrands', label: 'Hotels and brands you like', hint: 'Hotel brands, co-living, chains', long: true },
  { key: 'food', label: 'Food', hint: 'e.g. Bib Gourmand over Michelin stars', long: true },
  { key: 'workSpots', label: 'Where you like to work', hint: 'e.g. public work areas, strong Wi-Fi', long: true },
  { key: 'otherNotes', label: 'Anything else for city planning', hint: 'Used by "Sweep this city"', long: true },
]

function PrefsForm({ api }: { api: PrefsApi }) {
  const [draft, setDraft] = useState<Preferences>(api.prefs)
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setProblem(null)
    try {
      // Only the text fields: the photo and categories are saved by their own cards.
      const patch: Partial<Preferences> = {}
      for (const f of FIELDS) (patch as Record<string, unknown>)[f.key] = draft[f.key]
      await api.save(patch)
      setSaved(true)
    } catch (err) {
      setProblem(`Could not save. ${errorText(err)}`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card>
      <h2 className="text-lg font-bold text-ink">Preferences</h2>
      <p className="mt-1 text-sm text-ink-soft">Used to plan cities and to build the "Sweep this city" request.</p>
      <form onSubmit={submit} className="mt-4 space-y-4">
        {FIELDS.map((f) => (
          <label key={f.key} className="block">
            <span className={labelCls}>{f.label}</span>
            {f.long ? (
              <textarea
                rows={2}
                value={(draft[f.key] as string | undefined) ?? ''}
                placeholder={f.hint}
                onChange={(e) => {
                  setSaved(false)
                  setDraft((d) => ({ ...d, [f.key]: e.target.value }))
                }}
                className={`${inputCls} mt-1.5`}
              />
            ) : (
              <input
                value={(draft[f.key] as string | undefined) ?? ''}
                placeholder={f.hint}
                onChange={(e) => {
                  setSaved(false)
                  setDraft((d) => ({ ...d, [f.key]: e.target.value }))
                }}
                className={`${inputCls} mt-1.5`}
              />
            )}
          </label>
        ))}
        {problem && (
          <Banner tone="over" icon="error">
            {problem}
          </Banner>
        )}
        <PrimaryButton type="submit" disabled={busy} className="w-full">
          {busy ? 'Saving…' : saved ? 'Saved' : 'Save preferences'}
        </PrimaryButton>
      </form>
    </Card>
  )
}

function ExportCard({ backup, categories }: { backup: BackupSource; categories: string[] }) {
  const [message, setMessage] = useState<string | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const canExport = backup.ready && !backup.problem

  function exportPdf() {
    setProblem(null)
    setMessage(null)
    // Browsers name the PDF after the page title.
    const appTitle = document.title
    document.title = reportTitle()
    const restore = () => {
      document.title = appTitle
      window.removeEventListener('afterprint', restore)
    }
    window.addEventListener('afterprint', restore)
    try {
      window.print()
    } catch (e) {
      restore()
      setProblem(`Could not open the save screen. ${errorText(e)}`)
    }
  }

  function exportJson() {
    setProblem(null)
    setMessage(null)
    try {
      const name = exportFileName()
      downloadJson(buildExport(backup.input), name)
      setMessage(`Created ${name}. Look in your Downloads.`)
    } catch (e) {
      setProblem(`Could not create the file. ${errorText(e)}`)
    }
  }

  return (
    <Card>
      <h2 className="text-lg font-bold text-ink">Your data</h2>
      <p className="mt-1 text-sm text-ink-soft">Download a copy of everything you have saved. Your photo is not included.</p>

      <div className="mt-4 space-y-4">
        <div>
          <PrimaryButton type="button" disabled={!canExport} onClick={exportPdf} className="w-full">
            <Icon name="picture_as_pdf" className="!text-[20px]" /> {backup.ready ? 'Export as PDF' : 'Loading your data…'}
          </PrimaryButton>
          <p className="mt-1.5 text-center text-xs text-ink-soft">
            Easy to read, print or share. On the next screen, choose Save as PDF.
          </p>
        </div>
        <div>
          <button
            type="button"
            disabled={!canExport}
            onClick={exportJson}
            className="flex w-full items-center justify-center gap-2 rounded-full border-2 border-brand bg-card px-5 py-2.5 font-bold text-brand disabled:opacity-50"
          >
            <Icon name="data_object" className="!text-[20px]" /> Export as JSON
          </button>
          <p className="mt-1.5 text-center text-xs text-ink-soft">A backup file that other apps and tools can read.</p>
        </div>
      </div>

      {canExport && <PrintReport report={buildReport(backup.input, categories)} />}
      {backup.problem && (
        <div className="mt-3">
          <Banner tone="careful" icon="warning">
            Some of your data did not load, so the file would be incomplete. Close the app, open it again, then try once
            more.
          </Banner>
        </div>
      )}
      {problem && (
        <div className="mt-3">
          <Banner tone="over" icon="error">
            {problem}
          </Banner>
        </div>
      )}
      {message && (
        <p role="status" className="mt-3 text-sm break-words text-ink-soft">
          {message}
        </p>
      )}
    </Card>
  )
}

function CategoriesCard({ api }: { api: PrefsApi }) {
  const cats = categoriesOf(api.prefs)
  const [name, setName] = useState('')
  const [problem, setProblem] = useState<string | null>(null)

  async function update(next: string[]) {
    setProblem(null)
    try {
      await api.save({ checklistCategories: next })
    } catch (e) {
      setProblem(`Could not save. ${errorText(e)}`)
    }
  }

  function add(e: FormEvent) {
    e.preventDefault()
    const n = name.trim()
    if (!n) return
    if (cats.some((c) => c.toLowerCase() === n.toLowerCase())) return setProblem('That category is already there.')
    setName('')
    void update([...cats, n])
  }

  const isDefault = cats.join('|') === DEFAULT_CATEGORIES.join('|')

  return (
    <Card>
      <h2 className="text-lg font-bold text-ink">City checklist template</h2>
      <p className="mt-1 text-sm text-ink-soft">
        Every city plan shows these categories. Removing one keeps any items already added under it.
      </p>
      <ul className="mt-3 flex flex-wrap gap-2">
        {cats.map((c) => (
          <li key={c} className="flex items-center gap-1 rounded-full border border-line bg-cream/60 py-1 pr-1 pl-3 text-sm font-medium text-ink">
            {c}
            <button
              type="button"
              aria-label={`Remove ${c}`}
              onClick={() => window.confirm(`Remove "${c}" from the template?`) && void update(cats.filter((x) => x !== c))}
              className="rounded-full p-0.5 text-ink-soft"
            >
              <Icon name="close" className="!text-[18px]" />
            </button>
          </li>
        ))}
      </ul>
      <form onSubmit={add} className="mt-3 flex gap-2">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="New category"
          aria-label="New category"
          className={inputCls}
        />
        <PrimaryButton type="submit" className="shrink-0">
          <Icon name="add" /> Add
        </PrimaryButton>
      </form>
      {!isDefault && (
        <button type="button" onClick={() => void update([])} className="mt-3 text-sm font-bold text-brand">
          Reset to the original list
        </button>
      )}
      {problem && (
        <div className="mt-3">
          <Banner tone="over" icon="error">
            {problem}
          </Banner>
        </div>
      )}
    </Card>
  )
}
