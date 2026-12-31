"use client";

import { refusalReasonText } from "@/components/ward-management/ward-refusal-words";
import { FilePlusCorner, History, ListPlus, Lock, RotateCcw, UserPlus, UserRound, UsersRound, X } from "lucide-react";
import Link from "next/link";
import { ContextualBackLink } from "@/components/contextual-back-link";
import { hasMovedInWardFlow, markWardRouteReplace } from "@/components/ward-management/shell/ward-back";
import { useRouter } from "next/navigation";
import { type FormEvent, type KeyboardEvent, type MouseEvent, useEffect, useMemo, useRef, useState } from "react";
import { takeHandedOffPatientQuery } from "@/components/ward-management/search/patient-query-handoff";
import { useWardFlowClock, useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { calendarDateOf, perthIsoDay } from "@/components/ward-management/ward-clock";
import { latestDateOfBirth, patientRegistrationScope } from "@/components/ward-management/ward-patient-registration";
import { useRouteRole } from "@/components/ward-management/ward-role-gate";
import { useEffectiveWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { useWardRaise } from "@/components/ward-management/ward-flow-raise";
import type { WardCommandOutcome } from "@/components/ward-management/ward-shared-client";
import { SAVE_NOT_CONFIRMED } from "@/components/ward-management/ward-save-failure";
import { WARD_REFERRAL_INTAKE_HREF } from "@/components/ward-management/ward-nav";
import { edById } from "@/components/ward-management/ward-sites";
import {
  duplicateCandidates,
  duplicateCheckHasInput,
  DUPLICATE_MATCH_LABEL,
  formatDateOfBirth,
  NEAR_MATCH_MINIMUM_TERM_LENGTH,
  orderedDuplicateMatches,
  GENDERS,
  type Gender,
  UMRN_PLACEHOLDER_REFUSAL,
  UMRN_TO_ALLOCATE,
  umrnIsPlaceholder,
} from "@/components/ward-management/ward-patients";
import {
  DOUBLE_RECORD_NOTE,
  DOUBLE_RECORD_REFUSAL,
  DOUBLE_RECORD_TITLE,
  doubleRecordKey,
} from "@/components/ward-management/ward-double-record";
import { genderLabel } from "@/components/ward-management/ward-model-vocabulary";
import {
  Avatar,
  Badge,
  Button,
  buttonClass,
  Card,
  CardBody,
  CardHead,
  Checkbox,
  type ChoiceItem,
  cx,
  DateField,
  Field,
  Hero,
  Icon,
  LiveChip,
  PhoneHero,
  Segmented,
  StatusGlyph,
  TextInput,
  useIsPhone,
  useOptionalToast,
} from "@/components/wf";
import { realIdentifierWarning } from "../ward-real-identifier-guard";
import { useDirtyStateGuard } from "../use-dirty-state-guard";
import {
  AddPatientMoreDetails,
  EMPTY_EXTRAS,
  extrasEntered,
  ADD_PATIENT_FOLDS_ID,
  FOLD_IDS,
  filledExtras,
  INDIGENOUS_STATUS_UNANSWERED,
  type IndigenousStatusChoice,
  type PatientExtras,
  SEX_ITEMS,
  overLimitFieldLabel,
  SEX_UNCHOSEN,
  type SexChoice,
} from "./add-patient-sections";

import styles from "./add-patient.module.css";
import { UmrnOrGap } from "@/components/ward-management/patient-umrn";
import { WardPrototypeFooter } from "@/components/ward-management/shell/ward-prototype-footer";
import { patientHref } from "@/components/ward-management/shell/ward-facade";
import { encodeRecordAddress } from "@/components/ward-management/shell/ward-record-address";
import { triageHrefFor } from "@/components/ward-management/triage-href";
import {
  SHARED_REFRESH_MS,
  SLOW_SAVE_NOTE_MS,
  UNDO_TOAST_MS,
} from "@/components/ward-management/ward-operational-defaults";
import { UmrnSymbolWarning } from "@/components/ward-management/umrn-symbol-warning";

/**
 * ADD A PATIENT (v6, AddPatient.png). No hero: a slim bar with the way back and the synthetic-record
 * marker, then the Identity card only (D-77 change 6: address, facility and intake belong to the referral
 * or the movement, not the person), and one foot with Reset and the single primary, Add patient. The live
 * duplicate check runs inside the Identity card; the right column carries the latest records. Adding
 * opens the new patient's page.
 *
 * Owner Rule D4: an unconnected control says exactly "Not wired in this prototype." Print and Save
 * draft only ever said that, so they are hidden until they work (overall review, 20 Oct 2026).
 * Owner Rule D5: legal status shows form names only, never Mental Health Act section numbers, and
 * no legal time limit is computed here.
 *
 * REDESIGN (mock-up, 30 Oct 2026): the duplicate check sits under the identity fields, inside the
 * Identity card, and runs as you type; before anything is typed it is one quiet line, not a panel.
 * Unavailable finish buttons are greyed, not dashed, with "Needed: ..." beside them. The right
 * column keeps Recently added. Names in the duplicate check read surname first (D-83).
 *
 * RF7 (Josh, 3 Nov 2026): an administrative page. Core details at the top (surname first, then
 * given name, date of birth, UMRN, recorded sex, gender and suburb), with the duplicate check
 * inside; folded sections underneath for everything else (`add-patient-sections.tsx`), so a phone
 * can add every detail too. Only the four identity fields are required. The foot sticks on a larger
 * screen, and the head carries a plain Cancel back to the page it was opened from (Patient search when
 * there is none), behind the leave confirm.
 */

type PatientDraft = {
  umrn: string;
  givenName: string;
  familyName: string;
  dateOfBirth: string;
};

const REQUIRED_FIELDS: readonly {
  readonly key: keyof PatientDraft;
  readonly name: string;
}[] = [
  { key: "familyName", name: "Family name" },
  { key: "givenName", name: "Given name" },
  { key: "dateOfBirth", name: "Date of birth" },
  { key: "umrn", name: "Record number" },
];

/**
 * DA-12 (design audit, Josh, 19 Oct 2026): the required fields in the order they appear, with the
 * control each one marks and the line it shows after a submit with it still blank. The first blank
 * one takes focus.
 */
const REQUIRED_CONTROLS: readonly {
  readonly key: keyof PatientDraft;
  readonly id: string;
  readonly missing: string;
}[] = [
  { key: "familyName", id: "ward-add-patient-family-name", missing: "Enter the family name." },
  { key: "givenName", id: "ward-add-patient-given-name", missing: "Enter the given name." },
  { key: "dateOfBirth", id: "ward-add-patient-date-of-birth", missing: "Enter the date of birth." },
  { key: "umrn", id: "ward-add-patient-umrn", missing: "Enter the UMRN." },
];

/** The UMRN as the saved line reads it: the number, or the gap a UMRN to allocate leaves (FLOW-17). */
function formatUmrnShort(umrn: string): string {
  return umrn.trim() ? umrn : UMRN_TO_ALLOCATE;
}

/**
 * The record a save added: its UMRN, or (FLOW-17) for a UMRN to allocate, a blank one with the
 * names typed, since a blank UMRN matches nothing on its own.
 */
function isSubmittedRecord(
  patient: { umrn: string; givenName: string; familyName: string },
  prior: { umrn: string; givenName: string; familyName: string },
): boolean {
  const umrn = prior.umrn.trim().toLowerCase();
  if (patient.umrn.trim().toLowerCase() !== umrn) return false;
  return umrn !== "" || (patient.givenName === prior.givenName && patient.familyName === prior.familyName);
}

/** The refusal for a record number that is already on file, naming the existing record's UMRN. */
function duplicateUmrnRefusal(umrn: string): string {
  return `Patient could not be added. UMRN ${umrn} already belongs to an existing record. Open that record instead of adding a second one.`;
}

function initialDraft(prefillGivenName = ""): PatientDraft {
  return {
    umrn: "",
    givenName: prefillGivenName,
    familyName: "",
    dateOfBirth: "",
  };
}

/**
 * FLOW-17 (D-441 item 5, Josh, 14 Dec 2026, mock-up first): with "Allocate UMRN later" ticked the
 * UMRN is not asked for, and the person is added with it blank, to be filled from their record.
 */
function isBlank(draft: PatientDraft, key: keyof PatientDraft, umrnLater: boolean): boolean {
  return !(key === "umrn" && umrnLater) && draft[key].trim() === "";
}

function unansweredFieldNames(draft: PatientDraft, umrnLater = false): string[] {
  return REQUIRED_FIELDS.filter((field) => isBlank(draft, field.key, umrnLater)).map((field) => field.name);
}

function answeredDraft(draft: PatientDraft, umrnLater = false): PatientDraft | undefined {
  const umrn = umrnLater ? "" : draft.umrn.trim();
  const givenName = draft.givenName.trim();
  const familyName = draft.familyName.trim();
  const dateOfBirth = draft.dateOfBirth.trim();
  if ((umrn === "" && !umrnLater) || givenName === "" || familyName === "" || dateOfBirth === "") return undefined;
  return { umrn, givenName, familyName, dateOfBirth };
}

const UNAVAILABLE_REASON_ID = "ward-add-patient-unavailable-reason";

/** The words for each blank required field, in the order the fields appear. */
const NEEDED_WORDS: Record<keyof PatientDraft, string> = {
  umrn: "UMRN",
  dateOfBirth: "date of birth",
  givenName: "given name",
  familyName: "family name",
};

/** "Family and given name, date of birth, UMRN": what is still blank, in field order. */
function neededLine(draft: PatientDraft, umrnLater = false): string {
  const blank = REQUIRED_CONTROLS.filter((control) => isBlank(draft, control.key, umrnLater)).map(
    (control) => control.key,
  );
  const bothNames = blank.includes("givenName") && blank.includes("familyName");
  return blank
    .filter((key) => !(bothNames && key === "givenName"))
    .map((key) => (bothNames && key === "familyName" ? "family and given name" : NEEDED_WORDS[key]))
    .join(", ");
}
const GENDER_NOT_RECORDED = "not-recorded" as const;
/** D-341 (3 Dec 2026): Gender opens on "Not recorded", which saves as no gender (the key absent). */
type GenderChoice = Gender | typeof GENDER_NOT_RECORDED;

const GENDER_ITEMS: ChoiceItem<GenderChoice>[] = [
  ...GENDERS.map((gender) => ({ id: gender, label: genderLabel(gender) })),
  { id: GENDER_NOT_RECORDED, label: "Not recorded" },
];

/**
 * Names and suburbs have no hard cap (Josh, 5 Nov 2026): only Mental Health Act 2014 legal and
 * safety fields block. A value over LONG_TEXT_WARNING characters, typed, pasted or carried in from
 * search, shows a plain warning under the field and still saves.
 */
const LONG_TEXT_WARNING = 100;

function isLongText(value: string) {
  return value.trim().length > LONG_TEXT_WARNING;
}

function longTextWarning(value: string, what: "name" | "suburb") {
  if (!isLongText(value)) return undefined;
  return (
    <span>
      <StatusGlyph tone="warning" size={9} /> Long {what}. Check it is right.
    </span>
  );
}

function hasNumber(value: string) {
  return /\p{Nd}/u.test(value);
}

/** REG-238: a number in a name is said, never blocked, like a long one. */
function nameWarning(value: string) {
  if (isLongText(value) || !hasNumber(value)) return longTextWarning(value, "name");
  return (
    <span>
      <StatusGlyph tone="warning" size={9} /> Name contains a number. Check it is right.
    </span>
  );
}

const SAVED_NAME_LENGTH = 40;

/** The name in a saved message: surname first, each part cut short so the message stays one line or two. */
function savedName(patient: { familyName: string; givenName: string }): string {
  return [patient.familyName, patient.givenName]
    .map((part) => (part.length > SAVED_NAME_LENGTH ? `${part.slice(0, SAVED_NAME_LENGTH - 1).trimEnd()}…` : part))
    .join(", ");
}

/** REG-189: Cancel's place in history is asked about once, by the step back itself. */
const cancelStepsBack = (anchor: HTMLAnchorElement) =>
  anchor.dataset.testid === "ward-add-patient-cancel" && hasMovedInWardFlow();

const RECENT_RECORDS_SHOWN = 7;

/** What the add buttons go on to: the record, a referral, or (from Start a triage) a triage. */
type AddIntent = "profile" | "refer" | "triage";

const NEXT_STEP_WORDS = {
  refer: { label: "Add and start referral", pending: "Starting referral..." },
  triage: { label: "Add and start triage", pending: "Starting triage..." },
} as const;

/**
 * 13 Dec 2026 audit: opened from Start a triage (`?then=triage`), the filled button adds
 * the person and opens their triage, in place of starting a referral.
 */
export function AddPatientForm({ startTriage = false }: { startTriage?: boolean } = {}) {
  const { patients, worldGeneration, dayZero } = useWardFlowSelect("patients", "worldGeneration", "dayZero");
  const now = useWardFlowClock();
  // TC2-10: a birth date is checked against the demo's own day, not the computer's date.
  const demoToday = perthIsoDay(calendarDateOf(now, dayZero));
  // RC 2.6 (F-113): and against the engine's own bound (`latestDateOfBirth`), which is the earlier
  // of the demo day and the real Perth day, so the form never accepts a date the engine refuses.
  const latestBirthDay = latestDateOfBirth(new Date(), demoToday);
  const role = useRouteRole();
  const access = useEffectiveWardAccess();
  // A ward adds a patient in its own name, registered to its own ward (role access plan v2, D-80).
  const raise = useWardRaise(role);
  const registrationScope = patientRegistrationScope(access.scope);
  // Smart features idea 9 (19 Oct 2026): an ED desk presents at its own ED unless someone picks another.
  const deskEdId = access.scope.kind === "ed" ? access.scope.edId : undefined;
  // Read the site from the ED directory so every ED desk, KEMH and PCH included, carries its own ED.
  const deskEdSiteCode = deskEdId ? (edById(deskEdId)?.siteCode ?? "") : "";
  const registrationUnavailable =
    access.scope.kind === "ward" && !registrationScope
      ? "Your desk holds more than one ward. Open one ward's page and start the referral there."
      : undefined;
  const router = useRouter();

  const [handoff] = useState(() => takeHandedOffPatientQuery());
  const carriedSearch = handoff?.assignTo === "carried" ? handoff.text : "";
  const [assignedSearch, setAssignedSearch] = useState<string | null>(null);

  const [draft, setDraft] = useState<PatientDraft>(() =>
    initialDraft(handoff?.assignTo === "given-name" ? handoff.text : ""),
  );
  // Keep unfinished typing in memory too: the normalised date is empty until it is a real day.
  const [dateOfBirthText, setDateOfBirthText] = useState("");
  // FLOW-17 (D-441 item 5): the UMRN is to be allocated later.
  const [umrnLater, setUmrnLater] = useState(false);

  const [genderChoice, setGenderChoice] = useState<GenderChoice>(GENDER_NOT_RECORDED);
  const [indigenousStatus, setIndigenousStatus] = useState<IndigenousStatusChoice>(INDIGENOUS_STATUS_UNANSWERED);
  const [sexChoice, setSexChoice] = useState<SexChoice>(SEX_UNCHOSEN);
  // RF7: suburb and the folded sections' typed details, all optional.
  const [extras, setExtras] = useState<PatientExtras>(EMPTY_EXTRAS);
  // Note 3: which optional folds are open. All start closed, so the page opens on the four fields.
  const [openFolds, setOpenFolds] = useState<ReadonlySet<string>>(() => new Set());
  const allFoldsOpen = FOLD_IDS.every((id) => openFolds.has(id));
  // A reset also clears a half-typed birth date, which the draft (YYYY-MM-DD or "") cannot see.
  const [dateBoxGeneration, setDateBoxGeneration] = useState(0);

  const [lastRejection, setLastRejection] = useState<string | undefined>(undefined);
  const [attemptedSubmit, setAttemptedSubmit] = useState(false);
  /** The UMRN of an existing record a save was refused for, so the UMRN field can say so. */
  const [duplicateUmrn, setDuplicateUmrn] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  // REG-150: the records as they stood when Add was pressed, so the record being saved is never its own duplicate.
  const [recordsAtSubmit, setRecordsAtSubmit] = useState<typeof patients | null>(null);
  // #817: a shared save can wait on a slow server. Past a few seconds, say it is still saving, so
  // the wait does not look stalled and the patient is not added a second time.
  const [slowSave, setSlowSave] = useState(false);
  useEffect(() => {
    if (!isSubmitting) return;
    const timer = window.setTimeout(() => setSlowSave(true), SLOW_SAVE_NOTE_MS);
    return () => {
      window.clearTimeout(timer);
      setSlowSave(false);
    };
  }, [isSubmitting]);
  const toast = useOptionalToast();
  /**
   * Audit 24-7 (CT-08): the "Form cleared" toast lives in the layout and outlives this form, but its
   * Undo can only refill this form. Once the form has gone the toast is closed, so no Undo is offered
   * that cannot work.
   */
  const resetToastRef = useRef<{ id: string; dismiss: (id: string) => void } | null>(null);
  useEffect(
    () => () => {
      const open = resetToastRef.current;
      resetToastRef.current = null;
      if (open) open.dismiss(open.id);
    },
    [],
  );
  /*
   * v10 Add a patient, Phone. shell-7 (Josh, 13 Oct 2026): the identity form and its duplicate
   * check show straight away; the "needs a larger screen" landing is gone. RF7 (3 Nov 2026): the
   * folded sections replace the "On a larger screen" sheet, so a phone can add every detail too.
   */
  const isPhone = useIsPhone();
  /*
   * Search and forms review (31 Oct 2026): on a larger screen the cursor starts in the first empty
   * identity field, so typing can begin at once. A phone keeps the page still, as the keyboard
   * would cover the form, and nothing moves focus already placed elsewhere.
   */
  useEffect(() => {
    if (isPhone) return;
    const active = document.activeElement;
    if (active && active !== document.body) return;
    const first = (["family-name", "given-name", "date-of-birth", "umrn"] as const).find((field) => {
      const input = document.getElementById(`ward-add-patient-${field}`);
      return input instanceof HTMLInputElement && input.value === "";
    });
    if (first) document.getElementById(`ward-add-patient-${first}`)?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- Only once, on open (`isPhone` as first rendered): later renders never take the cursor away from where someone put it.
  }, []);
  const priorSubmissionRef = useRef<{
    patients: typeof patients;
    umrn: string;
    /** Typed identity, echoed when an accepted shared save stays outside this desk's view. */
    givenName: string;
    familyName: string;
    /** The command went to the shared workspace (it settled asynchronously). */
    shared?: boolean;
    /** Retry must finish this same command before another registration can be sent. */
    unconfirmed?: WardCommandOutcome;
    /** The form as submitted; edits made while waiting are kept when the save finishes. */
    form: ReturnType<typeof formSnapshot>;
    generation: number;
    intent: AddIntent;
    /** The desk's own ED, so a referral started here comes from that ED. */
    edSiteCode: string;
  } | null>(null);
  const [acceptedSubmission, setAcceptedSubmission] = useState<typeof priorSubmissionRef.current>(null);
  const [savedOutsideView, setSavedOutsideView] = useState<string | null>(null);
  /** An accepted shared save finished without its record; a late snapshot can still open it. */
  const lateSubmissionRef = useRef<typeof priorSubmissionRef.current>(null);
  useEffect(
    () => () => {
      priorSubmissionRef.current = null;
    },
    [],
  );
  // Retire a submission from an earlier workspace in a committed effect, never during render: an
  // abandoned render would keep the ref change but drop the state updates, leaving the form locked.
  useEffect(() => {
    const prior = priorSubmissionRef.current;
    if (!prior || prior.generation === worldGeneration) return;
    priorSubmissionRef.current = null;
    setAcceptedSubmission(null);
    setLastRejection(
      "The workspace changed before this patient was confirmed. Check the patient list. If they are not there, add them again.",
    );
    setIsSubmitting(false);
  }, [worldGeneration]);
  const submitIntentRef = useRef<AddIntent>("profile");
  const [submitIntent, setSubmitIntent] = useState<AddIntent>("profile");
  const nextIntent: Exclude<AddIntent, "profile"> = startTriage ? "triage" : "refer";

  const identityChanged =
    draft.umrn.trim().length > 0 ||
    draft.givenName.trim().length > 0 ||
    draft.familyName.trim().length > 0 ||
    draft.dateOfBirth.trim().length > 0 ||
    dateOfBirthText.length > 0 ||
    umrnLater ||
    genderChoice !== GENDER_NOT_RECORDED ||
    sexChoice !== SEX_UNCHOSEN ||
    extras.suburb.trim().length > 0;
  const moreChanged = indigenousStatus !== INDIGENOUS_STATUS_UNANSWERED || extrasEntered({ ...extras, suburb: "" });
  const isDirty = identityChanged || moreChanged;

  /** Everything Reset clears, so Undo can put every field back (v10 acceptance check). */
  const formSnapshot = () => ({
    draft,
    umrnLater,
    dateOfBirthText,
    genderChoice,
    sexChoice,
    indigenousStatus,
    extras,
  });
  useDirtyStateGuard({
    isDirty:
      Boolean(priorSubmissionRef.current?.unconfirmed) ||
      (isDirty &&
        (!isSubmitting || JSON.stringify(formSnapshot()) !== JSON.stringify(priorSubmissionRef.current?.form))),
    confirmMessage: "Your new patient is not saved.",
    skipAnchor: cancelStepsBack,
  });
  const restoreSnapshot = (snap: ReturnType<typeof formSnapshot>) => {
    setDraft(snap.draft);
    setUmrnLater(snap.umrnLater);
    setDateOfBirthText(snap.dateOfBirthText);
    setGenderChoice(snap.genderChoice);
    setSexChoice(snap.sexChoice);
    setIndigenousStatus(snap.indigenousStatus);
    setExtras(snap.extras);
  };

  const performReset = () => {
    if (isDirty && toast) {
      const snap = formSnapshot();
      const id = toast.push({
        tone: "info",
        title: "Form cleared",
        body: "Nothing was saved to the record.",
        undo: {
          durationMs: UNDO_TOAST_MS,
          onUndo: () => {
            if (resetToastRef.current?.id === id) resetToastRef.current = null;
            restoreSnapshot(snap);
          },
          onExpire: () => {
            if (resetToastRef.current?.id === id) resetToastRef.current = null;
          },
        },
      });
      resetToastRef.current = { id, dismiss: toast.dismiss };
    }
    clearForm();
  };

  function finishSubmission() {
    setAttemptedSubmit(false);
    setDuplicateUmrn(null);
    setLastRejection(undefined);
    setIsSubmitting(false);
    priorSubmissionRef.current = null;
    setAcceptedSubmission(null);
    submitIntentRef.current = "profile";
    setSubmitIntent("profile");
  }

  function clearForm() {
    setSavedOutsideView(null);
    lateSubmissionRef.current = null;
    setDraft(initialDraft());
    setUmrnLater(false);
    setDateOfBirthText("");
    setGenderChoice(GENDER_NOT_RECORDED);
    setSexChoice(SEX_UNCHOSEN);
    setExtras(EMPTY_EXTRAS);
    setDateBoxGeneration((generation) => generation + 1);
    setIndigenousStatus(INDIGENOUS_STATUS_UNANSWERED);
    setAssignedSearch(null);
    finishSubmission();
  }

  // REG-44: a birth date after today is not an answer, so the count, the buttons and the needed line
  // all read it as still to do.
  const bornAfterToday = draft.dateOfBirth > latestBirthDay;
  const usable = bornAfterToday ? { ...draft, dateOfBirth: "" } : draft;
  const answered = answeredDraft(usable, umrnLater);
  const outstanding = unansweredFieldNames(usable, umrnLater);
  const answeredCount = REQUIRED_FIELDS.length - outstanding.length;

  const checkedAgainst = isSubmitting && recordsAtSubmit ? recordsAtSubmit : patients;
  const candidates = useMemo(() => duplicateCandidates(checkedAgainst, draft), [checkedAgainst, draft]);
  const doubleRecordWarnedRef = useRef<string | null>(null);

  const hasCheckedAnything = duplicateCheckHasInput(draft);

  const matches = useMemo(() => orderedDuplicateMatches(candidates), [candidates]);
  const nearMatches = candidates.nearSpelling;
  const foundSomething = matches.length > 0;

  // Q32 (audit two): the list shows only records saved from this page, as "Just added".
  const [justAddedIds, setJustAddedIds] = useState<string[]>([]);
  const recentRecords = useMemo(
    () =>
      patients
        .filter((patient) => justAddedIds.includes(patient.id))
        .slice(-RECENT_RECORDS_SHOWN)
        .reverse(),
    [patients, justAddedIds],
  );

  /** The new record from an accepted save, once a snapshot brings it. */
  const findAdded = (prior: NonNullable<typeof priorSubmissionRef.current>) => {
    const priorIds = new Set(prior.patients.map((patient) => patient.id));
    return patients.find((patient) => !priorIds.has(patient.id) && isSubmittedRecord(patient, prior));
  };

  useEffect(() => {
    const late = lateSubmissionRef.current;
    const prior = late ?? acceptedSubmission;
    if (!prior || (!late && priorSubmissionRef.current !== prior)) return;
    if (prior.generation !== worldGeneration) {
      lateSubmissionRef.current = null;
      return;
    }
    const added = findAdded(prior);
    // A shared command can settle before its snapshot arrives. Only its own accepted identity counts.
    if (!added) return;
    setJustAddedIds((ids) => (ids.includes(added.id) ? ids : [...ids, added.id]));
    priorSubmissionRef.current = null;
    lateSubmissionRef.current = null;
    if (late ? isDirty : JSON.stringify(formSnapshot()) !== JSON.stringify(prior.form)) {
      // New typing is outside the accepted command, including edits made before its record arrived.
      finishSubmission();
      setSavedOutsideView(`${savedName(added)} added, ${formatUmrnShort(added.umrn)}. It is now in Recent records.`);
      return;
    }
    setSavedOutsideView(null);
    // shell-24 (13 Oct 2026): say the save worked. The toast outlives the page change. A late
    // record already had its "added" toast when the wait ended, so it only says it is opening.
    toast?.push(
      late
        ? {
            tone: "info",
            title: `${savedName(added)}, ${formatUmrnShort(added.umrn)}: record now available`,
          }
        : {
            tone: "success",
            title: `${savedName(added)} added, ${formatUmrnShort(added.umrn)}`,
            // P143 (Josh, 8:57 PM): refer path only; in-app move, as a reload drops a demo-mode record.
            ...(prior.intent !== "profile"
              ? { nextStep: { label: "Patient page", onNextStep: () => router.push(patientHref(added.id)) } }
              : {
                  // a new record is on no board until something brings them in; say so and
                  // offer the next step there and then.
                  body: deskEdId
                    ? "Not on a board yet. If they are here, choose Add to my ED now on this page."
                    : "Not on a board yet. Start a referral to add this presentation.",
                  nextStep: {
                    label: "Start referral",
                    onNextStep: () =>
                      router.push(
                        `${WARD_REFERRAL_INTAKE_HREF}?${new URLSearchParams({ new: "1", patientId: encodeRecordAddress(added.id) }).toString()}`,
                      ),
                  },
                }),
          },
    );
    if (prior.intent === "triage") {
      submitIntentRef.current = "profile";
      router.push(triageHrefFor(added.id));
      return;
    }
    if (prior.intent === "refer") {
      submitIntentRef.current = "profile";
      const params = new URLSearchParams();
      params.set("new", "1");
      params.set("patientId", encodeRecordAddress(added.id));
      const siteCode = prior.edSiteCode;
      if (siteCode) {
        params.set("site", siteCode);
        // The site is an emergency department, so the referral comes from that ED, not a community service.
        params.set("source", "ed");
      }
      router.push(`${WARD_REFERRAL_INTAKE_HREF}?${params.toString()}`);
      return;
    }
    router.push(patientHref(added.id));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `findAdded` reads `patients`, which is listed; `findAdded` and `formSnapshot` are new each render and read this render's form.
  }, [acceptedSubmission, patients, worldGeneration, router, toast, isDirty]);

  // Latest values for the outside-view timer, which must not restart on every snapshot.
  const latestRef = useRef({ patients, form: formSnapshot() });
  useEffect(() => {
    latestRef.current = { patients, form: formSnapshot() };
  });

  useEffect(() => {
    const prior = acceptedSubmission;
    if (!prior?.shared || priorSubmissionRef.current !== prior || prior.generation !== worldGeneration)
      return undefined;
    // A scoped desk never receives a standalone record it cannot see (no stay, referral or grant),
    // so its snapshot never brings the record. After one short wait per accepted save, finish on
    // the accepted outcome: echo only what was typed and stay here (Grok Bot for the owner, 18 Oct
    // 2026 15:58 AWST; no access is widened). A record that arrives later still opens.
    const timer = window.setTimeout(() => {
      if (priorSubmissionRef.current !== prior) return;
      const priorIds = new Set(prior.patients.map((patient) => patient.id));
      const arrived = latestRef.current.patients.some(
        (patient) => !priorIds.has(patient.id) && isSubmittedRecord(patient, prior),
      );
      if (arrived) return;
      const saved = `${savedName(prior)} added, ${formatUmrnShort(prior.umrn)}`;
      const note = "Saved. The record is outside this desk's view, so it does not open here.";
      // Clear only the submitted draft; anything typed during the wait is kept.
      if (JSON.stringify(latestRef.current.form) === JSON.stringify(prior.form)) clearForm();
      else finishSubmission();
      lateSubmissionRef.current = prior;
      setSavedOutsideView(`${saved}. ${note}`);
      toast?.push({ tone: "success", title: saved, body: note });
    }, SHARED_REFRESH_MS);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `clearForm` and `finishSubmission` only set state; the timer starts once per accepted save.
  }, [acceptedSubmission, worldGeneration, toast]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting || priorSubmissionRef.current?.generation === worldGeneration) return;
    if (registrationUnavailable) {
      setLastRejection(registrationUnavailable);
      return;
    }
    if (!answered) {
      showMissingFields();
      return;
    }
    if (!umrnLater && umrnIsPlaceholder(answered.umrn)) {
      setAttemptedSubmit(true);
      document.getElementById("ward-add-patient-umrn")?.focus();
      return;
    }
    setIsSubmitting(true);
    setRecordsAtSubmit(patients);
    setLastRejection(undefined);
    setSavedOutsideView(null);
    lateSubmissionRef.current = null;
    const submission: NonNullable<typeof priorSubmissionRef.current> = {
      patients,
      umrn: answered.umrn,
      givenName: answered.givenName,
      familyName: answered.familyName,
      generation: worldGeneration,
      intent: submitIntentRef.current,
      edSiteCode: deskEdSiteCode,
      form: formSnapshot(),
    };
    priorSubmissionRef.current = submission;
    setAcceptedSubmission(null);
    const refuse = (message?: string) => {
      if (message?.includes(DOUBLE_RECORD_REFUSAL)) doubleRecordWarnedRef.current = doubleRecordKey(answered);
      if (priorSubmissionRef.current !== submission) return;
      priorSubmissionRef.current = null;
      // DA-12: a refusal for a record number already on file names that record's UMRN, but only a
      // record this desk can already see; anything else keeps the general refusal.
      const umrnKey = submission.umrn.trim().toLowerCase();
      // FLOW-17: a UMRN to allocate is no record number, so it never names another record.
      const existing =
        umrnKey === ""
          ? undefined
          : [...latestRef.current.patients, ...submission.patients].find(
              (patient) => patient.umrn.trim().toLowerCase() === umrnKey,
            );
      if (existing) {
        setDuplicateUmrn(existing.umrn.trim());
        setLastRejection(duplicateUmrnRefusal(existing.umrn.trim()));
        document.getElementById("ward-add-patient-umrn")?.focus();
      } else {
        const tooLong = overLimitFieldLabel(submission.form.extras);
        setLastRejection(
          tooLong
            ? `${tooLong} is too long. Shorten it and add again.`
            : message
              ? refusalReasonText(message)
              : "Patient could not be added. Check the identity details and existing records.",
        );
      }
      setIsSubmitting(false);
    };
    try {
      const completion = raise("ADD_PATIENT", {
        registrationScope,
        umrn: answered.umrn,
        ...(umrnLater ? { umrnToAllocate: true as const } : {}),
        // Q28c: only when this person was shown the match, here or by the engine a moment ago.
        ...(candidates.sameNameSameBirthDate.length > 0 || doubleRecordWarnedRef.current === doubleRecordKey(answered)
          ? { doubleRecordChecked: true as const }
          : {}),
        givenName: answered.givenName,
        familyName: answered.familyName,
        dateOfBirth: answered.dateOfBirth,
        demoToday,
        ...(genderChoice === GENDER_NOT_RECORDED ? {} : { gender: genderChoice }),
        ...(sexChoice === SEX_UNCHOSEN || sexChoice === "Not recorded" ? {} : { sex: sexChoice }),
        ...filledExtras(extras),
        ...(indigenousStatus === INDIGENOUS_STATUS_UNANSWERED
          ? {}
          : { aboriginalOrTorresStraitIslanderStatus: indigenousStatus }),
      });
      const settle = (outcome: WardCommandOutcome | void) => {
        if (priorSubmissionRef.current !== submission) return;
        if (submission.unconfirmed?.isCurrent?.() === false || outcome?.isCurrent?.() === false) {
          finishSubmission();
          setLastRejection("The workspace changed. Check the patient list before trying again.");
          return;
        }
        if (outcome?.status === "failed" && (outcome.confirmation || submission.unconfirmed)) {
          setLastRejection(outcome.message ?? SAVE_NOT_CONFIRMED);
          if (submission.unconfirmed || !outcome.confirmation) return;
          submission.unconfirmed = outcome;
          void outcome.confirmation.then(
            (confirmed) => {
              if (confirmed.commandId === outcome.commandId) settle(confirmed);
            },
            () => {
              // A lost confirmation leaves the original command's outcome uncertain. Unlock the form
              // (answers kept) and say so, rather than leaving it submitting with Reset disabled.
              if (priorSubmissionRef.current !== submission) return;
              finishSubmission();
              setLastRejection(
                "This patient could not be confirmed as added. Check the patient list. If they are not there, add them again.",
              );
            },
          );
          return;
        }
        if (outcome?.status !== "accepted") return refuse(outcome?.message);
        setLastRejection(undefined);
        setAcceptedSubmission(submission);
      };
      if (completion && "then" in completion) {
        submission.shared = true;
        void completion.then(settle, () => refuse());
      } else settle(completion);
    } catch {
      refuse();
    }
  }

  /**
   * Enter in a field is an implicit submit, and the browser answers it by clicking the FIRST submit
   * button in the form, which is "Add and start referral". Enter should do the plain, primary
   * thing (Add patient), so it is routed there. The two buttons stay the only way to start a referral.
   */
  function submitPlainOnEnter(event: KeyboardEvent<HTMLFormElement>) {
    if (event.key !== "Enter" || event.defaultPrevented) return;
    if (!(event.target instanceof HTMLInputElement)) return;
    if (event.target.type === "button" || event.target.type === "submit") return;
    event.preventDefault();
    submitIntentRef.current = "profile";
    setSubmitIntent("profile");
    event.currentTarget.requestSubmit();
  }

  function ignoreUnavailableActivation(event: MouseEvent<HTMLButtonElement>) {
    if (isSubmitting) {
      event.preventDefault();
      return;
    }
    if (answered) return;
    event.preventDefault();
    showMissingFields();
  }

  /** Marks every blank required field and moves focus to the first one (DA-12). */
  function showMissingFields() {
    setAttemptedSubmit(true);
    const first = REQUIRED_CONTROLS.find((control) => isBlank(usable, control.key, umrnLater));
    if (first) document.getElementById(first.id)?.focus();
  }

  /** The line under a required field: blank after a submit, or a record number already on file. */
  function fieldError(key: keyof PatientDraft): string | undefined {
    if (key === "umrn" && umrnLater) return undefined;
    const value = draft[key].trim();
    if (key === "umrn" && duplicateUmrn !== null && value.toLowerCase() === duplicateUmrn.toLowerCase())
      return "This UMRN is already on file.";
    // REG-45 (D-771): said on the box once Add is pressed, so a word half typed is not told off.
    if (key === "umrn" && attemptedSubmit && value !== "" && umrnIsPlaceholder(value)) return UMRN_PLACEHOLDER_REFUSAL;
    if (key === "dateOfBirth" && value > latestBirthDay) return "The date of birth is after today.";
    if (!attemptedSubmit || value !== "") return undefined;
    return REQUIRED_CONTROLS.find((control) => control.key === key)?.missing;
  }

  const setDraftField = (key: keyof PatientDraft) => (value: string) =>
    setDraft((current) => ({ ...current, [key]: value }));
  const setExtra = (key: keyof PatientExtras) => (value: string) =>
    setExtras((current) => ({ ...current, [key]: value }));

  const identifierWarning = realIdentifierWarning([
    draft.umrn,
    extras.medicareNumber,
    extras.mobilePhone,
    extras.otherPhone,
    extras.nextOfKinPhone,
    extras.supportPersonPhone,
    extras.gpPhone,
  ]);
  const duplicateCheck = (
    <section
      className={styles.dupInline}
      aria-label="Possible existing records"
      data-testid="ward-add-patient-duplicate-check"
    >
      <div className={styles.dupHead}>
        <Icon icon={UsersRound} size={14} />
        <h3 className={styles.dupTitle}>Duplicate check</h3>
        {foundSomething ? (
          <Badge size="sm" tone="warning">
            {matches.length} to check
          </Badge>
        ) : null}
        <span className={styles.dupCovers}>
          Checks the {patients.length} records this desk can see, then every record when you add
        </span>
      </div>
      {/* Only the result is announced as the person types; the counts above stay visible. */}
      <div aria-live="polite">
        {!hasCheckedAnything ? (
          <p className={styles.dupState} data-testid="ward-add-patient-duplicate-unchecked">
            Runs as you type: a UMRN, or a name of {NEAR_MATCH_MINIMUM_TERM_LENGTH} letters or more.
          </p>
        ) : !foundSomething ? (
          <p className={styles.dupState} data-testid="ward-add-patient-duplicate-none">
            <StatusGlyph tone="success" size={9} />
            No record this desk can see matches this record number or name.
          </p>
        ) : (
          <>
            <div className={styles.dupLeads}>
              {candidates.recordNumberCollision.length > 0 ? (
                <p className={styles.dupLead} data-testid="ward-add-patient-duplicate-umrn">
                  {draft.umrn.trim()} already belongs to{" "}
                  {candidates.recordNumberCollision
                    .map(
                      (patient) =>
                        `${patient.familyName}, ${patient.givenName} (born ${formatDateOfBirth(patient.dateOfBirth)})`,
                    )
                    .join(", ")}
                  .
                </p>
              ) : null}
              {candidates.sameNameSameBirthDate.length > 0 ? (
                <p className={styles.dupLead} data-testid="ward-add-patient-duplicate-same-name-same-dob">
                  <strong>{DOUBLE_RECORD_TITLE}</strong> {DOUBLE_RECORD_NOTE}
                </p>
              ) : null}
              {candidates.sameNameBirthDateNotMatched.length > 0 ? (
                <p className={styles.dupLead} data-testid="ward-add-patient-duplicate-same-name">
                  Same name already in this system. Open the record and check.
                </p>
              ) : null}
              {nearMatches.length > 0 ? (
                <p className={styles.dupLead} data-testid="ward-add-patient-duplicate-lead">
                  {nearMatches.length === 1
                    ? "A person already in this system has"
                    : "People already in this system have"}{" "}
                  {nearMatches.length === 1 ? "a name" : "names"} one keystroke from this one. Check it is not the same
                  person.
                </p>
              ) : null}
            </div>
            <ul className={styles.dupList}>
              {matches.map(({ patient, kind }) => (
                <li key={patient.id} className={styles.dupRow} data-testid={`ward-add-patient-duplicate-${patient.id}`}>
                  <Avatar name={`${patient.givenName} ${patient.familyName}`} decorative />
                  <div className={styles.dupMain}>
                    <span className={styles.dupNameRow}>
                      <strong className={styles.dupName}>
                        {patient.familyName}, {patient.givenName}
                      </strong>
                      <span className={styles.dupKind}>
                        <StatusGlyph tone={kind === "near" ? "neutral" : "warning"} size={9} />
                        {DUPLICATE_MATCH_LABEL[kind]}
                      </span>
                    </span>
                    <span className={styles.dupMeta}>
                      <UmrnOrGap umrn={patient.umrn} className={styles.mono} />
                      <span> · born </span>
                      {/* F-119 (Audit 9 walk 2): the date as every other screen prints it, never ISO. */}
                      <span className={styles.mono}>{formatDateOfBirth(patient.dateOfBirth)}</span>
                      {patient.gender ? <span> · {patient.gender}</span> : null}
                      {patient.suburb ? <span> · {patient.suburb}</span> : null}
                    </span>
                    <Link
                      className={buttonClass({
                        size: "sm",
                        className: styles.dupOpen,
                      })}
                      href={patientHref(patient.id)}
                    >
                      Use this record
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </section>
  );

  // REG-189: back to the page this was opened from; Patient search only when there is none.
  const cancelLink = (
    <ContextualBackLink
      className={buttonClass({ variant: "onHero", size: "sm" })}
      fallbackHref="/bedchart/search"
      canUseHistory={hasMovedInWardFlow}
      onFallback={markWardRouteReplace}
      aria-label="Cancel and go back"
      data-testid="ward-add-patient-cancel"
    >
      <Icon icon={X} size={14} />
      Cancel
    </ContextualBackLink>
  );
  return (
    <div
      className={styles.screen}
      data-testid="ward-add-patient-screen"
      data-ward-design="v6"
      data-ward-rebuilt-screen="add-patient"
    >
      <main id="main-content" className={styles.main} data-phone-form={isPhone ? "true" : undefined}>
        {isPhone ? (
          <PhoneHero
            level={1}
            eyebrow="Patients"
            // F-08 (phone review, Oct 2026): the standard Demo pill, so a typed record reads as invented.
            // States B review: Cancel sits beside it on the title row, not alone on a row of its own.
            chip={
              <span className={styles.heroActions}>
                <LiveChip state="live" onHero />
                {cancelLink}
              </span>
            }
            title="Add patient"
            data-testid="ward-add-patient-phone-hero"
            // Redesign: the Identity card's head says "0 of 4 required" just below, so the hero shows
            // no figure of its own and the form starts higher.
          />
        ) : null}
        {isPhone ? null : (
          <Hero
            level={1}
            className={styles.apHero}
            eyebrow="Patients · new record"
            title="Add patient"
            aside={
              <span className={styles.heroActions}>
                {/* RF3 (Josh, 3 Nov 2026): a plain way out. Unsaved typing gets the styled leave
                    confirm from the dirty-state guard, never a browser box. */}
                {cancelLink}
              </span>
            }
          />
        )}

        <div className={recentRecords.length > 0 ? styles.layout : `${styles.layout} ${styles.layoutSolo}`}>
          {/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- catches Escape or arrow keys bubbling up from the focused control inside */}
          <form
            className={styles.form}
            onSubmit={handleSubmit}
            onKeyDown={submitPlainOnEnter}
            data-testid="ward-add-patient-form"
          >
            {carriedSearch && assignedSearch !== carriedSearch ? (
              <Card
                variant="compact"
                className={styles.carried}
                aria-label="Search carried forward"
                data-testid="ward-add-patient-carried-search"
              >
                <div className={styles.carriedText}>
                  <span className={styles.carriedLabel}>From your search</span>
                  <span className={styles.carriedValue}>{carriedSearch}</span>
                  {draft.givenName.trim() || draft.umrn.trim() ? (
                    <span className={styles.muted}>Fields already entered will not be replaced.</span>
                  ) : null}
                </div>
                <div className={styles.carriedActions}>
                  <Button
                    size="sm"
                    disabled={draft.givenName.trim() !== ""}
                    onClick={() => {
                      setDraft((current) =>
                        current.givenName.trim() ? current : { ...current, givenName: carriedSearch },
                      );
                      setAssignedSearch(carriedSearch);
                    }}
                  >
                    Use as given name
                  </Button>
                  <Button
                    size="sm"
                    disabled={draft.umrn.trim() !== ""}
                    onClick={() => {
                      setDraft((current) => (current.umrn.trim() ? current : { ...current, umrn: carriedSearch }));
                      setAssignedSearch(carriedSearch);
                    }}
                  >
                    Use as record number
                  </Button>
                </div>
              </Card>
            ) : null}

            <Card aria-labelledby="apIdH">
              <CardHead
                id="apIdH"
                className={styles.idHead}
                icon={UserRound}
                title="Required to add"
                aside={
                  <Badge size="sm" tone={answered ? "success" : "neutral"}>
                    {answeredCount} of {REQUIRED_FIELDS.length} required
                  </Badge>
                }
              />
              <CardBody className={styles.grid}>
                {/* Mounted before any warning, so a long name or suburb is announced as it appears.
                    The warning never blocks saving. */}
                <p className="sr-only" role="status" data-testid="ward-add-patient-long-text-status">
                  {[
                    isLongText(draft.familyName) ? "Long family name. Check it is right." : "",
                    isLongText(draft.givenName) ? "Long given name. Check it is right." : "",
                    hasNumber(draft.familyName) ? "Family name contains a number. Check it is right." : "",
                    hasNumber(draft.givenName) ? "Given name contains a number. Check it is right." : "",
                    isLongText(extras.suburb) ? "Long suburb. Check it is right." : "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                </p>
                <Field
                  label={<Required>Family name</Required>}
                  id="ward-add-patient-family-name"
                  error={fieldError("familyName")}
                  help={nameWarning(draft.familyName)}
                >
                  <TextInput
                    data-testid="ward-add-patient-family-name"
                    aria-required="true"
                    autoComplete="off"
                    autoCorrect="off"
                    autoCapitalize="words"
                    spellCheck={false}
                    enterKeyHint="done"
                    value={draft.familyName}
                    onChange={(event) => setDraftField("familyName")(event.target.value)}
                  />
                </Field>
                <Field
                  label={<Required>Given name</Required>}
                  id="ward-add-patient-given-name"
                  error={fieldError("givenName")}
                  help={nameWarning(draft.givenName)}
                >
                  <TextInput
                    data-testid="ward-add-patient-given-name"
                    aria-required="true"
                    autoComplete="off"
                    autoCorrect="off"
                    autoCapitalize="words"
                    spellCheck={false}
                    enterKeyHint="done"
                    value={draft.givenName}
                    onChange={(event) => setDraftField("givenName")(event.target.value)}
                  />
                </Field>
                <Field
                  label={<Required>Date of birth</Required>}
                  id="ward-add-patient-date-of-birth"
                  error={fieldError("dateOfBirth")}
                >
                  {/* Typed as DD/MM/YYYY in the kit's date box, not the browser's picker (bug list row 25).
                      The draft still holds YYYY-MM-DD; a day after the demo day is refused below. */}
                  <DateField
                    key={dateBoxGeneration}
                    data-testid="ward-add-patient-date-of-birth"
                    aria-required="true"
                    className={styles.mono}
                    twoDigitYear="past"
                    value={draft.dateOfBirth}
                    rawText={dateOfBirthText}
                    onRawTextChange={setDateOfBirthText}
                    onValueChange={setDraftField("dateOfBirth")}
                  />
                </Field>
                {/* FLOW-17 (D-441 item 5): a clear choice under the box, so a blank UMRN is never an accident. */}
                <div className={styles.umrnCell}>
                  <Field
                    label={umrnLater ? "UMRN" : <Required>UMRN</Required>}
                    id="ward-add-patient-umrn"
                    error={fieldError("umrn")}
                  >
                    <TextInput
                      data-testid="ward-add-patient-umrn"
                      aria-label="UMRN (Unit Medical Record Number)"
                      aria-required={umrnLater ? undefined : "true"}
                      disabled={umrnLater}
                      autoComplete="off"
                      autoCorrect="off"
                      autoCapitalize="characters"
                      spellCheck={false}
                      enterKeyHint="done"
                      placeholder={umrnLater ? UMRN_TO_ALLOCATE : "UMRN"}
                      className={styles.mono}
                      value={draft.umrn}
                      // A UMRN is one word in capitals ("UM100001"): spaces typed or pasted in go, and
                      // letters are capitalised as typed, so "um 100001" is saved as the record reads.
                      onChange={(event) => setDraftField("umrn")(event.target.value.replace(/\s+/g, "").toUpperCase())}
                    />
                  </Field>
                  <UmrnSymbolWarning umrn={draft.umrn} />
                  <Checkbox
                    data-testid="ward-add-patient-umrn-later"
                    checked={umrnLater}
                    disabled={isSubmitting}
                    onChange={(event) => {
                      setUmrnLater(event.target.checked);
                      if (event.target.checked) setDraftField("umrn")("");
                    }}
                    label="Not allocated yet, add it later"
                  />
                </div>
                {/* D-341 (3 Dec 2026): Sex and Gender stay two questions, side by side on a desktop
                    and one under the other on a phone. Fable SF2: bed matching reads gender and
                    never falls back to sex, so each hint says what the answer is for. */}
                <div className={cx(styles.choiceField, styles.choicePair)}>
                  <div className={styles.choiceLabelRow}>
                    <span className={styles.choiceLabel}>Sex</span>
                    <span className={styles.choiceHint}>Used for ward acceptance</span>
                  </div>
                  <div data-testid="ward-add-patient-sex">
                    <Segmented
                      label="Sex"
                      items={SEX_ITEMS}
                      value={sexChoice}
                      onChange={setSexChoice}
                      className={cx(styles.segmented, styles.segmentedWrap)}
                    />
                  </div>
                </div>
                <div className={cx(styles.choiceField, styles.choicePair)}>
                  <div className={styles.choiceLabelRow}>
                    <span className={styles.choiceLabel} id="apGenderL">
                      Gender
                    </span>
                    <span className={styles.choiceHint}>Used for ward matching</span>
                  </div>
                  <div data-testid="ward-add-patient-gender">
                    <Segmented
                      label="Gender"
                      items={GENDER_ITEMS}
                      value={genderChoice}
                      onChange={setGenderChoice}
                      className={cx(styles.segmented, styles.segmentedWrap)}
                    />
                  </div>
                </div>
              </CardBody>
              {/* R-STRUCT-35: a quiet words-only warning, never a block. */}
              {identifierWarning ? (
                <p className={styles.dupMeta} role="note" data-testid="ward-add-patient-real-identifier">
                  {identifierWarning}
                </p>
              ) : null}
              {/* Redesign: the duplicate check runs under the identity fields as they are typed. */}
              {duplicateCheck}
            </Card>

            <Card aria-labelledby="apMoreH">
              <CardHead
                id="apMoreH"
                icon={ListPlus}
                title="Optional details"
                aside={
                  <Button
                    size="sm"
                    variant="ghost"
                    data-testid="ward-add-patient-open-all"
                    aria-expanded={allFoldsOpen}
                    aria-controls={ADD_PATIENT_FOLDS_ID}
                    onClick={() => setOpenFolds(allFoldsOpen ? new Set() : new Set(FOLD_IDS))}
                  >
                    {allFoldsOpen ? "Close all" : "Open all"}
                  </Button>
                }
              />
              <AddPatientMoreDetails
                extras={extras}
                onExtra={setExtra}
                indigenousStatus={indigenousStatus}
                onIndigenousStatus={setIndigenousStatus}
                suburbHelp={longTextWarning(extras.suburb, "suburb")}
                openFolds={openFolds}
                onFold={(id, open) =>
                  setOpenFolds((current) => {
                    if (current.has(id) === open) return current;
                    const next = new Set(current);
                    if (open) next.add(id);
                    else next.delete(id);
                    return next;
                  })
                }
              />
            </Card>

            <Card className={styles.submitBar} data-wf-foot-bar="">
              <div className={styles.submitLead}>
                {isSubmitting && slowSave ? (
                  <p data-testid="ward-add-patient-slow-save" role="status">
                    Still saving to the shared workspace. Keep this page open until the save is confirmed.
                  </p>
                ) : null}
                {savedOutsideView ? (
                  <p data-testid="ward-add-patient-saved-outside-view" role="status">
                    {savedOutsideView}
                  </p>
                ) : null}
                {lastRejection ? (
                  <p className={styles.rejection} data-testid="ward-add-patient-rejection" role="alert">
                    <StatusGlyph tone="danger" size={9} />
                    {lastRejection}
                  </p>
                ) : null}
                {answered ? null : (
                  <p
                    className={styles.unavailable}
                    id={UNAVAILABLE_REASON_ID}
                    data-testid="ward-add-patient-unavailable"
                    role={attemptedSubmit ? "alert" : undefined}
                  >
                    <Icon icon={Lock} size={14} />
                    <span>
                      {bornAfterToday ? "The date of birth is after today. " : ""}Needed:{" "}
                      {neededLine(usable, umrnLater)}
                    </span>
                  </p>
                )}
              </div>
              <div className={styles.submitActions}>
                {/* Mock-up U64 (30 Nov 2026): Reset is a quiet link. While blocked, both add buttons are
                    drawn the same; once ready, Add and start referral is the one filled button (V3-36, D-436). */}
                <Button
                  variant="ghost"
                  size="sm"
                  icon={RotateCcw}
                  className={styles.resetLink}
                  data-testid="ward-add-patient-reset"
                  disabled={isSubmitting}
                  onClick={performReset}
                >
                  Reset
                </Button>
                <Button
                  type="submit"
                  variant="pri"
                  icon={FilePlusCorner}
                  className={answered && !isSubmitting ? undefined : styles.submitOff}
                  data-testid={
                    startTriage ? "ward-add-patient-register-and-triage" : "ward-add-patient-register-and-refer"
                  }
                  disabledReason={registrationUnavailable}
                  aria-disabled={answered && !isSubmitting ? undefined : "true"}
                  aria-describedby={answered ? undefined : UNAVAILABLE_REASON_ID}
                  onClick={(event) => {
                    if (isSubmitting || !answered) {
                      ignoreUnavailableActivation(event);
                      return;
                    }
                    submitIntentRef.current = nextIntent;
                    setSubmitIntent(nextIntent);
                  }}
                >
                  {isSubmitting && submitIntent === nextIntent
                    ? NEXT_STEP_WORDS[nextIntent].pending
                    : NEXT_STEP_WORDS[nextIntent].label}
                </Button>
                <Button
                  type="submit"
                  variant="sec"
                  icon={UserPlus}
                  className={answered && !isSubmitting ? undefined : styles.submitOff}
                  data-testid="ward-add-patient-submit"
                  disabledReason={registrationUnavailable}
                  aria-disabled={answered && !isSubmitting ? undefined : "true"}
                  aria-describedby={answered ? undefined : UNAVAILABLE_REASON_ID}
                  onClick={(event) => {
                    if (isSubmitting || !answered) {
                      ignoreUnavailableActivation(event);
                      return;
                    }
                    submitIntentRef.current = "profile";
                    setSubmitIntent("profile");
                  }}
                >
                  {isSubmitting ? "Adding patient..." : "Add patient"}
                </Button>
              </div>
            </Card>
          </form>

          {recentRecords.length > 0 ? (
            <aside className={styles.side} aria-label="Just added records">
              <Card className={styles.phHide}>
                <CardHead icon={History} title="Just added" />
                <CardBody flush>
                  <ul className={styles.recentList}>
                    {recentRecords.map((p) => (
                      <li key={p.id}>
                        <Link className={styles.recentRow} href={patientHref(p.id)}>
                          <span className={styles.recentName}>
                            <b>
                              {p.familyName}, {p.givenName}
                            </b>
                            {p.suburb ? <span className={styles.muted}> {p.suburb}</span> : null}
                          </span>
                          <UmrnOrGap umrn={p.umrn} className={styles.mono} />
                        </Link>
                      </li>
                    ))}
                  </ul>
                </CardBody>
              </Card>
            </aside>
          ) : null}
        </div>

        {/* Untested-537 INV-DISPLAY-014: the one page with no synthetic-data footer. */}
        <WardPrototypeFooter testId="ward-add-patient-governance" />
      </main>
    </div>
  );
}

/** Required field label. The asterisk is drawn by CSS so the label text stays the field name. */
function Required({ children }: { children: string }) {
  return <span className={styles.req}>{children}</span>;
}
