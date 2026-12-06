import type { AuditDecision } from "./ward-audit";
import type { WardFlowState } from "./ward-flow-reducer";
import type { WardFlowEvent } from "./ward-flow-events";
import { ORDER_SIGHTING_NAME_MAX, type Movement } from "./ward-model";
import { uploadedTransportOrder } from "./ward-transport-paperwork";
import type { RecordOrderSightedEvent } from "./ward-transport-collection-events";

/**
 * H-31 (Josh, 5 Dec 2026: "Yes, mock-up first"): a person records that they sighted the uploaded
 * transport or transfer order. The engine keeps the caller's role, the name or initials typed and the
 * time on that uploaded order. Only the latest uploaded order can be sighted, once: a replacement
 * upload is a new order and is sighted again. The reducer's permission and audit wrapper stay
 * authoritative. Nothing here changes whether the order check passes.
 */
export function reduceOrderSighted(
  state: WardFlowState,
  event: RecordOrderSightedEvent,
  reject: (state: WardFlowState, event: WardFlowEvent, reason: string) => WardFlowState,
  decision: AuditDecision,
): WardFlowState {
  const movement = state.movements.find((candidate) => candidate.id === event.movementId);
  if (!movement) return reject(state, event, `no movement found for id ${String(event.movementId)}`);
  if (typeof event.now !== "number" || !Number.isFinite(event.now))
    return reject(state, event, "RECORD_ORDER_SIGHTED now must be a finite instant");
  const order = uploadedTransportOrder(movement);
  if (!order || order.id !== event.formId)
    return reject(state, event, "Only the latest uploaded transport or transfer order can be recorded as sighted");
  if (order.sighted) return reject(state, event, "This order is already recorded as sighted");
  const name = typeof event.name === "string" ? event.name.trim() : "";
  if (name.length === 0 || name.length > ORDER_SIGHTING_NAME_MAX)
    return reject(
      state,
      event,
      `Type the name or initials of who sighted the order, up to ${ORDER_SIGHTING_NAME_MAX} characters`,
    );

  decision.outcome = "accepted";
  decision.reasonCode = "none";
  const updated: Movement = {
    ...movement,
    uploadedForms: (movement.uploadedForms ?? []).map((form) =>
      form.id === order.id ? { ...form, sighted: { role: event.role, name, at: event.now } } : form,
    ),
  };
  return {
    ...state,
    movements: state.movements.map((candidate) => (candidate.id === movement.id ? updated : candidate)),
  };
}
