import { activeCommunityTreatmentOrder } from "../ward-patients";
import type { WfTone } from "@/components/wf";
import type { Admission } from "@/components/ward-management/ward-admissions";
import type { LeaveBed, Movement } from "@/components/ward-management/ward-model";
import { absenceWords } from "@/components/ward-management/ward-absence-words";
import type { Patient } from "@/components/ward-management/ward-patients";

/**
 * The Patient page's mode (gate board, 9 Oct 2026). The record state comes from the resolver order
 * the app already uses: an open movement, then an occupied bed, otherwise not active. An open
 * movement splits by stage into the three placement modes. An occupied bed is On leave when the stay
 * has a leave bed, and Absent without leave when that held bed records an absence (D-38). It is At ED
 * when the ward has recorded them gone to an emergency department with the bed kept. A record with
 * nothing open is On a CTO when the patient record holds a community treatment order (D-38).
 */
export type PatientMode = "find" | "held" | "transit" | "ward" | "leave" | "awol" | "ed" | "idle" | "cto";

export const PATIENT_MODES: Record<
  PatientMode,
  { label: string; pill: string; tone: WfTone; placing: boolean; quiet: boolean }
> = {
  find: { label: "Finding a bed", pill: "In placement", tone: "info", placing: true, quiet: false },
  held: { label: "Bed pulled", pill: "In placement", tone: "info", placing: true, quiet: false },
  transit: { label: "In transit", pill: "In placement", tone: "info", placing: true, quiet: false },
  ward: { label: "On ward", pill: "On ward", tone: "success", placing: false, quiet: false },
  leave: { label: "On leave", pill: "On leave", tone: "neutral", placing: false, quiet: false },
  awol: { label: "Absent without leave", pill: "Absent without leave", tone: "danger", placing: false, quiet: false },
  ed: { label: "At ED", pill: "At ED", tone: "warning", placing: false, quiet: false },
  idle: { label: "Not active", pill: "Not active", tone: "neutral", placing: false, quiet: true },
  cto: { label: "On a CTO", pill: "Not active", tone: "neutral", placing: false, quiet: true },
};

const NOT_BACK = absenceWords(true);
/** D-493: the absence mode for a patient recorded Voluntary. The missing person steps are the same. */
export const VOLUNTARY_ABSENCE_MODE = {
  ...PATIENT_MODES.awol,
  label: NOT_BACK.words,
  pill: NOT_BACK.words,
  tone: NOT_BACK.tone,
};

/** MR-05: the leave mode once the typed return or check-by time has passed, in the ward lists' words. */
export const LATE_LEAVE_MODE = {
  ...PATIENT_MODES.leave,
  label: NOT_BACK.words,
  pill: NOT_BACK.words,
  tone: "warning" as const,
};

/** True while the movement is still moving someone: not closed, not arrived, stay not departed. */
function isOpenMovement(movement: Movement | undefined, admission?: Admission): boolean {
  return Boolean(movement && !movement.closure && movement.stage !== "arrived" && admission?.state !== "departed");
}

export function patientMode({
  movement,
  admission,
  leaveBed,
  patient,
}: {
  movement?: Movement;
  admission?: Admission;
  /** The held bed for this stay, if it is on leave or absent. Joined by stay, never by person. */
  leaveBed?: LeaveBed;
  patient?: Patient;
}): PatientMode {
  if (movement && isOpenMovement(movement, admission)) {
    if (movement.stage === "placement_requested" || movement.stage === "destination_review") return "find";
    if (movement.stage === "accepted_awaiting_bed" || movement.stage === "pulled") return "held";
    return "transit";
  }
  const onWard = admission?.state === "occupied" || (movement?.stage === "arrived" && admission?.state !== "departed");
  if (onWard) {
    if (leaveBed && admission && leaveBed.admissionId === admission.id) {
      return leaveBed.absentWithoutLeave ? "awol" : "leave";
    }
    if (admission?.awayAtEmergencyDepartmentSince != null) return "ed";
    return "ward";
  }
  return activeCommunityTreatmentOrder(patient) ? "cto" : "idle";
}
