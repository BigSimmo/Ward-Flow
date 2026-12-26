/**
 * The closed-list facts a saved change leaves on its History line (`ward-history-facts.ts`), read as
 * it is saved. Only words this app's own lists hold are kept; a typed reason leaves a mark, not words.
 */
import { DELAYED_DISCHARGE_REASONS, PLANNED_ADMISSION_CANCEL_REASON_LABELS } from "./ward-admissions";
import {
  changeReasonLabels,
  DISCHARGE_DELAY_CLEAR_REASONS,
  DIVERSION_REASONS,
  STOP_TRANSPORT_REASONS,
  wardRequestWithdrawalReasonLabels,
} from "./ward-change-reasons";
import { WARD_CLOSURE_REASONS } from "./capacity/ward-closure";
import type { WardFlowEvent } from "./ward-flow-events";
import type { WardFlowState } from "./ward-flow-reducer";
import type { FactLineDetails, HistoryFact } from "./ward-history-facts";
import { WARD_RANG_LABEL } from "./ward-rang";
import { AFTER_3E_REASONS } from "./ward-legal-after-3e";
import { stepBackReasonLabels } from "./ward-model-vocabulary";

const listed = (labels: Readonly<Record<string, string>>, value: unknown): string | null =>
  typeof value === "string" && Object.hasOwn(labels, value) ? labels[value]! : null;

const closureLabels: Readonly<Record<string, string>> = Object.fromEntries(
  WARD_CLOSURE_REASONS.map(({ id, label }) => [id, label]),
);
/** Lists whose values are already the words shown. */
const asWritten = (values: readonly string[]): Readonly<Record<string, string>> =>
  Object.fromEntries(values.map((value) => [value, value]));
const clearLabels: Readonly<Record<string, string>> = Object.fromEntries(
  DISCHARGE_DELAY_CLEAR_REASONS.map((value) => [value, value.replaceAll("_", " ")]),
);

/** The fixed list each change chooses its reason from. */
const REASON_LISTS: Partial<Record<WardFlowEvent["type"], Readonly<Record<string, string>>>> = {
  UPDATE_EXPECTED_DISCHARGE: asWritten(DELAYED_DISCHARGE_REASONS),
  CANCEL_PLANNED_ADMISSION: PLANNED_ADMISSION_CANCEL_REASON_LABELS,
  WITHDRAW_WARD_REQUEST: wardRequestWithdrawalReasonLabels,
  RECORD_REFERRER_WITHDRAWAL: wardRequestWithdrawalReasonLabels,
  WITHDRAW_ACCEPTANCE: stepBackReasonLabels,
  WITHDRAW_REFERRAL_ACCEPTANCE: stepBackReasonLabels,
  STEP_BACK_STAGE: stepBackReasonLabels,
  CANCEL_TRANSPORT: changeReasonLabels,
  STOP_TRANSPORT: asWritten(STOP_TRANSPORT_REASONS),
  RECORD_DIVERSION: asWritten(DIVERSION_REASONS),
  RELEASE_AND_REOPEN_SEARCH: changeReasonLabels,
  CLEAR_STAY_DISCHARGE_BLOCKER: clearLabels,
  CHANGE_URGENCY: changeReasonLabels,
  FLAG_MOVEMENT_URGENT: changeReasonLabels,
  CLOSE_WARD_TO_ADMISSIONS: closureLabels,
  SET_BED_CLOSED: closureLabels,
};
/** `reason` on these is the reason for the booking or the request itself, not for the change. */
const NOT_A_CHANGE_REASON: ReadonlySet<string> = new Set(["BOOK_PLANNED_ADMISSION", "CHANGE_PLANNED_ADMISSION"]);

const time = (value: unknown): number | null => (typeof value === "number" && Number.isFinite(value) ? value : null);

/** FE-66: kept only from a coordinator answering for a ward that rang, as the engine keeps it. */
export function answerCameByPhone(event: WardFlowEvent): boolean {
  return event.role === "coordinator" && "wardRang" in event && event.wardRang === true;
}

export function capturedFacts(
  before: WardFlowState,
  after: WardFlowState,
  event: WardFlowEvent,
): FactLineDetails | null {
  const facts: HistoryFact[] = [];
  const when = (what: "date" | "return" | "end", from: unknown, to: unknown, day?: true) => {
    const at = time(to);
    if (at !== null) facts.push({ t: "when", what, from: time(from), to: at, ...(day ? { day } : {}) });
  };
  switch (event.type) {
    case "UPDATE_EXPECTED_DISCHARGE":
      when(
        "date",
        before.admissions.find((stay) => stay.id === event.admissionId)?.expectedDischargeAt,
        event.expectedDischargeAt,
        true,
      );
      break;
    case "RECORD_LEAVE_BED":
      when("return", null, after.leaveBeds.find((bed) => bed.admissionId === event.admissionId)?.expectedReturn);
      break;
    case "CHANGE_LEAVE_RETURN_TIME":
      when("return", before.leaveBeds.find((bed) => bed.id === event.leaveBedId)?.expectedReturn, event.expectedReturn);
      break;
    case "RECORD_LEGAL_FORM_WRITTEN":
    case "RECORD_LEGAL_FORM_CODE":
    case "RECORD_LEGAL_FORM_DETAILS":
    case "RECORD_LEGAL_FORM_RECEIVED": {
      // Read from the saved record, never the request, so only a form the engine took is named.
      const code = after.movements.find((movement) => movement.id === event.movementId)?.legalForm?.code;
      const asked = "formCode" in event ? event.formCode : code;
      if (code !== undefined && code === asked) facts.push({ t: "form", code });
      if (event.type === "RECORD_LEGAL_FORM_WRITTEN") when("end", null, event.paperExpiresAt);
      const words = event.type === "RECORD_LEGAL_FORM_CODE" ? listed(AFTER_3E_REASONS, event.after3EReason) : null;
      if (words !== null) facts.push({ t: "reason", words });
      break;
    }
    case "ACCEPT_IN_PRINCIPLE":
    case "ACCEPT_REFERRAL":
      if (answerCameByPhone(event)) facts.push({ t: "words", words: WARD_RANG_LABEL });
      break;
    case "ASK_MORE_WARDS": {
      const unitIds = after.units.map((unit) => unit.id).filter((id) => event.unitIds?.includes(id));
      if (unitIds.length > 0) facts.push({ t: "wards", unitIds });
      break;
    }
    case "WITHDRAW_WARD_REQUEST":
      if (after.units.some((unit) => unit.id === event.unitId)) facts.push({ t: "wards", unitIds: [event.unitId] });
      break;
    case "BOOK_PLANNED_ADMISSION":
    case "CHANGE_PLANNED_ADMISSION": {
      const planned = after.plannedAdmissions ?? [];
      const booking =
        event.type === "CHANGE_PLANNED_ADMISSION"
          ? planned.find((candidate) => candidate.id === event.plannedAdmissionId)
          : planned.at(-1);
      if (booking?.authorisationOverride?.at === event.now)
        facts.push(
          { t: "words", words: "ward not set up for involuntary admissions" },
          { t: "reason", words: booking.authorisationOverride.reason },
        );
      break;
    }
    default:
      break;
  }
  const given =
    "reason" in event && !NOT_A_CHANGE_REASON.has(event.type) ? (event as { reason?: unknown }).reason : undefined;
  if (typeof given === "string" && given.trim() !== "") {
    const list = REASON_LISTS[event.type];
    const words = list ? listed(list, given) : null;
    facts.push(words === null ? { t: "reason-given" } : { t: "reason", words });
  }
  return facts.length > 0 ? { facts } : null;
}
