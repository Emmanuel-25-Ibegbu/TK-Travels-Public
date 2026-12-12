/** Only allow http(s) links; add https:// to bare domains like "example.com". */
export function safeUrl(u?: string): string | undefined {
  const v = u?.trim()
  if (!v) return undefined
  if (/^https?:\/\//i.test(v)) return v
  if (/^[\w-]+(\.[\w-]+)+(\/.*)?$/.test(v)) return `https://${v}`
  return undefined
}

export const mapSearchUrl = (query: string) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`

export const sameCity = (a?: string, b?: string) =>
  !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase()
