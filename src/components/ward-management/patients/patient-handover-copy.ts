import { edWardsAskedLine } from "../ed/ed-referral-status";
import type { Instant } from "../ward-clock";
import { currentLegalPosition, legalFormNowWords, NO_END_TIME_RECORDED } from "../ward-legal-form-progression";
import { typedTimeLine } from "../ward-legal-time-as-typed";
import type { Movement, Unit } from "../ward-model";
import { observationSummary, type Observation } from "../ward-observation";
import { FACT_NOT_RECORDED, recordedFactDay, recordedRiskWords } from "../ward-recorded-facts";
import type { ReferralSafetyFacts } from "./patient-referral-safety";

/**
 * MR-10 (clinical sitting 26 Dec 2026, Q7): what "Copy for handover" on a patient page says beside
 * the status: the legal status and form with its typed end, observation, risks with where they came
 * from, and the wards already asked. A copied sheet, so its times are 24-hour (D-254). A referral
 * this desk cannot see says so, and a missing record never reads as "none".
 */
export function patientHandoverFacts({
  movement,
  legalStatus,
  observation,
  safety,
  units,
  now,
  dayZero,
}: {
  movement: Movement | undefined;
  legalStatus: string | undefined;
  observation: Observation | undefined;
  safety: ReferralSafetyFacts;
  units: readonly Unit[];
  now: Instant;
  dayZero: Date;
}): { lines: string[]; waitingForAnswer: boolean } {
  const position = movement ? currentLegalPosition(movement) : undefined;
  const form = movement ? legalFormNowWords(movement) : undefined;
  const end =
    !form || position?.ended
      ? undefined
      : position?.dueAt !== undefined
        ? typedTimeLine(position.dueAt, now, dayZero, "sheet")
        : NO_END_TIME_RECORDED;
  const risks =
    safety.kind === "not_shared"
      ? "Not shared with this desk"
      : safety.kind === "none"
        ? FACT_NOT_RECORDED
        : `${recordedRiskWords(safety.riskFlags, safety.noKnownRisks)} (from the referral, ${recordedFactDay(safety.raisedAt, dayZero)})`;
  const asked = movement
    ? edWardsAskedLine(movement, { now, unitName: (id) => units.find((unit) => unit.id === id)?.name })
    : undefined;
  return {
    lines: [
      `Legal: ${[legalStatus ?? FACT_NOT_RECORDED, form, end].filter(Boolean).join(" · ")}`,
      `Observation: ${observation ? observationSummary(observation) : FACT_NOT_RECORDED}`,
      `Risks: ${risks}`,
      ...(asked ? [asked] : []),
    ],
    waitingForAnswer: asked?.includes("not answered yet") ?? false,
  };
}
