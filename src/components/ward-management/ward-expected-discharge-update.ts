import { DISCHARGE_ROLE_LABELS, type Admission, type DelayedDischargeReason } from "./ward-admissions";
import type { Instant } from "./ward-clock";
import { nextDischargeDateTrail } from "./ward-discharge-date-trail";
import type { WardFlowRole } from "./ward-flow-roles";
import type { WardFlowState } from "./ward-flow-reducer";
import { replaceAdmission } from "./ward-flow-state-records";

/** After the event's authority/validity checks, one date and provenance update for a stay and its pending releases. */
export function updateExpectedDischargeDate(
  state: WardFlowState,
  admission: Admission,
  expectedAt: Instant,
  now: Instant,
  role: WardFlowRole,
  reason?: DelayedDischargeReason,
): WardFlowState {
  const moved = admission.expectedDischargeAt !== null && admission.expectedDischargeAt !== expectedAt;
  // Feature 6: keep the first date and each move, so the board can say how far the plan slipped.
  const dischargeDateTrail = nextDischargeDateTrail(
    admission.dischargeDateTrail,
    admission.expectedDischargeAt,
    expectedAt,
    now,
    reason,
  );
  const withDate = replaceAdmission(state, admission.id, {
    ...admission,
    ...(dischargeDateTrail ? { dischargeDateTrail } : {}),
    expectedDischargeAt: expectedAt,
    dischargeDateMoves: admission.dischargeDateMoves + (moved ? 1 : 0),
    dischargeDateSetAt: now,
    // Q66: new ward records say Nurse in charge; a coordinator is not recorded as the ward.
    dischargeDateSetBy: role === "ward" ? DISCHARGE_ROLE_LABELS[0] : null,
  });
  return {
    ...withDate,
    // Completed releases keep their historical dates; a changed plan never restates confirmation.
    bedReleases: withDate.bedReleases.map((release) =>
      release.admissionId === admission.id && release.state !== "discharged" ? { ...release, expectedAt } : release,
    ),
  };
}
