import { byRecordOrder } from "@/components/ward-management/ward-record-order";
import { splitDuration, type Instant } from "@/components/ward-management/ward-clock";
import { requestMadeAt } from "@/components/ward-management/ward-ed-arrival-time";
import { CLINICAL_VALUES } from "@/components/ward-management/ward-clinical-values";
import type { Movement, Referral } from "@/components/ward-management/ward-model";
import type { Patient } from "@/components/ward-management/ward-patients";
import { resolveSubjectPatient } from "@/components/ward-management/ward-patient-resolver";
import { isAwaitingAnswer } from "@/components/ward-management/ward-referrals";
import { referralArmHoldingBed } from "@/components/ward-management/ward-held-bed-elsewhere";

/**
 * THE DAILY "NOBODY MISSED" CHECK — the coordinator's morning list for the pilot's second measure
 * (product brief, "Fewer missed or duplicate bed requests"). Fixed rules over what the record
 * already holds; nothing is stored, merged, cancelled or re-ordered.
 *
 * Coordinator only (F-19 ruling, 19 Oct 2026: duplicate warnings never appear on ward screens).
 * The list names records by their ids so the coordinator opens them; it never says two records
 * are the same person beyond the recorded person link.
 *
 * Four rules:
 *   - `no_ward_asked`: an open bed request with no ward asked, older than `missedRequestWindow`.
 *   - `no_bed_request`: an ED accepted a referral for a bed, and no bed request was raised from it
 *     within the window.
 *   - `two_requests`: the same recorded person has two open requests (`openRequestsByPerson`).
 *   - `bed_held_twice`: one numbered bed at one ward is held for two open requests.
 */

export type MissedRequestKind = "no_ward_asked" | "no_bed_request" | "two_requests" | "bed_held_twice";

export type MissedRequestItem = {
  kind: MissedRequestKind;
  /** Stable for React keys and for tests. */
  key: string;
  /** The bed requests involved, oldest first. Empty for `no_bed_request`. */
  movementIds: Movement["id"][];
  /** The referrals involved: the one for `no_bed_request`, any still-open ones for `two_requests`. */
  referralIds: Referral["id"][];
  /** When the item became due, for "for how long" wording. */
  since: Instant;
};

export const MISSED_REQUEST_LABELS: Record<MissedRequestKind, string> = {
  no_ward_asked: "No ward yet",
  no_bed_request: "Accepted by an ED, no bed request raised",
  two_requests: "Same person, two open requests",
  bed_held_twice: "One bed pulled for two people",
};

const WINDOW_MINUTES = CLINICAL_VALUES.missedRequestWindow.value;
const WINDOW_WORDS = WINDOW_MINUTES % 60 === 0 ? `${WINDOW_MINUTES / 60} h` : splitDuration(WINDOW_MINUTES);

/**
 * WORDS-29: when every open item is a request no ward has been asked about, the check says exactly that,
 * and that newer requests are left out (N-38).
 */
export const NO_WARD_ASKED_TITLE = `No ward asked, over ${WINDOW_WORDS}`;

/** WORDS-29: every open item is a request with no ward asked (and there is at least one). */
export function onlyNoWardAsked(items: readonly { kind: string }[]): boolean {
  return items.length > 0 && items.every((item) => item.kind === "no_ward_asked");
}

/** Stages where a bed request is still looking for, or holding, a bed. */
const OPEN_STAGES: ReadonlySet<Movement["stage"]> = new Set([
  "placement_requested",
  "destination_review",
  "accepted_awaiting_bed",
  "pulled",
  "handover_ready",
]);

/**
 * The recorded person a bed request is for, through the one resolver every screen uses (the
 * movement's own link, else its referral's). `undefined` when nothing links it: never a guess.
 */
export function movementPersonId(
  movement: Movement,
  records: { patients: readonly Patient[]; referrals: readonly Referral[]; movements: readonly Movement[] },
): string | undefined {
  return resolveSubjectPatient(movement, records).patient?.id;
}

function isOpen(movement: Movement): boolean {
  return movement.closure === undefined && OPEN_STAGES.has(movement.stage);
}

/** One open request for a person: a bed request, or a referral still waiting on a ward or an ED. */
export type OpenRequest =
  | { kind: "movement"; id: Movement["id"]; openedAt: Instant }
  | { kind: "referral"; id: Referral["id"]; openedAt: Instant };

/**
 * EVERY OPEN REQUEST, BY RECORDED PERSON — the one matcher for "the same person twice", shared by
 * this check and the coordinator's duplicate bed request warning so both screens agree.
 *
 * An open request is either
 *   - an open bed request (no closure, stage `placement_requested` to `handover_ready`), or
 *   - a referral with a psychiatric ward or ED destination still awaiting an answer
 *     (`isAwaitingAnswer`: queued and not withdrawn), unless an open bed request was raised from it,
 *     in which case it is counted once, as that bed request, or
 *   - M11 (D-210 (Josh, 14 Nov 2026)): a referral whose accepted ward arm still holds a numbered
 *     bed with no open bed request raised from it (`referralArmHoldingBed`). The bed is spoken for,
 *     so a second request for the same person is a second bed.
 * The person is the recorded person the shared resolver finds. A request it cannot link is left
 * out: never matched by name, date of birth or record number. Each list is oldest first.
 */
export function openRequestsByPerson(records: {
  movements: readonly Movement[];
  referrals: readonly Referral[];
  patients: readonly Patient[];
}): Map<string, OpenRequest[]> {
  const open = records.movements.filter(isOpen);
  const raisedFromOpen = new Set(open.map((movement) => movement.referralId).filter((id) => id !== undefined));
  const requests: { subject: Movement | Referral; request: OpenRequest }[] = [
    ...open.map((movement) => ({
      subject: movement,
      request: { kind: "movement" as const, id: movement.id, openedAt: movement.openedAt },
    })),
    ...records.referrals
      .filter(
        (referral) =>
          !raisedFromOpen.has(referral.id) &&
          (referral.destinations.some(
            (addressing) =>
              (addressing.destination.kind === "psychiatric_ward" ||
                addressing.destination.kind === "emergency_department") &&
              isAwaitingAnswer(addressing),
          ) ||
            referralArmHoldingBed(referral, records.movements) !== undefined),
      )
      .map((referral) => ({
        subject: referral,
        request: { kind: "referral" as const, id: referral.id, openedAt: referral.raisedAt },
      })),
  ];
  const byPerson = new Map<string, OpenRequest[]>();
  for (const { subject, request } of requests) {
    const personId = resolveSubjectPatient(subject, records).patient?.id;
    if (personId === undefined) continue;
    byPerson.set(personId, [...(byPerson.get(personId) ?? []), request]);
  }
  for (const group of byPerson.values()) group.sort((a, b) => a.openedAt - b.openedAt);
  return byPerson;
}

export function missedRequestCheck(input: {
  movements: readonly Movement[];
  referrals: readonly Referral[];
  patients: readonly Patient[];
  now: Instant;
}): MissedRequestItem[] {
  const { movements, referrals, patients, now } = input;
  // One records object, so the resolver builds its index once for the whole check.
  const records = { patients, referrals, movements };
  const windowMinutes = WINDOW_MINUTES;
  // Item 2 (D-296): the window runs from when the request was made, not from the ED arrival.
  const open = movements.filter(isOpen).sort((a, b) => requestMadeAt(a) - requestMadeAt(b) || byRecordOrder(a, b));
  const items: MissedRequestItem[] = [];

  for (const movement of open) {
    const due = requestMadeAt(movement) + windowMinutes;
    // Any sign a ward was ever asked counts, including one that has since declined or been withdrawn.
    const asked =
      movement.referredAt !== undefined ||
      movement.declines.length > 0 ||
      movement.referredUnitIds.length > 0 ||
      (movement.waitlistedUnitIds?.length ?? 0) > 0 ||
      movement.acceptedUnitId !== undefined;
    if (!asked && now >= due) {
      items.push({
        kind: "no_ward_asked",
        key: `no_ward_asked:${movement.id}`,
        movementIds: [movement.id],
        referralIds: [],
        since: due,
      });
    }
  }

  const raisedFrom = new Set(movements.map((movement) => movement.referralId).filter((id) => id !== undefined));
  for (const referral of referrals) {
    if (raisedFrom.has(referral.id)) continue;
    const bedAtEd = referral.destinations.find(
      (addressing) =>
        addressing.destination.kind === "emergency_department" &&
        addressing.destination.purpose === "bed" &&
        addressing.state === "accepted" &&
        addressing.decidedAt !== undefined,
    );
    if (!bedAtEd || bedAtEd.decidedAt === undefined) continue;
    const due = bedAtEd.decidedAt + windowMinutes;
    if (now >= due) {
      items.push({
        kind: "no_bed_request",
        key: `no_bed_request:${referral.id}`,
        movementIds: [],
        referralIds: [referral.id],
        since: due,
      });
    }
  }

  for (const [personId, group] of openRequestsByPerson(records)) {
    if (group.length < 2) continue;
    items.push({
      kind: "two_requests",
      key: `two_requests:${personId}`,
      movementIds: group.flatMap((request) => (request.kind === "movement" ? [request.id] : [])),
      referralIds: group.flatMap((request) => (request.kind === "referral" ? [request.id] : [])),
      since: group[1]!.openedAt,
    });
  }

  const byBed = new Map<string, Movement[]>();
  // A moving patient is no longer an open request but still holds its bed, so it is checked here.
  for (const movement of movements) {
    if (movement.closure !== undefined || (!isOpen(movement) && movement.stage !== "moving")) continue;
    if (movement.acceptedUnitId === undefined || movement.heldBedNumber === undefined) continue;
    // Q25: a bed is held by stage or by a kept admission (`movementHoldsBedByStage`), so a patient
    // stepped back to "accepted", or already moving, still holds the numbered bed.
    const holdsBed =
      movement.admissionId !== undefined ||
      movement.stage === "pulled" ||
      movement.stage === "handover_ready" ||
      movement.stage === "moving";
    if (!holdsBed) continue;
    const bed = `${movement.acceptedUnitId}#${movement.heldBedNumber}`;
    byBed.set(bed, [...(byBed.get(bed) ?? []), movement]);
  }
  for (const [bed, group] of byBed) {
    if (group.length < 2) continue;
    items.push({
      kind: "bed_held_twice",
      key: `bed_held_twice:${bed}`,
      movementIds: group.map((movement) => movement.id),
      referralIds: [],
      since: Math.max(...group.map((movement) => movement.openedAt)) as Instant,
    });
  }

  return items;
}
