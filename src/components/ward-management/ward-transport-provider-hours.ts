/*
 * Provider hours shown in the transport booking sheet (mock-up, item 126, Josh 14 Dec 2026).
 *
 * These strings are the ONE place the figures live, so they are easy to change once Josh confirms
 * them. Owner: Josh (psychiatrist, owner of Ward Flow). Source: WA Health, as at the date below.
 * Never coloured and never a "closed" warning: it is a plain grey line, and a provider may still
 * decline or accept outside these hours.
 */
export const TRANSPORT_PROVIDER_HOURS = {
  /** When these figures were last confirmed against WA Health. Change with the strings. */
  asAt: "Aug 2023",
  /** Non-emergency window as minutes from midnight (6 am to 10 pm). The On-call directory's patient transport row reads this. */
  nonEmergencyWindow: [360, 1320] as readonly [start: number, end: number],
  nonEmergency: "Non-emergency transfers: 6 am to 10 pm (providers may decline outside these hours).",
  mentalHealth: "Mental health transport (Form 4A, 4B or 7D): 24 hours.",
  source: "WA Health",
} as const;

/** The one grey line, as shown in the sheet. */
export function transportProviderHoursLine(hours: typeof TRANSPORT_PROVIDER_HOURS = TRANSPORT_PROVIDER_HOURS): string {
  return `${hours.nonEmergency} ${hours.mentalHealth} As at ${hours.source}, ${hours.asAt}.`;
}
