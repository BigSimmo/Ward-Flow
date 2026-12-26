import { lockedForOpenBedNeed } from "../ward-bed-designation";
import type { Instant } from "../ward-clock";
import {
  acceptsWaitingForBed,
  placementFit,
  readyBedsFor,
  staleCountWords,
  type EligibilityVerdict,
  type ReadyBedsLookup,
} from "../ward-eligibility";
import type { Movement, Unit } from "../ward-model";
import { DECLINE_REASON_LABELS } from "../ward-referrals";
import { refusalDeclines } from "../ward-waitlist";
import { decidingReason } from "./patient-transit-candidates";

/** One ward not yet asked, as the patient page's Ask wards list shows it. */
export function askWardRow(
  movement: Movement,
  unit: Unit,
  verdict: EligibilityVerdict,
  now: Instant,
  ready: ReadyBedsLookup | undefined,
) {
  const kind = placementFit(verdict).kind;
  // R2-1-6: a ward that already said no says so on its row, with its recorded reason. It can still be
  // asked again with no written reason (ruling 3, 2 Sept 2026).
  const declined = refusalDeclines(movement).findLast((decline) => decline.unitId === unit.id);
  const declinedFor = declined?.reason && (DECLINE_REASON_LABELS[declined.reason] ?? declined.reason);
  return {
    unit,
    fit: kind === "fits" || kind === "stale_count",
    ready: readyBedsFor(unit, ready),
    ...(kind === "stale_count" ? { stale: staleCountWords(unit, now) } : {}),
    ...(kind === "not_suitable" ? { unsuitable: true } : {}),
    ...(kind === "no_bed" && !unit.isClosed && acceptsWaitingForBed(verdict) ? { noBed: true } : {}),
    // D-228: a fully locked ward for a movement that needs an open bed reads "Locked", not "Fits".
    ...(lockedForOpenBedNeed(movement, unit) ? { locked: true } : {}),
    reason: decidingReason(verdict),
    ...(verdict.gates.some((gate) => gate.gate === "prior_decline" && !gate.pass)
      ? { note: `Already declined this movement${declinedFor ? `: ${declinedFor}` : ""}` }
      : {}),
  };
}
