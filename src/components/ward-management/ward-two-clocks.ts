// N-09 (clinical sitting 26 Dec 2026): a wait always names its clock. The time since referral comes
// first and the time in ED second, on every screen, in these words.
import { splitDuration, type Instant } from "@/components/ward-management/ward-clock";
import { isEdOriginJourney } from "@/components/ward-management/ward-ed-presence";
import type { Movement } from "@/components/ward-management/ward-model";
import {
  ED_ARRIVAL_NOT_RECORDED,
  minutesInEdToDeparture,
  minutesSinceReferral,
} from "@/components/ward-management/ward-shared-figures";

export type NamedClock = { minutes: number; words: string };

/** The clocks this journey has, referral first. The ED clock stops at the recorded departure (N-10). */
export function namedClocks(movement: Movement, now: Instant): NamedClock[] {
  const referral = minutesSinceReferral(movement, now);
  const inEd = isEdOriginJourney(movement) ? minutesInEdToDeparture(movement, now) : undefined;
  const clocks = [
    ...(referral === undefined ? [] : [{ minutes: referral, words: "since referral" }]),
    ...(inEd === undefined ? [] : [{ minutes: inEd, words: "in ED" }]),
  ];
  if (clocks.length > 0 || isEdOriginJourney(movement)) return clocks;
  // A ward transfer or a community request with no referral time recorded.
  return [{ minutes: Math.max(0, now - movement.openedAt), words: "since the request" }];
}

/** "3 h since referral · 5 h in ED". An ED arrival nobody recorded says so. */
export function twoClocksText(
  movement: Movement,
  now: Instant,
  format: (minutes: number) => string = splitDuration,
): string {
  const words = namedClocks(movement, now).map((clock) => `${format(clock.minutes)} ${clock.words}`);
  if (isEdOriginJourney(movement) && movement.edArrivalNotRecorded) words.push(ED_ARRIVAL_NOT_RECORDED);
  return words.join(" · ");
}
