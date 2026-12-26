import { ASK_WARDS_MINUTES } from "../ward-operational-defaults";
import { wardCount } from "../ward-asked-line";
import type { WardAsk } from "../ward-ask-confirm-beds";

export { ASK_CONFIRM_BEDS, type WardAsk } from "../ward-ask-confirm-beds";
export { askedLine } from "../ward-asked-line";

/**
 * One send path for every "Ask N wards" button (Josh, M6, 3 Nov 2026), today Tools' Ward updates. Each press is ONE advisory directive to just the wards asked, live for four
 * hours. A ward already asked inside four hours, here or from Capacity, is skipped
 * (`ward-asked-to-confirm.ts`), so a second press never nags it again.
 */

/** The fields of the one DISPATCH_BROADCAST_ALERT an ask raises. */
export function askWardsFields(ask: WardAsk, unitIds: readonly string[]) {
  return {
    title: ask.title,
    message: ask.message,
    severity: "advisory" as const,
    category: "capacity_gridlock" as const,
    targetScope: "all" as const,
    targetScopeLabel: wardCount(unitIds.length),
    targetUnitIds: [...unitIds],
    durationMinutes: ASK_WARDS_MINUTES,
    dispatchedByName: "Bed coordinator",
    kind: "directive" as const,
  };
}
