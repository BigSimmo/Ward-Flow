import { HIGH_ACUITY_STAFFING_REFUSAL, OVERRIDE_REASON_REQUIRED } from "./ward-flow-reducer";

/** Said when a pull is refused because the ward has nobody left to watch this patient. */
export const OBSERVATION_STAFF_REFUSAL = "has not enough observation staff left";

/**
 * PJ-02: what a refused pull of a ward's transfer needs before it can be sent again: a recorded
 * reason, and for high-acuity nursing the nurse unit manager too. Undefined when no reason answers it.
 */
export function pullReasonNeeded(refusal: string): { nurseUnitManager: boolean } | undefined {
  if (refusal.includes(HIGH_ACUITY_STAFFING_REFUSAL)) return { nurseUnitManager: true };
  return refusal.includes(OBSERVATION_STAFF_REFUSAL) || refusal.includes(OVERRIDE_REASON_REQUIRED)
    ? { nurseUnitManager: false }
    : undefined;
}
