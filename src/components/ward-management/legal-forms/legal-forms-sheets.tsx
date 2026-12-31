"use client";

import {
  ColleagueEntryLine,
  legalFormEntry,
  REPLACE_LABEL,
  useColleagueEntry,
} from "@/components/ward-management/ward-colleague-entry";
import { useEffect, useId, useRef, useState } from "react";
import { useDirtyStateGuard } from "../use-dirty-state-guard";
import { draftSessionVersion, sessionDraftKey } from "../ward-session-drafts";
import { useOptionalWardFlowSelect } from "../ward-flow-provider";
import { useModalHeadingFocus } from "../use-modal-heading-focus";
import { ChevronLeft, Clock } from "lucide-react";

import {
  Badge,
  Button,
  DateField,
  ErrorSummary,
  Field,
  ListPicker,
  Select,
  Sheet,
  SrOnly,
  StatusGlyph,
  TextInput,
  cx,
  parseTypedDate,
  type ErrorSummaryItem,
} from "@/components/wf";
import {
  formatInstantWithDay,
  minuteOfDayFromClockText,
  perthDayLabel,
  type Instant,
} from "@/components/ward-management/ward-clock";
import { CheckTheDate } from "@/components/ward-management/ward-check-the-date";
import { movementRefuses3C } from "@/components/ward-management/ward-legal-clock";
import { afterEndedOrderWarning, earlierEndTimeDroppedNote } from "@/components/ward-management/ward-legal-order-rules";
import { refusedAfter3E, type After3EReason } from "@/components/ward-management/ward-legal-after-3e";
import { After3EReasonField } from "@/components/ward-management/after-3e-reason-field";
import { currentLegalPosition, legalFormNowWords } from "@/components/ward-management/ward-legal-form-progression";
import { legalFormName, RECORDABLE_LEGAL_FORMS } from "@/components/ward-management/ward-legal-forms";
import type { Movement } from "@/components/ward-management/ward-model";
import { formTitleForCode } from "@/lib/form-register";
import { SupportNotificationChecklist } from "@/components/ward-management/movements/support-notification-checklist";
import {
  SUPPORT_NOTIFICATION_OCCASION_LABELS,
  type SupportNotificationParty,
} from "@/components/ward-management/ward-support-notifications";

import {
  CATALOGUE,
  STANDING_TONE,
  clockStanding,
  instantFromDateAndTimeInputs,
  receiptEventAccepts,
  isOwnedLegalFormCode,
  standingWord,
  type TellSubject,
} from "./legal-forms-view";
import { onceOnlyExtensionWarning } from "./legal-form-ledger";
import styles from "./legal-forms.module.css";
import asWritten from "./legal-forms-add-time.module.css";
import { typedClock, typedClockParts, typedTimeLine } from "./legal-time-as-typed";

import { useDueSoonThresholds } from "@/components/ward-management/ward-flow-provider";
const MINUTES_PER_DAY = 1440;

/**
 * The time typed from the paper form, on the date typed beside it (blank date = today). A blank,
 * malformed, out-of-range or future time is refused (null): Ward Flow records only times a person
 * typed, never the save moment standing in for one, and a form cannot have been written after now.
 * The date lets a form written at 23:50 be recorded at 00:10 (audit 24-6 TC-03); it is read on the
 * Perth calendar through `instantFromDateAndTimeInputs`, the same reading the extend sheet uses.
 * The time is read by the shared clock rule, so "0930" from the iPhone number pad counts as 09:30.
 */
export function parseWrittenInstant(value: string, now: Instant, date = "", dayZero?: Date): Instant | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (date !== "") {
    if (!dayZero) return null;
    const dated = instantFromDateAndTimeInputs(date, trimmed, dayZero);
    return dated === undefined || dated > now ? null : dated;
  }
  const minuteOfDay = minuteOfDayFromClockText(trimmed);
  if (minuteOfDay === undefined) return null;
  const dayOffset = ((now % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  const candidate = now - dayOffset + minuteOfDay;
  return candidate > now ? null : candidate;
}

/**
 * REQUIREMENTS. One place to read what each form is and what this prototype records for it. It
 * states nothing that the register or the engine does not already hold, and no Act period (owner,
 * 20 Oct 2026: the only due time is the one a person records from the form).
 */
export function RequirementsSheet({
  code,
  onCode,
  onClose,
}: {
  code: string | null;
  onCode: (code: string) => void;
  onClose: () => void;
}) {
  const current = CATALOGUE.find((entry) => entry.code === code) ?? CATALOGUE[0]!;
  const records = [
    ...(isOwnedLegalFormCode(current.code) ? ["Time written on the form"] : []),
    ...(receiptEventAccepts(current.code) ? ["Form received"] : []),
    ...(current.code === "1A" ? ["Examination, recorded on the emergency department screen"] : []),
  ];
  return (
    <Sheet
      open={code !== null}
      onClose={onClose}
      title="Form requirements"
      portal={false}
      testId="ward-legal-requirements"
      contentClassName={styles.wideSheet}
    >
      <div className={styles.reqBody}>
        <ul className={styles.reqList} aria-label="Forms">
          {CATALOGUE.map((entry) => (
            <li key={entry.id}>
              <button
                type="button"
                className={styles.reqItem}
                aria-pressed={entry.code === current.code}
                onClick={() => onCode(entry.code)}
              >
                <span className={styles.code}>{entry.code}</span>
                <span className={styles.reqTitle}>{entry.title}</span>
              </button>
            </li>
          ))}
        </ul>
        <section className={styles.reqDetail} aria-label={`Form ${current.code}`}>
          <span className={styles.eyebrow}>Form {current.code}</span>
          <h3 className={styles.reqHead}>{current.title}</h3>
          <p className={styles.note}>{current.tip}</p>
          <h4 className={styles.sectionHead}>Recorded in BedChart</h4>
          {records.length > 0 ? (
            <ul className={styles.checkList}>
              {records.map((label) => (
                <li key={label}>
                  <StatusGlyph tone="neutral" size={9} />
                  <span>{label}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className={styles.note}>Nothing is recorded for this form in BedChart yet.</p>
          )}
          <h4 className={styles.sectionHead}>Due time</h4>
          <p className={styles.note} data-testid="ward-legal-requirements-due">
            Only the end time recorded from the form is shown.
          </p>
        </section>
      </div>
    </Sheet>
  );
}

export type RecordDraft = { form: string; movement: string };

/** RECORD A FORM. Attaches a selectable MHA 2014 form to an open movement. */
export function RecordFormSheet({
  open,
  onClose,
  draft,
  onDraft,
  openMovements,
  labelOf,
  now = 0,
  recordUnavailable,
  onSaveForm,
  targetMovement,
  coordinator = false,
  replacesNote,
  portal = false,
}: {
  open: boolean;
  onClose: () => void;
  draft: RecordDraft;
  onDraft: (draft: RecordDraft) => void;
  openMovements: Movement[];
  labelOf: (movement: Movement) => string;
  now?: Instant;
  recordUnavailable?: string;
  /** True when accepted; a string is the refusal to show in the sheet; false is refused with no reason. */
  onSaveForm?: (input: {
    movementId: string;
    formCode: string;
    writtenAt: Instant;
    /** Finding 203: Metro or Country for a Form 1A, sent only when chosen. */
    region?: "metro" | "country";
    /** D-226: the coordinator's listed reason for a form refused after a Form 3E. */
    after3EReason?: After3EReason;
  }) => boolean | string | Promise<boolean | string>;
  /** The movement a patient record's "Record a form" link opened the sheet for (&record=1). */
  targetMovement?: string;
  /** D-226: the coordinator may record a form refused after a Form 3E with a listed reason. */
  coordinator?: boolean;
  /** Audit two #94: opened from the ED table, the form it would replace ("Replaces Form 3A."), shown above the foot. */
  replacesNote?: string;
  /** The sheet portals out of the page by default only where the host is not a table (the ED table's cell is). */
  portal?: boolean;
}) {
  // Bumped by Clear to remount the form's fields.
  const [formKey, setFormKey] = useState(0);
  // The engine's refusal of the last save, shown in the sheet with the typed values kept.
  const [saveRefusal, setSaveRefusal] = useState<string | null>(null);
  // Said once when choosing another movement clears a time typed for the one before.
  const [timeClearedNote, setTimeClearedNote] = useState(false);
  const [timeOnForm, setTimeOnForm] = useState("");
  const [dateOnForm, setDateOnForm] = useState("");
  // Text in the DD/MM/YYYY box that is not yet a real day. It never counts as blank (today).
  const [dateUnread, setDateUnread] = useState(false);
  // Finding 203 (27 Oct 2026): a Form 1A's region, as in the side panel. Opens blank, never guessed.
  const [region, setRegion] = useState<"" | "metro" | "country">("");
  const [saving, setSaving] = useState(false);
  // Counts presses of Save while something is missing; the error summary shows from the first.
  const [refusedSaves, setRefusedSaves] = useState(0);
  // A typed time that is not a real time (such as 2505) is named on the field once the person
  // leaves it, not only after a refused save (Josh's iPhone, 25 Oct 2026).
  const [timeLeft, setTimeLeft] = useState(false);
  const submissionVersion = useRef(0);
  const world = useOptionalWardFlowSelect("scenario", "sessionAdopted", "worldGeneration", "dayZero", "eventLog");
  const dayZero = world?.dayZero;
  const scenario = world?.scenario ?? "standard";
  const [storageKey] = useState(() =>
    sessionDraftKey(`${scenario}/${world?.worldGeneration ?? 0}`, "legal-record", "new"),
  );
  const { clearDraft, draftRestored, draftSaved } = useDirtyStateGuard({
    storageKey: world && !world.sessionAdopted ? undefined : storageKey,
    isDirty: !!timeOnForm || !!dateOnForm || dateUnread || !!draft.movement || !!region,
    value: JSON.stringify({ ...draft, timeOnForm, dateOnForm, region }),
    onRestore: (raw) => {
      try {
        const restored: unknown = JSON.parse(raw);
        if (
          !restored ||
          typeof restored !== "object" ||
          !("movement" in restored) ||
          typeof restored.movement !== "string" ||
          !("form" in restored) ||
          typeof restored.form !== "string" ||
          !("timeOnForm" in restored) ||
          typeof restored.timeOnForm !== "string"
        )
          return false;
        if (restored.movement && !openMovements.some((movement) => movement.id === restored.movement)) return false;
        // An unsent draft for another patient never replaces the movement the link asked for.
        if (targetMovement && restored.movement !== targetMovement) return false;
        onDraft({ movement: restored.movement, form: restored.form });
        setTimeOnForm(restored.timeOnForm);
        // A draft saved before the date field existed has no date: blank means today.
        setDateOnForm("dateOnForm" in restored && typeof restored.dateOnForm === "string" ? restored.dateOnForm : "");
        setRegion(
          restored.form === "1A" &&
            "region" in restored &&
            (restored.region === "metro" || restored.region === "country")
            ? restored.region
            : "",
        );
        return true;
      } catch {
        return false; /* A damaged form draft never becomes a legal record. */
      }
    },
  });
  const priorMovement = useRef(draft.movement);
  useEffect(() => {
    if (priorMovement.current && priorMovement.current !== draft.movement) {
      submissionVersion.current += 1;
      clearDraft();
      setTimeOnForm("");
      setDateOnForm("");
      setRegion("");
      setSaving(false);
    }
    priorMovement.current = draft.movement;
  }, [draft.movement, clearDraft]);
  // Redesign (Josh, 31 Oct 2026): the movement first, then the form from the paper, then its time.
  // A12-08 (Josh, 13 Nov 2026): focus starts on the box's heading, not the Movement select, so
  // Escape closes the box at once (the kit leaves Escape to a focused select).
  const headingFocus = useModalHeadingFocus("ward-legal-record");
  const baseId = useId();
  const parsedWrittenAt = parseWrittenInstant(timeOnForm, now, dayZero ? dateOnForm : "", dayZero);
  const selectedMovement = openMovements.find((movement) => movement.id === draft.movement);
  const colleague = useColleagueEntry(
    open && draft.movement ? draft.movement : null,
    legalFormEntry(selectedMovement, world?.eventLog ?? [], now),
  );
  // R-LEGAL-11 (Josh, 14 Nov 2026): a form after a recorded Form 3E warns here, never blocks (AK-L-14).
  const afterEndedOrder = afterEndedOrderWarning(selectedMovement, draft.form || undefined);
  // D-332 item 3: a different form replaces the end time in force; say so, never block.
  const earlierEndDropped = earlierEndTimeDroppedNote(selectedMovement, draft.form || undefined, now, dayZero);
  // D-226 (Josh, 14 Nov 2026): a continuation-type form after a Form 3E is refused; the coordinator
  // may record it with a listed reason.
  const [after3EReason, setAfter3EReason] = useState<After3EReason | "">("");
  // A reason belongs to one patient and one form: changing either, Clear, or a saved form
  // (which empties both) drops it, so it never carries over to the next record.
  const reasonDraftKey = `${draft.movement}/${draft.form}`;
  const [reasonFor, setReasonFor] = useState(reasonDraftKey);
  if (reasonFor !== reasonDraftKey) {
    setReasonFor(reasonDraftKey);
    setAfter3EReason("");
  }
  const after3E = !!draft.form && refusedAfter3E(selectedMovement, draft.form);
  // Keep the unsent synthetic draft on dismissal; explicit Clear or an accepted save removes it.
  const dismiss = onClose;
  const saveBlockReason =
    (saving ? "Saving form…" : undefined) ??
    recordUnavailable ??
    (!draft.movement
      ? "Choose a patient first."
      : !draft.form
        ? "Choose a form type first."
        : !isOwnedLegalFormCode(draft.form)
          ? `Form ${draft.form} written time is not recorded on this sheet.`
          : draft.form === "3C" && movementRefuses3C(selectedMovement)
            ? "Form 3C is refused when the person arrived on a Form 3D."
            : after3E && (!coordinator || !after3EReason)
              ? "Form 3E is recorded. Choose a reason first."
              : dateUnread
                ? "Enter the date written on the form as DD/MM/YYYY, or leave it blank for today."
                : parsedWrittenAt === null
                  ? dayZero && dateOnForm !== ""
                    ? "Enter the date and time written on the form, no later than now."
                    : "Enter the time written on the form, like 2:30 pm or 14:30, no later than now."
                  : undefined);
  const typeId = `${baseId}-legal-forms-new-instrument`;
  const movementId = `${baseId}-legal-forms-new-movement`;
  const timeId = `${baseId}-legal-forms-new-time`;
  const dateId = `${baseId}-legal-forms-new-date`;
  // Every missing answer at once, in field order, for the summary and the fields. A system reason
  // (saving, or this route cannot record) is not the person's to fix, so it stays on the button.
  const typeProblem = !draft.form
    ? "Choose a form type"
    : !isOwnedLegalFormCode(draft.form)
      ? `Form ${draft.form} written time is not recorded on this sheet`
      : draft.form === "3C" && movementRefuses3C(selectedMovement)
        ? "Form 3C is refused when the person arrived on a Form 3D"
        : null;
  const problems: ErrorSummaryItem[] =
    saving || recordUnavailable
      ? []
      : [
          ...(!draft.movement ? [{ id: movementId, text: "Choose a patient" }] : []),
          ...(typeProblem ? [{ id: typeId, text: typeProblem }] : []),
          ...(parsedWrittenAt === null
            ? [
                {
                  id: timeId,
                  text:
                    dayZero && dateOnForm !== ""
                      ? "Enter the date and time written on the form, no later than now"
                      : "Enter the time written on the form, like 2:30 pm or 14:30, no later than now",
                },
              ]
            : []),
          ...(dateUnread
            ? [{ id: dateId, text: "Enter the date written on the form as DD/MM/YYYY, or leave it blank for today" }]
            : []),
        ];
  const problemFor = (id: string) =>
    refusedSaves > 0 || (id === timeId && timeLeft && timeOnForm.trim() !== "")
      ? (problems.find((problem) => problem.id === id)?.text ?? null)
      : null;
  return (
    <Sheet
      open={open}
      onClose={dismiss}
      initialFocusRef={headingFocus}
      title="Record a form"
      description="Record the time written on the paper form"
      portal={portal}
      testId="ward-legal-record"
      footer={
        <div className={styles.recordFoot} data-own-leave="">
          <Button
            variant="ghost"
            onClick={() => {
              // Clear stays usable while a save is pending; submissionVersion keeps the newer draft.
              submissionVersion.current += 1;
              setSaving(false);
              clearDraft();
              onDraft({ form: "", movement: "" });
              setTimeOnForm("");
              setDateOnForm("");
              setDateUnread(false);
              setRegion("");
              setRefusedSaves(0);
              setSaveRefusal(null);
              setTimeClearedNote(false);
              setFormKey((key) => key + 1);
            }}
          >
            Clear
          </Button>
          <Button variant="ghost" onClick={dismiss}>
            Cancel
          </Button>
          <Button
            variant="pri"
            data-testid="ward-legal-forms-register-confirm"
            disabledReason={saveBlockReason}
            title={saveBlockReason}
            onUnavailablePress={() => {
              if (problems.length > 0) setRefusedSaves((count) => count + 1);
            }}
            onClick={() => {
              if (saveBlockReason || parsedWrittenAt === null) return;
              const owner = draftSessionVersion();
              const submission = ++submissionVersion.current;
              setSaving(true);
              setSaveRefusal(null);
              const finish = (answer: boolean | string) => {
                if (submission !== submissionVersion.current) return;
                // Release this request's spinner even if its session has ended. The owner fence
                // still prevents an old acceptance from clearing or closing a newer draft.
                setSaving(false);
                if (owner !== draftSessionVersion()) return;
                if (answer === true) {
                  clearDraft();
                  setTimeOnForm("");
                  setDateOnForm("");
                  setRegion("");
                  setRefusedSaves(0);
                  setTimeClearedNote(false);
                  onDraft({ form: "", movement: "" });
                  onClose();
                } else {
                  // Refused: the typed values stay, and the reason shows here, not only behind the sheet.
                  setSaveRefusal(
                    typeof answer === "string" && answer ? answer : "Not recorded. Check the form and try again.",
                  );
                }
              };
              try {
                const result =
                  onSaveForm?.({
                    movementId: draft.movement,
                    formCode: draft.form,
                    writtenAt: parsedWrittenAt,
                    ...(draft.form === "1A" && region ? { region } : {}),
                    ...(after3E && after3EReason ? { after3EReason } : {}),
                  }) ?? false;
                if (typeof result === "boolean" || typeof result === "string") finish(result);
                else void result.then(finish, () => finish(false));
              } catch {
                finish(false);
              }
            }}
          >
            {colleague ? REPLACE_LABEL : afterEndedOrder || after3E ? `Save Form ${draft.form} anyway` : "Record form"}
          </Button>
        </div>
      }
    >
      {!draftSaved ? <p role="status">Session recovery unavailable. This draft stays in memory in this tab.</p> : null}
      {draftRestored ? (
        <p role="status" className={styles.draftNote}>
          Draft restored · Clear removes it
        </p>
      ) : null}
      <div key={formKey} className={styles.recordForm}>
        {refusedSaves > 0 ? <ErrorSummary items={problems} action="before saving" focusKey={refusedSaves} /> : null}
        <ListPicker
          label="Patient"
          name="record-patient"
          id={movementId}
          placeholder="Name or UMRN"
          required
          disabled={saving}
          invalid={!!problemFor(movementId)}
          value={draft.movement || null}
          options={openMovements.map((movement) => ({ value: movement.id, label: labelOf(movement) }))}
          onChange={(next) => {
            const value = next ?? "";
            // A time typed before any patient was chosen is kept. Replacing a chosen patient
            // clears the time typed for them, and says so.
            const replacing = draft.movement !== "" && value !== draft.movement;
            if (replacing && (timeOnForm || dateOnForm)) {
              clearDraft();
              setTimeOnForm("");
              setDateOnForm("");
              setTimeClearedNote(true);
            } else setTimeClearedNote(false);
            // MR-13 (sitting, 26 Dec 2026): the form type belongs to the paper of the patient before.
            onDraft({ form: replacing ? "" : draft.form, movement: value });
          }}
        />
        {timeClearedNote ? (
          <p className={styles.note} role="status" data-testid="ward-legal-forms-time-cleared">
            Time cleared because the patient changed.
          </p>
        ) : null}
        <ListPicker
          label="Form type"
          name="record-form-type"
          id={typeId}
          // MHA forms are never prefilled: the form type is chosen from the paper every time.
          placeholder="Choose a form type"
          required
          disabled={saving}
          invalid={!!problemFor(typeId)}
          value={draft.form || null}
          options={RECORDABLE_LEGAL_FORMS.map((form) => recordFormOption(form.code))}
          onChange={(next) => onDraft({ ...draft, form: next ?? "" })}
        />
        {after3E ? (
          <After3EReasonField
            coordinator={coordinator}
            value={after3EReason}
            onChange={setAfter3EReason}
            testId="ward-legal-forms-after-3e-refused"
          />
        ) : null}
        {afterEndedOrder ? (
          <p className={styles.note} role="status" data-testid="ward-legal-forms-after-3e">
            {afterEndedOrder}
          </p>
        ) : null}
        {draft.form === "1A" ? (
          <Field label="Region" id={`${typeId}-region`}>
            <Select
              disabled={saving}
              value={region}
              onChange={(event) => setRegion(event.target.value as "" | "metro" | "country")}
              data-testid="ward-legal-forms-record-region"
            >
              <option value="">Choose metro or country</option>
              <option value="metro">Metro</option>
              <option value="country">Country</option>
            </Select>
          </Field>
        ) : null}
        <div className={styles.fieldPair}>
          <Field label="Time on form" hint="HH:MM or am/pm" id={timeId} error={problemFor(timeId)}>
            {/* The HH:MM placeholder says it is a typed time (24-hour or am/pm, D-254), so no clock icon. */}
            <TextInput
              placeholder="HH:MM or am/pm"
              inputMode="text"
              autoComplete="off"
              aria-required="true"
              disabled={saving}
              value={timeOnForm}
              onChange={(event) => setTimeOnForm(event.target.value)}
              onBlur={() => setTimeLeft(true)}
            />
          </Field>
          {dayZero ? (
            <Field
              label="Date on form"
              id={dateId}
              error={problemFor(dateId)}
              hint="DD/MM/YYYY"
              help={
                <>
                  Leave blank for today
                  <SrOnly>. Use it for a form written before midnight.</SrOnly>
                </>
              }
            >
              {/* The kit's typed DD/MM/YYYY box (bug list row 25), never the browser's date picker. */}
              <DateField
                data-testid="ward-legal-forms-new-date"
                disabled={saving}
                value={dateOnForm}
                onValueChange={setDateOnForm}
                onInput={(event) =>
                  setDateUnread(
                    parseTypedDate(event.currentTarget.value) === null && event.currentTarget.value.trim() !== "",
                  )
                }
              />
            </Field>
          ) : null}
        </div>
        {/* MR-13 (sitting, 26 Dec 2026): the day that will be recorded, before saving. */}
        {parsedWrittenAt !== null && dayZero && !dateUnread ? (
          <p className={styles.note} role="status" data-testid="ward-legal-forms-record-day">
            {`Written ${perthDayLabel(parsedWrittenAt, dayZero)}, ${typedClockParts(parsedWrittenAt, now, dayZero).clock}`}
          </p>
        ) : null}
        {/* Redesign: one line, so nobody reads a deadline into the time typed here (D5, D-70). */}
        <p className={asWritten.asWritten} data-testid="ward-legal-forms-record-as-written">
          Only the written time is recorded. No end time is calculated.
          {earlierEndDropped ? ` ${earlierEndDropped}` : null}
        </p>
        {replacesNote ? (
          <p className={styles.note} role="status" data-testid="ward-legal-forms-replaces">
            {replacesNote}
          </p>
        ) : null}
        {saveRefusal ? (
          <p className={styles.note} role="alert" data-testid="ward-legal-forms-record-refusal">
            {saveRefusal}
          </p>
        ) : null}
        <ColleagueEntryLine entry={colleague} now={now} />
      </div>
    </Sheet>
  );
}

/**
 * EXTEND RECORDED FORM. Records the extended expiry typed from the form (not legally checked). With no
 * end time recorded yet it is the same sheet for typing the first one, "Add the end time" (P-251).
 */
type ExtendSheetProps = {
  target: Movement | null;
  label: string;
  now: Instant;
  onClose: () => void;
  extendUnavailable?: string;
  onExtendForm: (movement: Movement, dueAt: Instant) => boolean | Promise<boolean>;
  /** The provider's day zero, so a typed expiry date resolves to its Perth day (Audit 24-6 TC-01). */
  dayZero?: Date;
};

export function ExtendSheet(props: ExtendSheetProps) {
  return <ExtendSheetContent key={props.target?.id ?? "closed"} {...props} />;
}

function ExtendSheetContent({
  target,
  label,
  now,
  onClose,
  extendUnavailable,
  onExtendForm,
  dayZero,
}: ExtendSheetProps) {
  const thresholds = useDueSoonThresholds();
  const baseId = useId();
  const standing = target ? clockStanding(target, now, thresholds) : "none";
  const [expiryState, setExpiryState] = useState<{
    targetId: string | undefined;
    value: string;
    date?: string;
  } | null>(null);
  const [saving, setSaving] = useState(false);
  const pending = useRef(false);
  const submissionVersion = useRef(0);
  useEffect(
    () => () => {
      submissionVersion.current += 1;
    },
    [],
  );
  const currentExpiry = expiryState && expiryState.targetId === target?.id ? expiryState : null;
  const expiryValue = currentExpiry?.value ?? "";
  const expiryDate = currentExpiry?.date ?? "";
  // Audit CS3-05 and TC2-01 (Josh, 26 Oct 2026, Part A 4): the date and time are both copied from
  // the form. Nothing is guessed from the time alone.
  const datedDueAt =
    expiryDate !== "" && dayZero
      ? (instantFromDateAndTimeInputs(expiryDate, expiryValue.trim(), dayZero) ?? null)
      : null;
  // Audit TC2-03: an extension earlier than the expiry already recorded is shown, not refused.
  // Audit H4 and M13e (14 Nov 2026): the expiry in force, through the one current legal position; a
  // form a person recorded as ended takes no extension, as the engine refuses.
  const targetPosition = currentLegalPosition(target ?? undefined);
  const currentDueAt = targetPosition.dueAt;
  const adding = currentDueAt === undefined;
  // An end time is recorded as typed even when already past, as the ED sheet does. The sheet asks to
  // check the date first (clinical sitting 26 Dec 2026, Q10).
  const parsedDueAt = target ? datedDueAt : null;
  const onceOnly = target ? onceOnlyExtensionWarning(target) : undefined;
  const shortens = parsedDueAt !== null && currentDueAt !== undefined && parsedDueAt < currentDueAt;
  const extendBlockReason =
    (saving ? (adding ? "Saving end time…" : "Saving extension…") : undefined) ??
    extendUnavailable ??
    (targetPosition.ended ? "This form is recorded as ended, so no extension can be added to it." : undefined) ??
    (parsedDueAt === null
      ? adding
        ? "Enter the end date and time written on the form."
        : "Enter the new end time date and time written on the form."
      : undefined);
  // Dismissing without saving drops the typed expiry, so it never greets the next patient's form.
  const dismiss = () => {
    if (pending.current) return;
    setExpiryState(null);
    onClose();
  };
  return (
    <Sheet
      open={target !== null}
      onClose={dismiss}
      title={adding ? "Add the end time" : "Extend recorded form"}
      description={adding ? "Type the end time written on the form" : "Record the extension from the form"}
      portal={false}
      testId="ward-legal-extend"
      footer={
        <div className={styles.sheetFoot}>
          <Button variant="ghost" onClick={dismiss}>
            Cancel
          </Button>
          <span className={styles.footSpacer} />
          <Button
            variant="pri"
            data-testid="ward-legal-forms-renew-confirm"
            disabledReason={extendBlockReason}
            title={extendBlockReason}
            onClick={() => {
              if (extendBlockReason || pending.current || !target || parsedDueAt === null) return;
              const owner = draftSessionVersion();
              const submission = ++submissionVersion.current;
              pending.current = true;
              setSaving(true);
              const finish = (accepted: boolean) => {
                if (submission !== submissionVersion.current) return;
                pending.current = false;
                setSaving(false);
                if (owner !== draftSessionVersion()) return;
                if (accepted) {
                  setExpiryState(null);
                  onClose();
                }
              };
              try {
                const result = onExtendForm(target, parsedDueAt);
                if (typeof result === "boolean") finish(result);
                else void result.then(finish, () => finish(false));
              } catch {
                finish(false);
              }
            }}
          >
            {adding ? "Save end time" : "Confirm extension"}
          </Button>
        </div>
      }
    >
      {target ? (
        <div className={styles.extendBody}>
          {currentDueAt !== undefined ? (
            <div className={styles.dueLine}>
              <Badge tone={STANDING_TONE[standing]}>{standingWord(standing, thresholds)}</Badge>
              {/* Legal times only as typed (31 Oct 2026): the typed time in words, never a countdown. */}
              <span className={styles.mono}>{typedTimeLine(currentDueAt, now, dayZero)}</span>
              <span className={styles.meta}>{target.legalForm ? legalFormName(target.legalForm) : ""}</span>
            </div>
          ) : null}
          {onceOnly ? (
            // H13: warns only. The extension can still be confirmed once the paper is checked.
            <p className={styles.note} role="status" data-testid="ward-legal-forms-renew-once-only">
              {onceOnly}
            </p>
          ) : null}
          <Field label="Target movement" id={`${baseId}-legal-forms-renew-movement`}>
            <TextInput locked readOnly value={label} />
          </Field>
          <div className={styles.fieldPair}>
            <Field
              label={adding ? "End date" : "New end date"}
              id={`${baseId}-legal-forms-renew-date`}
              hint="DD/MM/YYYY"
            >
              {/* The kit's typed DD/MM/YYYY box (bug list row 25), never the browser's date picker. */}
              <DateField
                data-testid="ward-legal-forms-renew-date"
                aria-required="true"
                disabled={saving}
                value={expiryDate}
                onValueChange={(date) => setExpiryState({ targetId: target.id, value: expiryValue, date })}
              />
            </Field>
            <Field
              label={adding ? "End time" : "New end time"}
              hint="HH:MM or am/pm"
              id={`${baseId}-legal-forms-renew-expiry`}
            >
              <TextInput
                data-testid="ward-legal-forms-renew-expiry"
                icon={Clock}
                placeholder="HH:MM or am/pm"
                inputMode="text"
                autoComplete="off"
                aria-required="true"
                disabled={saving}
                value={expiryValue}
                onChange={(event) =>
                  setExpiryState({ targetId: target.id, value: event.target.value, date: expiryDate })
                }
              />
            </Field>
          </div>
          {parsedDueAt !== null ? (
            // The resolved day is shown before Confirm records it.
            <p className={styles.note} role="status" data-testid="ward-legal-forms-renew-resolved">
              Records the {adding ? "" : "new "}end time as {typedClock(parsedDueAt, now, dayZero)}.
              {shortens && currentDueAt !== undefined
                ? ` This is earlier than the end time already recorded (${typedClock(currentDueAt, now, dayZero)}). Check the form.`
                : null}
            </p>
          ) : null}
          <CheckTheDate typedEnd={parsedDueAt ?? undefined} now={now} dayZero={dayZero} />
          <p className={styles.note}>BedChart does not notify the owner. Tell {target.owner} separately.</p>
        </div>
      ) : null}
    </Sheet>
  );
}

/** Who to tell, spelt out (REG-212): the sheet's title is where a reader meets the short forms. */
const tellName = (party: SupportNotificationParty) =>
  party === "carer"
    ? "the carer"
    : party === "mhas"
      ? "the Mental Health Advocacy Service"
      : "the personal support person";

/**
 * TELL PEOPLE. Either the queue for one party (the header's Tell PSP), or one move's carer, PSP
 * and MHAS checklist from PR #159. The checklist is the existing component; this sheet only
 * chooses which move it shows.
 */
export function TellSheet({
  open,
  party,
  subjects,
  subjectKey,
  onSubject,
  onClose,
  now,
}: {
  open: boolean;
  /** The queue's party, or null when the sheet opened straight on one move. */
  party: SupportNotificationParty | null;
  subjects: TellSubject[];
  subjectKey: string | null;
  onSubject: (key: string | null) => void;
  onClose: () => void;
  now: Instant;
}) {
  const subject = subjects.find((entry) => entry.key === subjectKey) ?? null;
  const queue = party ? subjects.filter((entry) => entry.missing.includes(party)) : [];
  const title = party && !subject ? `Tell ${tellName(party)}` : "Tell people";
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={title}
      description="Advisory only. Nothing is blocked."
      portal={false}
      testId="ward-legal-tell"
      // Audit four #42: the head's close is the way out; the foot shows only to step back to the list.
      footer={
        party && subject ? (
          <div className={styles.sheetFoot}>
            <Button variant="ghost" icon={ChevronLeft} onClick={() => onSubject(null)}>
              Back to the list
            </Button>
          </div>
        ) : undefined
      }
    >
      {subject ? (
        <div className={styles.tellBody}>
          <div className={styles.tellWho}>
            <strong>{subject.name}</strong>
            <span className={styles.meta}>
              <span className={styles.mono}>{subject.umrn}</span> ·{" "}
              {SUPPORT_NOTIFICATION_OCCASION_LABELS[subject.occasion]} · {subject.place} ·{" "}
              {formatInstantWithDay(subject.completedAt, now)}
            </span>
          </div>
          <SupportNotificationChecklist
            movementId={subject.occasion === "discharge" ? undefined : subject.movementId}
            admissionId={subject.occasion === "discharge" ? subject.admissionId : undefined}
            role="coordinator"
          />
        </div>
      ) : queue.length > 0 ? (
        <ul className={styles.queue} aria-label={title}>
          {queue.map((entry) => (
            <li key={entry.key} className={styles.queueRow}>
              <span className={styles.cellStack}>
                <span className={styles.name}>{entry.name}</span>
                <span className={styles.sub}>
                  <span className={styles.mono}>{entry.umrn}</span> ·{" "}
                  {SUPPORT_NOTIFICATION_OCCASION_LABELS[entry.occasion]} · {entry.place}
                </span>
              </span>
              <span className={cx(styles.sub, styles.mono)}>{formatInstantWithDay(entry.completedAt, now)}</span>
              <Button size="sm" variant="sec" onClick={() => onSubject(entry.key)}>
                Record
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className={styles.absent}>
          {party ? `Every move has a record for ${tellName(party)}.` : "Nothing to record."}
        </p>
      )}
    </Sheet>
  );
}

/** The label a movement carries in pickers: name, UMRN and its form. */
export function movementPickerLabel(name: string, umrn: string, movement: Movement): string {
  return `${name} (${umrn}), ${legalFormNowWords(movement) ?? "Voluntary"}`;
}

/** "3C · Continuation of detention", with the register's full title on a second line when longer. */
export function recordFormOption(code: string): { value: string; label: string; hint?: string } {
  const full = formTitleForCode(code);
  if (full === null) return { value: code, label: `Form ${code}` };
  const short = full.split(/\s(?:to|in)\s/u)[0] ?? full;
  return { value: code, label: `${code} · ${short}`, ...(short === full ? {} : { hint: full }) };
}
