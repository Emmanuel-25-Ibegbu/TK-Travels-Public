/** Small shared pieces: icons, status chips, zone colours, cards, buttons. */
import type { ButtonHTMLAttributes, CSSProperties, ReactNode } from 'react'
import { DISCLAIMER, type ZoneOrOther, type ZoneStatus } from '../engine'

export function Icon({
  name,
  className = '',
  filled = false,
  style,
}: {
  name: string
  className?: string
  filled?: boolean
  style?: CSSProperties
}) {
  return (
    <span aria-hidden="true" style={style} className={`material-symbols-outlined ${filled ? 'filled' : ''} ${className}`}>
      {name}
    </span>
  )
}

export const ZONE_TEXT: Record<ZoneOrOther, string> = {
  schengen: 'text-zone-schengen',
  uk: 'text-zone-uk',
  ireland: 'text-zone-ireland',
  other: 'text-zone-other',
}

export const ZONE_BG: Record<ZoneOrOther, string> = {
  schengen: 'bg-zone-schengen',
  uk: 'bg-zone-uk',
  ireland: 'bg-zone-ireland',
  other: 'bg-zone-other',
}

export const ZONE_LABEL: Record<ZoneOrOther, string> = {
  schengen: 'Schengen',
  uk: 'UK',
  ireland: 'Ireland',
  other: 'Other',
}

const STATUS = {
  ok: { icon: 'check_circle', text: 'On track', cls: 'text-ok' },
  careful: { icon: 'warning', text: 'Careful', cls: 'text-careful' },
  over: { icon: 'error', text: 'Over the limit', cls: 'text-over' },
} as const

/** Status always shown with an icon and words, never colour alone. */
export function StatusChip({ status, label }: { status: ZoneStatus; label?: string }) {
  const s = STATUS[status]
  return (
    <span className={`inline-flex items-center gap-1 text-sm font-bold ${s.cls}`}>
      <Icon name={s.icon} filled className="!text-[18px]" />
      {label ?? s.text}
    </span>
  )
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-3xl border border-line bg-card p-5 ${className}`}>{children}</section>
}

export function Banner({
  tone,
  icon,
  children,
}: {
  tone: 'info' | 'over' | 'careful' | 'ok'
  icon: string
  children: ReactNode
}) {
  const cls = {
    info: 'bg-highlight/70 text-ink',
    over: 'bg-over-bg text-over',
    careful: 'bg-[#FEF3E2] text-careful',
    ok: 'bg-[#E8F3EC] text-ok',
  }[tone]
  return (
    <div className={`flex items-start gap-2 rounded-2xl p-3.5 text-sm font-medium ${cls}`}>
      <Icon name={icon} className="!text-[20px]" filled={tone !== 'info'} />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  )
}

export function PrimaryButton({
  children,
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      className={`flex items-center justify-center gap-2 rounded-full bg-brand px-5 py-3 font-bold text-white disabled:opacity-50 ${className}`}
    >
      {children}
    </button>
  )
}

export function Disclaimer() {
  return (
    <p className="flex items-start gap-2 rounded-2xl bg-highlight/60 p-4 text-sm text-ink-soft">
      <Icon name="info" className="!text-[20px]" />
      {DISCLAIMER}
    </p>
  )
}

export const inputCls =
  'w-full rounded-2xl border border-line bg-cream/60 px-4 py-3 text-base text-ink outline-none focus:border-brand'
export const labelCls = 'block text-sm font-bold text-ink'
