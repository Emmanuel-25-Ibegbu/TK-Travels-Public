/**
 * Day-count engine: plain TypeScript, no UI. Everything the screens need
 * (dashboard figures, quick check) comes from here.
 */
export { fromDay, isIsoDate, toDay, todayIso, type ISODate } from './dates'
export { parseRules, visaRules, zoneOf, ZONE_IDS, type VisaRules, type ZoneId, type ZoneOrOther } from './rules'
export { tripRange, validateTrip, zoneDays, type Trip } from './trips'
export { historyGaps, type HistoryGaps } from './history'
export { zoneDayCounts, zonesByDay } from './calendar'
export { limitLabel } from './limits'
export { quickCheck, type CheckStatus, type QuickCheckInput, type QuickCheckResult } from './quickCheck'
export {
  summarize,
  zoneSummary,
  type PerVisitSummary,
  type RollingSummary,
  type ZoneStatus,
  type ZoneSummary,
} from './summary'

/** Required wording, shown wherever day counts appear. */
export const DISCLAIMER = 'Day counts are estimates. Confirm entry rules with official sources before travel.'
