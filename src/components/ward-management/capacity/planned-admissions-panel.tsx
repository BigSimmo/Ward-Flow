"use client";

// Planned admissions on the Capacity screen (stream D, 9 October 2026): the next fourteen days as
// a count per day per health service, the bookings still waiting, and the forms that book,
// change, cancel and record the arrival of one. Every write is a reducer event; this component
// holds only the open form's draft, never in browser storage.
import { type ReactNode, useId, useMemo, useState } from "react";
import { SpelledCodes } from "@/components/ward-management/ward-abbreviations";
import { CalendarPlus, Ellipsis } from "lucide-react";

import { useUndoableStep } from "../use-undoable-step";
import { plannedArrivalUndoStep } from "./planned-arrival-undo";
import {
  Button,
  Checkbox,
  buttonClass,
  Field,
  Menu,
  Radio,
  Select,
  Sheet,
  StatusGlyph,
  TextInput,
  TimeField,
} from "@/components/wf";
import {
  PLANNED_ADMISSION_CANCEL_REASONS,
  PLANNED_ADMISSION_CANCEL_REASON_LABELS,
  PLANNED_ADMISSION_LEGAL_STATUSES,
  PLANNED_ADMISSION_MAX_STAY_DAYS,
  PLANNED_ADMISSION_REASONS,
  PLANNED_ADMISSION_REASON_LABELS,
  normalisePlannedAdmissionInitials,
  plannedAdmissionIsOverdue,
  plannedArrivalExactAt,
  plannedArrivalLabel,
  plannedArrivalText,
  plannedStayText,
  type PlannedAdmission,
  type PlannedAdmissionCancelReason,
  type PlannedAdmissionReason,
  type Admission,
} from "@/components/ward-management/ward-admissions";
import {
  MINUTES_PER_DAY,
  calendarDateOf,
  dayOf,
  formatRemaining,
  minutesUntil,
  perthCalendarDay,
  perthDateLabel,
  type Instant,
} from "@/components/ward-management/ward-clock";
import { OVERRIDE_REASONS, type OverrideReason } from "@/components/ward-management/ward-change-reasons";
import { isOpen } from "@/components/ward-management/ward-derivations";
import { useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { useDirtyStateGuard } from "@/components/ward-management/use-dirty-state-guard";
import {
  COHORTS,
  HEALTH_SERVICES,
  RECORDED_SEXES,
  REFERRAL_GENDERS,
  genderLabel,
  type Cohort,
  type LegalStatus,
  type RecordedSex,
  type ReferralGender,
  type Movement,
} from "@/components/ward-management/ward-model";
import { usePatientOf } from "@/components/ward-management/ward-patient-name";
import { patientIdentityLine } from "@/components/ward-management/ward-patient-resolver";
import { ArrivalIdentityDialog } from "@/components/ward-management/arrival-identity-dialog";
import {
  AGE_NOT_RECORDED,
  cohortFitsAge,
  patientCohort,
  patientListName,
  type Patient,
  type PatientId,
} from "@/components/ward-management/ward-patients";
import { healthServiceAcronym, unitHealthService } from "@/components/ward-management/ward-service-scope";
import { CapacityPanel } from "./capacity-panel";
import { useRouteRole } from "@/components/ward-management/ward-role-gate";
import { dispatchPermission } from "@/components/ward-management/ward-role-permissions";
import { plannedAdmissionAgenda } from "./planned-admissions";
import { plannedArrivalNeedsBedCountReason } from "./planned-admissions-reducer";
import {
  applyDraftPatch,
  authorisationReasonNeeded,
  plannedInitialsRefusal,
  clockInputValue,
  draftTiming,
  draftTimingMissing,
  plannedDayOffsets,
  type PlannedAdmissionDraft,
} from "./planned-admissions-draft";
import styles from "@/components/ward-management/capacity/planned-admissions.module.css";
import redesign from "./capacity-page.module.css";
import { useWardFormSave } from "@/components/ward-management/use-ward-form-save";
import { plannedInitialsLabel } from "@/components/ward-management/ward-flow-demo-storage-constants";

type Draft = PlannedAdmissionDraft;

type FormState = { mode: "book" } | { mode: "change"; id: string } | { mode: "cancel"; id: string } | null;

const bookablePatientLists = new WeakMap<
  readonly Patient[],
  {
    admissions: readonly Admission[];
    movements: readonly Movement[] | undefined;
    plannedAdmissions: readonly PlannedAdmission[];
    available: Patient[];
  }
>();

/** Only called by Book and its chooser; unchanged immutable records share the same list. */
function bookablePatientsFor(
  patients: readonly Patient[],
  admissions: readonly Admission[],
  movements: readonly Movement[] | undefined,
  plannedAdmissions: readonly PlannedAdmission[],
): Patient[] {
  const cached = bookablePatientLists.get(patients);
  if (
    cached?.admissions === admissions &&
    cached.movements === movements &&
    cached.plannedAdmissions === plannedAdmissions
  )
    return cached.available;
  const busy = new Set<string>();
  for (const admission of admissions)
    if (admission.patientId && (admission.state === "pulled" || admission.state === "occupied"))
      busy.add(admission.patientId);
  for (const movement of movements ?? []) if (movement.patientId && isOpen(movement)) busy.add(movement.patientId);
  for (const planned of plannedAdmissions)
    if (planned.patientId && planned.state === "booked") busy.add(planned.patientId);
  const available = patients
    .filter((patient) => !busy.has(patient.id))
    .sort((a, b) => patientListName(a).localeCompare(patientListName(b)));
  bookablePatientLists.set(patients, { admissions, movements, plannedAdmissions, available });
  return available;
}

/** A linked patient's recorded sex, kept as recorded; anything unlisted reads as not recorded. */
function recordedSexOf(sex: string | undefined): RecordedSex {
  return RECORDED_SEXES.find((listed) => listed === sex) ?? "Not recorded";
}

/**
 * Device audit option A (Josh, 11 Oct 2026): the bookings as a short list, without the 14-day
 * grid, and Book as a secondary button so the page keeps one primary.
 */
/**
 * What a caller's own list of bookings may use (Capacity issue 6, Josh 3 Nov 2026): the agenda, the
 * names as this desk may see them, and the panel's own forms. Every write still goes through them.
 */
export type PlannedListApi = {
  agenda: readonly PlannedAdmission[];
  whoText: (planned: PlannedAdmission) => string;
  ageUnrecorded: (planned: PlannedAdmission) => boolean;
  unitName: (unitId: string) => string;
  arrived?: (planned: PlannedAdmission) => void;
  change?: (planned: PlannedAdmission) => void;
  cancel?: (planned: PlannedAdmission) => void;
};

export function PlannedAdmissionsPanel({
  now,
  titleSlot,
  compactActions = false,
  unitId,
  title = "Planned admissions",
  listSlot,
}: {
  now: Instant;
  /** Optional ward destination: restrict the list and offered ward choices to this ward. */
  unitId?: string;
  /** Replaces the panel title and count, such as the Capacity page's Planned / Step down switch. */
  titleSlot?: ReactNode;
  /** Arrived stays a button; Change and Cancel move into a More menu, so each booking is two lines. */
  compactActions?: boolean;
  /** The section's name, read by assistive technology when `titleSlot` replaces the visible title. */
  title?: string;
  /** Draws the bookings in place of the panel's own list; the forms and dialogs stay the panel's. */
  listSlot?: (api: PlannedListApi) => ReactNode;
}) {
  const {
    units: availableUnits,
    patients,
    admissions,
    movements,
    dayZero,
    dispatch,
    plannedAdmissions: plannedFromContext,
    rejections,
  } = useWardFlowSelect(
    "units",
    "patients",
    "admissions",
    "movements",
    "dayZero",
    "dispatch",
    "plannedAdmissions",
    "rejections",
  );
  const units = useMemo(
    () => (unitId ? availableUnits.filter((unit) => unit.id === unitId) : availableUnits),
    [availableUnits, unitId],
  );
  const plannedAdmissions = useMemo(
    () => (plannedFromContext ?? []).filter((booking) => !unitId || booking.unitId === unitId),
    [plannedFromContext, unitId],
  );
  // Josh, 27 Oct 2026: a desk sees the bookings for its own wards, and offers only the steps its role
  // may take. The executive reads them as counts, with nobody named.
  const role = useRouteRole();
  const wardActor = (actingUnitId: string) => (role === "ward" ? { actingUnitId } : {});
  const selectedIdentityId = useId();
  const canBook = dispatchPermission(role, "BOOK_PLANNED_ADMISSION").allowed;
  const canChange = dispatchPermission(role, "CHANGE_PLANNED_ADMISSION").allowed;
  const canCancel = dispatchPermission(role, "CANCEL_PLANNED_ADMISSION").allowed;
  const canConvert = dispatchPermission(role, "CONVERT_PLANNED_ADMISSION").allowed;
  const patientOf = usePatientOf();
  const [form, setForm] = useState<FormState>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  // Day choices belong to the calendar on which this form opened, even across midnight.
  const [formOpenedAt, setFormOpenedAt] = useState(now);
  // Audit 1 (WP-12, Josh 20 Oct): no reason is chosen for the coordinator; one must be picked.
  const [cancelReason, setCancelReason] = useState<PlannedAdmissionCancelReason | "">("");
  const [refusal, setRefusal] = useState<string | null>(null);
  // Finding 185 (27 Oct 2026): Arrived checks who is in front of the ward first, as a movement's
  // arrival does (WT-11). Cancel leaves the booking as it was.
  const [arrivalCheck, setArrivalCheck] = useState<PlannedAdmission | null>(null);
  // D-223 (Josh, 14 Nov 2026), Together-X2-4: the person is on the ward while its bed count is old,
  // so the arrival may take a reason from the override list, for the bed-count check only.
  const [arrivalReason, setArrivalReason] = useState<OverrideReason | "">("");
  const save = useWardFormSave(`planned-admission:${JSON.stringify(form)}`);
  // Tier 1 item 6 (Josh, 4 Nov 2026): a booking cancelled by mistake comes back from its toast.
  const { offer: offerUndo } = useUndoableStep({ dispatch, rejections, now, routeRole: role });

  useDirtyStateGuard(form !== null);

  const agenda = useMemo(() => plannedAdmissionAgenda(plannedAdmissions), [plannedAdmissions]);
  const unitName = (unitId: string) => units.find((unit) => unit.id === unitId)?.name ?? "Ward not recorded";

  // Patients free to book: no live stay, no open movement and no booking already waiting. The
  // reducer refuses the same people, so this list only spares a coordinator a refusal.
  const getBookablePatients = () => bookablePatientsFor(patients, admissions, movements, plannedFromContext ?? []);

  // One message at a time, the newest: a local refusal clears an older save error, and a new save
  // clears an older refusal, so neither can hide the other (CodeRabbit on PR #1471).
  const displayedRefusal = save.error ?? refusal ?? null;
  const refuse = (message: string | null) => {
    save.clearError();
    setRefusal(message);
  };

  // A calendar date needs the provider's day zero; a screen given none still labels each day by
  // its distance from today rather than failing to render.
  function calendarDay(dayOffset: number, options: Intl.DateTimeFormatOptions): string {
    const fromToday = dayOf(formOpenedAt) + dayOffset - dayOf(now);
    if (!(dayZero instanceof Date)) return fromToday < 0 ? `${-fromToday}d ago` : `+${fromToday}d`;
    return perthDateLabel((dayOf(formOpenedAt) + dayOffset) * MINUTES_PER_DAY, dayZero, options);
  }

  function dayLabel(dayOffset: number): string {
    const fromToday = dayOf(formOpenedAt) + dayOffset - dayOf(now);
    if (fromToday === 0) return "Today";
    if (fromToday === 1) return "Tomorrow";
    return calendarDay(dayOffset, { weekday: "short", day: "numeric", month: "short" });
  }

  function whoText(planned: PlannedAdmission): string {
    if (role === "executive") return "Name not shown to this desk";
    // Redesign (D-83): the booked person surname first, as every list writes a name.
    if (planned.patientId) return patientOf({ patientId: planned.patientId }).formalName;
    return planned.initials === null ? "Initials not recorded" : plannedInitialsLabel(planned.initials);
  }

  /** D-562 item 6: a record with no age can still be booked and received; staff are told to check it. */
  function ageUnrecorded(patientId: string | null | undefined): boolean {
    const patient = patients.find((candidate) => candidate.id === patientId);
    return patient !== undefined && patientCohort(patient.dateOfBirth) === AGE_NOT_RECORDED;
  }

  /** Name and UMRN for a linked record; an initials-only booking has only its initials to check. */
  function identityText(planned: PlannedAdmission): string {
    if (planned.patientId) return patientIdentityLine(patientOf({ patientId: planned.patientId }));
    return whoText(planned);
  }

  const cancelling = form?.mode === "cancel" ? plannedAdmissions.find((planned) => planned.id === form.id) : undefined;
  const changing = form?.mode === "change" ? plannedAdmissions.find((planned) => planned.id === form.id) : undefined;

  function openBook() {
    setFormOpenedAt(now);
    const bookablePatients = getBookablePatients();
    setRefusal(null);
    save.forget();
    setDraft({
      // WT-13, D-701: the patient, reason, ward, legal status, day, time and stay open blank. Day, time
      // and stay may be "Not known yet", which is kept and shown as a gap.
      who: bookablePatients.length > 0 ? "patient" : "initials",
      patientId: "",
      initials: "",
      sex: "Not recorded",
      gender: undefined,
      reason: "",
      unitId: "",
      dayOffset: "",
      time: "",
      timeNotKnown: false,
      stayDays: "",
      stayNotKnown: false,
      legalStatus: "",
      // RR-25 (clinical sitting 26 Dec 2026): opens blank and is chosen, like the other fields.
      ageBand: "",
      overrideReason: undefined,
    });
    setForm({ mode: "book" });
  }

  function openChange(planned: PlannedAdmission) {
    setFormOpenedAt(now);
    setRefusal(null);
    save.forget();
    const exactAt = plannedArrivalExactAt(planned);
    setDraft({
      who: planned.patientId ? "patient" : "initials",
      patientId: planned.patientId ?? "",
      initials: planned.initials ?? "",
      sex: planned.sex,
      gender: planned.gender,
      reason: planned.reason,
      unitId: planned.unitId,
      // An overdue booking keeps its own past day, so saving another edit never moves it to today.
      dayOffset: planned.expectedArrivalAt === null ? "unknown" : dayOf(planned.expectedArrivalAt) - dayOf(now),
      time: exactAt === null ? "" : clockInputValue(exactAt),
      timeNotKnown: exactAt === null,
      stayDays: planned.expectedStayDays === null ? "" : String(planned.expectedStayDays),
      stayNotKnown: planned.expectedStayDays === null,
      legalStatus: planned.legalStatus,
      ageBand: planned.ageBand,
      overrideReason: planned.authorisationOverride?.reason,
    });
    setForm({ mode: "change", id: planned.id });
  }

  function openCancel(planned: PlannedAdmission) {
    setRefusal(null);
    save.forget();
    setCancelReason("");
    setForm({ mode: "cancel", id: planned.id });
  }

  function closeForm() {
    if (save.pending) return;
    setForm(null);
    setDraft(null);
    setRefusal(null);
    save.forget();
  }

  function submitDraft() {
    if (!draft || !form || form.mode === "cancel") return;
    if (draftMissing || overrideReasonMissing) return;
    const { reason, legalStatus } = draft;
    if (reason === "" || legalStatus === "") return;
    const timing = draftTiming(draft, formOpenedAt);
    if (!timing.ok) {
      refuse(timing.refusal);
      return;
    }
    const { expectedArrivalAt, arrivalTimeNotKnown, expectedStayDays } = timing;
    // Today's demo calendar date, which the reducer counts on from to the arrival's date when it
    // checks a linked patient's age group.
    const calendarDate =
      dayZero instanceof Date
        ? (() => {
            const today = perthCalendarDay(calendarDateOf(now, dayZero));
            return [
              String(today.year),
              String(today.monthIndex + 1).padStart(2, "0"),
              String(today.day).padStart(2, "0"),
            ].join("-");
          })()
        : undefined;
    if (form.mode === "book") {
      let sex = draft.sex;
      let ageBand: Cohort | "" = draft.ageBand;
      let initials: string | null = null;
      if (draft.who === "initials") {
        initials = normalisePlannedAdmissionInitials(draft.initials);
        if (initials === null) {
          refuse(plannedInitialsRefusal(draft.initials));
          return;
        }
      } else {
        const patient = patients.find((candidate) => candidate.id === draft.patientId);
        sex = recordedSexOf(patient?.sex);
        // The age group comes from the record's date of birth on the expected arrival's calendar
        // date; the reducer checks it against the same date. An 18 to 24 year old booked onto a
        // Youth ward keeps Youth, since youth services may take them.
        if (patient && dayZero instanceof Date) {
          // D-701: no day yet, so the age group is today's, as the reducer checks it.
          const arrivalDay = calendarDateOf(expectedArrivalAt ?? now, dayZero);
          const wardCohort = units.find((unit) => unit.id === draft.unitId)?.cohort;
          const recorded = patientCohort(patient.dateOfBirth, arrivalDay);
          // D-562 item 6: a record with no age takes the chosen ward's age group, as a referral with
          // age not known does (Q28b), so nobody is turned away on age alone. "Check age" shows.
          ageBand =
            wardCohort && cohortFitsAge(wardCohort, patient.dateOfBirth, arrivalDay)
              ? wardCohort
              : recorded === AGE_NOT_RECORDED
                ? (wardCohort ?? ageBand)
                : recorded;
        }
      }
      if (ageBand === "") {
        refuse("Choose an age group first.");
        return;
      }
      const bookedAgeBand = ageBand;
      refuse(null);
      save.submit(
        () =>
          dispatch({
            type: "BOOK_PLANNED_ADMISSION",
            role,
            ...wardActor(draft.unitId),
            now,
            ...(draft.who === "patient"
              ? { patientId: draft.patientId as PatientId }
              : { initials, ...(draft.gender === undefined ? {} : { gender: draft.gender }) }),
            sex,
            reason,
            unitId: draft.unitId,
            expectedArrivalAt,
            ...(arrivalTimeNotKnown ? { arrivalTimeNotKnown } : {}),
            expectedStayDays,
            legalStatus,
            ageBand: bookedAgeBand,
            ...(calendarDate !== undefined ? { calendarDate } : {}),
            overrideReason: overrideReasonShown ? draft.overrideReason : undefined,
          }),
        closeForm,
      );
    } else {
      save.submit(
        () =>
          dispatch({
            type: "CHANGE_PLANNED_ADMISSION",
            role,
            ...wardActor(changing?.unitId ?? draft.unitId),
            now,
            plannedAdmissionId: form.id,
            ...(draft.who === "initials" && draft.gender !== undefined ? { gender: draft.gender } : {}),
            reason,
            unitId: draft.unitId,
            expectedArrivalAt,
            ...(arrivalTimeNotKnown ? { arrivalTimeNotKnown } : {}),
            expectedStayDays,
            legalStatus,
            ...(calendarDate !== undefined ? { calendarDate } : {}),
            overrideReason: overrideReasonShown ? draft.overrideReason : undefined,
          }),
        closeForm,
      );
    }
  }

  function submitCancel() {
    if (!form || form.mode !== "cancel" || !cancelling || cancelReason === "") return;
    const cancelled = { id: cancelling.id, unitId: cancelling.unitId, label: whoText(cancelling) };
    let completion: ReturnType<typeof dispatch> | undefined;
    save.submit(
      () =>
        (completion = dispatch({
          type: "CANCEL_PLANNED_ADMISSION",
          role,
          ...wardActor(cancelling.unitId),
          now,
          plannedAdmissionId: cancelling.id,
          unitId: cancelling.unitId,
          reason: cancelReason,
        })),
      () => {
        closeForm();
        offerUndo(
          {
            success: `Planned admission cancelled for ${cancelled.label}`,
            undo: (at) => ({
              type: "UNDO_RELEASE_STEP",
              role,
              ...wardActor(cancelled.unitId),
              now: at,
              plannedAdmissionId: cancelled.id,
            }),
            undone: "Undone: The booking is back",
          },
          { completion },
        );
      },
    );
  }

  function recordArrival(planned: PlannedAdmission, overrideReason?: OverrideReason) {
    let completion: ReturnType<typeof dispatch> | undefined;
    save.submit(
      () =>
        (completion = dispatch({
          type: "CONVERT_PLANNED_ADMISSION",
          role,
          ...wardActor(planned.unitId),
          now,
          plannedAdmissionId: planned.id,
          unitId: planned.unitId,
          overrideReason,
        })),
      () => {
        setRefusal(null);
        // Item 93 (18 Dec 2026, the D-421 pattern): an arrival recorded by mistake comes back.
        offerUndo(plannedArrivalUndoStep(planned, role, whoText(planned)), { completion });
      },
    );
  }

  const arrivalUnit = arrivalCheck ? units.find((unit) => unit.id === arrivalCheck.unitId) : undefined;
  const arrivalNeedsReason =
    arrivalCheck !== null &&
    arrivalUnit !== undefined &&
    plannedArrivalNeedsBedCountReason(arrivalCheck, arrivalUnit, now);

  // Audit 24-1 CS2-19: the chosen ward is not authorised for the chosen legal status, so the booking
  // needs an override reason chosen from the list a pull past the same gate uses. A booking already
  // standing at this ward on that footing (saved before the rule) may be edited without one, as the
  // reducer allows.
  const draftUnit = draft ? units.find((unit) => unit.id === draft.unitId) : undefined;
  const overrideReasonShown = draft !== null && authorisationReasonNeeded(draft.legalStatus, draftUnit);
  const alreadyStanding =
    changing !== undefined &&
    draft !== null &&
    changing.unitId === draft.unitId &&
    authorisationReasonNeeded(changing.legalStatus, draftUnit);
  const overrideReasonMissing = overrideReasonShown && !alreadyStanding && draft?.overrideReason === undefined;
  const draftMissing = !draft
    ? undefined
    : form?.mode === "book" && draft.who === "patient" && draft.patientId === ""
      ? "Choose the patient first"
      : form?.mode === "book" && draft.who === "initials" && normalisePlannedAdmissionInitials(draft.initials) === null
        ? (plannedInitialsRefusal(draft.initials) ?? undefined)
        : form?.mode === "book" && draft.who === "initials" && draft.ageBand === ""
          ? "Choose an age group first"
          : draft.reason === ""
            ? "Choose a reason first"
            : draft.unitId === ""
              ? "Choose a ward first"
              : draft.legalStatus === ""
                ? "Choose a legal status first"
                : draftTimingMissing(draft);

  const draftIdentity =
    role !== "executive" && draft?.who === "patient" && draft.patientId !== ""
      ? patientIdentityLine(patientOf({ patientId: draft.patientId }))
      : undefined;
  const timeNotKnown = draft?.dayOffset === "unknown" || draft?.timeNotKnown === true;
  const booked = agenda.length;
  const update = (patch: Partial<Draft>) => {
    // WF-07: a prior initials refusal must not stick after the draft changes, or it masks a later
    // server error (displayedRefusal preferred save.error, but Book stayed enabled for bad initials).
    setRefusal(null);
    setDraft((current) => applyDraftPatch(current, patch));
  };

  /** A linked patient's gender is the record's: shown, never picked. */
  function recordGenderText(patientId: string): string {
    const gender = patients.find((patient) => patient.id === patientId)?.gender;
    return gender
      ? `Gender (from the patient record): ${genderLabel(gender)}`
      : "Gender: not recorded on the patient record";
  }

  /**
   * Gender for an initials-only booking, read by a single-sex ward when the person arrives. Once a
   * booking has one, a change can correct it but not clear it (`lockRecorded`).
   */
  function genderField(lockRecorded: boolean) {
    if (!draft) return null;
    return (
      <Field label="Gender">
        <Select
          value={draft.gender ?? ""}
          onChange={(event) => {
            const value = event.target.value;
            update({ gender: value === "" ? undefined : (value as ReferralGender) });
          }}
          data-testid="ward-planned-gender"
        >
          <option value="" disabled={lockRecorded}>
            Not recorded
          </option>
          {REFERRAL_GENDERS.map((gender) => (
            <option key={gender} value={gender}>
              {genderLabel(gender)}
            </option>
          ))}
        </Select>
      </Field>
    );
  }

  return (
    <CapacityPanel
      title={title}
      titleSlot={titleSlot}
      count={titleSlot ? undefined : `${booked} booked`}
      testId="ward-capacity-planned-admissions"
      headerAction={
        canBook ? (
          // Redesign: the kit's icon slot, so the icon sits beside "Book" instead of stacked over it.
          <Button variant="sec" size="sm" icon={CalendarPlus} onClick={openBook} data-testid="ward-planned-book">
            Book
          </Button>
        ) : undefined
      }
    >
      <div className={listSlot ? undefined : styles.body}>
        {listSlot ? (
          listSlot({
            agenda,
            whoText,
            ageUnrecorded: (planned) => ageUnrecorded(planned.patientId),
            unitName,
            arrived: canConvert ? (planned) => setArrivalCheck(planned) : undefined,
            change: canChange ? openChange : undefined,
            cancel: canCancel ? openCancel : undefined,
          })
        ) : agenda.length === 0 ? (
          <p className={styles.empty}>No planned admissions booked.</p>
        ) : (
          <ul className={styles.agenda} aria-label="Booked planned admissions">
            {agenda.map((planned) => {
              const overdue = plannedAdmissionIsOverdue(planned, now);
              const exactAt = plannedArrivalExactAt(planned);
              const late = exactAt === null ? "" : formatRemaining(minutesUntil(exactAt, now));
              const unit = units.find((candidate) => candidate.id === planned.unitId);
              const service = unit ? unitHealthService(unit) : undefined;
              return (
                <li
                  key={planned.id}
                  className={`${styles.item}${compactActions ? ` ${redesign.plannedItem}` : ""}`}
                  data-testid={`ward-planned-${planned.id}`}
                >
                  <span className={styles.when}>
                    {overdue ? <StatusGlyph tone="warning" size={8} /> : null}
                    <span className={styles.time}>{plannedArrivalLabel(planned, now)}</span>
                  </span>
                  <span className={styles.who}>{whoText(planned)}</span>
                  <span className={`${styles.facts} ${redesign.plannedFacts}`}>
                    <SpelledCodes text={PLANNED_ADMISSION_REASON_LABELS[planned.reason]} /> ·{" "}
                    <SpelledCodes text={unitName(planned.unitId)} />
                    {service && !compactActions ? (
                      <>
                        {" ("}
                        <SpelledCodes text={healthServiceAcronym(service)} />
                        {")"}
                      </>
                    ) : null}{" "}
                    · {planned.expectedStayDays === null ? plannedStayText(null) : `${planned.expectedStayDays}d`} ·{" "}
                    {planned.legalStatus}
                    {ageUnrecorded(planned.patientId) ? " · Check age" : ""}
                    {overdue && !compactActions ? (
                      <span className={styles.overdue}> · arrival not recorded{late ? `, ${late}` : ""}</span>
                    ) : null}
                    {/* Polish (Josh, 31 Oct 2026): on Capacity the facts are reason, ward, stay and
                        legal status; a late arrival is a small tag under them. */}
                    {overdue && compactActions ? (
                      <span className={redesign.plannedLate}>Not arrived{late ? ` · ${late}` : ""}</span>
                    ) : null}
                  </span>
                  {compactActions && (canConvert || canChange || canCancel) ? (
                    // Polish (Josh, 31 Oct 2026): one button and a More menu on the right, so a booking
                    // takes two lines instead of three.
                    <span className={styles.actions}>
                      {canConvert ? (
                        <Button
                          size="sm"
                          variant="sec"
                          onClick={() => {
                            setArrivalCheck(planned);
                          }}
                          data-testid={`ward-planned-arrived-${planned.id}`}
                        >
                          Arrived
                        </Button>
                      ) : null}
                      {/* Simplification R4 (mock-up, 26 Nov 2026): one action is a plain button with its
                          own label; the More menu stays only when it holds both. */}
                      {canChange !== canCancel ? (
                        <Button
                          size="sm"
                          variant="ghost"
                          aria-label={`${canChange ? "Change" : "Cancel"} booking for ${whoText(planned)}`}
                          onClick={() => (canChange ? openChange(planned) : openCancel(planned))}
                          data-testid={`ward-planned-${canChange ? "change" : "cancel"}-${planned.id}`}
                        >
                          {canChange ? "Change booking" : "Cancel booking"}
                        </Button>
                      ) : canChange && canCancel ? (
                        <Menu
                          label={`More for ${whoText(planned)}`}
                          align="end"
                          items={[
                            ...(canChange
                              ? [{ id: "change", label: "Change booking", onSelect: () => openChange(planned) }]
                              : []),
                            ...(canCancel
                              ? [{ id: "cancel", label: "Cancel booking", onSelect: () => openCancel(planned) }]
                              : []),
                          ]}
                          trigger={(props) => (
                            <button
                              type="button"
                              {...props}
                              aria-label={`More for ${whoText(planned)}`}
                              className={buttonClass({ variant: "ghost", size: "sm" })}
                            >
                              <Ellipsis size={14} strokeWidth={1.75} aria-hidden="true" />
                            </button>
                          )}
                        />
                      ) : null}
                    </span>
                  ) : canConvert || canChange || canCancel ? (
                    <span className={styles.actions}>
                      {canConvert ? (
                        <Button
                          size="sm"
                          variant="sec"
                          onClick={() => {
                            setArrivalCheck(planned);
                          }}
                          data-testid={`ward-planned-arrived-${planned.id}`}
                        >
                          Arrived
                        </Button>
                      ) : null}
                      {canChange ? (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            openChange(planned);
                          }}
                        >
                          Change
                        </Button>
                      ) : null}
                      {canCancel ? (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            openCancel(planned);
                          }}
                        >
                          Cancel
                        </Button>
                      ) : null}
                    </span>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
        {displayedRefusal && !form ? (
          <p className={styles.refusal} role="status" data-testid="ward-planned-refusal">
            {displayedRefusal}
          </p>
        ) : null}
      </div>

      <Sheet
        open={form !== null && form.mode !== "cancel" && draft !== null}
        onClose={closeForm}
        title={form?.mode === "change" ? "Change planned admission" : "Book planned admission"}
        portal={false}
        testId="ward-planned-form"
        footer={
          <div className={styles.sheetFoot}>
            <Button onClick={closeForm}>Cancel</Button>
            <Button
              variant="pri"
              onClick={submitDraft}
              disabledReason={
                save.pending
                  ? "Saving"
                  : (draftMissing ?? (overrideReasonMissing ? "Choose an override reason first" : undefined))
              }
              data-testid="ward-planned-submit"
              aria-describedby={form?.mode === "book" && draftIdentity ? selectedIdentityId : undefined}
            >
              {form?.mode === "change" ? "Save" : "Book"}
            </Button>
          </div>
        }
      >
        {draft ? (
          <fieldset
            className={styles.form}
            disabled={save.pending}
            style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}
          >
            {form?.mode === "book" ? (
              <>
                <Field label="Patient">
                  <Select
                    value={draft.who}
                    onChange={(event) => {
                      update({ who: event.target.value as Draft["who"] });
                    }}
                    data-testid="ward-planned-who"
                  >
                    <option value="patient" disabled={getBookablePatients().length === 0}>
                      Existing patient
                    </option>
                    <option value="initials">Initials only</option>
                  </Select>
                </Field>
                {draft.who === "patient" ? (
                  <Field label="Existing patient">
                    <Select
                      value={draft.patientId}
                      onChange={(event) => {
                        update({ patientId: event.target.value });
                      }}
                      data-testid="ward-planned-patient"
                    >
                      <option value="" disabled>
                        Choose the patient
                      </option>
                      {getBookablePatients().map((patient) => (
                        <option key={patient.id} value={patient.id}>
                          {patientIdentityLine(patientOf({ patientId: patient.id }))}
                        </option>
                      ))}
                    </Select>
                  </Field>
                ) : (
                  <>
                    <Field label="Initials" hint="1 to 3 letters">
                      <TextInput
                        value={draft.initials}
                        maxLength={5}
                        autoComplete="off"
                        onChange={(event) => update({ initials: event.target.value })}
                        data-testid="ward-planned-initials"
                      />
                    </Field>
                    <Field label="Age group">
                      <Select
                        value={draft.ageBand}
                        onChange={(event) => {
                          update({ ageBand: event.target.value as Cohort | "" });
                        }}
                        data-testid="ward-planned-age"
                      >
                        <option value="">Choose an age group</option>
                        {COHORTS.map((cohort) => (
                          <option key={cohort} value={cohort}>
                            {cohort}
                          </option>
                        ))}
                      </Select>
                    </Field>
                    <Field label="Recorded sex">
                      <Select
                        value={draft.sex}
                        onChange={(event) => {
                          update({ sex: event.target.value as RecordedSex });
                        }}
                        data-testid="ward-planned-sex"
                      >
                        {RECORDED_SEXES.map((sex) => (
                          <option key={sex} value={sex}>
                            {sex}
                          </option>
                        ))}
                      </Select>
                    </Field>
                    {genderField(false)}
                  </>
                )}
                {draftIdentity ? (
                  <p className={styles.formWho} id={selectedIdentityId} data-testid="ward-planned-selected-identity">
                    Check: {draftIdentity}
                  </p>
                ) : null}
                {draft.who === "patient" && ageUnrecorded(draft.patientId) ? (
                  <p className={styles.formWho} data-testid="ward-planned-check-age">
                    Check age. No date of birth is recorded.
                  </p>
                ) : null}
                {draft.who === "patient" && draft.patientId !== "" ? (
                  <p className={styles.formWho} data-testid="ward-planned-record-gender">
                    {recordGenderText(draft.patientId)}
                  </p>
                ) : null}
              </>
            ) : (
              <>
                <p className={styles.formWho}>{changing ? whoText(changing) : "This booking is no longer listed."}</p>
                {changing && changing.patientId === null ? genderField(changing.gender !== undefined) : null}
                {changing?.patientId ? (
                  <p className={styles.formWho} data-testid="ward-planned-record-gender">
                    {recordGenderText(changing.patientId)}
                  </p>
                ) : null}
              </>
            )}
            <Field label="Reason">
              <Select
                value={draft.reason}
                onChange={(event) => {
                  update({ reason: event.target.value as PlannedAdmissionReason });
                }}
                data-testid="ward-planned-reason"
              >
                <option value="" disabled>
                  Choose a reason
                </option>
                {PLANNED_ADMISSION_REASONS.map((reason) => (
                  <option key={reason} value={reason}>
                    {PLANNED_ADMISSION_REASON_LABELS[reason]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Ward">
              <Select
                value={draft.unitId}
                onChange={(event) => {
                  update({ unitId: event.target.value });
                }}
                data-testid="ward-planned-unit"
              >
                <option value="" disabled>
                  Choose a ward
                </option>
                {HEALTH_SERVICES.map((service) => {
                  const inService = units.filter((unit) => unitHealthService(unit) === service);
                  return inService.length === 0 ? null : (
                    <optgroup key={service} label={service}>
                      {inService.map((unit) => (
                        <option key={unit.id} value={unit.id}>
                          {unit.name}
                        </option>
                      ))}
                    </optgroup>
                  );
                })}
              </Select>
            </Field>
            <div className={styles.pair}>
              <Field label="Day">
                <Select
                  value={String(draft.dayOffset)}
                  onChange={(event) => {
                    const { value } = event.target;
                    update({ dayOffset: value === "unknown" ? value : Number(value) });
                  }}
                  data-testid="ward-planned-day"
                >
                  <option value="" disabled>
                    Choose a day
                  </option>
                  <option value="unknown">Not known yet</option>
                  {plannedDayOffsets(draft.dayOffset).map((offset) => (
                    <option key={offset} value={offset}>
                      {dayLabel(offset)}
                    </option>
                  ))}
                </Select>
              </Field>
              <div>
                <Field label="Arrival time" hint="HH:MM or am/pm">
                  <TimeField
                    value={draft.time}
                    disabled={timeNotKnown}
                    onValueChange={(time) => {
                      update({ time });
                    }}
                    data-testid="ward-planned-time"
                  />
                </Field>
                <Checkbox
                  label="Not known yet"
                  aria-label="Arrival time not known yet"
                  checked={timeNotKnown}
                  // With no day there is no time to give, so the box follows the day.
                  disabled={draft.dayOffset === "unknown"}
                  onChange={(event) => update({ timeNotKnown: event.target.checked, time: "" })}
                  data-testid="ward-planned-time-unknown"
                />
              </div>
            </div>
            <div className={styles.pair}>
              <div>
                <Field label="Expected stay" hint="days">
                  <TextInput
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={PLANNED_ADMISSION_MAX_STAY_DAYS}
                    value={draft.stayDays}
                    disabled={draft.stayNotKnown}
                    onChange={(event) => {
                      update({ stayDays: event.target.value });
                    }}
                    data-testid="ward-planned-stay"
                  />
                </Field>
                <Checkbox
                  label="Not known yet"
                  aria-label="Expected stay not known yet"
                  checked={draft.stayNotKnown}
                  onChange={(event) => update({ stayNotKnown: event.target.checked, stayDays: "" })}
                  data-testid="ward-planned-stay-unknown"
                />
              </div>
              <Field label="Legal status">
                <Select
                  value={draft.legalStatus}
                  onChange={(event) => {
                    update({ legalStatus: event.target.value as LegalStatus });
                  }}
                  data-testid="ward-planned-legal"
                >
                  <option value="" disabled>
                    Choose a legal status
                  </option>
                  {PLANNED_ADMISSION_LEGAL_STATUSES.map((status) => (
                    <option key={status} value={status}>
                      {status}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            {overrideReasonShown ? (
              <Field
                label="Override reason"
                hint={`${draftUnit?.name ?? "This ward"} is not set up for involuntary admissions. Record why this is going ahead anyway.`}
              >
                <Select
                  value={draft.overrideReason ?? ""}
                  onChange={(event) => {
                    const chosen = event.target.value;
                    update({
                      overrideReason: OVERRIDE_REASONS.includes(chosen as OverrideReason)
                        ? (chosen as OverrideReason)
                        : undefined,
                    });
                  }}
                  data-testid="ward-planned-override-reason"
                >
                  <option value="">Choose reason</option>
                  {OVERRIDE_REASONS.map((reason) => (
                    <option key={reason} value={reason}>
                      {reason}
                    </option>
                  ))}
                </Select>
              </Field>
            ) : null}
            {displayedRefusal ? (
              <p className={styles.refusal} role="alert" data-testid="ward-planned-form-refusal">
                {displayedRefusal}
              </p>
            ) : null}
          </fieldset>
        ) : null}
      </Sheet>

      <Sheet
        open={form?.mode === "cancel" && cancelling !== undefined}
        onClose={closeForm}
        title="Cancel planned admission"
        portal={false}
        testId="ward-planned-cancel"
        footer={
          <div className={styles.sheetFoot}>
            <Button onClick={closeForm}>Keep as is</Button>
            <Button
              variant="danger"
              onClick={submitCancel}
              disabledReason={save.pending ? "Saving" : cancelReason === "" ? "Choose a reason first." : undefined}
              data-testid="ward-planned-cancel-confirm"
            >
              {/* Audit 24-7 (CT-19): the final button names who the booking is for. */}
              {cancelling ? `Cancel booking for ${whoText(cancelling)}` : "Cancel booking"}
            </Button>
          </div>
        }
      >
        {cancelling ? (
          <fieldset
            className={styles.form}
            disabled={save.pending}
            style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}
          >
            <p className={styles.formWho}>
              {whoText(cancelling)} · {unitName(cancelling.unitId)} · {plannedArrivalText(cancelling, now)}
            </p>
            <Field label="Reason">
              <Select
                value={cancelReason}
                onChange={(event) => {
                  setCancelReason(event.target.value as PlannedAdmissionCancelReason | "");
                }}
                data-testid="ward-planned-cancel-reason"
              >
                <option value="">Choose a reason</option>
                {PLANNED_ADMISSION_CANCEL_REASONS.map((reason) => (
                  <option key={reason} value={reason}>
                    {PLANNED_ADMISSION_CANCEL_REASON_LABELS[reason]}
                  </option>
                ))}
              </Select>
            </Field>
            {displayedRefusal ? (
              <p className={styles.refusal} role="alert">
                {displayedRefusal}
              </p>
            ) : null}
          </fieldset>
        ) : null}
      </Sheet>
      <ArrivalIdentityDialog
        open={arrivalCheck !== null}
        person={
          arrivalCheck?.patientId && role !== "executive"
            ? patientOf({ patientId: arrivalCheck.patientId }).patient
            : undefined
        }
        identity={arrivalCheck ? identityText(arrivalCheck) : ""}
        wardName={arrivalCheck ? unitName(arrivalCheck.unitId) : ""}
        onClose={() => {
          setArrivalCheck(null);
          setArrivalReason("");
        }}
        onConfirm={() => {
          const planned = arrivalCheck;
          if (arrivalNeedsReason && arrivalReason === "") return;
          setArrivalCheck(null);
          setArrivalReason("");
          if (planned) recordArrival(planned, arrivalNeedsReason && arrivalReason !== "" ? arrivalReason : undefined);
        }}
        confirmDisabledReason={arrivalNeedsReason && arrivalReason === "" ? "Choose a reason first" : undefined}
        testId="ward-planned-arrival-identity"
      >
        {arrivalNeedsReason ? (
          // Q36: a kit radio group, never the browser's own drop-down.
          <fieldset data-testid="ward-planned-arrival-reason">
            <legend>Reason (bed count is old)</legend>
            <p>Recording the arrival takes a bed before the ward confirms its beds.</p>
            {OVERRIDE_REASONS.map((reason) => (
              <Radio
                key={reason}
                name="ward-planned-arrival-reason"
                value={reason}
                checked={arrivalReason === reason}
                onChange={() => setArrivalReason(reason)}
                label={reason}
              />
            ))}
          </fieldset>
        ) : null}
      </ArrivalIdentityDialog>
    </CapacityPanel>
  );
}
