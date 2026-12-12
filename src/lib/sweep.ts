/**
 * "Sweep this city" (V1 placeholder): builds a research prompt from the city
 * and the user's preferences, to paste into Claude.ai. V1.1 will run it in-app.
 */
export interface SweepInput {
  city: string
  country?: string
  neighborhood?: string
  dates?: string
  categories: string[]
  hotelBrands?: string
  food?: string
  workSpots?: string
  otherNotes?: string
}

export function buildSweepPrompt(s: SweepInput): string {
  const where = [s.city, s.country].filter(Boolean).join(', ')
  const lines = [
    `I'm planning a stay in ${where}${s.neighborhood ? `, based around ${s.neighborhood}` : ''}${s.dates ? ` (${s.dates})` : ''}.`,
    '',
    'Please research the city and suggest 3–5 options for each of these categories:',
    ...s.categories.map((c) => `- ${c}`),
    '',
    'My preferences:',
  ]
  const prefs = [
    s.hotelBrands && `- Hotels and brands I like: ${s.hotelBrands}`,
    s.food && `- Food: ${s.food}`,
    s.workSpots && `- Where I like to work: ${s.workSpots}`,
    s.otherNotes && `- Other: ${s.otherNotes}`,
  ].filter(Boolean) as string[]
  lines.push(...(prefs.length ? prefs : ['- (none saved yet)']))
  lines.push(
    '',
    'For each suggestion give the name, the neighbourhood, one line on why it suits me, a Google Maps link and the official website.',
    'For restaurants, say whether it is Bib Gourmand or Michelin-starred, and check the current Michelin Guide (there is no official list to rely on).',
    'For Airbnbs, give a pre-filled Airbnb search link for the area instead of specific listings.',
    'Mark anything you could not verify.',
  )
  return lines.join('\n')
}
