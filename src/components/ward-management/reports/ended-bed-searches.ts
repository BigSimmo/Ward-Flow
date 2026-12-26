import type { Admission } from "@/components/ward-management/ward-admissions";
import { DIVERSION_REASONS, STOP_TRANSPORT_REASONS } from "@/components/ward-management/ward-change-reasons";
import type { Instant } from "@/components/ward-management/ward-clock";
import { ED_OUTCOME_LABELS, type Movement } from "@/components/ward-management/ward-model";
import { isUndonePullJourney } from "@/components/ward-management/ward-undone-pull";

/**
 * R2-39-05 (Josh, 26 Dec 2026): bed searches that ended without a bed, by reason. The same closures
 * Movements counts as "Did not proceed", less anyone who did reach a bed. The closure's own words
 * come from several events, so they are grouped here; the words themselves are never shown, and a
 * reason nobody recognises is still counted, so the groups always add up to the total.
 */
export const ENDED_SEARCH_OTHER = "Other";

export type EndedBedSearches = { total: number; byReason: { reason: string; count: number }[] };

const BY_REFERRER = "Withdrawn by the referrer";
const BY_COORDINATOR = "Withdrawn by the coordinator";
const TRANSPORT_STOPPED = "Transport stopped";
const DIVERTED = "Diverted on the way";
const EXAMINATION = "Examination outcome";

/** The closure sentences the engine writes (tests/ward-ended-bed-searches.test.ts checks them). */
const SENTENCES: ReadonlyMap<string, string> = new Map<string, string>([
  ["The referrer withdrew the referral", BY_REFERRER],
  ["The referrer revoked the accepted referral", BY_REFERRER],
  ["The referral was recorded as withdrawn by its referrer", BY_REFERRER],
  ["The coordinator withdrew the referral", BY_COORDINATOR],
  ["The coordinator revoked the accepted referral", BY_COORDINATOR],
  ["Pulled bed released", "Pulled bed released"],
  ["Pulled bed released after the examination", EXAMINATION],
]);

export function endedSearchReason(movement: Movement): string {
  const closure = movement.closure;
  // Structured facts first: an ED outcome is recorded only as it ends the search.
  if (movement.edOutcome !== undefined) return ED_OUTCOME_LABELS[movement.edOutcome] ?? ENDED_SEARCH_OTHER;
  const reason = closure?.reason.trim() ?? "";
  if (reason === "") {
    // A desk's count-only copy withholds the sentence but keeps these codes.
    const withdrawn = movement.withdrawnReferrals.find((entry) => entry.at === closure?.at)?.reason;
    if (withdrawn === "referrer_withdrew") return BY_REFERRER;
    if (withdrawn === "coordinator_withdrew") return BY_COORDINATOR;
    if (closure !== undefined && movement.transport?.stoppedAt === closure.at) return TRANSPORT_STOPPED;
    // Withheld from this copy, or never written: neither can be told from here, so never "not recorded".
    return ENDED_SEARCH_OTHER;
  }
  const known = SENTENCES.get(reason);
  if (known !== undefined) return known;
  if (/^(Examination recorded|Pulled bed released after the examination) \(/u.test(reason)) return EXAMINATION;
  // "The receiving ward can no longer take the patient" is on both lists, so the diversion decides.
  if (movement.transport?.diversion !== undefined && (DIVERSION_REASONS as readonly string[]).includes(reason))
    return DIVERTED;
  if (movement.transport?.stoppedAt !== undefined || (STOP_TRANSPORT_REASONS as readonly string[]).includes(reason))
    return TRANSPORT_STOPPED;
  return ENDED_SEARCH_OTHER;
}

/** An undone pull, also in a count-only copy that withholds the sentence: the release closed it. */
function isUndonePull(movement: Movement): boolean {
  return (
    isUndonePullJourney(movement) ||
    (movement.closure?.reason === "" &&
      movement.unwinds.some((unwind) => unwind.kind === "pull_released" && unwind.at === movement.closure?.at))
  );
}

/**
 * The searches that closed in `[start, countedEnd)`. Someone reached a bed when a stay on the same
 * referral arrived after the search opened, or the same person arrived anywhere by the week's
 * counted end. `personOf` answers a patient id, or undefined when the record names nobody.
 */
export function endedBedSearches(
  movements: readonly Movement[],
  admissions: readonly Admission[],
  week: { readonly start: Instant; readonly countedEnd: Instant },
  personOf: (subject: Movement | Admission) => string | undefined,
): EndedBedSearches {
  const ended = movements.filter(
    (movement) =>
      movement.closure?.outcome === "did_not_proceed" &&
      movement.closure.at >= week.start &&
      movement.closure.at < week.countedEnd &&
      !isUndonePull(movement),
  );
  if (ended.length === 0) return { total: 0, byReason: [] };
  const arrivals = [
    ...admissions.flatMap((stay) =>
      stay.arrivedAt === null ? [] : [{ at: stay.arrivedAt, referralId: stay.referralId, person: personOf(stay) }],
    ),
    ...movements.flatMap((movement) =>
      movement.closure?.outcome === "arrived"
        ? [{ at: movement.closure.at, referralId: movement.referralId, person: personOf(movement) }]
        : [],
    ),
  ];
  const counts = new Map<string, number>();
  let total = 0;
  for (const movement of ended) {
    const person = personOf(movement);
    const gotBed = arrivals.some(
      (arrival) =>
        arrival.at >= movement.openedAt &&
        ((movement.referralId !== undefined && arrival.referralId === movement.referralId) ||
          (person !== undefined && arrival.person === person && arrival.at < week.countedEnd)),
    );
    if (gotBed) continue;
    const reason = endedSearchReason(movement);
    counts.set(reason, (counts.get(reason) ?? 0) + 1);
    total += 1;
  }
  return {
    total,
    byReason: [...counts]
      .map(([reason, count]) => ({ reason, count }))
      .sort((a, b) => b.count - a.count || a.reason.localeCompare(b.reason)),
  };
}
