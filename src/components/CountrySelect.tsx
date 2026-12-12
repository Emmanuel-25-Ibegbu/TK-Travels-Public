/**
 * Country picker with a search box. Tap the field to open it, type part of a
 * name, a 2-letter code or another common name ("Holland", "England"), then
 * tap a result or press Enter. Without typing, it shows the grouped list:
 * Schengen first, then UK and Ireland, then everything else.
 */
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { countryName, COUNTRY_GROUPS, flag, searchCountries, zoneHint, type Country } from '../data/countries'
import { zoneOf } from '../engine'
import { Icon, ZONE_LABEL, ZONE_TEXT } from './ui'

export function CountrySelect({
  value,
  onChange,
  id,
  required,
}: {
  value: string
  onChange: (code: string) => void
  id?: string
  required?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const search = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const listId = useId()

  const searching = query.trim().length > 0
  const results = useMemo(() => (searching ? searchCountries(query) : null), [query, searching])
  const flat: Country[] = results ?? COUNTRY_GROUPS.flatMap((g) => g.countries)

  // Close when tapping or clicking anywhere outside the picker.
  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', onDown)
    return () => document.removeEventListener('pointerdown', onDown)
  }, [open])

  // Keep the highlighted row in view while using the arrow keys.
  useEffect(() => {
    if (!open) return
    list.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [active, open])

  function openPicker() {
    setQuery('')
    const selected = flat.findIndex((c) => c.code === value)
    setActive(selected >= 0 ? selected : 0)
    setOpen(true)
    root.current?.scrollIntoView({ block: 'start', behavior: 'smooth' })
    setTimeout(() => search.current?.focus(), 0)
  }

  function choose(code: string) {
    onChange(code)
    setOpen(false)
    trigger.current?.focus()
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActive((i) => Math.min(flat.length - 1, i + 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((i) => Math.max(0, i - 1))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      if (flat[active]) choose(flat[active].code)
    } else if (e.key === 'Escape') {
      e.preventDefault()
      setOpen(false)
      trigger.current?.focus()
    }
  }

  let index = 0
  const option = (c: Country) => {
    const i = index++
    const zone = zoneOf(c.code)
    const isActive = i === active
    const isSelected = c.code === value
    return (
      <li
        key={c.code}
        id={`${listId}-${c.code}`}
        data-index={i}
        role="option"
        aria-selected={isSelected}
        onPointerMove={() => setActive(i)}
        onMouseDown={(e) => e.preventDefault()} // keep the keyboard open on phones
        onClick={() => choose(c.code)}
        className={`flex cursor-pointer items-center gap-2 rounded-xl px-3 py-2.5 ${isActive ? 'bg-highlight' : ''}`}
      >
        <span className="w-6 shrink-0 text-center">{flag(c.code)}</span>
        <span className={`min-w-0 flex-1 truncate ${isSelected ? 'font-bold text-brand' : 'text-ink'}`}>{c.name}</span>
        {searching && zone !== 'other' && (
          <span className={`shrink-0 text-xs font-bold ${ZONE_TEXT[zone]}`}>{ZONE_LABEL[zone]}</span>
        )}
        {isSelected && <Icon name="check" className="shrink-0 text-brand !text-[20px]" />}
      </li>
    )
  }

  return (
    <div className="scroll-mt-4">
      <div ref={root} className="relative">
      <button
        ref={trigger}
        id={id}
        type="button"
        onClick={() => (open ? setOpen(false) : openPicker())}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-required={required}
        className={`flex w-full items-center gap-2 rounded-2xl border bg-cream/60 px-4 py-3 text-left text-base ${
          open ? 'border-brand' : 'border-line'
        }`}
      >
        {value ? (
          <>
            <span className="w-6 shrink-0 text-center">{flag(value)}</span>
            <span className="min-w-0 flex-1 truncate text-ink">{countryName(value)}</span>
          </>
        ) : (
          <span className="flex-1 text-ink-soft">Choose a country</span>
        )}
        <Icon name="expand_more" className={`shrink-0 text-ink-soft transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="absolute inset-x-0 top-full z-20 mt-1.5 rounded-2xl border border-line bg-card p-2 shadow-[0_12px_32px_rgba(43,26,36,0.18)]">
          <div className="flex items-center gap-2 rounded-xl border border-line bg-cream/60 px-3 focus-within:border-brand">
            <Icon name="search" className="text-ink-soft !text-[20px]" />
            <input
              ref={search}
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
                setActive(0)
              }}
              onKeyDown={onKeyDown}
              placeholder="Search countries"
              aria-label="Search countries"
              role="combobox"
              aria-expanded="true"
              aria-controls={listId}
              aria-activedescendant={flat[active] ? `${listId}-${flat[active].code}` : undefined}
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              className="w-full bg-transparent py-2.5 text-base text-ink outline-none placeholder:text-ink-soft/70"
            />
            {query && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => {
                  setQuery('')
                  setActive(0)
                  search.current?.focus()
                }}
                className="text-ink-soft"
              >
                <Icon name="close" className="!text-[18px]" />
              </button>
            )}
          </div>

          <ul ref={list} id={listId} role="listbox" aria-label="Countries" className="mt-2 max-h-72 overflow-y-auto overscroll-contain">
            {results ? (
              results.length ? (
                results.map(option)
              ) : (
                <li className="px-3 py-4 text-center text-sm text-ink-soft">No country matches “{query.trim()}”.</li>
              )
            ) : (
              COUNTRY_GROUPS.map((g) => (
                <li key={g.label} role="presentation">
                  <p className="px-3 pt-2 pb-1 text-xs font-bold tracking-[0.12em] text-ink-soft uppercase">{g.label}</p>
                  <ul role="group" aria-label={g.label}>
                    {g.countries.map(option)}
                  </ul>
                </li>
              ))
            )}
          </ul>

          {value && !required && (
            <button
              type="button"
              onClick={() => choose('')}
              className="mt-1 w-full rounded-xl px-3 py-2 text-left text-sm font-bold text-ink-soft"
            >
              No country
            </button>
          )}
        </div>
      )}
      </div>

      {value && <p className="mt-1.5 text-sm text-ink-soft">{zoneHint(value)}</p>}
    </div>
  )
}
