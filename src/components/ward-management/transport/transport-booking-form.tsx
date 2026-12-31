"use client";

/*
 * One transport booking form (A34, simplification audit item 2, Josh approved 26 Oct 2026).
 *
 * The ED popup, the community team popup, the patient page's Transport sheet and the transit deck
 * each built their own booking form, with different controls for the same answers. Each screen
 * keeps its own container (popup, sheet or panel, D-74: the screens are not merged); this is the
 * form inside it. It records exactly the fields `BOOK_TRANSPORT` always took.
 *
 * Rules carried over from the forms it replaces:
 * - Provider, escort, CAD number and time are read off the phone call and never filled in
 *   (owner's third ruling, 17 Sep 2026). Escort is never derived from legal status or the last booking.
 * - Nothing starts chosen (Josh, 31 Oct 2026): neither Today nor Tomorrow, and neither legal answer.
 *   Item 44 (30 Nov 2026 rulings) amends the day only: a time still to come today is today, and
 *   Today or Tomorrow is asked only once the typed time has passed today.
 *   D-436 item 4 (FLOW-14, Josh 13 Dec 2026) amends the legal answer only: it starts from Legal now
 *   (`LEGAL_STATUS_FROM_LEGAL_NOW` is on) and shows as one line with Change. With no legal status
 *   on record nothing is chosen. An answer that differs from Legal now asks for a reason, recorded
 *   as the booking's exception.
 * - Fit to travel (D-187 item 10, D-189 item 9(e)): booking with no medical clearance recorded asks
 *   for a reason every time, from the same choices as at collection. Booking is never refused for it:
 *   Save stays available with no reason chosen, and then no reason is recorded. A status that
 *   differs from Legal now still needs its reason.
 * - The answers still missing are named at the top, and one button moves to the first (blocker
 *   mock-up, 26 Oct; redesign, Josh 31 Oct 2026). With none left it says so. Pressing Save early
 *   also moves to the first missing answer, rather than doing nothing.
 * - A ward escort or a family member has no dispatch service, so no CAD number is asked for
 *   (form friction audit, 27 Oct 2026). Questions follow the call: who, CAD, when, then escort and
 *   legal status.
 * - CAD to follow (Josh, 27 Oct 2026): a dispatched service books with the CAD box blank. The form
 *   warns, and the job shows "CAD to follow" until the number is added. A placeholder is refused.
 * - A quoted time after the bed hold ends is warned, never blocked (audit A4-2).
 * - Deliberately not a `<form>`: Enter inside a field must not submit a half-answered booking.
 * - The host keeps the answers until its save is accepted, and passes `pending` and `error` back.
 */
import { CLINICAL_VALUES, formatClinicalFigure } from "@/components/ward-management/ward-clinical-values";
import { transportProviderHoursLine } from "../ward-transport-provider-hours";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from "react";
import { Button, Checkbox, DisabledReason, Field, Select, StatusGlyph, TextInput } from "@/components/wf";
import {
  BED_STILL_HELD_CONFIRM_LABEL,
  BED_STILL_HELD_TICK_REASON,
  bedHoldLapsed,
} from "@/components/ward-management/ward-bed-hold";
import { useRoleGate } from "@/components/ward-management/ward-role-gate";
import { CrewClashLine } from "@/components/ward-management/ward-crew-clash-line";
import { cadNumberProblem, CAD_INPUT_PROPS } from "@/components/ward-management/ward-cad-number";
import { dayOf, formatInstantWithDay, minuteOfDay, type Instant } from "@/components/ward-management/ward-clock";
import {
  TRANSPORT_EXCEPTION_GAP_LABELS,
  TRANSPORT_EXCEPTION_REASON_LABELS,
  TRANSFER_PAUSED_TEXT,
  cadNumberSentence,
  fitToTravelGaps,
  extendOrRebookWords,
  holdEndsBeforeEta,
  instantFromEstimatedTimeInputs,
  legalNowText,
  legalNowTransportStatus,
  minutesFromTimeInput,
  quotedEtaNeedsReview,
  transportAnswersBlockedReason,
  transportAnswersMissing,
  transportAnswerWarnings,
  transportBookingDay,
  transportCadToFollow,
  transportDayIsWorkedOut,
  transportStatusClashes,
  type TransportAnswer,
  type TransportBookingAnswers,
} from "@/components/ward-management/ward-transport-checks";
import {
  ESCORT_TYPES,
  ESCORT_TYPE_LABELS,
  TRANSPORT_EXCEPTION_REASONS,
  BOOKABLE_TRANSPORT_PROVIDERS,
  TRANSPORT_LEGAL_STATUSES,
  type EscortType,
  type Movement,
  type TransportExceptionGap,
  type TransportExceptionReason,
  type TransportLegalStatus,
  type TravelMode,
  type TransportProvider,
} from "@/components/ward-management/ward-model";
import { useMovementRiskFlags } from "@/components/ward-management/use-movement-risk-flags";
import { riskFlagLabel } from "@/components/ward-management/referral-risk-flags";
import styles from "./transport-booking-form.module.css";

/**
 * Whether the legal status answer starts from Legal now. One switch for every screen. D-436 item 4
 * (Josh, 13 Dec 2026) turned it on; `false` leaves both answers unticked (the D-309 rule it replaces).
 */
const LEGAL_STATUS_FROM_LEGAL_NOW = true;

/** The top line once every answer is given but the person is not medically cleared (D-211). */
const TRANSFER_PAUSED_LINE = "Transfer paused: not medically cleared. Booking waits for re-clearance.";

// Kept in ward-transport-checks.ts so the patient page can reset its answers without loading this form
// (phone script budget, 28 Nov 2026); re-exported for the screens and tests that import it from here.
export { BLANK_TRANSPORT_BOOKING } from "@/components/ward-management/ward-transport-checks";

/** The fields `BOOK_TRANSPORT` takes from the form. */
export type TransportBookingSubmission = {
  provider: TransportProvider;
  escortRequired: boolean;
  escortType?: EscortType;
  cadNumber: string;
  transportLegalStatus: TransportLegalStatus;
  /** Absent when no estimated time was given; it warns (card 3). */
  estimatedAt?: Instant;
  exception?: { gaps: TransportExceptionGap[]; reason: TransportExceptionReason };
  /** Set when the pull time limit had passed and the person confirmed the bed is still held. */
  bedStillHeldConfirmed?: boolean;
};

/** The parts of the form a test or another control can find. */
export type TransportBookingPart =
  | "provider"
  | "escort"
  | "cad"
  | "cad-problem"
  | "cad-to-follow"
  | "legal"
  | "legal-reason"
  | "time"
  | "time-problem"
  | "day"
  | "presets"
  | "hold"
  | "hold-confirm"
  | "left"
  | "confirm"
  | "cancel"
  | "failure";

/** Test ids as `<prefix>-<name>[-<option>][-<suffix>]`. Screens keep the ids their tests already use. */
export type TransportBookingTestIds = {
  prefix: string;
  suffix?: string;
  names?: Partial<Record<TransportBookingPart, string>>;
};

const DEFAULT_PART_NAMES: Record<TransportBookingPart, string> = {
  provider: "transport-provider",
  escort: "transport-escort",
  cad: "transport-cad",
  "cad-problem": "transport-cad-problem",
  "cad-to-follow": "transport-cad-to-follow",
  legal: "transport-legal",
  "legal-reason": "transport-legal-reason",
  time: "transport-estimated-time",
  "time-problem": "transport-estimated-time-problem",
  day: "transport-estimated-day",
  presets: "transport-eta-presets",
  hold: "transport-eta-hold",
  "hold-confirm": "transport-bed-still-held",
  left: "book-transport-left",
  confirm: "book-transport-confirm",
  cancel: "book-transport-cancel",
  failure: "book-transport-failure",
};

export function transportBookingTestId(ids: TransportBookingTestIds, part: TransportBookingPart, option?: string) {
  const name = ids.names?.[part] ?? DEFAULT_PART_NAMES[part];
  return [ids.prefix, name, option, ids.suffix].filter(Boolean).join("-");
}

/** Each unanswered question's short name and the part that asks it. */
const ANSWER_PARTS: Record<TransportAnswer, [name: string, part: TransportBookingPart]> = {
  provider: ["provider", "provider"],
  day: ["today or tomorrow", "day"],
  escort: ["escort answer", "escort"],
  legalStatus: ["legal status", "legal"],
  time: ["estimated arrival", "time"],
};

/**
 * ⚠️ **THE ESCORT QUESTION OPENS BLANK, AND NOTHING ANYWHERE SUPPLIES AN ANSWER FOR IT** (owner,
 * relayed 2026-08-30). Not from `legalStatus`, not from the last booking, not as a "usually".
 *
 * **His reason is that a pre-filled clinical judgement is answered by clicking past it**, and the
 * record then asserts that a clinician decided when nobody did — worse than the honest derivation
 * it replaces, because it launders an automatic value through a human's name.
 *
 * ⚠️ **THE DEFECT THIS NAMED IS NOW FIXED, AND THIS CLAUSE SAID OTHERWISE UNTIL 2026-09-01.** It
 * read "`HANDOVER_READY` still computes `movement.legalStatus !== "Voluntary"` today". It does not:
 * that fabrication was deleted when `BOOK_TRANSPORT` landed on 2026-08-31, and the reducer's
 * `HANDOVER_READY` case now only refuses a movement with no booked transport and sets the stage.
 * The reason for keeping this control blank is unchanged — re-creating the derivation as a default
 * here would restore the defect rather than move it — but a comment claiming a live defect that has
 * been fixed sends a reader hunting for code that is not there.
 *
 * **If this control ever feels unhelpful for being blank, the help is the question being legible,
 * never the answer being supplied.**
 *
 * The reducer refuses a missing answer independently (`case "BOOK_TRANSPORT"`), so this is not the
 * only thing holding the rule — and it must never contradict it either: every state this function
 * calls blocked is a state the reducer would reject.
 */
const ESCORT_ANSWERS = [
  { key: "none", label: "None", escortRequired: false, escortType: undefined },
  ...ESCORT_TYPES.map((type) => ({
    key: type,
    label: ESCORT_TYPE_LABELS[type],
    escortRequired: true as boolean,
    escortType: type as EscortType | undefined,
  })),
];

const LEGAL_LABELS: Record<TransportLegalStatus, string> = { voluntary: "Voluntary", involuntary: "Involuntary" };

const ETA_PRESETS = [
  { label: "Now", offset: 0 },
  { label: "+15 min", offset: 15 },
  { label: "+30 min", offset: 30 },
  { label: "+1 h", offset: 60 },
] as const;

/** The ETA field's own 24-hour text, "14:05", which the field parses back. */
function clockText(instant: Instant): string {
  const minutes = minuteOfDay(instant);
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h < 10 ? "0" : ""}${h}:${m < 10 ? "0" : ""}${m}`;
}

/** A preset's time and day. "Today" or "tomorrow" is read from the same day count the field uses. */
export function etaPresetAnswers(
  now: Instant,
  offset: number,
): Pick<TransportBookingAnswers, "estimatedTime" | "estimatedDay"> {
  const target = now + offset;
  return { estimatedTime: clockText(target), estimatedDay: dayOf(target) > dayOf(now) ? "tomorrow" : "today" };
}

/** Legal now as the form uses it: the status in force, the record it is read from, and fit to travel. */
type LegalNowRecord = Pick<Movement, "legalStatus" | "legalForm"> &
  Partial<Pick<Movement, "pullExpiresAt" | "medicalClearance">>;

/**
 * The checks open on this booking, in a fixed order: the transport status differs from Legal now,
 * and fit to travel not recorded (D-187 item 10). Each one asks for the one coded reason; only a
 * status that differs needs one before booking (`transportBookingReasonRequired`).
 */
function transportBookingGaps(
  record: LegalNowRecord | undefined,
  transportLegalStatus: TransportLegalStatus | undefined,
): TransportExceptionGap[] {
  if (record === undefined) return [];
  return [
    ...(transportStatusClashes(record, transportLegalStatus) ? (["legal_status_differs"] as const) : []),
    ...fitToTravelGaps(record.medicalClearance),
  ];
}

/**
 * Whether the booking must have a reason before it saves: only when the transport status differs
 * from Legal now. Fit to travel alone asks but never holds the booking (D-189 item 9(e)).
 */
function transportBookingReasonRequired(gaps: readonly TransportExceptionGap[]): boolean {
  return gaps.includes("legal_status_differs");
}

/**
 * The complete booking, or `undefined` while any answer is missing or refused. The one rule every
 * screen submits through, so no screen can dispatch a booking the form says is not ready.
 */
/**
 * R-MOVE-13: what is wrong with a typed estimated time, or undefined when it is blank or readable.
 * Reads like the Update arrival form: the entry, then what to type.
 */
export function estimatedTimeProblem(typed: string): string | undefined {
  const text = typed.trim();
  if (text === "" || minutesFromTimeInput(text) !== undefined) return undefined;
  if (/^(?:24:?00)$/u.test(text)) return `${text} is not a clock time. Type 00:00 and choose Tomorrow.`;
  return `${text} is not a clock time. Type it like 2:40 pm or 14:40.`;
}

export function transportBookingSubmission(
  answers: TransportBookingAnswers,
  legalReason: TransportExceptionReason | "",
  record: LegalNowRecord | undefined,
  now: Instant,
): TransportBookingSubmission | undefined {
  const { provider, escortRequired, escortType, cadNumber, transportLegalStatus, estimatedTime } = answers;
  // Item 44 (30 Nov 2026 rulings): the day is worked out from the time unless it has passed today.
  const estimatedAt = instantFromEstimatedTimeInputs(estimatedTime, transportBookingDay(answers, now), now);
  // W32 (Josh's card 3, 5 Nov 2026): the estimated time warns; a typed time must be readable. Who is
  // collecting still blocks: it is the booking itself.
  if (
    provider === undefined ||
    escortRequired === undefined ||
    (cadNumber.trim().length > 0 && cadNumberProblem(cadNumber) !== undefined) ||
    transportLegalStatus === undefined ||
    (estimatedTime.trim() !== "" && estimatedAt === undefined)
  )
    return undefined;
  const gaps = transportBookingGaps(record, transportLegalStatus);
  if (transportBookingReasonRequired(gaps) && legalReason === "") return undefined;
  // D-211: not medically cleared is a hard stop, never a booking with or without a reason.
  if (gaps.includes("fit_to_travel_not_cleared")) return undefined;
  return {
    provider,
    escortRequired,
    ...(escortRequired && escortType !== undefined ? { escortType } : {}),
    cadNumber: cadNumber.trim(),
    transportLegalStatus,
    ...(estimatedAt === undefined ? {} : { estimatedAt }),
    ...(gaps.length > 0 && legalReason !== "" ? { exception: { gaps, reason: legalReason } } : {}),
  };
}

export type TransportBookingFormProps = {
  answers: TransportBookingAnswers;
  onAnswers: Dispatch<SetStateAction<TransportBookingAnswers>>;
  legalReason: TransportExceptionReason | "";
  onLegalReason: (reason: TransportExceptionReason | "") => void;
  /** The movement being booked: Legal now and the bed hold's end. */
  record: LegalNowRecord | undefined;
  /** The patient's name, as the screen shows it. */
  patientName: string;
  now: Instant;
  testIds: TransportBookingTestIds;
  /** Why this screen cannot book at all (role, stage), on top of the form's own answers. */
  blockedReason?: string;
  /** A save is out: every control is locked and the answers stay. */
  pending?: boolean;
  /** Why the last save was not recorded, as a sentence. */
  error?: string;
  /** The screen's role note under the buttons, if any. */
  note?: ReactNode;
  onSubmit: (booking: TransportBookingSubmission) => void;
  onCancel?: () => void;
  /**
   * Audit three #37: the screen's provider list beside the form is the one picker (its rows carry
   * `data-provider-pick`), so the form leaves out its own "Who is collecting" drop-down.
   */
  providerPickedBeside?: boolean;
};

export function TransportBookingForm({
  answers: given,
  onAnswers,
  legalReason,
  onLegalReason,
  record,
  patientName,
  now,
  testIds,
  blockedReason,
  pending = false,
  error,
  note,
  onSubmit,
  onCancel,
  providerPickedBeside = false,
}: TransportBookingFormProps) {
  // D-332 item 7: the referral's ticked risks (the officer's copy carries them as `collectionRiskFlags`).
  const referralFlags = useMovementRiskFlags(record);
  const flagged =
    referralFlags ?? (record as { collectionRiskFlags?: readonly string[] } | undefined)?.collectionRiskFlags;
  const escortFlagged = flagged?.includes("securityEscort") === true;
  const tid = (part: TransportBookingPart, option?: string) => transportBookingTestId(testIds, part, option);
  // DOM ids follow the test ids, which are unique per movement on every screen.
  const did = (part: TransportBookingPart) => `${tid(part)}-field`;
  const legalNow = record ? legalNowTransportStatus(record) : undefined;

  // D-436 item 4: with no answer given, the legal answer is Legal now. It is worked out here, never
  // written into the host's draft, so an untouched booking still closes without a discard question.
  const answers =
    LEGAL_STATUS_FROM_LEGAL_NOW && given.transportLegalStatus === undefined && legalNow !== undefined
      ? { ...given, transportLegalStatus: legalNow }
      : given;

  // Audit 4 A4-06 (13 Nov 2026): a half-filled booking is unsaved work, so a reload Ward Flow starts
  // itself (the new-version Reload, `unsavedWorkHoldsReload`) waits, as for every guarded form.
  // The legal answer is left out: it may be worked out from Legal now.
  const answered =
    answers.provider !== undefined ||
    answers.escortRequired !== undefined ||
    answers.cadNumber.trim() !== "" ||
    answers.estimatedTime.trim() !== "" ||
    answers.estimatedDay !== undefined ||
    legalReason !== "";
  useEffect(() => {
    if (!answered) return;
    const hold = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", hold);
    return () => window.removeEventListener("beforeunload", hold);
  }, [answered]);

  const canExtendPull = useRoleGate()("EXTEND_PULL").allowed;
  const statusRef = useHeightThatNeverShrinks<HTMLDivElement>();
  const holdRef = useHeightThatNeverShrinks<HTMLParagraphElement>();
  const set = (patch: Partial<TransportBookingAnswers>) => onAnswers((current) => ({ ...current, ...patch }));
  const cadProblem = answers.cadNumber.trim() ? cadNumberProblem(answers.cadNumber) : undefined;
  const missing = transportAnswersMissing(answers, now);
  const missingNames = missing.map((answer) => ANSWER_PARTS[answer][0]);
  const warningNames = transportAnswerWarnings(answers);
  const clash = record !== undefined && transportStatusClashes(record, answers.transportLegalStatus);
  const gaps = transportBookingGaps(record, answers.transportLegalStatus);
  const reasonMissing = transportBookingReasonRequired(gaps) && legalReason === "";
  // D-211: not medically cleared is a hard stop; the engine refuses the booking too.
  const paused = gaps.includes("fit_to_travel_not_cleared");
  const estimatedAt = instantFromEstimatedTimeInputs(answers.estimatedTime, transportBookingDay(answers, now), now);
  // Item 44: Today or Tomorrow is asked only once a typed time has already passed today.
  const dayAsked =
    minutesFromTimeInput(answers.estimatedTime) !== undefined && !transportDayIsWorkedOut(answers.estimatedTime, now);
  const holdEnd =
    record?.pullExpiresAt === undefined
      ? undefined
      : holdEndsBeforeEta(record as Pick<Movement, "pullExpiresAt">, estimatedAt);
  const timeProblem = estimatedTimeProblem(answers.estimatedTime);
  // Josh, 5 Dec 2026: a lapsed pull is bookable once a person confirms the bed is still held.
  const [heldConfirmed, setHeldConfirmed] = useState(false);
  // D-436 item 4: an answer taken from Legal now reads as one line until Change opens the two choices.
  const [changingLegal, setChangingLegal] = useState(false);
  const legalFromRecord =
    LEGAL_STATUS_FROM_LEGAL_NOW && !changingLegal && answers.transportLegalStatus === legalNow ? legalNow : undefined;
  const holdLapsed = record !== undefined && bedHoldLapsed(record.pullExpiresAt, now);
  const blocked =
    blockedReason ??
    (paused ? TRANSFER_PAUSED_TEXT : undefined) ??
    (holdLapsed && !heldConfirmed ? BED_STILL_HELD_TICK_REASON : undefined) ??
    // R-MOVE-13: a typed time that cannot be read is named at the field and in the foot, never as "enter the estimated arrival".
    (timeProblem ? `Before booking, correct the estimated arrival.` : undefined) ??
    transportAnswersBlockedReason(answers, now) ??
    (reasonMissing ? "Before booking, choose why the transport status differs from Legal now." : undefined);
  const submission = transportBookingSubmission(answers, legalReason, record, now);
  const unavailable = blocked !== undefined || submission === undefined || pending;

  const goToPart = (part: TransportBookingPart) => {
    if (part === "provider" && providerPickedBeside) {
      document.querySelector<HTMLElement>("[data-provider-pick]")?.focus();
      return;
    }
    const field = document.querySelector<HTMLElement>(`[data-testid="${tid(part)}"]`);
    (field?.matches("fieldset") ? field.querySelector<HTMLElement>("input") : field)?.focus();
  };
  const goToAnswer = (answer: TransportAnswer) => goToPart(ANSWER_PARTS[answer][1]);
  // The answers still to give, with the reason it differs last: one list, at the top.
  const leftNames = reasonMissing ? [...missingNames, "reason it differs"] : missingNames;
  const goToFirstLeft = () => (missing.length > 0 ? goToAnswer(missing[0]!) : goToPart("legal-reason"));

  return (
    <div className={styles.form} aria-busy={pending || undefined}>
      {/* F-106 (A14-P2): the lines at the top shrink as answers are given, which moved every control
          below them 25 to 50 px between presses. Their box keeps the tallest height it has had. */}
      <div ref={statusRef} className={styles.status}>
        {/* Redesign (Josh, 31 Oct 2026): what is still to answer sits first, with a link to the first
          one. Once everything is answered it says so, and Save is the next step. */}
        {leftNames.length > 0 ? (
          <p className={styles.left} data-testid={tid("left")} role="status">
            <span>
              <strong>{answersLeftWords(leftNames)}</strong>: {leftNames.join(", ")}
            </span>
            {/* K5 (D-394): out of the Tab run, so "Who is collecting" is the first stop after the heading. The
                button still works by pointer and for a screen reader's own commands. */}
            <button type="button" className={styles.leftFix} tabIndex={-1} onClick={goToFirstLeft}>
              Go to {leftNames[0]}
            </button>
          </p>
        ) : paused ? (
          // 16 Nov walk: with every answer given but no medical clearance, say why Save waits (D-211).
          <p className={styles.allAnswered} data-testid={tid("left")} role="status">
            <StatusGlyph tone="warning" size={9} />
            {TRANSFER_PAUSED_LINE}
          </p>
        ) : (
          <p className={styles.allAnswered} data-testid={tid("left")} role="status">
            <StatusGlyph tone="success" size={9} />
            Every required answer given. Check them, then save.
          </p>
        )}
        {/* W32 (Josh's card 3, 5 Nov 2026): the estimated time warns, never blocks. Audit three #37:
            one status line at a time, so it shows once the required answers are given. */}
        {warningNames.length > 0 && leftNames.length === 0 ? (
          <p className={styles.left} data-testid={`${tid("left")}-warnings`}>
            <span>
              <StatusGlyph tone="warning" size={9} /> Not recorded: {warningNames.join(", ")}. You can still save.
            </span>
          </p>
        ) : null}
      </div>

      {/* Item 126 (review fix 18 Dec 2026): the hours show once. With the provider list beside the form,
          the list carries them and its own source note, so the form adds nothing. */}
      {providerPickedBeside ? null : (
        <p className={styles.note} data-testid="transport-provider-hours">
          {transportProviderHoursLine()}
        </p>
      )}

      {/* The person is named by the screen around the form (popup title, sheet or panel). */}
      <div className={styles.pair} data-single={providerPickedBeside || undefined}>
        {providerPickedBeside ? null : (
          <Field label="Who is collecting" id={did("provider")}>
            <Select
              data-testid={tid("provider")}
              disabled={pending}
              value={answers.provider ?? ""}
              onChange={(event) => {
                const next = event.target.value;
                set({
                  provider: BOOKABLE_TRANSPORT_PROVIDERS.includes(next as TravelMode)
                    ? (next as TravelMode)
                    : undefined,
                });
              }}
            >
              {/* Nobody chosen, first and selected: never a provider standing in for a choice not made. */}
              <option value="">Not chosen</option>
              {BOOKABLE_TRANSPORT_PROVIDERS.map((provider) => (
                <option key={provider} value={provider}>
                  {provider}
                </option>
              ))}
            </Select>
          </Field>
        )}

        {/* The box never blocks Save: a ward escort or family has no dispatch call, and a dispatched
          service may give its number later (CAD to follow, Josh, 27 Oct 2026). */}
        <Field
          label="CAD transport number"
          id={did("cad")}
          error={cadProblem ? <span data-testid={tid("cad-problem")}>{cadNumberSentence(cadProblem)}</span> : undefined}
          // F-106 (A14-P2): "CAD to follow" takes the help line's place instead of adding a line under
          // the box, so choosing who collects does not push the questions below it down.
          help={
            transportCadToFollow(answers) ? (
              <span className={styles.warn} data-testid={tid("cad-to-follow")}>
                <StatusGlyph tone="warning" size={9} />
                No CAD number yet: CAD to follow.
              </span>
            ) : (
              "Read it off the call with the provider."
            )
          }
        >
          <TextInput
            data-testid={tid("cad")}
            {...CAD_INPUT_PROPS}
            className={styles.mono}
            autoComplete="off"
            placeholder="CAD number"
            disabled={pending}
            value={answers.cadNumber}
            onChange={(event) => set({ cadNumber: event.target.value })}
          />
        </Field>
      </div>

      <div className={styles.timeRow}>
        <div className={styles.timeCol}>
          <Field
            label="Estimated arrival at the ward"
            hint="HH:MM or am/pm"
            id={did("time")}
            error={timeProblem ? <span data-testid={tid("time-problem")}>{timeProblem}</span> : undefined}
          >
            <TextInput
              data-testid={tid("time")}
              className={styles.mono}
              inputMode="text"
              placeholder="HH:MM or am/pm"
              autoComplete="off"
              aria-invalid={timeProblem ? true : undefined}
              disabled={pending}
              value={answers.estimatedTime}
              onChange={(event) => set({ estimatedTime: event.target.value })}
            />
          </Field>
          <div role="group" aria-label="Quick times" className={styles.presets} data-testid={tid("presets")}>
            {ETA_PRESETS.map((preset) => {
              const value = etaPresetAnswers(now, preset.offset);
              const active =
                answers.estimatedTime.trim() === value.estimatedTime && answers.estimatedDay === value.estimatedDay;
              return (
                <Button
                  key={preset.label}
                  size="sm"
                  variant={active ? "pri" : "sec"}
                  aria-pressed={active}
                  disabled={pending}
                  onClick={() => set(value)}
                >
                  {preset.label}
                </Button>
              );
            })}
          </div>
          {dayAsked ? null : (
            <p className={styles.note} data-testid={tid("day", "worked-out")}>
              <span className={styles.dayLabel}>Day</span>
              {transportDayIsWorkedOut(answers.estimatedTime, now) ? "Today" : "Worked out from the time"}
            </p>
          )}
        </div>
        {dayAsked ? (
          <fieldset className={styles.question} data-testid={tid("day")} disabled={pending}>
            <legend className={styles.legend}>Today or tomorrow?</legend>
            <span className={styles.choice}>
              {(["today", "tomorrow"] as const).map((day) => (
                <label key={day} className={styles.choiceItem}>
                  <input
                    type="radio"
                    name={did("day")}
                    data-testid={tid("day", day)}
                    value={day}
                    checked={answers.estimatedDay === day}
                    onChange={() => set({ estimatedDay: day })}
                  />
                  <span>{day === "today" ? "Today" : "Tomorrow"}</span>
                </label>
              ))}
            </span>
            <p className={styles.note}>That time has passed today.</p>
          </fieldset>
        ) : null}
      </div>
      {/* FR-26: a warning only. Booking still goes ahead. */}
      {answers.provider !== undefined ? (
        <CrewClashLine
          journey={{
            id: (record as Partial<Pick<Movement, "id">> | undefined)?.id ?? "",
            transport: {
              id: "",
              provider: answers.provider,
              escortRequired: false,
              cadNumber: answers.cadNumber,
              estimatedAt,
            },
          }}
          now={now}
          className={styles.warn}
          testId={`${tid("cad")}-crew-clash`}
        />
      ) : null}
      {quotedEtaNeedsReview(estimatedAt, now) ? (
        <p className={styles.warn} role="status">
          <StatusGlyph tone="warning" size={9} />
          Estimated arrival is more than {formatClinicalFigure(CLINICAL_VALUES.quotedEtaReview.value, "minutes")} away.
          Check the quoted time with the transport provider.
        </p>
      ) : null}
      {/* F-106 (A14-P2): with a pull time limit the warning can come and go as the time is picked
          (+30m), so its line is kept as an empty slot while it is not needed and nothing below moves. */}
      {record?.pullExpiresAt !== undefined ? (
        <p
          ref={holdRef}
          className={holdEnd !== undefined ? styles.warn : `${styles.warn} ${styles.slotEmpty}`}
          data-testid={holdEnd !== undefined ? tid("hold") : `${tid("hold")}-slot`}
          aria-hidden={holdEnd === undefined || undefined}
        >
          {holdEnd !== undefined ? (
            <>
              <StatusGlyph tone="warning" size={9} />
              Arrives after the pull time limit ends at {formatInstantWithDay(holdEnd, now)}.{" "}
              {extendOrRebookWords(canExtendPull)}
            </>
          ) : (
            "\u00a0"
          )}
        </p>
      ) : null}

      <fieldset className={styles.question} data-testid={tid("escort")} disabled={pending}>
        <legend className={styles.legend}>
          Escort<span className="sr-only"> For {patientName}.</span>
        </legend>
        {/* D-332 item 7: the referral's tick, in words only. Never selects an answer. */}
        {escortFlagged ? (
          <p className={styles.note} data-testid={tid("escort", "flag")}>
            {riskFlagLabel("securityEscort")} (ticked on the referral)
          </p>
        ) : null}
        <span className={styles.choice}>
          {ESCORT_ANSWERS.map((answer) => (
            <label key={answer.key} className={styles.choiceItem}>
              <input
                type="radio"
                name={`${did("escort")}`}
                data-testid={tid("escort", answer.key === "none" ? "no" : answer.key)}
                value={answer.key}
                // Never truthiness: an unanswered draft must check no box. An old booking's plain
                // "escort" (no type) checks none of the types either.
                checked={
                  answers.escortRequired === answer.escortRequired &&
                  answers.escortRequired !== undefined &&
                  answers.escortType === answer.escortType
                }
                onChange={() => set({ escortRequired: answer.escortRequired, escortType: answer.escortType })}
              />
              <span>{answer.label}</span>
            </label>
          ))}
        </span>
      </fieldset>

      <fieldset className={styles.question} data-testid={tid("legal")} disabled={pending}>
        <legend className={styles.legend}>Is the transport voluntary or involuntary?</legend>
        {/* D-436 item 4 (FLOW-14): the answer starts from Legal now, one line with Change. Unknown
            status, or Change pressed: the two choices with Legal now beside them (item 43). */}
        {legalFromRecord !== undefined && record ? (
          <div className={styles.choiceBeside} data-testid={tid("legal", "from-record")}>
            <strong className={styles.answered}>{LEGAL_LABELS[legalFromRecord]}</strong>
            <p className={styles.note}>From Legal now: {legalNowText(record)}.</p>
            <button
              type="button"
              className={styles.leftFix}
              data-testid={tid("legal", "change")}
              data-legal-change
              onClick={() => {
                setChangingLegal(true);
                window.requestAnimationFrame(() =>
                  document.querySelector<HTMLElement>(`[data-testid="${tid("legal", legalFromRecord)}"]`)?.focus(),
                );
              }}
            >
              Change
            </button>
          </div>
        ) : (
          <div className={styles.choiceBeside}>
            <span className={styles.choice}>
              {TRANSPORT_LEGAL_STATUSES.map((status) => (
                <label key={status} className={styles.choiceItem}>
                  <input
                    type="radio"
                    name={did("legal")}
                    data-testid={tid("legal", status)}
                    value={status}
                    checked={answers.transportLegalStatus === status}
                    onChange={() => set({ transportLegalStatus: status })}
                  />
                  <span>{LEGAL_LABELS[status]}</span>
                </label>
              ))}
            </span>
            {record ? (
              // Legal now as plain text to check against (Josh, 31 Oct 2026), said once.
              <p className={styles.note}>Legal now: {legalNowText(record)}.</p>
            ) : null}
          </div>
        )}
      </fieldset>

      {gaps.length > 0 ? (
        <Field
          label={clash ? "Why does it differ from Legal now?" : "Reason"}
          id={did("legal-reason")}
          help={
            <span className={styles.warn}>
              <StatusGlyph tone="warning" size={9} />
              {gaps
                .map((gap) =>
                  gap === "legal_status_differs"
                    ? `Differs from Legal now (${legalNowText(record!)})`
                    : TRANSPORT_EXCEPTION_GAP_LABELS[gap],
                )
                .join(". ")}
              {paused
                ? `. ${TRANSFER_PAUSED_TEXT}`
                : clash
                  ? ". Record why."
                  : ". Record why, or save without a reason."}
            </span>
          }
        >
          <Select
            data-testid={tid("legal-reason")}
            disabled={pending || paused}
            value={legalReason}
            onChange={(event) => {
              const next = event.target.value;
              onLegalReason(
                TRANSPORT_EXCEPTION_REASONS.includes(next as TransportExceptionReason)
                  ? (next as TransportExceptionReason)
                  : "",
              );
            }}
          >
            <option value="">Choose a reason</option>
            {TRANSPORT_EXCEPTION_REASONS.map((reason) => (
              <option key={reason} value={reason}>
                {TRANSPORT_EXCEPTION_REASON_LABELS[reason]}
              </option>
            ))}
          </Select>
        </Field>
      ) : null}

      {holdLapsed ? (
        <div data-testid={tid("hold-confirm")}>
          <p className={styles.warn} role="status">
            The pull time limit has passed. The bed stays pulled until someone releases it.
          </p>
          <Checkbox
            disabled={pending}
            checked={heldConfirmed}
            onChange={(event) => setHeldConfirmed(event.target.checked)}
            label={<span>{BED_STILL_HELD_CONFIRM_LABEL}</span>}
          />
        </div>
      ) : null}

      {/* The footer order the app uses: Cancel, then the primary at the end. */}
      <div className={styles.actions}>
        {onCancel ? (
          <Button data-testid={tid("cancel")} disabled={pending} onClick={onCancel}>
            Cancel
          </Button>
        ) : null}
        <Button
          variant="pri"
          data-testid={tid("confirm")}
          aria-disabled={unavailable ? "true" : undefined}
          aria-describedby={blocked ? `${did("confirm")}-blocked` : undefined}
          onClick={() => {
            if (pending) return;
            // Pressed early, Save moves to the first answer still to give instead of doing nothing.
            if (unavailable || submission === undefined) {
              if (blockedReason === undefined && leftNames.length > 0) goToFirstLeft();
              return;
            }
            onSubmit(holdLapsed ? { ...submission, bedStillHeldConfirmed: true } : submission);
          }}
        >
          Record booking
        </Button>
        {blocked ? (
          <span className={styles.blockedReason}>
            <DisabledReason id={`${did("confirm")}-blocked`}>{blocked}</DisabledReason>
          </span>
        ) : null}
      </div>
      {note}
      {pending && !error ? (
        <p className={styles.note} role="status">
          Saving transport booking…
        </p>
      ) : null}
      {error ? (
        <p className={styles.error} role="alert" data-testid={tid("failure")}>
          {error}
        </p>
      ) : null}
    </div>
  );
}

/**
 * F-106 (A14-P2): an element that keeps the tallest height it has had in this form, so a line that
 * goes away as an answer is given leaves its space and the next control stays under the pointer.
 */
function useHeightThatNeverShrinks<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const height = element.offsetHeight;
    if (height > (Number.parseFloat(element.style.minHeight) || 0)) element.style.minHeight = `${height}px`;
  });
  return ref;
}

/**
 * "3 answers left": a count of this form's own unanswered questions, never of records, so it is not
 * a figure from the synthetic data and needs no provenance marker where it is announced (release
 * gate, ward-announced-figures-carry-their-marker, 31 Oct 2026).
 */
function answersLeftWords(names: readonly string[]): string {
  return `${names.length} ${names.length === 1 ? "answer" : "answers"} left`;
}
