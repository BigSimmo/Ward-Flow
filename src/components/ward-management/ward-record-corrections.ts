/**
 * CORRECTING A RECORDED ENTRY (clinical sitting 26 Dec 2026, Q11). One rule for the examination
 * outcome, a form's end time, a form's receipt, seclusion or restraint times and ward incidents:
 * only the desk that recorded the entry, or the bed coordinator, corrects it, with a listed reason,
 * and the old values are always kept beside the new ones.
 *
 * A correction changes the entry only. It never reopens a journey, a bed or a stay that the entry
 * already closed. Pure and browser free: the engine and the screens both ask this file.
 */
import {
  ENTRY_CORRECTION_REASONS,
  type EntryCorrectionReason,
} from "@/components/ward-management/ward-clinical-reasons";
import type { Instant } from "@/components/ward-management/ward-clock";
import { eventDesk } from "@/components/ward-management/ward-desk-stamp-shape";
import type { RestrictivePracticeEpisode } from "@/components/ward-management/restrictive-practice/ward-restrictive-practice";
import { WARD_FLOW_ROLE_LABELS, type WardFlowRole } from "@/components/ward-management/ward-flow-roles";
import type { WardAccess } from "@/components/ward-management/ward-role-access";

/** Who recorded an entry: the desk's role and, when known, its ward, ED or team. */
export type EntryRecorder = { by?: WardFlowRole; placeId?: string };
/** The desk asking to correct it. `placeIds` is undefined when the desk's place is not known. */
export type CorrectingDesk = { role: WardFlowRole; placeIds?: readonly string[] };

export const CORRECTION_DESK_REFUSAL = "Only the desk that recorded this, or the bed coordinator, can correct it.";
export const CORRECTION_CHANGED_REFUSAL = "This entry changed since it was opened. Check it and try again.";
export const CORRECTION_SAME_REFUSAL = "Change something before saving the correction.";
export const CORRECTION_REASON_REFUSAL = "Choose a reason from the list.";

export function isEntryCorrectionReason(value: unknown): value is EntryCorrectionReason {
  return typeof value === "string" && (ENTRY_CORRECTION_REASONS as readonly string[]).includes(value);
}

/** Null when this desk may correct the entry. An entry whose desk was never kept is the coordinator's only. */
export function correctionDeskRefusal(desk: CorrectingDesk, recorded: EntryRecorder | undefined): string | null {
  if (desk.role === "coordinator") return null;
  if (recorded?.by === undefined || recorded.by !== desk.role) return CORRECTION_DESK_REFUSAL;
  // Two wards share one role, so a ward entry with no ward kept cannot be shown to be this ward's.
  if (recorded.placeId === undefined) return desk.role === "ward" ? CORRECTION_DESK_REFUSAL : null;
  if (desk.placeIds !== undefined && !desk.placeIds.includes(recorded.placeId)) return CORRECTION_DESK_REFUSAL;
  return null;
}

function scopePlaces(scope: WardAccess["scope"]): string[] | undefined {
  if (scope.kind === "ed") return [scope.edId];
  if (scope.kind === "ward") return [...scope.unitIds];
  return undefined;
}

/** The desk a change came from: the server's (or demo's) stamp when there is one, else the acting ward it names. */
export function correctingDeskOf(event: { role: WardFlowRole }): CorrectingDesk {
  const scope = eventDesk(event)?.scope;
  const places = scope ? scopePlaces(scope) : undefined;
  if (places) return { role: event.role, placeIds: places };
  const { actingUnitId } = event as { actingUnitId?: unknown };
  return typeof actingUnitId === "string" ? { role: event.role, placeIds: [actingUnitId] } : { role: event.role };
}

/** The same desk, read from the page's own access. */
export function correctingDeskFor(role: WardFlowRole, access: Pick<WardAccess, "role" | "scope">): CorrectingDesk {
  const places = access.role === role ? scopePlaces(access.scope) : undefined;
  return places ? { role, placeIds: places } : { role };
}

/** What an entry keeps about the desk that recorded it. `fallback` is the place the record itself names. */
export function entryRecorder(
  event: { role: WardFlowRole },
  fallback?: string | null,
): { by: WardFlowRole; placeId?: string } {
  const places = event.role === "ed" || event.role === "ward" ? correctingDeskOf(event).placeIds : undefined;
  const placeId = places?.length === 1 ? places[0] : event.role === "coordinator" ? undefined : (fallback ?? undefined);
  return { by: event.role, ...(placeId === undefined ? {} : { placeId }) };
}

/** The role behind a stored role label ("Nurse in charge"), for an entry that keeps only the label. */
export function roleOfLabel(label: string | undefined): WardFlowRole | undefined {
  return (Object.keys(WARD_FLOW_ROLE_LABELS) as WardFlowRole[]).find((role) => WARD_FLOW_ROLE_LABELS[role] === label);
}

/** Null when this desk may correct both of the episode's times (or the ones it has). */
export function episodeCorrectionRefusal(
  desk: CorrectingDesk,
  episode: RestrictivePracticeEpisode,
  unitId: string,
  changed: { start: boolean; end: boolean },
): string | null {
  const start = changed.start
    ? correctionDeskRefusal(desk, { by: roleOfLabel(episode.recordedBy), placeId: unitId })
    : null;
  return (
    start ??
    (changed.end ? correctionDeskRefusal(desk, { by: roleOfLabel(episode.endRecordedBy), placeId: unitId }) : null)
  );
}

/** The two sides of one corrected fact, for History and Governance. A time, or a value from a fixed list. */
type CorrectedValue = { at?: Instant; value?: string };
export type CorrectedFact = { field: CorrectedField; from: CorrectedValue; to: CorrectedValue };
export type CorrectedField =
  | "outcome"
  | "happened"
  | "examined_at"
  | "examined_by"
  | "practice"
  | "started"
  | "ended"
  | "incident"
  | "incident_at"
  | "ed_arrival"
  | "crew_arrived"
  | "crew_handed_over"
  | "crew_released";
/** What a correction's History line keeps: closed-list values and times only, never typed text (D-222). */
export type CorrectionLineDetails = { corrected: CorrectedFact[]; correctionReason: EntryCorrectionReason | null };

export function isCorrectionLine(line: unknown): line is CorrectionLineDetails {
  return line !== null && typeof line === "object" && Array.isArray((line as CorrectionLineDetails).corrected);
}
