"use client";

import Link from "next/link";
import { createContext, useContext, useMemo, type MouseEvent } from "react";
import {
  BedSingle,
  Building2,
  CircleHelp,
  ClipboardList,
  FileText,
  Hospital,
  LayoutDashboard,
  MapPin,
  PhoneCall,
  Plus,
  Users,
} from "lucide-react";

import { StatusGlyph, TierTile, durMinutes, type WfTone } from "@/components/wf";
import { calendarDateOf, demoDayZero } from "@/components/ward-management/ward-clock";
import { destinationUnit, isOpen, stageCopy } from "@/components/ward-management/ward-derivations";
import { useOptionalWardFlow } from "@/components/ward-management/ward-flow-provider";
import type { Movement, MovementStage, Unit } from "@/components/ward-management/ward-model";
import { patientAgeYears, patientListName, type Patient } from "@/components/ward-management/ward-patients";
import {
  movementUmrn,
  resolveSubjectPatient,
  type PatientLookup,
} from "@/components/ward-management/ward-patient-resolver";
import { edById, siteByCode } from "@/components/ward-management/ward-sites";
import { movementHref, patientHref, unitHref, wardBoardHref } from "@/components/ward-management/shell/ward-facade";
import { unitReadyBedCount } from "@/components/ward-management/search/ward-smart-search";

import type { Census, CensusRow } from "@/components/ward-management/search/patient-census";
import { censusRowsByPatient, nextStepLine, whereNowLine } from "@/components/ward-management/search/search-answers";
import styles from "@/components/ward-management/search/global-search-preview.module.css";
import { referralBoardHref } from "@/components/ward-management/ed/ed-bed-search-step";
import { isConstantObservation, observationSummary } from "@/components/ward-management/ward-observation";
import { originName } from "@/components/ward-management/ward-movement-origin";
import { ED_ARRIVAL_NOT_RECORDED, edWaitStart } from "@/components/ward-management/ward-shared-figures";
import local from "@/components/ward-redesign/pop-search/search.module.css";

/**
 * THE RIGHT-HAND PREVIEW OF THE HEADER SEARCH PALETTE (Josh, 8 Oct 2026, option B).
 *
 * It shows enough of the highlighted row to confirm it is the right record before anyone leaves the
 * page: name, UMRN, age and stage for a person or movement, ready beds for a ward. Everything is read
 * from the records the palette already holds. Nothing is scored, ranked or computed as a deadline:
 * a wait is the time since the movement's own `openedAt`.
 */
type GlobalSearchPreviewItem = {
  kind: string;
  id: string;
  title: string;
  meta: string;
  href: string;
  /** For a task row, the movement it belongs to. */
  movementId?: string;
  /** For a referral, ward-stay or answer row, the person it is about, so the preview shows them. */
  personId?: string;
  tone?: WfTone;
};

type PreviewProps = {
  item: GlobalSearchPreviewItem;
  patients: readonly Patient[];
  /** D-39: a journey linked through a referral needs the referral to find its UMRN. */
  referrals?: PatientLookup["referrals"];
  movements: readonly Movement[];
  units: Unit[];
  now?: number;
  dayZero?: Date;
  /** Called on a plain click of any action, so the palette can close and remember the record. */
  onOpen: (event: MouseEvent<HTMLAnchorElement>, href: string) => void;
  /**
   * The Patients page's census, when the palette built one: each person's "where now" and next step
   * come from it, so the header and the Patients page say the same thing. Absent means no such lines.
   */
  census?: Census | null;
  canOpenHref?: (href: string) => boolean;
};

const allowPreviewNavigation = () => true;
const PreviewNavigation = createContext<(href: string) => boolean>(allowPreviewNavigation);

const JOURNEY: readonly MovementStage[] = [
  "placement_requested",
  "destination_review",
  "accepted_awaiting_bed",
  "handover_ready",
  "moving",
];

function journeyIndex(stage: MovementStage): number {
  if (stage === "pulled") return JOURNEY.indexOf("accepted_awaiting_bed");
  if (stage === "arrived") return JOURNEY.length;
  return JOURNEY.indexOf(stage);
}

function shortSex(sex: string | undefined): string | undefined {
  if (sex === "Female") return "F";
  if (sex === "Male") return "M";
  return sex;
}

function dayMonthYear(iso: string): string {
  const [year, month, day] = iso.split("-");
  return year && month && day ? `${day}/${month}/${year}` : iso;
}

function initials(name: string): string {
  const parts = name.split(/[\s,]+/).filter(Boolean);
  // Display names read "Family, Given", so the given name's initial leads.
  const ordered = name.includes(",") && parts.length > 1 ? [parts[1], parts[0]] : parts;
  return ordered
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function personSub(patient: Patient, activeDate: Date): string {
  const age = patientAgeYears(patient, activeDate);
  return [patient.umrn, Number.isFinite(age) && age >= 0 ? `${age}y` : null, shortSex(patient.sex)]
    .filter(Boolean)
    .join(" · ");
}

/** Mock-up: `word` false under a "Waiting" label, so the row does not say waiting twice. */
function waited(movement: Movement, now: number | undefined, word = true): string | null {
  if (now === undefined) return null;
  // Item 2c (D-296): no recorded ED arrival says so, never a wait counted from the raise time.
  const start = edWaitStart(movement);
  if (start === undefined) return ED_ARRIVAL_NOT_RECORDED;
  const minutes = now - start;
  return Number.isFinite(minutes) && minutes >= 0 ? `${durMinutes(minutes)}${word ? " waiting" : ""}` : null;
}

function Action({
  href,
  primary,
  children,
  onOpen,
  testId,
}: {
  href: string;
  primary?: boolean;
  children: string;
  onOpen: PreviewProps["onOpen"];
  testId?: string;
}) {
  const canOpenHref = useContext(PreviewNavigation);
  if (!canOpenHref(href)) return null;
  return (
    <Link
      href={href}
      className={primary ? styles.primary : styles.secondary}
      onClick={(event) => {
        if (!canOpenHref(href)) event.preventDefault();
        else onOpen(event, href);
      }}
      data-testid={testId}
    >
      {children}
    </Link>
  );
}

function Journey({ stage }: { stage: MovementStage }) {
  const current = journeyIndex(stage);
  return (
    <ol className={styles.journey} aria-label={`Movement: ${stageCopy[stage].label}`}>
      {JOURNEY.map((step, index) => {
        const state = index < current ? "done" : index === current ? "current" : "next";
        return (
          <li
            key={step}
            className={styles.journeyStep}
            data-state={state}
            aria-current={state === "current" ? "step" : undefined}
          >
            <span className={styles.node} aria-hidden="true">
              {state === "done" ? (
                <svg viewBox="0 0 10 10" width="10" height="10">
                  <path d="M1.5 5.2 3.8 7.5 8.5 2.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
                </svg>
              ) : (
                index + 1
              )}
            </span>
            <span className={`${styles.stepLabel} ${state === "current" ? local.stepCurrent : "sr-only"}`}>
              {stageCopy[step].shortLabel}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function MovementPreview({
  movement,
  task,
  lookup,
  units,
  now,
  activeDate,
  onOpen,
  censusRow,
}: {
  movement: Movement;
  task?: GlobalSearchPreviewItem;
  lookup: PatientLookup;
  units: Unit[];
  now?: number;
  activeDate: Date;
  onOpen: PreviewProps["onOpen"];
  censusRow?: CensusRow;
}) {
  const next = censusRow ? nextStepLine(censusRow) : undefined;
  const subject = resolveSubjectPatient(movement, lookup);
  const patient = subject.patient;
  const destination = destinationUnit(movement, units);
  const declined = movement.declines
    .map((decline) => units.find((unit) => unit.id === decline.unitId)?.name)
    .filter((name): name is string => Boolean(name));
  const wait = isOpen(movement) ? waited(movement, now, false) : null;
  const needs = [
    movement.cohort,
    movement.security,
    isConstantObservation(movement.observation) ? observationSummary(movement.observation) : null,
  ]
    .filter(Boolean)
    .join(" · ");
  // The movement's own referral first; the same patient's referral is only a fallback when that link is missing.
  const referrals = lookup.referrals ?? [];
  const linkedReferral =
    referrals.find((ref) => ref.id === movement.referralId) ??
    (patient !== undefined
      ? referrals.find((ref) => resolveSubjectPatient(ref, lookup).patient?.id === patient.id)
      : undefined);

  return (
    <>
      <div className={styles.head}>
        <span className={styles.avatar} aria-hidden="true">
          {initials(subject.formalName)}
        </span>
        <div className={styles.headText}>
          <p className={styles.title}>{subject.formalName}</p>
          <p className={styles.sub}>{patient ? personSub(patient, activeDate) : subject.umrn}</p>
        </div>
        <TierTile tier={movement.urgency} />
      </div>
      {task ? (
        <p className={styles.signal}>
          <StatusGlyph tone={task.tone ?? "warning"} />
          <span>{task.title}</span>
        </p>
      ) : null}
      <Journey stage={movement.stage} />
      {/* Mock-up: no Stage row; the stepper above shows the stage and names it aloud. */}
      <dl className={`${styles.facts} ${local.facts}`}>
        {wait ? (
          <>
            <dt>Waiting</dt>
            <dd className={styles.mono}>{wait}</dd>
          </>
        ) : null}
        <dt>From</dt>
        <dd>{originName(movement) ?? movement.originEdId}</dd>
        {destination ? (
          <>
            <dt>{movement.acceptedUnitId ? "Accepted" : "Referred"}</dt>
            <dd>{destination.name}</dd>
          </>
        ) : null}
        <dt>Needs</dt>
        <dd>{needs}</dd>
        {movement.blocker ? (
          <>
            <dt>Held up by</dt>
            <dd>{movement.blocker}</dd>
          </>
        ) : null}
        {declined.length > 0 ? (
          <>
            <dt>Declined</dt>
            <dd>
              <StatusGlyph tone="closed" />
              {declined.length > 1 ? `${declined[0]} +${declined.length - 1}` : declined[0]}
            </dd>
          </>
        ) : null}
        {movement.legalForm ? (
          <>
            <dt>Form</dt>
            <dd>Form {movement.legalForm.code} recorded</dd>
          </>
        ) : null}
        <dt>Owner</dt>
        <dd>{movement.owner || "No owner"}</dd>
        {next ? (
          <>
            <dt>Next</dt>
            <dd data-testid="ward-global-search-preview-next">{next}</dd>
          </>
        ) : null}
      </dl>
      <div className={styles.actions}>
        {/* Redesign: the person leads, so Open patient is the one filled button (Open movement
            takes its place when no person is linked). */}
        {patient ? (
          <Action href={patientHref(patient.id)} primary onOpen={onOpen} testId="ward-global-search-preview-open">
            Open patient
          </Action>
        ) : null}
        <Action href={movementHref(movement.id)} primary={!patient} onOpen={onOpen}>
          Open movement
        </Action>
        {linkedReferral ? (
          <Action
            href={referralBoardHref(linkedReferral.id)}
            onOpen={onOpen}
            testId="ward-global-search-preview-open-referral"
          >
            Open referral
          </Action>
        ) : null}
      </div>
    </>
  );
}

function PersonPreview({
  patient,
  lookup,
  movements,
  units,
  now,
  activeDate,
  onOpen,
  censusRow,
}: {
  patient: Patient;
  lookup: PatientLookup;
  movements: readonly Movement[];
  units: Unit[];
  now?: number;
  activeDate: Date;
  onOpen: PreviewProps["onOpen"];
  censusRow?: CensusRow;
}) {
  const name = patientListName(patient);
  const whereNow = censusRow ? whereNowLine(censusRow) : "";
  const next = censusRow ? nextStepLine(censusRow) : undefined;
  // A ward stay (on the ward, a reserved bed or the ward's waiting list) opens that ward, and its bed
  // when one is recorded, through the same address the Patients page's "Ward bed" button uses.
  const stayUnitId = censusRow?.kind === "admission" ? censusRow.unitId : undefined;
  const stayHref = stayUnitId
    ? `${unitHref(stayUnitId)}${censusRow?.bedNumber !== undefined ? `?bed=${censusRow.bedNumber}` : ""}`
    : undefined;
  // Through the shared resolver, never the raw patient link (archived D-14 default-deny).
  const openMovement = movements.find(
    (movement) => isOpen(movement) && resolveSubjectPatient(movement, lookup).patient?.id === patient.id,
  );
  const destination = openMovement ? destinationUnit(openMovement, units) : undefined;
  const wait = openMovement ? waited(openMovement, now, false) : null;
  const personReferrals = lookup.referrals ?? [];
  const linkedReferral =
    (openMovement !== undefined ? personReferrals.find((ref) => ref.id === openMovement.referralId) : undefined) ??
    personReferrals.find((ref) => resolveSubjectPatient(ref, lookup).patient?.id === patient.id);

  return (
    <>
      <div className={styles.head}>
        <span className={styles.avatar} aria-hidden="true">
          {initials(name)}
        </span>
        <div className={styles.headText}>
          <p className={styles.title}>{name}</p>
          <p className={styles.sub}>{personSub(patient, activeDate)}</p>
        </div>
      </div>
      {openMovement ? <Journey stage={openMovement.stage} /> : null}
      <dl className={`${styles.facts} ${local.facts}`}>
        <dt>Born</dt>
        <dd className={styles.mono}>{dayMonthYear(patient.dateOfBirth)}</dd>
        {patient.preferredName ? (
          <>
            <dt>Preferred</dt>
            <dd>{patient.preferredName}</dd>
          </>
        ) : null}
        {patient.legalStatus ? (
          <>
            <dt>Status</dt>
            <dd>{patient.legalStatus}</dd>
          </>
        ) : null}
        {whereNow ? (
          <>
            <dt>Now</dt>
            <dd data-testid="ward-global-search-preview-where">{whereNow}</dd>
          </>
        ) : null}
        {next ? (
          <>
            <dt>Next</dt>
            <dd data-testid="ward-global-search-preview-next">{next}</dd>
          </>
        ) : null}
        {openMovement ? (
          <>
            <dt>Movement</dt>
            <dd>{stageCopy[openMovement.stage].label}</dd>
            {wait ? (
              <>
                <dt>Waiting</dt>
                <dd className={styles.mono}>{wait}</dd>
              </>
            ) : null}
            <dt>From</dt>
            <dd>{originName(openMovement) ?? openMovement.originEdId}</dd>
            {destination ? (
              <>
                <dt>{openMovement.acceptedUnitId ? "Accepted" : "Referred"}</dt>
                <dd>{destination.name}</dd>
              </>
            ) : null}
          </>
        ) : (
          <>
            <dt>Movement</dt>
            <dd>None open</dd>
          </>
        )}
        {patient.catchmentCommunityTeam ? (
          <>
            <dt>Team</dt>
            <dd>{patient.catchmentCommunityTeam}</dd>
          </>
        ) : null}
      </dl>
      <div className={styles.actions}>
        <Action href={patientHref(patient.id)} primary onOpen={onOpen} testId="ward-global-search-preview-open">
          Open patient
        </Action>
        {stayHref ? (
          <Action href={stayHref} onOpen={onOpen} testId="ward-global-search-preview-open-ward">
            {censusRow?.bedNumber !== undefined ? "Open bed" : "Open ward"}
          </Action>
        ) : null}
        {openMovement ? (
          <Action href={movementHref(openMovement.id)} onOpen={onOpen}>
            Open movement
          </Action>
        ) : null}
        {linkedReferral ? (
          <Action
            href={referralBoardHref(linkedReferral.id)}
            onOpen={onOpen}
            testId="ward-global-search-preview-open-referral"
          >
            Open referral
          </Action>
        ) : null}
      </div>
    </>
  );
}

function WardPreview({
  unit,
  lookup,
  movements,
  href,
  onOpen,
}: {
  unit: Unit;
  lookup: PatientLookup;
  movements: readonly Movement[];
  href: string;
  onOpen: PreviewProps["onOpen"];
}) {
  // The ready count Search lists, with the same pulls and named holds (D-115 item 3). Outside the
  // provider nothing is held, as before.
  const flow = useOptionalWardFlow();
  const ready = unitReadyBedCount(
    unit,
    flow?.admissions ?? [],
    flow ? [...flow.movements, ...flow.referrals] : [],
    flow?.bedReleases ?? [],
  );
  const incoming = movements.filter((movement) => isOpen(movement) && movement.acceptedUnitId === unit.id);
  const referred = movements.filter(
    (movement) => isOpen(movement) && !movement.acceptedUnitId && movement.referredUnitIds.includes(unit.id),
  );
  const site = siteByCode(unit.siteCode);

  return (
    <>
      <div className={styles.head}>
        <span className={styles.avatar} aria-hidden="true">
          <BedSingle size={16} strokeWidth={1.75} aria-hidden="true" />
        </span>
        <div className={styles.headText}>
          <p className={styles.title}>{unit.name}</p>
          <p className={styles.sub}>{[site?.name ?? unit.siteCode, unit.cohort].join(" · ")}</p>
        </div>
      </div>
      <div className={styles.stats}>
        <div>
          <span className={styles.statValue}>{ready === null ? "?" : ready}</span>
          <span className={styles.statLabel}>{ready === null ? "Not recorded" : "Ready"}</span>
        </div>
        <div>
          <span className={styles.statValue}>{unit.beds}</span>
          <span className={styles.statLabel}>Beds</span>
        </div>
        <div>
          <span className={styles.statValue}>{incoming.length}</span>
          <span className={styles.statLabel}>Incoming</span>
        </div>
      </div>
      <dl className={`${styles.facts} ${local.facts}`}>
        <dt>Locked</dt>
        <dd>
          {unit.lockedBeds} of {unit.beds} beds
        </dd>
        {incoming.length > 0 ? (
          <>
            <dt>Accepted</dt>
            <dd>{incoming.map((movement) => movementUmrn(movement, lookup)).join(", ")}</dd>
          </>
        ) : null}
        {referred.length > 0 ? (
          <>
            <dt>Referred</dt>
            <dd>{referred.map((movement) => movementUmrn(movement, lookup)).join(", ")}</dd>
          </>
        ) : null}
      </dl>
      <div className={styles.actions}>
        <Action href={href} primary onOpen={onOpen} testId="ward-global-search-preview-open">
          Open ward
        </Action>
        <Action href={wardBoardHref(unit.id)} onOpen={onOpen}>
          Open board
        </Action>
      </div>
    </>
  );
}

function EdPreview({
  edId,
  href,
  lookup,
  movements,
  now,
  onOpen,
}: {
  edId: string;
  href: string;
  lookup: PatientLookup;
  movements: readonly Movement[];
  now?: number;
  onOpen: PreviewProps["onOpen"];
}) {
  const ed = edById(edId);
  const open = movements.filter((movement) => isOpen(movement) && movement.originEdId === edId);
  // Item 2c (D-296): the longest wait leaves out anyone with no ED arrival recorded.
  const longest = open.reduce<Movement | undefined>(
    (oldest, movement) =>
      edWaitStart(movement) === undefined ? oldest : !oldest || movement.openedAt < oldest.openedAt ? movement : oldest,
    undefined,
  );
  const wait = longest ? waited(longest, now) : null;

  return (
    <>
      <div className={styles.head}>
        <span className={styles.avatar} aria-hidden="true">
          <Hospital size={16} strokeWidth={1.75} aria-hidden="true" />
        </span>
        <div className={styles.headText}>
          <p className={styles.title}>{ed?.name ?? edId}</p>
          <p className={styles.sub}>{ed?.siteCode ?? ""}</p>
        </div>
      </div>
      <dl className={`${styles.facts} ${local.facts}`}>
        <dt>Open</dt>
        <dd>
          {open.length} {open.length === 1 ? "movement" : "movements"}
        </dd>
        {longest && wait ? (
          <>
            <dt>Longest</dt>
            <dd className={styles.mono}>
              {movementUmrn(longest, lookup)} · {wait}
            </dd>
          </>
        ) : null}
      </dl>
      <div className={styles.actions}>
        <Action href={href} primary onOpen={onOpen} testId="ward-global-search-preview-open">
          Open ED
        </Action>
      </div>
    </>
  );
}

function SimplePreview({ item, onOpen }: { item: GlobalSearchPreviewItem; onOpen: PreviewProps["onOpen"] }) {
  const icon =
    item.kind === "community" ? (
      <Users size={16} strokeWidth={1.75} aria-hidden="true" />
    ) : item.kind === "form" ? (
      <FileText size={16} strokeWidth={1.75} aria-hidden="true" />
    ) : item.kind === "action" ? (
      <Plus size={16} strokeWidth={1.75} aria-hidden="true" />
    ) : item.kind === "view" && item.id === "handover" ? (
      <ClipboardList size={16} strokeWidth={1.75} aria-hidden="true" />
    ) : item.kind === "view" && item.id === "hub" ? (
      <Building2 size={16} strokeWidth={1.75} aria-hidden="true" />
    ) : item.kind === "contact" ? (
      <PhoneCall size={16} strokeWidth={1.75} aria-hidden="true" />
    ) : item.kind === "suburb" ? (
      <MapPin size={16} strokeWidth={1.75} aria-hidden="true" />
    ) : item.kind === "help" ? (
      <CircleHelp size={16} strokeWidth={1.75} aria-hidden="true" />
    ) : (
      <LayoutDashboard size={16} strokeWidth={1.75} aria-hidden="true" />
    );
  // Round 3 (#1123's groups): a contact or suburb says where it opens; a Help answer has no button,
  // because choosing its row runs Show me or opens it in Help (the fork's `openedAsHelp`).
  const verb =
    item.kind === "action"
      ? item.title
      : item.kind === "form"
        ? "Open register"
        : item.kind === "contact"
          ? "Open On-call"
          : item.kind === "suburb"
            ? "Open suburb lookup"
            : "Open";
  return (
    <>
      <div className={styles.head}>
        <span className={styles.avatar} aria-hidden="true">
          {icon}
        </span>
        <div className={styles.headText}>
          <p className={styles.title}>{item.title}</p>
          {/* Round 3: the whole line wraps, so an answer, a clinic or a number is never cut off. */}
          {item.meta ? <p className={`${styles.sub} ${local.subWraps}`}>{item.meta}</p> : null}
        </div>
      </div>
      {item.kind === "help" ? (
        <p className={`${styles.sub} ${local.subWraps}`}>Choose the answer to see how it is done.</p>
      ) : (
        <div className={styles.actions}>
          <Action href={item.href} primary onOpen={onOpen} testId="ward-global-search-preview-open">
            {verb}
          </Action>
        </div>
      )}
    </>
  );
}

export function SearchPreview({
  item,
  patients,
  referrals,
  movements,
  units,
  now,
  dayZero,
  onOpen,
  census,
  canOpenHref = allowPreviewNavigation,
}: PreviewProps) {
  const flow = useOptionalWardFlow();
  const resolvedNow = now ?? flow?.now;
  const activeDate = useMemo(() => {
    // TC-07 (audit 24 Oct 2026, H-0776): the age is always read on the board's own day. With no
    // simulation clock in reach (no `now` prop, no provider) that is the board's first day (day 0, as
    // a fresh provider would show), never the device's real date. Only the day matters for an age.
    // `calendarDateOf` gives the Perth calendar day itself, so a Sydney or UTC browser reads the same day.
    const resolvedDayZero = dayZero ?? flow?.dayZero ?? demoDayZero(new Date());
    return calendarDateOf(resolvedNow ?? 0, resolvedDayZero);
  }, [dayZero, flow?.dayZero, resolvedNow]);
  const lookup = useMemo(() => ({ patients, referrals, movements }), [patients, referrals, movements]);
  const rowsByPatient = useMemo(() => censusRowsByPatient(census), [census]);
  // A referral or ward-stay row is about one person, so it previews that person: who, where now, next.
  const personId =
    item.kind === "person" ? item.id : item.kind === "referral" || item.kind === "stay" ? item.personId : undefined;
  let body;
  if (personId !== undefined) {
    const patient = patients.find((candidate) => candidate.id === personId);
    body = patient ? (
      <PersonPreview
        patient={patient}
        lookup={lookup}
        movements={movements}
        units={units}
        now={resolvedNow}
        activeDate={activeDate}
        onOpen={onOpen}
        censusRow={rowsByPatient.get(patient.id)}
      />
    ) : null;
  } else if (item.kind === "movement" || item.kind === "task") {
    const movementId = item.kind === "task" ? item.movementId : item.id;
    const movement = movements.find((candidate) => candidate.id === movementId);
    body = movement ? (
      <MovementPreview
        movement={movement}
        task={item.kind === "task" ? item : undefined}
        lookup={lookup}
        units={units}
        now={resolvedNow}
        activeDate={activeDate}
        onOpen={onOpen}
        censusRow={census?.rows.find((row) => row.kind === "movement" && row.key === movement.id)}
      />
    ) : null;
  } else if (item.kind === "ward") {
    const unit = units.find((candidate) => candidate.id === item.id);
    body = unit ? (
      <WardPreview unit={unit} lookup={lookup} movements={movements} href={item.href} onOpen={onOpen} />
    ) : null;
  } else if (item.kind === "ed") {
    body = (
      <EdPreview
        edId={item.id}
        href={item.href}
        lookup={lookup}
        movements={movements}
        now={resolvedNow}
        onOpen={onOpen}
      />
    );
  }

  return (
    <PreviewNavigation.Provider value={canOpenHref}>
      <section className={styles.preview} aria-label="Preview" data-testid="ward-global-search-preview">
        {body ?? <SimplePreview item={item} onOpen={onOpen} />}
      </section>
    </PreviewNavigation.Provider>
  );
}
