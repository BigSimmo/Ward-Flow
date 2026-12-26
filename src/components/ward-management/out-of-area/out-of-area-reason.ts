import type { Admission } from "@/components/ward-management/ward-admissions";
import type { Instant } from "@/components/ward-management/ward-clock";
import { OUT_OF_AREA_REASONS, type OutOfAreaReason } from "@/components/ward-management/ward-clinical-reasons";
import { OUT_OF_AREA_BANDS, travelBand } from "@/components/ward-management/ward-distance";
import type { WardFlowEvent } from "@/components/ward-management/ward-flow-events";
import type { WardFlowState } from "@/components/ward-management/ward-flow-reducer";
import type { WardFlowRole } from "@/components/ward-management/ward-flow-roles";
import type { Unit } from "@/components/ward-management/ward-model";

/**
 * R2-39-03 (Josh, 26 Dec 2026): why a stay is out of area, one of four reasons and never typed.
 * It feeds the weekly report only; it blocks, ranks and matches nothing.
 */
export type OutOfAreaReasonRecord = NonNullable<Admission["outOfAreaReason"]>;

export type OutOfAreaReasonEvent = {
  type: "RECORD_OUT_OF_AREA_REASON";
  role: WardFlowRole;
  now: Instant;
  admissionId: string;
  reason: OutOfAreaReason;
};

export function isOutOfAreaReasonRecord(value: unknown): value is OutOfAreaReasonRecord {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const record = value as Record<string, unknown>;
  return (
    Object.keys(record).every((key) => key === "reason" || key === "at" || key === "by") &&
    (OUT_OF_AREA_REASONS as readonly unknown[]).includes(record.reason) &&
    Number.isFinite(record.at) &&
    typeof record.by === "string"
  );
}

/** The reason as it reads now: a stay nobody has answered for is "Not recorded". */
export function outOfAreaReasonOf(admission: Pick<Admission, "outOfAreaReason">): OutOfAreaReason {
  return admission.outOfAreaReason?.reason ?? "Not recorded";
}

/** The ledger's own rule for one stay: its ward is far from the person's recorded home region. */
export function stayIsOutOfArea(admission: Pick<Admission, "homeRegion" | "unitId">, units: readonly Unit[]): boolean {
  const unit = units.find((candidate) => candidate.id === admission.unitId);
  if (!unit || admission.homeRegion === null) return false;
  const band = travelBand(admission.homeRegion, unit.siteCode);
  return band !== undefined && OUT_OF_AREA_BANDS.includes(band);
}

export function reduceOutOfAreaReason(
  state: WardFlowState,
  event: OutOfAreaReasonEvent,
  reject: (state: WardFlowState, event: WardFlowEvent, reason: string) => WardFlowState,
): WardFlowState {
  const admission = state.admissions.find((candidate) => candidate.id === event.admissionId);
  if (!admission) return reject(state, event, `no admission found for id ${event.admissionId}`);
  if (!(OUT_OF_AREA_REASONS as readonly unknown[]).includes(event.reason))
    return reject(state, event, "Choose a reason from the list");
  if (admission.state !== "occupied" || !stayIsOutOfArea(admission, state.units))
    return reject(state, event, "This person is not in a bed out of area now");
  if (outOfAreaReasonOf(admission) === event.reason) return reject(state, event, "That reason is already recorded");
  const outOfAreaReason: OutOfAreaReasonRecord = { reason: event.reason, at: event.now, by: event.role };
  return {
    ...state,
    admissions: state.admissions.map((candidate) =>
      candidate.id === admission.id ? { ...candidate, outOfAreaReason } : candidate,
    ),
  };
}
