/**
 * Laptop-only demo mode: open localhost:5173/?demo to click through the app
 * with made-up data kept in memory. `import.meta.env.DEV` is false on the
 * live site, so demo mode (and its sample data) never ships.
 */
export const isDemo =
  import.meta.env.DEV && typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('demo')

export const DEMO_USER_ID = '00000000-0000-0000-0000-000000000000'

export function errorText(e: unknown): string {
  if (e instanceof Error) return e.message
  if (typeof e === 'object' && e && 'message' in e) return String((e as { message: unknown }).message)
  return String(e)
}
