"use client";

import { useMemo, useState } from "react";
import { ClipboardList } from "lucide-react";

import {
  Badge,
  Button,
  Card,
  CardBody,
  CardHead,
  Checkbox,
  DateField,
  Field,
  isoDateAsTyped,
  ListPicker,
  Segmented,
  StateLine,
  TextInput,
  TimeField,
} from "@/components/wf";
import { GatedButton, permitFromRoleGate } from "@/components/ward-management/shell/gated-action";
import { useIsDatesOnlyStay } from "@/components/ward-management/shell/ward-access";
import { minuteOfDayFromClockText, type Instant } from "../ward-clock";
import { usePrintClock } from "../use-print-clock";
import type { WardFlowEvent, WardFlowRole } from "../ward-flow-events";
import type { Patient } from "../ward-patients";
import { uploadedFileLabel } from "../ward-uploaded-file";
import { checkChosenFile } from "../ward-file-check-lazy";
import { FilePreviewButton } from "../ward-file-preview";
import {
  CARE_PLAN_AGREED_BY_MAX,
  CARE_PLAN_CONTACT_NAME_MAX,
  CARE_PLAN_CONTACT_PHONE_MAX,
  CARE_PLAN_HELPS,
  CARE_PLAN_HELPS_EXTRA_MAX,
  CARE_PLAN_TYPES,
  CULTURAL_SUPPORT_REQUESTS,
  TRIBUNAL_OUTCOMES,
  carerToldMoments,
  currentCarePlan,
  frequentPresenterTag,
  tribunalHearingPassedWithoutOutcome,
  validateCarePlanInput,
  type CarePlanHelp,
  type CarePlanType,
  type CarerToldMoment,
  type CulturalSupportRequest,
  type TribunalOutcome,
} from "../ward-patient-care-plans";
import { useDirtyStateGuard } from "../use-dirty-state-guard";
import type { UploadedFileType } from "../ward-model-vocabulary";
import { useWardFlowSelect } from "../ward-flow-provider";
import type { Admission } from "../ward-admissions";
import type { Movement } from "../ward-model";
import { createPatientResolver } from "../ward-patient-resolver";
import { supportNotificationSubjects } from "../ward-support-notifications";
import { recordedDayPassed } from "./patient-date-passed";
import styles from "./patient-care-plans-card.module.css";

// `never`: this desk can never take the action, so its control is left out (F-54, A9-35).
type Gate = (eventType: WardFlowEvent["type"]) => { allowed: boolean; reason?: string; never?: boolean };

const OCCASION_LABEL: Record<CarerToldMoment["occasion"], string> = {
  admission: "Admission",
  transfer: "Transfer",
  discharge: "Discharge",
};

/** "04/11/2026", as typed. Dates are never turned into a countdown (D-93). */
function typedDay(iso: string | undefined): string {
  return iso ? isoDateAsTyped(iso) || iso : "Not recorded";
}

type Draft = {
  type: CarePlanType | "";
  agreedBy: string;
  agreedOn: string;
  reviewOn: string;
  contactName: string;
  contactPhone: string;
  helps: CarePlanHelp[];
  helpsExtra: string;
  attachment?: { fileType: UploadedFileType; sizeBytes: number };
};
/** Forms open blank: nothing clinical is pre-selected. */
const BLANK: Draft = {
  type: "",
  agreedBy: "",
  agreedOn: "",
  reviewOn: "",
  contactName: "",
  contactPhone: "",
  helps: [],
  helpsExtra: "",
};

/**
 * Care plan, tribunal hearing date, carer told and cultural support on the patient's Now tab (Josh,
 * 9 Nov 2026, care plans and safety flags thread: defaults approved). Presentation and form only;
 * every change is an engine event and the reducer is the gate.
 */
export function PatientCarePlansCard({
  patient,
  now,
  todayIso,
  nowClock,
  hasCarer,
  episodes,
  gate,
  role,
  run,
}: {
  patient: Patient;
  /** The route's role, which every event is recorded under. */
  role: WardFlowRole;
  now: Instant;
  todayIso: string;
  nowClock: string;
  /** False when the record holds no carer or support person. */
  hasCarer: boolean;
  /** Earlier episodes of care, for the frequent presenter tag. */
  episodes?: readonly { kind: string; start: string }[];
  gate: Gate;
  run: (event: WardFlowEvent, success: string, onRefused: (reason: string) => void) => void;
}) {
  const { movements, admissions, patients, referrals, supportNotifications } = useWardFlowSelect(
    "movements",
    "admissions",
    "patients",
    "referrals",
    "supportNotifications",
  );
  const { clock, clockWithDay } = usePrintClock();
  const hearingClock = (time: string) => {
    const minute = minuteOfDayFromClockText(time);
    return minute === undefined ? time : clock(minute);
  };
  // The advisory checklist's completed moves for this person, newest first (`RECORD_SUPPORT_NOTIFICATION`).
  const carerTold = useMemo(() => {
    // D-14: the person behind each move is read through the allow-listed resolver, never here.
    const resolve = createPatientResolver({ patients, referrals, movements });
    const mine = (subject: Movement | Admission | undefined) =>
      subject !== undefined && resolve(subject).patient?.id === patient.id;
    const subjects = supportNotificationSubjects({ movements, admissions, patients, referrals }).filter(
      (subject) =>
        mine(movements.find((movement) => movement.id === subject.movementId)) ||
        mine(admissions.find((admission) => admission.id === subject.admissionId)),
    );
    return carerToldMoments(subjects, supportNotifications);
  }, [movements, admissions, patients, referrals, supportNotifications, patient.id]);
  const [form, setForm] = useState<"none" | "plan" | "hearing">("none");
  const [draft, setDraft] = useState<Draft>(BLANK);
  const [hearingDate, setHearingDate] = useState("");
  const [hearingTime, setHearingTime] = useState("");
  // What was typed in the two optional fields, so a date or time that does not parse is refused
  // rather than saved as blank.
  const [reviewOnText, setReviewOnText] = useState("");
  const [hearingTimeText, setHearingTimeText] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  // The chosen file stays in this browser only so it can be previewed; the plan keeps its type and size.
  const [chosenFile, setChosenFile] = useState<File | null>(null);
  const [attachProblem, setAttachProblem] = useState<string | null>(null);
  // R2-25-04: leaving with typed details asks first. Memory only; nothing typed is kept (D-18, D-67).
  const typed = JSON.stringify([draft, reviewOnText, hearingDate, hearingTime, hearingTimeText]);
  useDirtyStateGuard({
    isDirty:
      (form === "plan" && (JSON.stringify(draft) !== JSON.stringify(BLANK) || reviewOnText !== "")) ||
      (form === "hearing" && (hearingDate !== "" || hearingTimeText !== "")),
    value: typed,
    confirmMessage: "You have details typed that are not saved. Leave without saving them?",
  });
  const plan = currentCarePlan(patient.carePlans);
  const superseded = (patient.carePlans ?? []).filter((item) => item.status === "Superseded").length;
  const hearing = patient.tribunalHearing;
  const hearingPassed = tribunalHearingPassedWithoutOutcome(hearing, todayIso, nowClock);
  const presenter = frequentPresenterTag(episodes, patient.carePlans, todayIso);
  const planGate = gate("RECORD_CARE_PLAN");
  const hearingGate = gate("RECORD_TRIBUNAL_HEARING");
  const outcomeGate = gate("RECORD_TRIBUNAL_OUTCOME");
  const culturalGate = gate("SET_CULTURAL_SUPPORT_REQUEST");
  function open(next: "plan" | "hearing") {
    setProblem(null);
    setChosenFile(null);
    setAttachProblem(null);
    setDraft(BLANK);
    setHearingDate("");
    setHearingTime("");
    setReviewOnText("");
    setHearingTimeText("");
    setForm(next);
  }

  function savePlan() {
    if (draft.type === "") return setProblem("Choose the plan type.");
    if (reviewOnText.trim() && !draft.reviewOn) return setProblem("The review date is not a real date.");
    const input = {
      type: draft.type,
      agreedBy: draft.agreedBy,
      agreedOn: draft.agreedOn,
      ...(draft.reviewOn ? { reviewOn: draft.reviewOn } : {}),
      contactName: draft.contactName,
      contactPhone: draft.contactPhone,
      helps: draft.helps,
      helpsExtra: draft.helpsExtra,
    };
    const checked = validateCarePlanInput(input);
    if (typeof checked === "string") return setProblem(checked);
    setProblem(null);
    setForm("none");
    run(
      {
        type: "RECORD_CARE_PLAN",
        role,
        now,
        patientId: patient.id,
        plan: { ...checked.plan, ...(draft.attachment ? { attachment: draft.attachment } : {}) },
      },
      plan ? "Care plan recorded. The earlier plan is marked superseded." : "Care plan recorded",
      // A refused save reopens the form with what was typed, so nothing has to be entered again.
      (reason) => {
        setProblem(reason);
        setForm("plan");
      },
    );
  }

  function saveHearing() {
    if (!hearingDate) return setProblem("Enter the hearing date.");
    if (hearingTimeText.trim() && !hearingTime) return setProblem("Enter the hearing time, like 2:30 pm or 14:30.");
    setProblem(null);
    setForm("none");
    run(
      {
        type: "RECORD_TRIBUNAL_HEARING",
        role,
        now,
        patientId: patient.id,
        date: hearingDate,
        ...(hearingTime ? { time: hearingTime } : {}),
      },
      "Tribunal hearing date recorded",
      (reason) => {
        setProblem(reason);
        setForm("hearing");
      },
    );
  }

  function saveOutcome(outcome: TribunalOutcome) {
    run(
      { type: "RECORD_TRIBUNAL_OUTCOME", role, now, patientId: patient.id, outcome },
      `Hearing outcome recorded: ${outcome}`,
      setProblem,
    );
  }

  function setCultural(value: string) {
    const request = (CULTURAL_SUPPORT_REQUESTS as readonly string[]).includes(value)
      ? (value as CulturalSupportRequest)
      : null;
    run(
      { type: "SET_CULTURAL_SUPPORT_REQUEST", role, now, patientId: patient.id, request },
      request ? "Cultural support request recorded" : "Cultural support request taken off",
      setProblem,
    );
  }

  // A person this desk knows by dates only: their facts are not sent, so none reads as missing or is
  // offered for change.
  if (useIsDatesOnlyStay()(patient.id))
    return (
      <Card data-testid="ward-patient-care-plan-card">
        <CardHead icon={ClipboardList} title="Care and safety" level={3} />
        <CardBody flush>
          <dl className={`${styles.facts} ${styles.factRows}`}>
            {["Care plan", "Tribunal hearing", "Carer told", "Cultural support"].map((label) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>Withheld, dates only</dd>
              </div>
            ))}
          </dl>
        </CardBody>
      </Card>
    );

  // V3-25: the frequent presenter chip already says "No care plan", so it is not said twice.
  const noPlanRow = form !== "plan" && !plan && !presenter;
  const addPlanButton = (
    <GatedButton
      permit={permitFromRoleGate(planGate)}
      size="sm"
      variant="sec"
      onPress={() => open("plan")}
      data-testid="ward-patient-add-care-plan"
    >
      Add care plan
    </GatedButton>
  );

  return (
    <Card data-testid="ward-patient-care-plan-card">
      <CardHead
        icon={ClipboardList}
        title="Care and safety"
        level={3}
        action={
          // A-20: with no plan yet the button sits on the Care plan row, beside what it changes.
          form === "plan" || noPlanRow ? null : addPlanButton
        }
      />
      <CardBody flush>
        {presenter || patient.culturalSupportRequested ? (
          <p className={styles.tags} data-testid="ward-patient-care-flags">
            {presenter ? <Badge size="sm">{presenter}</Badge> : null}
            {patient.culturalSupportRequested ? (
              <Badge size="sm">{`${patient.culturalSupportRequested} requested`}</Badge>
            ) : null}
          </p>
        ) : null}
        {problem ? (
          <p className={styles.problem} role="alert">
            {problem}
          </p>
        ) : null}

        {form === "plan" ? (
          <form
            className={styles.form}
            aria-label="Add care plan"
            onSubmit={(event) => {
              event.preventDefault();
              savePlan();
            }}
          >
            {/* Q36: a kit choice, never the browser's drop-down. Nothing starts chosen. */}
            <div className={styles.choice}>
              <span className={styles.choiceLabel}>Plan type</span>
              <Segmented<CarePlanType | "">
                label="Plan type"
                items={CARE_PLAN_TYPES.map((type) => ({ id: type, label: type }))}
                value={draft.type}
                onChange={(type) => setDraft({ ...draft, type })}
                className={styles.seg}
              />
            </div>
            <Field label="Agreed by" hint="Role or team">
              <TextInput
                value={draft.agreedBy}
                maxLength={CARE_PLAN_AGREED_BY_MAX}
                onChange={(event) => setDraft({ ...draft, agreedBy: event.target.value })}
              />
            </Field>
            <div className={styles.pair}>
              <Field label="Date agreed" hint="DD/MM/YYYY">
                <DateField value={draft.agreedOn} onValueChange={(agreedOn) => setDraft({ ...draft, agreedOn })} />
              </Field>
              <Field label="Review date" hint="DD/MM/YYYY">
                <DateField
                  value={draft.reviewOn}
                  onValueChange={(reviewOn) => setDraft((current) => ({ ...current, reviewOn }))}
                  onRawTextChange={setReviewOnText}
                />
              </Field>
            </div>
            <div className={styles.pair}>
              <Field label="Key contact">
                <TextInput
                  value={draft.contactName}
                  maxLength={CARE_PLAN_CONTACT_NAME_MAX}
                  onChange={(event) => setDraft({ ...draft, contactName: event.target.value })}
                />
              </Field>
              <Field label="Contact phone">
                <TextInput
                  value={draft.contactPhone}
                  inputMode="tel"
                  maxLength={CARE_PLAN_CONTACT_PHONE_MAX}
                  onChange={(event) => setDraft({ ...draft, contactPhone: event.target.value })}
                />
              </Field>
            </div>
            <fieldset className={styles.helps}>
              <legend>What helps</legend>
              {CARE_PLAN_HELPS.map((help) => (
                <Checkbox
                  key={help}
                  label={help}
                  checked={draft.helps.includes(help)}
                  onChange={(event) =>
                    setDraft({
                      ...draft,
                      helps: event.target.checked
                        ? [...draft.helps, help]
                        : draft.helps.filter((item) => item !== help),
                    })
                  }
                />
              ))}
            </fieldset>
            <Field label="One short note" hint="Optional">
              <TextInput
                value={draft.helpsExtra}
                maxLength={CARE_PLAN_HELPS_EXTRA_MAX}
                onChange={(event) => setDraft({ ...draft, helpsExtra: event.target.value })}
              />
            </Field>
            <Field label="Attach the plan" help="Only the file's type and size are kept in this prototype.">
              <input
                type="file"
                className={styles.file}
                accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"
                onChange={(event) => {
                  const input = event.target;
                  const file = input.files?.[0];
                  setAttachProblem(null);
                  if (!file) {
                    setChosenFile(null);
                    setDraft((current) => ({ ...current, attachment: undefined }));
                    return;
                  }
                  // The type is read from the file's first bytes; the name is dropped (H-0049).
                  void checkChosenFile(file).then((checked) => {
                    if (!checked.ok) {
                      setAttachProblem(checked.message);
                      setChosenFile(null);
                      setDraft((current) => ({ ...current, attachment: undefined }));
                      input.value = "";
                      return;
                    }
                    setChosenFile(file);
                    setDraft((current) => ({
                      ...current,
                      attachment: { fileType: checked.fileType, sizeBytes: checked.sizeBytes },
                    }));
                  });
                }}
              />
              {attachProblem ? <StateLine kind="error" compact title={attachProblem} /> : null}
              {chosenFile ? <FilePreviewButton className={styles.previewButton} getBlob={() => chosenFile} /> : null}
            </Field>
            <div className={styles.actions}>
              <Button type="submit" size="sm" variant="pri">
                Save care plan
              </Button>
              <Button type="button" size="sm" variant="ghost" onClick={() => setForm("none")}>
                Cancel
              </Button>
            </div>
          </form>
        ) : plan ? (
          <>
            <dl className={styles.facts} data-testid="ward-patient-care-plan-current">
              <div>
                <dt>Plan</dt>
                <dd>
                  {plan.type} <Badge size="sm">Current</Badge>
                </dd>
              </div>
              <div>
                <dt>Agreed</dt>
                <dd>
                  {`${plan.agreedBy} · `}
                  <span className={styles.mono}>{typedDay(plan.agreedOn)}</span>
                </dd>
              </div>
              <div>
                <dt>Review</dt>
                <dd>
                  <span className={styles.mono}>{typedDay(plan.reviewOn)}</span>
                  {/* Root cause 2.3: the tribunal date's own "date passed" pattern, for the review date. */}
                  {recordedDayPassed(plan.reviewOn, todayIso) ? (
                    <>
                      {" "}
                      <Badge size="sm" tone="warning">
                        Review date passed
                      </Badge>
                    </>
                  ) : null}
                </dd>
              </div>
              <div>
                <dt>Key contact</dt>
                <dd>
                  {plan.contactName ?? "Not recorded"}
                  {plan.contactPhone ? <span className={styles.mono}> · {plan.contactPhone}</span> : null}
                </dd>
              </div>
              <div>
                <dt>What helps</dt>
                <dd>
                  {plan.helps.length ? plan.helps.join(", ") : "Not recorded"}
                  {plan.helpsExtra ? <span className={styles.note}>{plan.helpsExtra}</span> : null}
                </dd>
              </div>
              <div>
                <dt>Attachment</dt>
                <dd>
                  {plan.attachment ? <span className={styles.mono}>{uploadedFileLabel(plan.attachment)}</span> : "None"}
                </dd>
              </div>
            </dl>
            {superseded ? (
              <p className={styles.quiet}>
                {superseded === 1 ? "1 earlier plan" : `${superseded} earlier plans`} kept as superseded.
              </p>
            ) : null}
          </>
        ) : null}

        {/* A-20: one row for each item: label, value, then its button. */}
        <dl className={`${styles.facts} ${styles.factRows}`}>
          {noPlanRow ? (
            <div data-testid="ward-patient-care-plan-none">
              <dt>Care plan</dt>
              <dd>None recorded</dd>
              <dd className={styles.factAction}>{addPlanButton}</dd>
            </div>
          ) : null}
          <div data-testid="ward-patient-tribunal-hearing">
            <dt>Tribunal hearing</dt>
            <dd>
              {hearing ? (
                <>
                  <span className={styles.mono}>
                    {typedDay(hearing.date)}
                    {hearing.time ? ` ${hearingClock(hearing.time)}` : ""}
                  </span>
                  {hearing.outcome ? (
                    <>
                      {" · "}
                      {hearing.outcome.value}, recorded{" "}
                      <span className={styles.mono}>{clockWithDay(hearing.outcome.recordedAt, now)}</span>
                    </>
                  ) : null}
                  {hearingPassed ? (
                    <Badge size="sm" tone="warning">
                      Hearing date passed, outcome not recorded
                    </Badge>
                  ) : null}
                </>
              ) : (
                "Not recorded"
              )}
              {form === "hearing" ? (
                <span className={styles.inline}>
                  <Field label="Hearing date" hint="DD/MM/YYYY">
                    <DateField value={hearingDate} onValueChange={setHearingDate} />
                  </Field>
                  <Field label="Time" hint="HH:MM or am/pm, optional">
                    <TimeField value={hearingTime} onValueChange={setHearingTime} onTextChange={setHearingTimeText} />
                  </Field>
                  <Button size="sm" variant="pri" onClick={saveHearing}>
                    Save date
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setForm("none")}>
                    Cancel
                  </Button>
                </span>
              ) : hearing && !hearing.outcome && !outcomeGate.never ? (
                <span className={styles.inline}>
                  <span className={styles.outcomeGroup}>
                    <span className={styles.quietInline}>Outcome</span>
                    {TRIBUNAL_OUTCOMES.map((outcome) => (
                      <Button
                        key={outcome}
                        size="sm"
                        variant="ghost"
                        onClick={() => saveOutcome(outcome)}
                        disabledReason={outcomeGate.allowed ? undefined : outcomeGate.reason}
                      >
                        {outcome}
                      </Button>
                    ))}
                  </span>
                </span>
              ) : null}
            </dd>
            {form === "hearing" ? null : (
              <dd className={styles.factAction}>
                <GatedButton
                  permit={permitFromRoleGate(hearingGate)}
                  size="sm"
                  variant="sec"
                  onPress={() => open("hearing")}
                >
                  {hearing ? "New hearing date" : "Record date"}
                </GatedButton>
              </dd>
            )}
          </div>

          <div data-testid="ward-patient-carer-told">
            <dt>Carer told</dt>
            <dd>
              {hasCarer ||
              carerTold.some((moment) => moment.status === "told" || moment.status === "not-applicable") ? (
                <span className={styles.moments}>
                  {carerTold.map((moment) => (
                    <span key={moment.occasion}>
                      {OCCASION_LABEL[moment.occasion]}:{" "}
                      {moment.status === "told" ? (
                        <>
                          Told{moment.who ? ` ${moment.who}` : ""} ·{" "}
                          <span className={styles.mono}>
                            {moment.contactedAt === undefined ? "" : clockWithDay(moment.contactedAt, now)}
                          </span>
                        </>
                      ) : moment.status === "not-yet" ? (
                        <Badge size="sm" tone="warning">
                          Not yet
                        </Badge>
                      ) : moment.status === "not-applicable" ? (
                        "Not applicable"
                      ) : (
                        <span className={styles.quietInline}>None on record</span>
                      )}
                    </span>
                  ))}
                </span>
              ) : (
                "No carer recorded"
              )}
            </dd>
          </div>

          <div data-testid="ward-patient-cultural-support">
            <dt>Cultural support</dt>
            {culturalGate.never ? (
              // F-54 (A9-35): a desk that can never record it reads the answer, with no picker.
              <dd data-testid="ward-patient-cultural-support-value">
                {patient.culturalSupportRequested ? `${patient.culturalSupportRequested} requested` : "Not requested"}
              </dd>
            ) : (
              // The picker's own label is the row's middle words, and its box the row's action.
              <dd className={styles.factPicker}>
                <ListPicker
                  label="Asked for by the person or family"
                  value={patient.culturalSupportRequested ?? "none"}
                  options={[
                    { value: "none", label: "Not requested" },
                    ...CULTURAL_SUPPORT_REQUESTS.map((request) => ({ value: request, label: `${request} requested` })),
                  ]}
                  onChange={(next) => {
                    const choice = (next ?? "none") as CulturalSupportRequest | "none";
                    if (choice !== (patient.culturalSupportRequested ?? "none")) setCultural(choice);
                  }}
                  disabledReason={culturalGate.allowed ? undefined : culturalGate.reason}
                  testId="ward-patient-cultural-support-picker"
                />
              </dd>
            )}
          </div>
        </dl>
      </CardBody>
    </Card>
  );
}
