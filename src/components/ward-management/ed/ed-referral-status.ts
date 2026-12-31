import { TRANSPORT_DELAY_LABEL, transportDelay } from "@/components/ward-management/transport-delay";
import { STAGE_TRANSITION_BLOCKERS } from "@/components/ward-management/ward-flow-reducer";
import { arrivalTiming, arrivalTimingWords } from "@/components/ward-management/ward-arrival-timing";
import { bedHold, PULL_NO_LIMIT_RECORDED, type BedHold } from "@/components/ward-management/ward-bed-hold";
import { formatInstantWithDay, type Instant } from "@/components/ward-management/ward-clock";
import { divertedAwaitingRelease, leftForWardWords, stageCopy } from "@/components/ward-management/ward-stage-copy";
import type { Movement, MovementStage } from "@/components/ward-management/ward-model";
import { STAYS_UNTIL_CLOSED, stillInEdAfterClosure } from "@/components/ward-management/ward-still-listed";
import { noBedWithoutPlaceStands, waitlistStands } from "@/components/ward-management/ward-waitlist";
import type { EdBoardRowModel } from "./ed-screen-board-row";
import type { EdScreenContext } from "./ed-screen-context";

/**
 * WHERE AN ED'S REFERRAL STANDS, IN THE ED'S OWN WORDS (bigger changes, change 2, D-77, Josh
 * 21 Oct 2026). The board's Referral column, each phone row's second line and the row sheet's
 * "Where the referral is" list all read this, so the three never disagree.
 *
 * Every line comes from the movement's own stage and records. The ED does not record which wards
 * the coordinator asked, so a referral still being placed says "Coordinator finding a ward" rather
 * than naming or counting wards it cannot see.
 *
 * ⚠️ "Bed held" is the ED's word for the `pulled` stage (D-77: "ED sees Bed held"). Coordinator
 * screens keep `stageCopy`'s "Bed pulled"; this module is the only place the ED wording lives.
 */
type EdReferralTone = "good" | "warn" | "danger" | "quiet";

type EdReferralStep = { label: string; detail: string; done: boolean };

export type EdReferralStatus = {
  /** Line one on the board: the accepting ward, or how far the referral has got. */
  title: string;
  /** Line two on the board, absent when there is no referral under way. */
  line?: string;
  tone: EdReferralTone;
  /** The bed hold, on a held bed only, so the board can mark one about to lapse. */
  hold?: BedHold | null;
  /** The phone row's second line, after the bay. */
  phone: string;
  /**
   * FR-20 (D-791): when the crew expects to reach the ward, in the one arrival-time phrase (D-221).
   * Absent when no time is recorded, the journey was diverted, or the patient has arrived.
   */
  eta?: string;
  /** The row sheet's list, absent when there is no referral under way. */
  steps?: EdReferralStep[];
};

/** The stage name the ED reads: "Bed pulled" for a pulled bed, otherwise the shared label (D-81). */
export function edStageLabel(stage: MovementStage): string {
  return stage === "pulled" ? "Bed pulled" : stageCopy[stage].label;
}

/** How many of the four steps (sent, accepted, bed held, transport) each stage has done. */
const STEPS_DONE: Record<MovementStage, number> = {
  placement_requested: 1,
  destination_review: 1,
  accepted_awaiting_bed: 2,
  pulled: 3,
  handover_ready: 4,
  moving: 4,
  arrived: 4,
};

export function edReferralStatus(
  movement: Movement,
  {
    acceptedUnitName,
    fallback,
    referredTo,
    now,
  }: {
    /** The accepting ward's name, when one has accepted. */
    acceptedUnitName: string | undefined;
    /** The row's destination words, used whenever no referral is under way. */
    fallback: string;
    /** "Referred to …", when the ED sent the referral to named wards itself. */
    referredTo: string | undefined;
    now: Instant;
  },
): EdReferralStatus {
  // A withdrawn, closed or decided record keeps the row's own words ("Withdrawn", "For discharge").
  if (movement.closure !== undefined || movement.edOutcome !== undefined)
    return { title: fallback, tone: "quiet", phone: fallback };

  const ward = acceptedUnitName?.split(" — ")[0];
  // `STEP_BACK_STAGE` from `pulled` corrects only the stage and keeps the admission and the bed
  // (the held-bed rule in `movementHoldsBedByStage`), so a stepped-back record still reads as held.
  const stage: MovementStage =
    movement.stage === "accepted_awaiting_bed" && movement.admissionId !== undefined ? "pulled" : movement.stage;
  const declinedBy = new Set(movement.declines.map((decline) => decline.unitId)).size;
  const hold = stage === "pulled" ? bedHold(movement.pullExpiresAt, now) : undefined;
  const done = STEPS_DONE[stage];
  // `REFER_TO_UNITS` moves a movement to destination review while wards are still answering, so
  // only an empty live set means every ward asked has declined and the coordinator is deciding.
  const beingPlaced =
    stage === "placement_requested" || (stage === "destination_review" && movement.referredUnitIds.length > 0);
  const transportNotNeeded = movement.transportNeed?.needed === false;

  const sentDetail = beingPlaced
    ? (referredTo ?? "Coordinator finding a ward")
    : stage === "destination_review"
      ? `Declined by ${declinedBy} ${declinedBy === 1 ? "ward" : "wards"}, coordinator deciding`
      : "Coordinator asked wards";
  const heldDetail =
    // D-187 (F-46): a pull with no limit recorded says so, not the configured default.
    stage === "pulled" ? (hold ? hold.short : PULL_NO_LIMIT_RECORDED) : done > 3 ? "Bed pulled" : "No bed yet";
  // Together-X1b-3: a diverted journey is not on the way; its pulled bed waits to be released.
  const diverted = divertedAwaitingRelease(movement);
  const eta = arrivalTimingWords(arrivalTiming(movement, now), now)?.line;
  const transportStanding = diverted
    ? "Diverted"
    : stage === "moving"
      ? leftForWardWords(movement)
      : stage === "handover_ready"
        ? "Ready to move"
        : stage === "arrived"
          ? "Arrived"
          : movement.transport !== undefined
            ? "Booked"
            : transportNotNeeded
              ? "Not needed"
              : transportCancelledAwaitingRebook(movement)
                ? TRANSPORT_CANCELLED_REBOOK
                : "Not booked yet";
  const transportDetail = eta ? `${transportStanding} · ${eta}` : transportStanding;
  const steps: EdReferralStep[] = [
    { label: "Referral sent", detail: sentDetail, done: true },
    ward
      ? { label: `${ward} accepted`, detail: "Accepted in principle", done: done >= 2 }
      : { label: "A ward accepts", detail: "Waiting for a ward", done: false },
    { label: "Bed pulled for this patient", detail: heldDetail, done: done >= 3 },
    {
      label: "Transport",
      detail: transportDetail,
      done: done >= 4 || movement.transport !== undefined || transportNotNeeded,
    },
  ];

  if (beingPlaced) {
    const line = referredTo ?? "Coordinator finding a ward";
    return { title: "Referral sent", line, tone: "quiet", phone: line, steps };
  }
  if (stage === "destination_review") {
    const title =
      declinedBy > 0 ? `Declined by ${declinedBy} ${declinedBy === 1 ? "ward" : "wards"}` : stageCopy[stage].label;
    // L11-4 (approved 1 Dec 2026): "Coordinator deciding", the same words as the row's wait step.
    return { title, line: "Coordinator deciding", tone: "warn", phone: "Coordinator deciding", steps };
  }

  const accepted = transportCancelledAwaitingRebook(movement)
    ? "transport cancelled, record a new booking"
    : stage === "accepted_awaiting_bed"
      ? "no bed yet"
      : stage === "pulled"
        ? "bed pulled"
        : stage === "handover_ready"
          ? "ready to move"
          : diverted
            ? "diverted, pulled bed to be released"
            : stage === "moving"
              ? leftForWardWords(movement).toLowerCase()
              : "arrived";
  const heldTail =
    stage !== "pulled"
      ? ""
      : !hold
        ? `, ${PULL_NO_LIMIT_RECORDED.toLowerCase()}`
        : hold.state === "lapsed"
          ? `, ${hold.short.toLowerCase()}`
          : ` ${hold.short}`;
  const rebook = transportCancelledAwaitingRebook(movement);
  return {
    title: ward ?? edStageLabel(stage),
    line: rebook ? `${TRANSPORT_CANCELLED_REBOOK}${heldTail}` : `Accepted, ${accepted}${heldTail}`,
    tone:
      rebook && hold?.state !== "lapsed"
        ? "warn"
        : hold?.state === "lapsed"
          ? "danger"
          : diverted
            ? "warn"
            : done >= 3
              ? "good"
              : "quiet",
    hold,
    eta,
    // The ward's full name, never a first word ("Mental accepted"); and the time left on a pulled bed.
    phone: `${ward ? `${ward} accepted` : "Accepted"}, ${accepted}${hold ? `, ${hold.short.toLowerCase()}` : ""}`,
    steps,
  };
}

/**
 * L11-5 (approved 1 Dec 2026): one read-only line under "Where the referral is", saying when the
 * coordinator asked wards and which have not answered yet: the same records the coordinator's drawer
 * counts ("Wards asked"). Nothing once a ward accepts or the stay ends, and nothing before any ward
 * was asked. A movement with no referral time recorded says so rather than guessing one.
 */
export function edWardsAskedLine(
  movement: Pick<
    Movement,
    | "closure"
    | "edOutcome"
    | "acceptedUnitId"
    | "referredUnitIds"
    | "declines"
    | "referredAt"
    | "referralDecisionOpenedAt"
    | "waitlistedUnitIds"
    | "withdrawnReferrals"
    | "referralAnswerHistory"
  >,
  { now, unitName }: { now: Instant; unitName: (unitId: string) => string | undefined },
): string | undefined {
  if (movement.closure !== undefined || movement.edOutcome !== undefined || movement.acceptedUnitId !== undefined)
    return undefined;
  const declined = new Set(movement.declines.map((decline) => decline.unitId));
  const asked = new Set([...movement.referredUnitIds, ...declined]).size;
  if (asked === 0) return undefined;
  const at = movement.referralDecisionOpenedAt ?? movement.referredAt;
  const when = at === undefined ? "" : ` at ${formatInstantWithDay(at, now)}`;
  const name = (unitId: string) => (unitName(unitId) ?? unitId).split(" — ")[0];
  // A ward that put the person on its wait list has answered, though its referral stays live.
  const listed = movement.referredUnitIds.filter((unitId) => waitlistStands(movement, unitId));
  // R2-7-14: "No suitable bed" with no wait list place is an answer too.
  const noBed = movement.referredUnitIds.filter((unitId) => noBedWithoutPlaceStands(movement, unitId));
  const waiting = movement.referredUnitIds.filter((unitId) => !listed.includes(unitId) && !noBed.includes(unitId));
  const parts = [
    ...(waiting.length > 0 ? [`not answered yet: ${waiting.map(name).join(", ")}`] : []),
    ...(listed.length > 0 ? [`on wait list: ${listed.map(name).join(", ")}`] : []),
    ...(noBed.length > 0 ? [`no bed yet: ${noBed.map(name).join(", ")}`] : []),
  ];
  const answer = parts.length > 0 ? parts.join("; ") : "all declined";
  return `Asked ${asked} ${asked === 1 ? "ward" : "wards"}${when}; ${answer}`;
}

/** PJ-04 (clinical sitting 26 Dec 2026, Q98): Josh's words for a cancelled booking on the ED row. */
const TRANSPORT_CANCELLED_REBOOK = "Transport cancelled, record a new booking";

/** MR-17: a booking was cancelled and nobody has booked again, though the stage stays where it was. */
export function transportCancelledAwaitingRebook(movement: Movement): boolean {
  return movement.transport === undefined && movement.blocker === STAGE_TRANSITION_BLOCKERS.transportCancelled;
}

/** One board row's status, from what the row model already resolved. */
export function edRowReferralStatus(
  row: Pick<EdBoardRowModel, "movement" | "acceptedUnit" | "destinationLabel" | "referredTo">,
  ctx: Pick<EdScreenContext, "now">,
): EdReferralStatus {
  // Clinical sitting 26 Dec 2026, Q13: nothing takes this row away but a person.
  if (stillInEdAfterClosure(row.movement)) {
    return {
      title: row.destinationLabel,
      line: STAYS_UNTIL_CLOSED,
      tone: "quiet",
      phone: `${row.destinationLabel} · ${STAYS_UNTIL_CLOSED}`,
    };
  }
  const status = edReferralStatus(row.movement, {
    acceptedUnitName: row.acceptedUnit?.name,
    fallback: row.destinationLabel,
    referredTo: row.referredTo,
    now: ctx.now,
  });
  // R2-7-12 (26 Dec 2026): the transport desk's words when no crew has accepted in 30 minutes.
  if (status.line === undefined || transportDelay(row.movement, ctx.now) !== "not_accepted") return status;
  const words = `Transport: ${TRANSPORT_DELAY_LABEL.not_accepted.toLowerCase()}`;
  return { ...status, tone: "warn", line: `${status.line} · ${words}`, phone: `${status.phone} · ${words}` };
}
