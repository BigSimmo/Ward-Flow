import type { AuditDecision } from "./ward-audit";
import { cadNumberProblem } from "./ward-cad-number";
import type { TransportEventHelpers, WardFlowState } from "./ward-flow-reducer";
import { BOOKABLE_TRANSPORT_PROVIDERS, type TransportAmendment } from "./ward-model-movement-parts";
import type { AmendTransportBookingEvent } from "./ward-transport-collection-events";

/**
 * FLOW-15 (D-441 item 4, Josh, 14 Dec 2026, mock-up first): correct a booked transport's CAD number
 * or ETA in place. Only a live job before collection: once the crew has the patient the booking is
 * history ("cannot be edited after collection"). A CAD number is corrected only on a job that
 * already has one, under the same placeholder rule as the booking (HAZ-03); a job still waiting
 * for its number takes it through `RECORD_TRANSPORT_CAD`. Each accepted change is appended to
 * `amendments` with what it replaced, so the record keeps its own history. Nothing else on the
 * booking, the movement or the bed changes.
 */
export function reduceTransportAmend(
  state: WardFlowState,
  event: AmendTransportBookingEvent,
  decision: AuditDecision,
  helpers: Pick<
    TransportEventHelpers,
    "findMovement" | "findReferral" | "movementSourceAdmission" | "reject" | "replaceMovement"
  >,
): WardFlowState {
  const { findMovement, findReferral, movementSourceAdmission, reject, replaceMovement } = helpers;
  const movement = findMovement(state, event.movementId);
  if (!movement) return reject(state, event, `no movement found for id ${String(event.movementId)}`);
  const job = movement.transport;
  if (!job || job.cancelledAt !== undefined || job.arrivedAt !== undefined || movement.closure) {
    return reject(state, event, `movement ${movement.id} has no live transport booking to change`);
  }
  if (job.collectedAt !== undefined) {
    return reject(state, event, "Booking details cannot be edited after collection. Ask the bed coordinator.");
  }
  // A ward changes a booking only for a journey it sent, as it booked it (WLQ-11).
  if (event.role === "ward") {
    const referral = movement.referralId ? findReferral(state, movement.referralId) : undefined;
    const sendingWard =
      movementSourceAdmission(state, movement)?.unitId ??
      referral?.originUnitId ??
      (movement as { originUnitId?: string }).originUnitId;
    if (!event.actingUnitId || event.actingUnitId !== sendingWard) {
      return reject(
        state,
        event,
        `AMEND_TRANSPORT_BOOKING was raised acting as unit ${event.actingUnitId ?? "none"}; only the sending ward changes the booking`,
      );
    }
  }

  const amendment: TransportAmendment = { at: event.now, by: event.role };
  let cadNumber = job.cadNumber;
  let estimatedAt = job.estimatedAt;
  let provider = job.provider;
  // Item 155: the provider is corrected in place too, from the bookable list, and the record keeps the one it replaced.
  if (event.provider !== undefined) {
    if (!(BOOKABLE_TRANSPORT_PROVIDERS as readonly string[]).includes(event.provider)) {
      return reject(state, event, "AMEND_TRANSPORT_BOOKING provider must be chosen from the bookable providers");
    }
    if (event.provider !== job.provider) {
      amendment.previousProvider = job.provider;
      amendment.provider = event.provider;
      provider = event.provider;
    }
  }
  if (event.cadNumber !== undefined) {
    if (typeof event.cadNumber !== "string")
      return reject(state, event, "AMEND_TRANSPORT_BOOKING cadNumber must be text");
    const previous = job.cadNumber?.trim();
    if (!previous) {
      return reject(state, event, "This booking has no CAD number yet. Add it with Add CAD number.");
    }
    const problem = cadNumberProblem(event.cadNumber);
    if (problem !== undefined) return reject(state, event, `AMEND_TRANSPORT_BOOKING cadNumber refused: ${problem}`);
    const next = event.cadNumber.trim();
    if (next !== previous) {
      amendment.previousCadNumber = previous;
      amendment.cadNumber = next;
      cadNumber = next;
    }
  }
  if (event.estimatedAt !== undefined) {
    if (typeof event.estimatedAt !== "number" || !Number.isFinite(event.estimatedAt)) {
      return reject(state, event, "AMEND_TRANSPORT_BOOKING estimatedAt must be a real time");
    }
    if (event.estimatedAt !== job.estimatedAt) {
      if (job.estimatedAt !== undefined) amendment.previousEstimatedAt = job.estimatedAt;
      amendment.estimatedAt = event.estimatedAt;
      estimatedAt = event.estimatedAt;
    }
  }
  if (amendment.cadNumber === undefined && amendment.estimatedAt === undefined && amendment.provider === undefined) {
    return reject(state, event, "Nothing changed. Change the provider, the CAD number or the ETA first.");
  }

  decision.outcome = "accepted";
  decision.reasonCode = "none";
  return replaceMovement(state, movement.id, {
    ...movement,
    transport: {
      ...job,
      provider,
      ...(cadNumber === undefined ? {} : { cadNumber }),
      ...(estimatedAt === undefined ? {} : { estimatedAt }),
      amendments: [...(job.amendments ?? []), amendment],
    },
  });
}
