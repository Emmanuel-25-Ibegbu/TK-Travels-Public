import { useState, type FormEvent } from 'react'
import { CountrySelect } from '../components/CountrySelect'
import { Banner, Card, Disclaimer, Icon, inputCls, labelCls, PrimaryButton } from '../components/ui'
import { countryName } from '../data/countries'
import { quickCheck, type ISODate, type QuickCheckResult, type Trip } from '../engine'
import { fmtDate, fmtRange, plural } from '../lib/format'

export default function Check({ trips, today }: { trips: Trip[]; today: ISODate }) {
  const [country, setCountry] = useState('')
  const [entry, setEntry] = useState('')
  const [exit, setExit] = useState('')
  const [result, setResult] = useState<QuickCheckResult | null>(null)
  const [problem, setProblem] = useState<string | null>(null)

  function run(e: FormEvent) {
    e.preventDefault()
    setResult(null)
    if (!country || !entry || !exit) return setProblem('Choose a country and both dates.')
    if (exit < entry) return setProblem('The exit date is before the entry date.')
    setProblem(null)
    setResult(quickCheck(trips, { country, entryDate: entry, exitDate: exit }, today))
  }

  return (
    <div className="space-y-4">
      <Card>
        <p className="text-ink-soft">Check planned dates against your logged trips before booking.</p>
        <form onSubmit={run} className="mt-4 space-y-4">
          <div>
            <label htmlFor="check-country" className={labelCls}>
              Destination
            </label>
            <div className="mt-1.5">
              <CountrySelect id="check-country" required value={country} onChange={setCountry} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className={labelCls}>Arrive</span>
              <input
                type="date"
                required
                value={entry}
                onChange={(e) => setEntry(e.target.value)}
                className={`${inputCls} mt-1.5 px-3`}
              />
            </label>
            <label className="block">
              <span className={labelCls}>Leave</span>
              <input
                type="date"
                required
                value={exit}
                min={entry || undefined}
                onChange={(e) => setExit(e.target.value)}
                className={`${inputCls} mt-1.5 px-3`}
              />
            </label>
          </div>
          {problem && (
            <Banner tone="over" icon="error">
              {problem}
            </Banner>
          )}
          <PrimaryButton type="submit" className="w-full">
            <Icon name="fact_check" /> Check these dates
          </PrimaryButton>
        </form>
      </Card>

      {result && <Result r={result} country={country} entry={entry} exit={exit} />}

      <Disclaimer />
    </div>
  )
}

function Result({ r, country, entry, exit }: { r: QuickCheckResult; country: string; entry: string; exit: string }) {
  const where = `${countryName(country)}, ${fmtRange(entry, exit)} (${plural(r.stayDays, 'day')})`
  return (
    <Card className="space-y-3">
      <p className="text-sm text-ink-soft">{where}</p>

      {r.status === 'ok' && (
        <Banner tone="ok" icon="check_circle">
          <p className="text-base font-bold">This trip fits.</p>
          <p className="font-normal">
            {r.zone === 'schengen'
              ? `At the busiest point you would have used ${r.peakUsed} of 90 Schengen days, with ${plural(r.daysToSpare ?? 0, 'day')} to spare.`
              : `${plural(r.daysToSpare ?? 0, 'day')} to spare on this visit (${r.limitLabel}).`}
          </p>
        </Banner>
      )}

      {r.status === 'over' && (
        <Banner tone="over" icon="error">
          <p className="text-base font-bold">Over the limit by {plural(r.overBy ?? 0, 'day')}.</p>
          <p className="font-normal">
            {r.latestExit
              ? `With this arrival date, leave by ${fmtDate(r.latestExit)}.`
              : 'Even the first day would be over the limit.'}
          </p>
        </Banner>
      )}

      {r.status === 'later-trip-over' && (
        <Banner tone="careful" icon="warning">
          <p className="text-base font-bold">This trip fits, but it pushes a planned trip over.</p>
          <p className="font-normal">
            Your planned stay would go over the limit on {fmtDate(r.laterTripOverOn!)}.
          </p>
        </Banner>
      )}

      {r.status === 'no-limit' && (
        <Banner tone="info" icon="info">
          <p className="font-bold">No Schengen, UK or Ireland limit applies to {countryName(country)}.</p>
        </Banner>
      )}

      {r.status !== 'ok' && r.status !== 'no-limit' && (
        <p className="flex items-start gap-2 text-sm text-ink">
          <Icon name="event" className="!text-[18px] text-brand" />
          {r.neverFits ? (
            <span>
              A stay of {plural(r.stayDays, 'day')} is longer than {r.limitLabel} allows, so it never fits in one
              go.
            </span>
          ) : r.earliestEntry ? (
            <span>
              The whole {r.stayDays}-day stay fits if you arrive on or after{' '}
              <b>{fmtDate(r.earliestEntry)}</b>.
            </span>
          ) : null}
        </p>
      )}

      {r.notes.filter((n) => !n.startsWith('No day limit')).map((n) => (
        <p key={n} className="text-sm text-ink-soft">
          {n}
        </p>
      ))}
    </Card>
  )
}
