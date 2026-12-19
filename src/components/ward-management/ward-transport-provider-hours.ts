import { formatInstant, keepTimesWhole } from "./ward-clock";

/*
 * Provider hours for the transport booking sheet (mock-up, item 126, Josh 14 Dec 2026).
 *
 * The ONE place these figures live. The booking sheet's "Who is collecting" list reads them through
 * the On-call directory's patient transport row, so the hours show once, in that list, with the grey
 * source note under its heading (review fix, 18 Dec 2026). The figures come from the WA Health
 * transport page (reviewed Aug 2023): non-emergency bookings 6 am to 10 pm (the provider may decline
 * outside them); mental health transport (Forms 4A, 4B and 7D) runs 24 hours. Josh confirmed them on
 * 19 Dec 2026 (D-491), so the note names the source and that confirmation. Never coloured and never
 * a "closed" warning.
 */
export const TRANSPORT_PROVIDER_HOURS = {
  /** Non-emergency bookings window, minutes from midnight (6 am to 10 pm). Mental health transport runs 24 hours. */
  nonEmergencyWindow: [360, 1320] as readonly [start: number, end: number],
  /** Where the hours came from, and who confirmed them (D-491). */
  asAt: "Aug 2023",
  confirmedBy: "Josh, 19 Dec 2026",
  /** The grey note beside the hours: where they came from, and that Josh confirmed them. */
  sourceLine: "Hours from the WA Health transport page (reviewed Aug 2023). Confirmed by Josh, 19 Dec 2026.",
} as const;

/**
 * The booking form's grey line when no provider list is beside it: the hours once, then the source
 * note. With the list beside the form, the list shows the hours and the note instead.
 */
export function transportProviderHoursLine(hours: typeof TRANSPORT_PROVIDER_HOURS = TRANSPORT_PROVIDER_HOURS): string {
  const [nonEmergencyOpensMinute, nonEmergencyClosesMinute] = hours.nonEmergencyWindow;
  return keepTimesWhole(
    `Patient transport service ${formatInstant(nonEmergencyOpensMinute)} to ${formatInstant(nonEmergencyClosesMinute)}. ${hours.sourceLine}`,
  );
}
