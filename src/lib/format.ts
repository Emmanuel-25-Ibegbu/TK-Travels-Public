import { format, parseISO } from 'date-fns'
import { toDay } from '../engine'

/** "Oct 3, 2026" (US style). */
export const fmtDate = (iso: string) => format(parseISO(iso), 'MMM d, yyyy')

/** "Oct 3 – 8, 2026", "Oct 3 – Nov 2, 2026", "Dec 28, 2026 – Jan 4, 2027", or "Since Oct 3, 2026". */
export function fmtRange(entry: string, exit: string | null): string {
  if (!exit) return `Since ${fmtDate(entry)}`
  const a = parseISO(entry)
  const b = parseISO(exit)
  if (entry === exit) return fmtDate(entry)
  if (a.getFullYear() !== b.getFullYear()) return `${fmtDate(entry)} – ${fmtDate(exit)}`
  if (a.getMonth() === b.getMonth()) return `${format(a, 'MMM d')} – ${format(b, 'd, yyyy')}`
  return `${format(a, 'MMM d')} – ${format(b, 'MMM d, yyyy')}`
}

export const plural = (n: number, word: string, many = `${word}s`) => `${n} ${n === 1 ? word : many}`

/** Whole days from today to `iso` (negative = in the past). */
export const daysFrom = (today: string, iso: string) => toDay(iso) - toDay(today)
