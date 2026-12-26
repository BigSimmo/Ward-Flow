import type { WfTone } from "@/components/wf";
import {
  type DueSoonThresholds,
  type Instant,
  minuteOfDayFromClockText,
  minutesUntil,
  perthCalendarDay,
  perthMidnight,
  splitDuration,
} from "@/components/ward-management/ward-clock";
import type { Admission } from "@/components/ward-management/ward-admissions";
import type { Movement, Referral, Unit } from "@/components/ward-management/ward-model";
import type { Patient } from "@/components/ward-management/ward-patients";
import { resolveSubjectPatient } from "@/components/ward-management/ward-patient-resolver";
import {
  outstandingSupportParties,
  supportNotificationChecklist,
  supportNotificationSubjects,
  type SupportNotificationParty,
  type SupportNotificationRecord,
} from "@/components/ward-management/ward-support-notifications";
import { SELECTABLE_LEGAL_FORMS, legalFormName } from "@/components/ward-management/ward-legal-forms";
import { formTitleForCode } from "@/lib/form-register";

import {
  currentLegalDueAt,
  formatReminderHours,
  isLegalDeadlineBreached,
  legalExpiryReminderOf,
  reminderHours,
} from "./legal-forms-derivations";
import { typedTimeLine } from "./legal-time-as-typed";
import type { LegalClockFace } from "../ward-legal-time-as-typed";
/**
 * Small view helpers for the Forms page. Everything here reads what a person typed or recorded on
 * the movement. Nothing computes a legal limit (D5): an expiry exists only when it was typed.
 */

/** Form codes this page may mark written or received. Other catalogue entries stay read-only. */
const OWNED_LEGAL_FORM_CODES = ["1A", "3A", "3C", "3D", "3E", "6A", "6B", "6C", "6D", "5A", "5B"] as const;
export type OwnedLegalFormCode = (typeof OWNED_LEGAL_FORM_CODES)[number];

export function isOwnedLegalFormCode(code: string | undefined): code is OwnedLegalFormCode {
  return code !== undefined && (OWNED_LEGAL_FORM_CODES as readonly string[]).includes(code);
}

/** `RECORD_LEGAL_FORM_RECEIVED` accepts the same codes this page may mark received. */
export function receiptEventAccepts(code: string | undefined): boolean {
  return isOwnedLegalFormCode(code);
}

/**
 * Forms 3B and 3C share the opening words of their register titles, so each names the other and
 * the one difference, in words taken from the 3C title itself. Text only: no time is worked out.
 */
const LOOK_ALIKE_NOTES: Record<string, string> = {
  "3B": "Not the same as Form 3C. That one continues detention for a further examination by a psychiatrist.",
  "3C": "Not the same as Form 3B. This one continues detention for a further examination by a psychiatrist.",
};

function catalogFormLabel(code: string): string {
  const form = SELECTABLE_LEGAL_FORMS.find((entry) => entry.code === code);
  const name = form ? legalFormName(form) : legalFormName({ code });
  const note = LOOK_ALIKE_NOTES[code];
  return note ? `${name}. ${note}` : name;
}

/** The forms the requirements sheet lists, in register order. Titles come from the register. */
export type CatalogueEntry = { id: string; code: string; codes: string[]; title: string; tip: string };
export const CATALOGUE: CatalogueEntry[] = [
  { id: "1A", code: "1A", codes: ["1A"], title: formTitleForCode("1A") ?? "Form 1A", tip: catalogFormLabel("1A") },
  { id: "3A", code: "3A", codes: ["3A"], title: formTitleForCode("3A") ?? "Form 3A", tip: catalogFormLabel("3A") },
  { id: "3B", code: "3B", codes: ["3B"], title: formTitleForCode("3B") ?? "Form 3B", tip: catalogFormLabel("3B") },
  { id: "3C", code: "3C", codes: ["3C"], title: formTitleForCode("3C") ?? "Form 3C", tip: catalogFormLabel("3C") },
  { id: "3D", code: "3D", codes: ["3D"], title: formTitleForCode("3D") ?? "Form 3D", tip: catalogFormLabel("3D") },
  { id: "3E", code: "3E", codes: ["3E"], title: formTitleForCode("3E") ?? "Form 3E", tip: catalogFormLabel("3E") },
  { id: "4A", code: "4A", codes: ["4A"], title: formTitleForCode("4A") ?? "Form 4A", tip: catalogFormLabel("4A") },
  { id: "4C", code: "4C", codes: ["4C"], title: formTitleForCode("4C") ?? "Form 4C", tip: catalogFormLabel("4C") },
  { id: "5A", code: "5A", codes: ["5A"], title: formTitleForCode("5A") ?? "Form 5A", tip: catalogFormLabel("5A") },
  { id: "5B", code: "5B", codes: ["5B"], title: formTitleForCode("5B") ?? "Form 5B", tip: catalogFormLabel("5B") },
  { id: "6A", code: "6A", codes: ["6A"], title: formTitleForCode("6A") ?? "Form 6A", tip: catalogFormLabel("6A") },
  { id: "6B", code: "6B", codes: ["6B"], title: formTitleForCode("6B") ?? "Form 6B", tip: catalogFormLabel("6B") },
  { id: "6C", code: "6C", codes: ["6C"], title: formTitleForCode("6C") ?? "Form 6C", tip: catalogFormLabel("6C") },
  { id: "6D", code: "6D", codes: ["6D"], title: formTitleForCode("6D") ?? "Form 6D", tip: catalogFormLabel("6D") },
];

export function formTitle(code: string): string {
  return formTitleForCode(code) ?? `Form ${code}`;
}

/** Where a form stands against the warning windows. `none` when no expiry was typed. */
export type ClockStanding = "passed" | "urgent" | "soon" | "later" | "none";

export function clockStanding(movement: Movement, now: Instant, thresholds: DueSoonThresholds): ClockStanding {
  if (currentLegalDueAt(movement) === undefined) return "none";
  if (isLegalDeadlineBreached(movement, now)) return "passed";
  const reminder = legalExpiryReminderOf(movement, now, thresholds);
  if (reminder === "within-urgent") return "urgent";
  if (reminder === "within-soon") return "soon";
  return "later";
}

export const STANDING_TONE: Record<ClockStanding, WfTone> = {
  passed: "danger",
  urgent: "danger",
  soon: "warning",
  later: "neutral",
  none: "closed",
};

/** The short word beside a typed expiry: "Passed", "Within 1h", "Within 3h" or "Later". */
export function standingWord(standing: ClockStanding, thresholds: DueSoonThresholds): string {
  if (standing === "passed") return "Passed";
  if (standing === "urgent") return `Within ${formatReminderHours(reminderHours("within-urgent", thresholds))}`;
  if (standing === "soon") return `Within ${formatReminderHours(reminderHours("within-soon", thresholds))}`;
  if (standing === "later") return "Later";
  return "No end time recorded";
}

/**
 * A typed legal time's colour and its words, from the user's own warning settings (amber within the
 * first, red within the second or passed). Words always come with the colour; never a count (D-70).
 */
export type TypedTimeStanding = {
  /** The glyph tone: danger, warning, or neutral when the typed time is not inside a warning. */
  tone: WfTone;
  /** "within 1h", "within 3h" or "passed"; undefined when no colour is shown. */
  word: string | undefined;
  /** Red: within the second warning or passed. */
  urgent: boolean;
};

/** How the movement's typed legal time stands against the user's warning settings. */
export function typedTimeStanding(movement: Movement, now: Instant, thresholds: DueSoonThresholds): TypedTimeStanding {
  const standing = clockStanding(movement, now, thresholds);
  const coloured = standing === "passed" || standing === "urgent" || standing === "soon";
  return {
    tone: coloured ? STANDING_TONE[standing] : "neutral",
    word: coloured ? standingWord(standing, thresholds).toLowerCase() : undefined,
    urgent: standing === "passed" || standing === "urgent",
  };
}

/** " · within 1h" after a typed time, or nothing when the time carries no colour. */
export function standingSuffix(standing: TypedTimeStanding): string {
  return standing.word ? ` · ${standing.word}` : "";
}

/** Act now means passed or inside the first warning window. */
export function isActNow(standing: ClockStanding): boolean {
  return standing === "passed" || standing === "urgent";
}

/**
 * Legal statuses that wait on a psychiatric examination. The examination itself is recorded on the
 * emergency department screen (`RECORD_EXAMINATION` is an ED event); this page only reads it.
 */
function needsExamination(movement: Movement): boolean {
  return (
    movement.legalStatus === "Referred for psychiatric examination" ||
    movement.legalStatus === "Detained awaiting examination"
  );
}

export type RecordGap = "written" | "received" | "examination";

/** Whether a recorded fact is still missing on this movement's form. */
export function hasGap(movement: Movement, gap: RecordGap): boolean {
  if (gap === "written") return movement.formedAt === undefined;
  if (gap === "received")
    return receiptEventAccepts(movement.legalForm?.code) && movement.legalFormReceivedAt === undefined;
  return needsExamination(movement) && movement.examination === undefined;
}

/**
 * The recorded facts that apply to this movement, each done or not. The written time counts only
 * where Ward Flow can record it (the owned codes) or it is already recorded, so no screen shows a
 * gap nobody can close here.
 */
export function recordedFacts(movement: Movement): { gap: RecordGap; label: string; at?: Instant }[] {
  const facts: { gap: RecordGap; label: string; at?: Instant }[] = [];
  if (isOwnedLegalFormCode(movement.legalForm?.code) || movement.formedAt !== undefined) {
    facts.push({ gap: "written", label: "Time written", at: movement.formedAt });
  }
  if (receiptEventAccepts(movement.legalForm?.code)) {
    facts.push({ gap: "received", label: "Form received", at: movement.legalFormReceivedAt });
  }
  if (needsExamination(movement) || movement.examination !== undefined) {
    facts.push({ gap: "examination", label: "Examination", at: movement.examination?.at });
  }
  return facts;
}

/**
 * Minutes as `1 h 28 min`, `58 min`, `2 d 22 h`, minute precision. A length of time in ED, never a legal
 * clock time: those stay as typed (D-93). Item 47 (30 Nov 2026 rulings): one duration format, "10 h 56 min", from `splitDuration`.
 */
export function durText(minutes: number): string {
  return splitDuration(Math.max(0, Math.round(minutes)));
}

export type FormEventItem = { id: string; sortAt: Instant; tone: WfTone; text: string };

/** Recorded legal-form facts on one movement, newest first: what the record holds and nothing more. */
export function formEvents(movement: Movement, edName: string): FormEventItem[] {
  const code = movement.legalForm?.code;
  if (code === undefined) return [];
  const items: FormEventItem[] = [
    { id: `${movement.id}-lodged`, sortAt: movement.openedAt, tone: "success", text: `Lodged on the move, ${edName}` },
  ];
  if (movement.formedAt !== undefined) {
    items.push({
      id: `${movement.id}-written`,
      sortAt: movement.formedAt,
      tone: "info",
      text: `Form ${code} made, time written on form`,
    });
  }
  if (movement.legalFormReceivedAt !== undefined) {
    items.push({
      id: `${movement.id}-received`,
      sortAt: movement.legalFormReceivedAt,
      tone: "success",
      text: `Form ${code} received`,
    });
  }
  if (movement.examination !== undefined) {
    items.push({
      id: `${movement.id}-examination`,
      sortAt: movement.examination.at,
      tone: "success",
      text: "Examination recorded",
    });
  }
  for (const [index, entry] of (movement.legalFormExpiryHistory ?? []).entries()) {
    items.push({
      id: `${movement.id}-expiry-${index}`,
      sortAt: entry.at,
      tone: "info",
      text: entry.basis === "extension" ? `Form ${code} extended` : `End time typed from form ${code}`,
    });
  }
  return items.sort((a, b) => b.sortAt - a.sortAt);
}

/** Passed typed expiries and those inside the next window, ordered by their recorded time. */
export function handoverLines(
  movements: Movement[],
  now: Instant,
  nameOf: (movement: Movement) => string,
  windowMinutes: number,
  dayZero?: Date,
  /** A copied sheet keeps the 24-hour face (D-262 item 1). */
  face: LegalClockFace = "screen",
): string[] {
  return movements
    .filter((movement) => {
      const dueAt = currentLegalDueAt(movement);
      if (dueAt === undefined) return false;
      const left = minutesUntil(dueAt, now);
      return left <= windowMinutes;
    })
    .sort((a, b) => (currentLegalDueAt(a) ?? 0) - (currentLegalDueAt(b) ?? 0))
    .map((movement) => {
      const dueAt = currentLegalDueAt(movement)!;
      return `${dueAt < now ? "Passed · " : ""}${typedTimeLine(dueAt, now, dayZero, face)} Form ${movement.legalForm!.code}, ${nameOf(movement)}`;
    });
}

/**
 * MR-10 (26 Dec 2026): the whole "Copy forms for handover" text. It is headed and dated, and says how
 * many people on a form it leaves out, so a short list never reads as everyone.
 */
export function handoverFormsText(
  lines: readonly string[],
  peopleOnForms: number,
  takenAt: string,
  windowMinutes: number,
): string {
  const left = peopleOnForms - lines.length;
  return [
    `Legal forms for handover, ${takenAt} (synthetic)`,
    ...lines,
    ...(left > 0
      ? [
          `${left} more on a form not listed: the typed end is more than ${windowMinutes / 60} hours away, or no end time is recorded.`,
        ]
      : []),
  ].join("\n");
}

/** Typed date and time to an Instant, counted from the provider's `dayZero`. No duration is added. */
export function instantFromDateAndTimeInputs(dateValue: string, timeValue: string, dayZero: Date): number | undefined {
  if (dateValue === "" || timeValue === "") return undefined;
  const minuteOfDayValue = minuteOfDayFromClockText(timeValue);
  if (minuteOfDayValue === undefined) return undefined;
  const dateParts = dateValue.split("-");
  if (dateParts.length !== 3) return undefined;
  const [rawYear, rawMonth, rawDay] = dateParts;
  if (rawYear?.length !== 4 || rawMonth?.length !== 2 || rawDay?.length !== 2) return undefined;
  const year = Number(rawYear);
  const month = Number(rawMonth);
  const day = Number(rawDay);
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return undefined;
  if (month < 1 || month > 12 || day < 1 || day > 31) return undefined;
  // A typed date is a Perth calendar day, counted from `dayZero`'s Perth midnight (L7).
  const typedDate = perthMidnight(year, month - 1, day);
  const read = perthCalendarDay(typedDate);
  if (read.year !== year || read.monthIndex !== month - 1 || read.day !== day) {
    return undefined;
  }
  const dayOffsetMinutes = Math.round((typedDate.getTime() - dayZero.getTime()) / 60_000);
  return dayOffsetMinutes + minuteOfDayValue;
}

/** One completed move whose carer, PSP or MHAS record is still open. */
export type TellSubject = {
  key: string;
  occasion: "admission" | "transfer" | "discharge";
  movementId?: string;
  admissionId?: string;
  unitId?: string;
  completedAt: Instant;
  name: string;
  umrn: string;
  place: string;
  missing: SupportNotificationParty[];
  /** Parties the checklist covers for this move, done or not. */
  parties: SupportNotificationParty[];
};

/**
 * Carer, PSP and MHAS apply to completed moves of involuntary patients (PR #159): arrivals, transfers
 * and discharges, oldest first, with no time limit (Q29d, 26 Dec 2026). `withOutstanding` keeps only
 * the moves with a party still to record.
 */
export function recentTellSubjects(
  records: {
    movements: readonly Movement[];
    admissions: readonly Admission[];
    patients: readonly Patient[];
    referrals: readonly Referral[];
    units: readonly Unit[];
    supportNotifications?: readonly SupportNotificationRecord[];
  },
  now: Instant,
  withOutstanding = true,
): TellSubject[] {
  return supportNotificationSubjects(records)
    .filter((subject) => subject.completedAt <= now)
    .map((subject) => {
      const missing = outstandingSupportParties(
        supportNotificationChecklist(records.supportNotifications, subject.occasion, subject.subjectId),
      );
      const record =
        subject.occasion === "discharge"
          ? records.admissions.find((admission) => admission.id === subject.admissionId)
          : records.movements.find((movement) => movement.id === subject.movementId);
      const person = record ? resolveSubjectPatient(record, records) : null;
      const unit = subject.unitId ? records.units.find((candidate) => candidate.id === subject.unitId) : undefined;
      return {
        key: `${subject.occasion}-${subject.subjectId}`,
        occasion: subject.occasion,
        movementId: subject.movementId,
        admissionId: subject.admissionId,
        unitId: subject.unitId,
        completedAt: subject.completedAt,
        name: person?.formalName ?? "Patient",
        umrn: person?.umrn ?? "UMRN not recorded",
        place: unit?.name ?? "Ward not recorded",
        missing,
        parties: ["carer", "personal_support_person", "mhas"] as SupportNotificationParty[],
      };
    })
    .filter((subject) => !withOutstanding || subject.missing.length > 0)
    .sort((a, b) => a.completedAt - b.completedAt);
}
