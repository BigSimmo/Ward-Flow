import { formatInstantWithDay, type Instant } from "@/components/ward-management/ward-clock";
import { startsAcceptedJourney } from "@/components/ward-management/ward-accepted-awaiting-pull";
import { SYNTHETIC_COPY_LINE } from "@/components/ward-management/ward-clipboard";
import type { Admission } from "@/components/ward-management/ward-admissions";
import type { Movement, Referral, Unit } from "@/components/ward-management/ward-model";
import { ARRIVAL_MODE_LABELS } from "@/components/ward-management/ward-model-vocabulary";
import { acceptedAddressing } from "@/components/ward-management/ward-referrals";
import { originName, sourceWardName } from "@/components/ward-management/ward-movement-origin";
import { acceptedByPhone, withWardRang } from "@/components/ward-management/ward-rang";
import { stageCopy } from "@/components/ward-management/ward-stage-copy";
import { WARD_RANG_LABEL, acceptedByPhone } from "@/components/ward-management/ward-rang";
import { transportStatusLabel } from "@/components/ward-management/ward-derivations-transport";

/**
 * "COPY TO NOTES, WIDER" (item 27, 10 Nov 2026). The referral letter's Copy to notes, as two more
 * short templates: one for a ward's acceptance, one for a transfer. Each goes through the same
 * clipboard helper (`copyTextToClipboard`), so each starts with the synthetic line and loses any
 * UMRN or date of birth on the way out.
 *
 * ⚠️ PLAIN RECORDED FACTS ONLY. No typed free text ever reaches these lines: no reason for referral,
 * history, summary, diagnosis, blocker, decline or reassessment note, arrival tracking reference or
 * typed mode of arrival. No risk detail at all: risk flags stay on the referral (Josh, 25 Sep 2026,
 * "Real details"). A fact the record does not hold reads "not recorded", never a guess.
 */

const NOT_RECORDED = "not recorded";

function unitName(units: readonly Pick<Unit, "id" | "name">[], unitId: string | undefined): string {
  if (unitId === undefined) return "Ward not recorded";
  return units.find((unit) => unit.id === unitId)?.name ?? "Ward not recorded";
}

/**
 * F-91 (K23): a bed for an incoming patient is pulled. REG-22: until the pull is done the named bed is
 * only held, and the notes say so, as the ward board does (`HELD_NOT_PULLED`).
 */
function heldNotYetPulled(movement: Pick<Movement, "stage" | "admissionId">): boolean {
  // A pulled journey stepped back a stage keeps its admission and its pulled bed.
  return movement.stage === "accepted_awaiting_bed" && movement.admissionId === undefined;
}

function bedLine(bedNumber: number | undefined, notPulled: boolean): string {
  if (bedNumber === undefined) return "Bed: no numbered bed pulled yet.";
  return `Bed: bed ${bedNumber} ${notPulled ? "held, not yet pulled" : "pulled"}.`;
}

/** The acceptance a ward recorded on this referral, as lines for the notes. `undefined` when none. */
export function referralAcceptanceNotesText(
  referral: Referral,
  context: {
    patientName: string;
    units: readonly Pick<Unit, "id" | "name">[];
    /** The journeys, so a bed pulled for this referral's own journey reads as pulled. */
    movements: readonly Pick<Movement, "referralId" | "acceptedUnitId" | "stage" | "admissionId">[];
    now: Instant;
  },
): string | undefined {
  const accepted = acceptedAddressing(referral);
  if (!accepted || accepted.destination.kind !== "psychiatric_ward") return undefined;
  const wardId = accepted.acceptedUnitId ?? accepted.destination.unitId;
  const ward = unitName(context.units, wardId);
  // Where a journey does the pull (D-496), the bed is only held until that journey has pulled it.
  const pulled =
    !startsAcceptedJourney(referral) ||
    context.movements.some(
      (movement) =>
        movement.referralId === referral.id && movement.acceptedUnitId === wardId && !heldNotYetPulled(movement),
    );
  const when = accepted.decidedAt === undefined ? "" : `, ${formatInstantWithDay(accepted.decidedAt, context.now)}`;
  return [
    SYNTHETIC_COPY_LINE,
    `BedChart acceptance: ${context.patientName}.`,
    `${withWardRang(`Referral ${referral.id} accepted by ${ward}${when}`, accepted.wardRang)}.`,
    bedLine(accepted.heldBedNumber, !pulled),
    `Urgency: Tier ${referral.urgency}.`,
  ].join("\n");
}

/**
 * A movement to an accepting ward, as lines for the notes. `undefined` until a ward has accepted.
 * "From" is where the journey starts (WF-J03, D-76): the sending ward for a ward-to-ward transfer,
 * whose ED id is only routing, then the ED, then the referring community team.
 */
export function movementTransferNotesText(
  movement: Movement,
  context: {
    patientName: string;
    units: readonly Pick<Unit, "id" | "name">[];
    admissions: readonly Pick<Admission, "id" | "unitId">[];
    now: Instant;
  },
): string | undefined {
  if (movement.acceptedUnitId === undefined) return undefined;
  const from =
    sourceWardName(movement, context.admissions, context.units) ?? originName(movement) ?? "Origin not recorded";
  const to = unitName(context.units, movement.acceptedUnitId);
  const arrival = movement.arrivalDetails;
  const arrived = movement.closure?.outcome === "arrived" ? movement.closure.at : undefined;
  return [
    SYNTHETIC_COPY_LINE,
    `BedChart transfer: ${context.patientName}.`,
    `${withWardRang(`From ${from} to ${to}`, acceptedByPhone(movement))}.`,
    `Stage: ${stageCopy[movement.stage].label}.`,
    ...(acceptedByPhone(movement) ? [`${to} accepted. ${WARD_RANG_LABEL}.`] : []),
    bedLine(movement.heldBedNumber, heldNotYetPulled(movement)),
    // The transport job and the arrival plan are separate records: a job can be booked with no
    // plan, and a cancelled job leaves the plan in place, so each gets its own line.
    `Transport: ${transportStatusLabel(movement.transport)}.`,
    `Arrival plan: ${
      arrival
        ? `${ARRIVAL_MODE_LABELS[arrival.mode]}, expected ${formatInstantWithDay(arrival.estimatedArrivalAt, context.now)}`
        : NOT_RECORDED
    }.`,
    `Legal status: ${movement.legalStatus || NOT_RECORDED}.`,
    ...(arrived === undefined ? [] : [`Arrived ${formatInstantWithDay(arrived, context.now)}.`]),
  ].join("\n");
}
