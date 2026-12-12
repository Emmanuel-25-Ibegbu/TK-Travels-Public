/**
 * The readable report behind "Export as PDF". It is hidden on screen and is
 * the only thing printed while it exists (see .print-report in index.css),
 * so the phone's "Save as PDF" gets a clean document instead of app screens.
 */
import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { DISCLAIMER } from '../engine'
import type { Report } from '../data/report'

const th = 'border-b border-ink/40 py-1.5 pr-3 text-left align-bottom text-[9pt] font-bold tracking-wide text-ink-soft uppercase'
const td = 'border-b border-ink/15 py-1.5 pr-3 align-top'

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-7">
      <h2 className="border-b-2 border-brand pb-1 text-[14pt] font-bold text-brand">{title}</h2>
      <div className="mt-3">{children}</div>
    </section>
  )
}

const None = () => <p className="text-ink-soft">Nothing saved yet.</p>

export function PrintReport({ report }: { report: Report }) {
  return createPortal(
    <div className="print-report text-[10pt] leading-snug text-ink">
      <header className="border-b border-ink/20 pb-3">
        <p className="text-[9pt] font-bold tracking-[0.14em] text-ink-soft uppercase">TK Travel</p>
        <h1 className="text-[20pt] leading-tight font-bold">{report.title}</h1>
        <p className="text-ink-soft">Exported {report.exported}</p>
      </header>

      <Section title={`Trips (${report.trips.length})`}>
        {report.trips.length ? (
          <table className="w-full border-collapse">
            <thead>
              <tr>
                <th className={th}>Dates</th>
                <th className={th}>Place</th>
                <th className={th}>Zone</th>
                <th className={`${th} text-right`}>Days</th>
                <th className={th}>Note</th>
              </tr>
            </thead>
            <tbody>
              {report.trips.map((t, i) => (
                <tr key={i} className="break-inside-avoid">
                  <td className={`${td} whitespace-nowrap`}>
                    {t.dates}
                    {t.planned && <span className="text-ink-soft"> (planned)</span>}
                  </td>
                  <td className={td}>{t.place}</td>
                  <td className={td}>{t.zone}</td>
                  <td className={`${td} text-right`}>{t.days ?? ''}</td>
                  <td className={`${td} text-ink-soft`}>{t.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <None />
        )}
        <p className="mt-2 text-[9pt] text-ink-soft">{DISCLAIMER}</p>
      </Section>

      <Section title={`City plans (${report.cities.length})`}>
        {report.cities.length ? (
          <div className="space-y-5">
            {report.cities.map((c) => (
              <div key={c.name}>
                <h3 className="break-after-avoid text-[12pt] font-bold">
                  {c.name}
                  {c.country && <span className="font-normal text-ink-soft">, {c.country}</span>}
                  {c.total > 0 && (
                    <span className="ml-2 text-[9pt] font-normal text-ink-soft">
                      {c.done} of {c.total} done
                    </span>
                  )}
                </h3>
                {c.neighborhood && <p className="text-ink-soft">Area: {c.neighborhood}</p>}
                {c.notes && <p className="mt-1">{c.notes}</p>}
                {c.groups.map((g) => (
                  <div key={g.category} className="mt-2 break-inside-avoid">
                    <p className="font-bold">{g.category}</p>
                    <ul className="mt-0.5 space-y-0.5">
                      {g.items.map((item, i) => (
                        <li key={i} className="flex gap-2">
                          <span className="mt-[2px] inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center border border-ink/50 text-[8pt] leading-none">
                            {item.done ? '✓' : ''}
                          </span>
                          <span>
                            {item.title}
                            {item.notes && <span className="text-ink-soft">: {item.notes}</span>}
                            {item.mapUrl && (
                              <>
                                {' '}
                                <a href={item.mapUrl} className="text-brand underline">
                                  Map
                                </a>
                              </>
                            )}
                            {item.websiteUrl && (
                              <>
                                {' '}
                                <a href={item.websiteUrl} className="text-brand underline">
                                  Website
                                </a>
                              </>
                            )}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            ))}
          </div>
        ) : (
          <None />
        )}
      </Section>

      <Section title={`People (${report.people.reduce((n, g) => n + g.people.length, 0)})`}>
        {report.people.length ? (
          <div className="space-y-4">
            {report.people.map((g) => (
              <div key={g.city}>
                <h3 className="break-after-avoid text-[12pt] font-bold">{g.city}</h3>
                <ul className="mt-1 space-y-1.5">
                  {g.people.map((p, i) => (
                    <li key={i} className="break-inside-avoid">
                      <span className="font-bold">{p.name}</span>
                      {p.isOrganization && <span className="text-ink-soft"> (organisation)</span>}
                      {p.work && <span>, {p.work}</span>}
                      {p.contact && <span className="block text-ink-soft">{p.contact}</span>}
                      {p.suggestedBy && <span className="block text-ink-soft">Suggested by {p.suggestedBy}</span>}
                      {p.lastContact && <span className="block text-ink-soft">Last contact {p.lastContact}</span>}
                      {p.notes && <span className="block">{p.notes}</span>}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        ) : (
          <None />
        )}
      </Section>

      {report.preferences.length > 0 && (
        <Section title="Preferences">
          <dl className="space-y-1.5">
            {report.preferences.map((p) => (
              <div key={p.label} className="break-inside-avoid">
                <dt className="font-bold">{p.label}</dt>
                <dd>{p.value}</dd>
              </div>
            ))}
          </dl>
        </Section>
      )}
    </div>,
    document.body,
  )
}
