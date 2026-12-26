import type { Admission } from "./ward-admissions";
import type { BedReleaseBlocker } from "./ward-change-reasons";
import type { Instant } from "./ward-clock";
import { recordedByLabel } from "./ward-flow-departure";
import type { WardFlowRole } from "./ward-flow-roles";
import type { WardFlowState } from "./ward-flow-reducer";

/** A stay's hold-up, on the stay (with its log line) and on the open bed release that belongs to it. */
export function withStayHoldUp(
  state: WardFlowState,
  admission: Admission,
  blocker: BedReleaseBlocker,
  by: { now: Instant; role: WardFlowRole },
): WardFlowState {
  const unitName = state.units.find((unit) => unit.id === admission.unitId)?.name ?? admission.unitId;
  return {
    ...state,
    admissions: state.admissions.map((stay) =>
      stay.id === admission.id
        ? {
            ...admission,
            blockReason: blocker,
            // logged with time and role for the bed timeline.
            stayBlockRecords: [...(admission.stayBlockRecords ?? []), { at: by.now, by: by.role, blocker }],
          }
        : stay,
    ),
    bedReleases: state.bedReleases.map((release) =>
      release.admissionId === admission.id && release.state !== "discharged"
        ? {
            ...release,
            blocker,
            blockedBy: recordedByLabel(by.role, unitName),
            blockerRecordedAt: by.now,
            confirmedAt: by.now,
          }
        : release,
    ),
  };
}
