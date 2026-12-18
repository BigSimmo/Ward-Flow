import { formatInstant } from "./ward-clock";

/*
 * Provider hours for the transport booking sheet (mock-up, item 126, Josh 14 Dec 2026).
 *
 * The ONE place these figures live. The booking sheet's "Who is collecting" list reads them through
 * the On-call directory's patient transport row, so the hours show once, in that list; the sheet adds
 * only the grey source line below. The figures come from the WA Health transport page (reviewed
 * Aug 2023) and are NOT yet confirmed for Ward Flow: until Josh confirms them, the line says so.
 * Never coloured and never a "closed" warning.
 */
export const TRANSPORT_PROVIDER_HOURS = {
  /** Non-emergency bookings window, minutes from midnight (6 am to 10 pm). Mental health transport runs 24 hours. */
  nonEmergencyWindow: [360, 1320] as readonly [start: number, end: number],
  /** The grey line under the provider list: where the hours came from, and that they are unconfirmed. */
  sourceLine: "Hours from the WA Health transport page (reviewed Aug 2023). Not yet confirmed.",
} as const;

/**
 * The one grey line in the sheet. With the provider list beside the form (it shows each provider's
 * hours), only the source line; without it, the same hours once, then the source line.
 */
export function transportProviderHoursLine(
  listShowsHours: boolean,
  hours: typeof TRANSPORT_PROVIDER_HOURS = TRANSPORT_PROVIDER_HOURS,
): string {
  if (listShowsHours) return hours.sourceLine;
  const [start, end] = hours.nonEmergencyWindow;
  return `Patient transport service ${formatInstant(start)} to ${formatInstant(end)} · Mental Health Transport 24 hours. ${hours.sourceLine}`;
}
