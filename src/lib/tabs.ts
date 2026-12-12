import type { IconMove } from './tabBarMotion'

/** The five tabs in the bottom bar, in order, with how each icon moves. */
export const TABS = [
  { id: 'home', label: 'Home', move: 'bounce' },
  { id: 'trips', label: 'Trips', move: 'fly' },
  { id: 'check', label: 'Check', move: 'tick' },
  { id: 'cities', label: 'Cities', move: 'build' },
  { id: 'people', label: 'People', move: 'bounce' },
] as const satisfies readonly { id: string; label: string; move: IconMove }[]

export type TabId = (typeof TABS)[number]['id']
