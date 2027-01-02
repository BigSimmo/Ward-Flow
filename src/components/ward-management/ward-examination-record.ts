// The examination as the record keeps it (clinical sitting 26 Dec 2026, Q11, Q12 and Q28d): what was
// decided, when the person was examined, by which role, and which desk entered it. The paper form
// stays the legal record. No name and no typed text.
import type { AfterExaminationDecision } from "@/components/ward-management/ward-after-examination";
import type { EntryCorrectionReason, LateEntryReason } from "@/components/ward-management/ward-clinical-reasons";
import type { Instant } from "@/components/ward-management/ward-clock";
import type { WardFlowRole } from "@/components/ward-management/ward-flow-roles";
import type { ExaminationOutcome } from "@/components/ward-management/ward-model-movement-parts";

/** "Who examined", as a role. No name is kept. */
export const EXAMINER_ROLES = ["psychiatrist", "medical_practitioner", "amhp"] as const;
export type ExaminerRole = (typeof EXAMINER_ROLES)[number];

/** The facts a correction may change. */
type ExaminationFacts = {
  /** When the outcome was decided: typed when it was given, else when it was saved. */
  at: Instant;
  outcome: ExaminationOutcome;
  examined?: Examined;
};

/** Q28d: "Who examined" and "Time of the examination", each blank until a person records it. */
export type Examined = { by?: ExaminerRole; at?: Instant };

export const EXAMINER_LABEL: Record<ExaminerRole, string> = {
  psychiatrist: "Psychiatrist",
  medical_practitioner: "Medical practitioner",
  amhp: "Authorised mental health practitioner",
};

/** Who examined, as recorded: never "psychiatry" for another practitioner, nor when nobody said. */
export function examinedByWords(examined: Examined | undefined): string {
  const by = examined?.by;
  return by ? `Examined by ${by === "amhp" ? "an" : "a"} ${EXAMINER_LABEL[by].toLowerCase()}` : "Examination recorded";
}

/** Null when "Who examined" and "Time of the examination" can be kept, else the refusal in plain words. */
export function examinedRefusal(
  examined: unknown,
  now: Instant,
  /** When the outcome was decided. The examination comes first. */
  outcomeAt: Instant = now,
): string | null {
  if (examined === undefined) return null;
  if (examined === null || typeof examined !== "object" || Array.isArray(examined))
    return "Choose who examined from the list.";
  const { by, at, ...rest } = examined as Record<string, unknown>;
  if (Object.keys(rest).length > 0) return "Choose who examined from the list.";
  if (by !== undefined && !(EXAMINER_ROLES as readonly unknown[]).includes(by))
    return "Choose who examined from the list.";
  if (at !== undefined && (typeof at !== "number" || !Number.isSafeInteger(at)))
    return "Type the time of the examination.";
  if (typeof at === "number" && at > now)
    return "The time of the examination cannot be later than now. Check the date and time.";
  if (typeof at === "number" && at > outcomeAt)
    return "The time of the examination cannot be later than its outcome. Check both times.";
  return null;
}

/** Only what was given, so an empty answer stores nothing. */
export function examinedToKeep(examined: Examined | undefined): { examined?: Examined } {
  const kept: Examined = {
    ...(examined?.by === undefined ? {} : { by: examined.by }),
    ...(examined?.at === undefined ? {} : { at: examined.at }),
  };
  return Object.keys(kept).length === 0 ? {} : { examined: kept };
}

export type ExaminationRecord = ExaminationFacts & {
  /** When the outcome was entered, kept when a time was typed. */
  recordedAt?: Instant;
  /** The desk that entered it. Absent on a record saved before 26 Dec 2026. */
  enteredBy?: { by: WardFlowRole; placeId?: string };
  /**
   * What happens next after "No treatment order made" (Josh, 26 Dec 2026), chosen from a list. Absent
   * until a person records it, and on a record saved before then.
   */
  afterwards?: { decision: AfterExaminationDecision; at: Instant; by: WardFlowRole };
  /** Why it was entered more than 24 hours late. */
  lateReason?: LateEntryReason;
};

/** One correction: when, by which desk, why, and what the entry said before. */
export type ExaminationCorrection = {
  at: Instant;
  by: WardFlowRole;
  reason: EntryCorrectionReason;
  previous: ExaminationFacts;
};
