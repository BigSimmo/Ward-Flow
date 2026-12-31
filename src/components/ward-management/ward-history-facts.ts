/**
 * WHAT A HISTORY LINE SAYS AFTER ITS ACTION (R2-15-02, R2-37-3): the old and new dates, the form, the
 * ward and the reason. D-222 keeps typed words out, so every word here comes from a fixed list; where
 * a reason was typed the line says only that one was given. Pure and browser free.
 */
import { WARD_RANG_LABEL } from "@/components/ward-management/ward-rang";
import type { AuditEvent } from "./ward-audit";
import { LEAVING_DESTINATIONS } from "./ward-admissions";
import { changeReasonLabels, legalFormReceiptCorrectionReasonLabels } from "./ward-change-reasons";
import type { Instant } from "./ward-clock";
import type { TransportExceptionGap, TransportExceptionReason } from "./ward-model-movement-parts";
import { TRANSPORT_EXCEPTION_GAP_LABELS, TRANSPORT_EXCEPTION_REASON_LABELS } from "./ward-transport-exception-words";

export type HistoryFact =
  /** Words from a fixed list, as the list worded them on the day. */
  | { t: "words"; words: string }
  | { t: "reason"; words: string }
  /** The app's own refusal sentence, on a refused save (R2-15-04). Coordinator only. */
  | { t: "refused"; words: string }
  /** A reason was typed: it is never shown. */
  | { t: "reason-given" }
  | { t: "form"; code: string }
  | { t: "wards"; unitIds: readonly string[] }
  /** A value moved, or was first set (`from` null). `day` for a discharge date, which has no clock time. */
  | { t: "when"; what: "date" | "return" | "end"; from: Instant | null; to: Instant; day?: true }
  | { t: "gaps"; gaps: readonly TransportExceptionGap[] };

/** What a line stores: the closed-list facts captured when the change was saved. */
export type FactLineDetails = { facts: readonly HistoryFact[] };

const WHEN_WORDS = { date: "date", return: "return", end: "ends" } as const;

export type HistoryFactFormat = {
  unit?: (unitId: string) => string | null | undefined;
  /** Dates and times in the screen's own format. Without it a line leaves the times out. */
  when?: (at: Instant, day: boolean) => string;
};

/** "Housing" reads "housing" after a colon; "NDIS" and "MH step-up" keep their capitals. */
const lowerFirst = (words: string) =>
  /^[A-Z][a-z]/u.test(words) ? words.charAt(0).toLowerCase() + words.slice(1) : words;

function factText(fact: HistoryFact, format: HistoryFactFormat): string | null {
  switch (fact.t) {
    case "words":
      return fact.words;
    case "reason":
      return `reason: ${lowerFirst(fact.words)}`;
    case "refused":
      return fact.words;
    case "reason-given":
      return "reason given";
    case "form":
      return `Form ${fact.code}`;
    case "wards": {
      const names = fact.unitIds.flatMap((id) => format.unit?.(id) ?? []);
      return names.length > 0 ? names.join(", ") : null;
    }
    case "when": {
      if (!format.when) return null;
      const to = format.when(fact.to, fact.day === true);
      const word = WHEN_WORDS[fact.what];
      return fact.from === null
        ? `${word} ${to}`
        : `${word} changed from ${format.when(fact.from, fact.day === true)} to ${to}`;
    }
    case "gaps":
      return fact.gaps.map((gap) => lowerFirst(TRANSPORT_EXCEPTION_GAP_LABELS[gap])).join(", ");
  }
}

/** The facts in words, joined for one line, or "" when there are none this screen can say. */
export function historyFactsText(facts: readonly HistoryFact[], format: HistoryFactFormat = {}): string {
  return facts.flatMap((fact) => factText(fact, format) ?? []).join(", ");
}

const reason = (words: string | null | undefined): HistoryFact[] => (words ? [{ t: "reason", words }] : []);
const moved = (
  what: "date" | "return" | "end",
  from: Instant | null | undefined,
  to: Instant | null | undefined,
): HistoryFact[] => (to == null ? [] : [{ t: "when", what, from: from ?? null, to }]);

/** The facts a typed audit entry already holds. A History line reads its own stored facts instead. */
export function typedHistoryFacts(event: AuditEvent): readonly HistoryFact[] {
  const details = event.details as { kind?: unknown; line?: unknown };
  if (details.kind === "history-line") return [];
  switch (event.action) {
    case "PATIENT_ARRIVED": {
      const { exception } = event.details as {
        exception?: { gaps: TransportExceptionGap[]; reason: TransportExceptionReason };
      };
      return exception
        ? [{ t: "gaps", gaps: exception.gaps }, ...reason(TRANSPORT_EXCEPTION_REASON_LABELS[exception.reason])]
        : [];
    }
    case "CHANGE_LEGAL_STATUS": {
      if (event.category !== "legal-status") return [];
      const { before, after } = event.details;
      return [
        ...(before && after ? [{ t: "words", words: `${before} to ${after}` } as const] : []),
        ...reason(event.details.reason ? changeReasonLabels[event.details.reason] : null),
      ];
    }
    case "RAISE_REFERRAL":
      return event.category === "legal-form" && event.action === "RAISE_REFERRAL" && "formCode" in event.details
        ? event.details.formCode
          ? [{ t: "form", code: event.details.formCode }]
          : []
        : [];
    case "RECORD_LEGAL_FORM_EXPIRY":
    case "RECORD_COUNTRY_EXTENSION":
    case "RECORD_LEGAL_FORM_CONTINUATION": {
      if (!("dueAt" in event.details)) return [];
      const { formCode, dueAt, previousDueAt } = event.details;
      return [
        ...(formCode ? [{ t: "form", code: formCode } as const] : []),
        ...moved("end", previousDueAt, dueAt),
        ...reason(
          event.details.reason === "transcription_error"
            ? "Transcription error"
            : event.details.reason === "paper_rechecked"
              ? "Paper rechecked"
              : null,
        ),
      ];
    }
    case "CORRECT_LEGAL_FORM_RECEIPT":
      return "correctedReceivedAt" in event.details
        ? reason(event.details.reason ? legalFormReceiptCorrectionReasonLabels[event.details.reason] : null)
        : [];
    case "REFER_TO_UNITS":
    case "PULL_PATIENT":
    case "ACCEPT_IN_PRINCIPLE":
    case "ACCEPT_REFERRAL": {
      if (!("targets" in event.details)) return [];
      const unitIds = event.details.targets.flatMap((target) =>
        target.unitId !== null && target.outcome === "accepted" ? [target.unitId] : [],
      );
      return [
        ...(unitIds.length > 0 ? [{ t: "wards", unitIds } as const] : []),
        ...reason(event.details.reason),
        ...reason(event.details.overCapReason),
        ...(event.details.wardRang ? [{ t: "words", words: WARD_RANG_LABEL } as const] : []),
      ];
    }
    case "RECORD_LEAVING":
    case "RECORD_PATIENT_DISCHARGE": {
      const to = (event.details as { recordedDestination?: string | null }).recordedDestination;
      const label = LEAVING_DESTINATIONS.find((entry) => entry.id === to)?.label;
      return label ? [{ t: "words", words: label }] : [];
    }
    default:
      return [];
  }
}

/** A line's facts, whichever way they are held. */
export function lineFactsOf(event: AuditEvent): readonly HistoryFact[] {
  const details = event.details as { kind?: unknown; line?: { facts?: unknown } | null };
  if (details.kind !== "history-line") return typedHistoryFacts(event);
  return Array.isArray(details.line?.facts) ? (details.line.facts as HistoryFact[]) : [];
}

/**
 * The changes whose facts a desk other than the coordinator may read: about the stay, the form, the
 * leave, the arrival or the ward itself. Anything that could say where else a person was referred
 * (FD-23) keeps its action only.
 */
const SHARED_FACT_ACTIONS: ReadonlySet<string> = new Set([
  "PATIENT_ARRIVED",
  "CHANGE_LEGAL_STATUS",
  "RECORD_LEGAL_FORM_EXPIRY",
  "RECORD_COUNTRY_EXTENSION",
  "RECORD_LEGAL_FORM_CONTINUATION",
  "RECORD_LEGAL_FORM_WRITTEN",
  "RECORD_LEGAL_FORM_CODE",
  "RECORD_LEGAL_FORM_DETAILS",
  "RECORD_LEGAL_FORM_RECEIVED",
  "CORRECT_LEGAL_FORM_RECEIPT",
  "UPDATE_EXPECTED_DISCHARGE",
  "RECORD_LEAVE_BED",
  "CHANGE_LEAVE_RETURN_TIME",
  "CANCEL_TRANSPORT",
  "BOOK_PLANNED_ADMISSION",
  "CHANGE_PLANNED_ADMISSION",
  "CANCEL_PLANNED_ADMISSION",
  "CLOSE_WARD_TO_ADMISSIONS",
  "SET_BED_CLOSED",
]);
export function sharedLineFacts(event: AuditEvent): readonly HistoryFact[] {
  return SHARED_FACT_ACTIONS.has(event.action) ? lineFactsOf(event) : [];
}
