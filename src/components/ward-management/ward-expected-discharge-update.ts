import { DISCHARGE_ROLE_LABELS, type Admission, type DelayedDischargeReason } from "./ward-admissions";
import type { Instant } from "./ward-clock";
import { deriveForwardRelease } from "./ward-discharge-dates";
import { nextDischargeDateTrail } from "./ward-discharge-date-trail";
import type { WardFlowRole } from "./ward-flow-roles";
import type { WardFlowState } from "./ward-flow-reducer";
import { findAdmission, replaceAdmission } from "./ward-flow-state-records";
import { nextBedReleaseId } from "./ward-runtime-ids";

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
  // Completed releases keep their historical dates; a changed plan never restates confirmation.
  const refreshed = withDate.bedReleases.map((release) =>
    release.admissionId === admission.id && release.state !== "discharged" ? { ...release, expectedAt } : release,
  );
  // A3 (mechanism review 1 Dec 2026): a recorded date is a plan, and a plan with no release behind it
  // never reached the forecast (the seed derived one, a stay raised later did not). Create the one
  // "expected" release the seed rule would (`deriveForwardRelease`: never "confirmed" unless a
  // decision was recorded, `waitingOn` blank), so the figure follows the date the ward set.
  const hasPending = refreshed.some(
    (release) => release.admissionId === admission.id && release.state !== "discharged",
  );
  const stay = findAdmission(withDate, admission.id);
  const derived = !hasPending && stay ? deriveForwardRelease(stay) : null;
  return {
    ...withDate,
    bedReleases: derived ? [...refreshed, { ...derived, id: nextBedReleaseId(refreshed) }] : refreshed,
  };
}
