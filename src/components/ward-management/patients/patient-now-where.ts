// The patient page's plain words for where the person is and how their last stay ended. Split out of
// `patient-now-screen.tsx` (26 Dec 2026) so one file holds them; every line reads a recorded field.
import { examinationStopsMove } from "@/components/ward-management/ward-after-examination";
import { examinationOutcomeShort } from "@/components/ward-management/ward-legal-forms";
import type { Instant } from "@/components/ward-management/ward-clock";
import type { Admission } from "@/components/ward-management/ward-admissions";
import { originPlace } from "@/components/ward-management/origin-place";
import type { LeaveBed, Movement, Referral, Unit } from "@/components/ward-management/ward-model";
import { edById } from "@/components/ward-management/ward-sites";
import { deliveredAwaitingWard, divertedAwaitingRelease } from "@/components/ward-management/ward-stage-copy";
import { stayTransferWords, transferReceivingUnitId } from "./patient-care-journey";
import { departureEventLabel } from "./patient-now-adapter";
import { dayLabel } from "./patient-status-card";
import { clock } from "./patient-now-records";
import type { PatientMode } from "./patient-mode";

type Named = Pick<Unit, "name"> | undefined;

/** Where they are right now, for the identity line under the name. */
export function patientWhereWords(input: {
  mode: PatientMode;
  isPhone: boolean;
  movement: Movement | undefined;
  acceptingUnit: Named;
  stayUnit: Named;
  originName: string | undefined;
  /** What to say with no journey and no stay (`whereNotActiveWords`). */
  notActive: string | undefined;
  /** MR-05: the typed return or check-by time has passed. */
  lateBack?: boolean;
}): string | undefined {
  const { mode, isPhone, movement, acceptingUnit, stayUnit, originName, notActive, lateBack } = input;
  const receiving = acceptingUnit?.name ?? "the receiving ward";
  const ward = stayUnit?.name ?? "the ward";
  if (mode === "find" || mode === "held") {
    // Page tops (QA, 10 Nov 2026): the phone names the ED by its short name ("ARM ED").
    const originEdCode = movement?.originEdId === undefined ? undefined : edById(movement.originEdId)?.siteCode;
    return isPhone && originEdCode ? `${originEdCode} ED` : originName;
  }
  if (mode === "transit") {
    // Together-X1b-3: a diverted journey is not on its way; its pulled bed waits to be released.
    if (movement && divertedAwaitingRelease(movement)) return `Diverted, bed pulled at ${receiving} to be released`;
    // Ready to move is still in the ED, awaiting collection: only Moving is on the way.
    // PJ-13: the crew has delivered them, so they are at the ward and the ward checks them in.
    if (movement && deliveredAwaitingWard(movement)) return `Arrived at ${receiving}, ward to check in`;
    if (movement?.stage === "moving") return `On the way to ${receiving}`;
    // MR-12 (clinical sitting 26 Dec 2026, Q1): with no order made, the page never reads as ready to go.
    if (movement?.examination?.outcome === "revoked" && examinationStopsMove(movement))
      return `${examinationOutcomeShort("revoked")} · ${originName}`;
    return `Ready to go to ${receiving}`;
  }
  if (mode === "leave") return lateBack ? `Not back from leave to ${ward}` : `On leave from ${ward}`;
  if (mode === "awol") return `Missing from ${ward}`;
  if (mode === "ed") return `At ED from ${ward}`;
  if (mode === "ward") return stayUnit?.name ?? acceptingUnit?.name;
  return notActive;
}

/**
 * REG-188 and PJ-08: with nothing on the journey or ward, where they were referred from, else how the
 * last stay ended. The home suburb is only for a record with neither.
 */
export function whereNotActiveWords(input: {
  referral: Parameters<typeof originPlace>[0] | undefined;
  lastStay: Admission | undefined;
  units: readonly Pick<Unit, "id" | "name">[];
  suburb: string | undefined;
}): string | undefined {
  const { referral, lastStay, units, suburb } = input;
  if (referral) return `Referred from ${originPlace(referral)}`;
  const ended = lastStay && departureEventLabel(lastStay.leavingDestination);
  if (!ended) return suburb;
  const nameOf = (id: string | undefined) => units.find((unit) => unit.id === id)?.name;
  if (ended === "Discharge") return `Discharged from ${nameOf(lastStay.unitId) ?? "the ward"}`;
  // MR-24 (clinical sitting 26 Dec 2026): a move to another ward names the ward when one is recorded.
  const receiving = stayTransferWords(lastStay) ? nameOf(transferReceivingUnitId(lastStay)) : undefined;
  return receiving ? `Transferred to ${receiving}` : ended;
}

/** The last stay that ended, on a record with nothing open. */
export function lastEndedStay(mode: PatientMode, stays: readonly Admission[] | undefined): Admission | undefined {
  if (mode !== "idle" && mode !== "cto") return undefined;
  return (stays ?? [])
    .filter((stay) => stay.leftAt !== null && stay.arrivedAt !== null)
    .sort((a, b) => (b.leftAt ?? 0) - (a.leftAt ?? 0))[0];
}

/** When they left the ward: on leave, absent without leave, or away at an ED. */
export function patientAwaySince(
  mode: PatientMode,
  leaveBed: LeaveBed | undefined,
  admission: Admission | undefined,
): Instant | undefined {
  if (mode === "leave") return leaveBed?.confirmedAt;
  if (mode === "awol") return leaveBed?.absentWithoutLeave?.since;
  return mode === "ed" ? (admission?.awayAtEmergencyDepartmentSince ?? undefined) : undefined;
}

/** The phone's one line under the status: when they arrived, or how the last stay ended (MR-24). */
export function phoneStatusFootWords(
  mode: PatientMode,
  arrivedStay: Admission | undefined,
  arrivedFrom: string | undefined,
  lastStay: Admission | undefined,
  dayZero: Date,
): string | undefined {
  if (mode === "ward" && arrivedStay?.arrivedAt != null) {
    const at = arrivedStay.arrivedAt;
    return `Arrived ${dayLabel(at, dayZero).replace(",", "")}${at >= 0 ? ` ${clock(at)}` : ""}${arrivedFrom ? ` from ${arrivedFrom}` : ""}`;
  }
  if (lastStay?.leftAt == null) return undefined;
  const ended = stayTransferWords(lastStay)?.toLowerCase() ?? "discharged";
  return `No open placement or stay · ${ended} ${dayLabel(lastStay.leftAt, dayZero)}`;
}
