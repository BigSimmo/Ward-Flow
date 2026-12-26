// What a correction or a late entry leaves on its History line (clinical sitting 26 Dec 2026, Q11 and
// Q12): the old value and the new one, as times and closed-list values only (D-222). Pure; no React.
import type { LateEntryReason } from "@/components/ward-management/ward-clinical-reasons";
import type { Instant } from "@/components/ward-management/ward-clock";
import { readHappenedAt, readLateReason } from "@/components/ward-management/ward-entered-late";
import type { WardFlowEvent } from "@/components/ward-management/ward-flow-events";
import type { WardFlowState } from "@/components/ward-management/ward-flow-reducer";
import {
  isEntryCorrectionReason,
  type CorrectedFact,
  type CorrectedField,
  type CorrectionLineDetails,
} from "@/components/ward-management/ward-record-corrections";

/** What a line keeps about a step whose real time was typed later. */
export type LateLineDetails = { happenedAt: Instant; lateReason: LateEntryReason | null };

const time = (at: Instant | undefined) => (at === undefined ? {} : { at });
const word = (value: string | undefined) => (value === undefined ? {} : { value });
const byId = <T extends { id: string }>(rows: readonly T[] | undefined, id: string) =>
  rows?.find((row) => row.id === id);

/** The changed facts of an accepted correction, read from the record before and after it. */
export function correctionFacts(
  before: WardFlowState,
  after: WardFlowState,
  event: WardFlowEvent,
): CorrectionLineDetails | null {
  const facts: CorrectedFact[] = [];
  const compare = (field: CorrectedField, from: CorrectedFact["from"], to: CorrectedFact["to"]) => {
    if (from.at !== to.at || from.value !== to.value) facts.push({ field, from, to });
  };
  switch (event.type) {
    case "CORRECT_EXAMINATION": {
      const from = byId(before.movements, event.movementId)?.examination;
      const to = byId(after.movements, event.movementId)?.examination;
      if (!from || !to) return null;
      compare("outcome", word(from.outcome), word(to.outcome));
      compare("happened", time(from.at), time(to.at));
      compare("examined_by", word(from.examined?.by), word(to.examined?.by));
      compare("examined_at", time(from.examined?.at), time(to.examined?.at));
      break;
    }
    case "CORRECT_RESTRICTIVE_PRACTICE": {
      const from = byId(byId(before.units, event.unitId)?.restrictivePractice?.episodes, event.episodeId);
      const to = byId(byId(after.units, event.unitId)?.restrictivePractice?.episodes, event.episodeId);
      if (!from || !to) return null;
      compare("practice", word(from.practice), word(to.practice));
      compare("started", time(from.startedAt), time(to.startedAt));
      compare("ended", time(from.endedAt), time(to.endedAt));
      break;
    }
    case "CORRECT_WARD_INCIDENT": {
      const from = byId(byId(before.units, event.unitId)?.restrictivePractice?.incidents, event.incidentId);
      const to = byId(byId(after.units, event.unitId)?.restrictivePractice?.incidents, event.incidentId);
      if (!from || !to) return null;
      compare("incident", word(from.category), word(to.category));
      compare("incident_at", time(from.at), time(to.at));
      break;
    }
    case "RECORD_ED_ARRIVAL_TIME": {
      const from = byId(before.movements, event.movementId);
      const to = byId(after.movements, event.movementId);
      if (!from || !to) return null;
      // A row with no arrival recorded shows "Not recorded", never the time the request was made.
      compare(
        "ed_arrival",
        time(from.edArrivalNotRecorded ? undefined : from.openedAt),
        time(to.edArrivalNotRecorded ? undefined : to.openedAt),
      );
      break;
    }
    case "RECORD_CREW_TIMES": {
      const from = byId(before.movements, event.movementId);
      const to = byId(after.movements, event.movementId);
      if (!from || !to) return null;
      compare("crew_arrived", time(from.crewArrivedAt), time(to.crewArrivedAt));
      compare("crew_handed_over", time(from.crewHandedOverAt), time(to.crewHandedOverAt));
      compare("crew_released", time(from.crewReleasedAt), time(to.crewReleasedAt));
      break;
    }
    default:
      return null;
  }
  if (facts.length === 0) return null;
  const reason: unknown = Reflect.get(event, "reason");
  return { corrected: facts, correctionReason: isEntryCorrectionReason(reason) ? reason : null };
}

/** The typed real time of a legal, leave or examination step entered late, for its History line. */
export function lateLineDetails(event: WardFlowEvent): LateLineDetails | null {
  const at = event.type === "RECORD_LEGAL_FORM_RECEIVED" ? (event.receivedAt ?? null) : readHappenedAt(event);
  return at === null ? null : { happenedAt: at, lateReason: readLateReason(event) };
}
