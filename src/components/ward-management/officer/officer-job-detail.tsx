"use client";

// The transport officer's job panel: the selected job's detail and its phone stage buttons. Split
// out of `officer-screen.tsx`; each helper is called during `OfficerScreen`'s render with the screen
// state it reads, passed as `OfficerJobDetailContext`.

import { formEndWords } from "@/components/ward-management/ward-recorded-facts";
import { MovementStatusSentence } from "@/components/ward-management/movement-status-sentence";
import { CAD_TO_FOLLOW, cadNumberToFollow, providerNeedsCadNumber } from "@/components/ward-management/ward-cad-number";
import { TransportCadToFollow } from "@/components/ward-management/transport/transport-cad-to-follow";
import { TransportBookingAmend } from "@/components/ward-management/transport-booking-amend";
import { amendmentLines, bookingCanBeAmended } from "@/components/ward-management/transport-booking-amend-model";
import { Check, ListChecks, Lock } from "lucide-react";

import {
  ignoreUnavailableActivation,
  Button,
  Icon,
  Select,
  StatusGlyph,
  Timeline,
  type TimelineItem,
} from "@/components/wf";
import { directoryEntryById, coverDaysAt, numberAt } from "@/components/ward-management/on-call/on-call-directory";
import {
  formatInstantWithDay,
  minuteOfDay,
  type ClockZoneLabel,
  type Instant,
} from "@/components/ward-management/ward-clock";
import { transportEtaRemainingLabel } from "@/components/ward-management/ward-board-time-features";
import { type Movement, type Unit } from "@/components/ward-management/ward-model";
import { escortValue } from "@/components/ward-management/ward-model-movement-parts";
import { uploadedFileLabel } from "@/components/ward-management/ward-uploaded-file";
import { edById, siteByCode } from "@/components/ward-management/ward-sites";
import {
  referenceDistance,
  REFERENCE_DISTANCE_CAVEAT,
} from "@/components/ward-management/reference/ward-reference-distances";
import {
  DIVERSION_REASONS,
  TRANSPORT_WHEREABOUTS,
  type DiversionReason,
  type TransportWhereabouts,
} from "@/components/ward-management/ward-change-reasons";

import { OPERATIONAL_DEFAULT_LABEL } from "@/components/ward-management/ward-operational-defaults";
import {
  ARRIVAL_LATE_GRACE_MINUTES,
  arrivalTiming,
  arrivalTimingWords,
} from "@/components/ward-management/ward-arrival-timing";
import { formatClockAmPmWithDay } from "@/components/ward-management/ward-clock-am-pm";

import { CrewClashLine } from "@/components/ward-management/ward-crew-clash-line";
import { diversionHistory, newDestinationLine } from "@/components/ward-management/ward-diversion-destination";
import {
  DiversionDestinationEdit,
  DiversionDestinationField,
} from "@/components/ward-management/ward-diversion-destination-field";
import { FormsPack, PACK_SLOTS, packCount, packRequired } from "./officer-forms-pack";
import { OfficerOnly, crewLimitFor } from "./officer-crew-only";
import { useEffectiveWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { ProviderNumber } from "./officer-booking-contacts";
import styles from "./officer.module.css";
import {
  holdEndsBeforeEta,
  legalNowText,
  transportExceptionText,
  transportStatusClashes,
  TRANSPORT_EXCEPTION_STEP_LABELS,
} from "@/components/ward-management/ward-transport-checks";
import {
  examinationBedHeldNotice,
  examinationRevokedWhileBedHeld,
} from "@/components/ward-management/ward-derivations";
import { TRANSPORT_PROGRESS_STEPS } from "@/components/ward-management/ward-derivations-transport";
import {
  OFFICER_LEG_STEPS,
  acceptedBlockedReason,
  arrivedBlockedReason,
  cadNumberLabel,
  collectedBlockedReason,
  enRouteBlockedReason,
  estimatedTimeLabel,
  expectedArrival,
  formRequiredLabel,
  officerLeg,
  transportLegalStatusLabel,
} from "./officer-screen-helpers";
import type { Dispatch, ReactNode, SetStateAction } from "react";
import type { WardCommandOutcome } from "@/components/ward-management/ward-shared-client";
import type { WardRaise } from "@/components/ward-management/ward-flow-raise";
import { RISK_FLAG_LABELS } from "@/components/ward-management/referral-risk-flags";

export type OfficerDetailTab = "details" | "forms" | "activity";

/** The `OfficerScreen` state and handlers the job panel's helpers read, passed in on every render. */
export type OfficerJobDetailContext = {
  /** R2-50-01: the optional real-time box after a recorded outage, and why what is typed cannot go. */
  lateField: ReactNode;
  lateBlock: string | undefined;
  /** FE-20: the optional "Actual set-off time" box under the set-off button, when no outage is recorded. */
  setOffField: ReactNode;
  /** The refusal that box already prints, so the button's copy is for screen readers only. */
  setOffError: string | undefined;
  blockedNote: (movement: Movement) => string | undefined;
  /** Why this desk cannot take the crew's steps, if it is only following along. */
  crewLimit: string | undefined;
  destinationLabelFor: (movement: Movement) => string;
  /** Transport mock-up: the job panel's open tab, kept by the screen and reset per job. */
  detailTab: OfficerDetailTab;
  setDetailTab: (tab: OfficerDetailTab) => void;
  originShortFor: (movement: Movement) => string;
  diversionOpen: boolean;
  diversionPlace: TransportWhereabouts | undefined;
  diversionReason: DiversionReason | undefined;
  /** FE-02: the new destination chosen with the diversion, optional. */
  diversionDestination: string | undefined;
  setDiversionDestination: Dispatch<SetStateAction<string | undefined>>;
  /** Says the changed destination was saved, with Undo. */
  destinationSaved: (movement: Movement, outcome: WardCommandOutcome) => void;
  diversionPending: boolean;
  diversionError?: string;
  recordDiversion: (movement: Movement) => void;
  cancelDiversion: () => void;
  /** #236: whether the crew has tapped the identity check for this job, sent with Collected. */
  identityChecked: (movement: Movement) => boolean;
  /** The name, UMRN and date of birth the crew checks with the sending team. */
  identityFor: (movement: Movement) => { name: string; umrn: string; dob: string };
  isPhone: boolean;
  now: Instant;
  /** The board's day 0, so a weekend or public holiday is known. */
  dayZero: Date | undefined;
  officerPatientName: (movement: Movement) => string;
  originLabelFor: (movement: Movement) => string;
  raise: WardRaise;
  resolvedPatientName: (movement: Movement) => string | undefined;
  runAccepted: (movement: Movement) => void;
  runCollected: (movement: Movement) => void;
  runDelivered: (movement: Movement) => void;
  runEnRoute: (movement: Movement) => void;
  setDiversionOpen: Dispatch<SetStateAction<boolean>>;
  setDiversionPlace: Dispatch<SetStateAction<TransportWhereabouts | undefined>>;
  setDiversionReason: Dispatch<SetStateAction<DiversionReason | undefined>>;
  showToast: (msg: string, warning?: boolean) => void;
  toggleIdentityChecked: (movement: Movement) => void;
  unitFor: (movement: Movement) => Unit | undefined;
  /** The board's clock words (`useClockZoneLabel`, F-113). */
  zone: ClockZoneLabel;
  /** Audit three #9: the paperwork checks, opened from the Forms tab (no longer a foot button). */
  openFormChecks?: (movement: Movement, event: React.MouseEvent<HTMLElement>) => void;
};

/** R-MOVE-3: said in place of the main control once a diversion is recorded. */
const DIVERTED_END_LINE = "Nothing more for you on this job. The coordinator or ward releases the bed.";
/** FE-02: the same, while the new destination is still to be recorded. */
const DIVERTED_DESTINATION_LINE = "Add the new destination when you know it. The coordinator or ward releases the bed.";
/** FE-02: who to ring about the bed, from On call. The day matters: an office line is not known to answer (D-762). */
function bedDeskLine(now: Instant, dayZero: Date | undefined): string {
  const desk = directoryEntryById("sw-bfc");
  const number = desk && numberAt(desk, minuteOfDay(now), coverDaysAt(now, dayZero));
  return number ? ` Ring the State bed desk about the bed: ${number} (synthetic).` : "";
}
export function divertedEndLine(movement: Movement, now: Instant, dayZero: Date | undefined): string {
  const line =
    movement.transport?.diversion?.newDestination === undefined ? DIVERTED_DESTINATION_LINE : DIVERTED_END_LINE;
  return line + bedDeskLine(now, dayZero);
}

/** v10 phone: the job sheet's four stage buttons, pinned to its foot; the next one is primary and
 * an unavailable one is greyed with its reason (build guide: "the four stage buttons pinned"). */
const IDENTITY_CHECK_LABEL = "Identity checked with the sending team";

export function renderPhoneNextStep(movement: Movement, ctx: OfficerJobDetailContext) {
  const {
    blockedNote,
    identityChecked,
    resolvedPatientName,
    runAccepted,
    runCollected,
    runDelivered,
    runEnRoute,
    unitFor,
  } = ctx;
  const transport = movement.transport;
  if (!transport || movement.closure) return null;
  const leg = officerLeg(transport);
  const index = leg ? OFFICER_LEG_STEPS.indexOf(leg) : -1;
  if (index < 0) return null;
  // R-MOVE-3: after a diversion the officer has nothing more to do on the job.
  if (transport.diversion) {
    return (
      <div className={styles.phStageRow}>
        <p className={styles.nextNote} data-testid={`ward-officer-diverted-end-${movement.id}`}>
          {divertedEndLine(movement, ctx.now, ctx.dayZero)}
        </p>
      </div>
    );
  }
  const patientName = resolvedPatientName(movement);
  const steps = [
    {
      label: "Accepted",
      testId: "ward-officer-accept",
      run: () => runAccepted(movement),
      blocked: () => acceptedBlockedReason(movement, patientName),
    },
    {
      label: "On the way to collect",
      button: "On the way to collect",
      testId: "ward-officer-enroute",
      run: () => runEnRoute(movement),
      blocked: () => enRouteBlockedReason(movement, patientName),
    },
    {
      label: "Collected",
      button: "Record collected",
      testId: "ward-officer-collect",
      run: () => runCollected(movement),
      blocked: () => collectedBlockedReason(movement, patientName, identityChecked(movement)),
    },
    {
      label: "Arrived at ward",
      button: "Check in",
      testId: "ward-officer-arrive",
      run: () => runDelivered(movement),
      blocked: () => arrivedBlockedReason(movement, unitFor(movement), patientName),
    },
  ];
  // Device audit, 11 Oct 2026: one pinned primary for the next step, not four equal pills; the
  // Steps list above stays the record of what is done.
  // DA-092 (26 Dec 2026): on the way to collect, the one big button is the identity check, then the
  // same button records the collection. The engine still refuses a collection without it (D-299).
  // D-562 item 13: the check is never greyed for the stage; only a following desk cannot press it.
  const checkFirst = officerLeg(transport) === "On the way to collect" && !identityChecked(movement);
  const step = checkFirst
    ? {
        label: IDENTITY_CHECK_LABEL,
        button: IDENTITY_CHECK_LABEL,
        testId: "ward-officer-identity-check",
        run: () => ctx.toggleIdentityChecked(movement),
        blocked: () => ctx.crewLimit,
      }
    : steps[index];
  if (!step) return null;
  // Q154: `blockedNote` also carries a desk's "Transport officer only" (`withCrewLimit`). The stage
  // or a late time typed for the step is not a reason the check itself cannot be made.
  const standingNote = checkFirst ? ctx.crewLimit : blockedNote(movement);
  const blocked = step.blocked() ?? (checkFirst ? undefined : ctx.lateBlock) ?? standingNote;
  return (
    <div className={styles.phStageRow}>
      <Button
        variant="pri"
        size="lg"
        className={styles.phNextStep}
        data-testid={`${step.testId}-${movement.id}`}
        aria-disabled={blocked ? "true" : undefined}
        aria-describedby={blocked ? `${step.testId}-unavailable-${movement.id}` : undefined}
        title={blocked ?? undefined}
        onClick={(event) => {
          if (blocked) {
            ignoreUnavailableActivation(event);
            ctx.showToast(blocked, true);
            return;
          }
          step.run();
        }}
      >
        {step.button ?? `Mark ${step.label.toLowerCase()}`}
      </Button>
      {ctx.setOffField}
      {/* Audit round 2, S-14: the reason is printed, since a touch user cannot see a title. */}
      {blocked ? (
        <p
          id={`${step.testId}-unavailable-${movement.id}`}
          className={(blockedNote(movement) ?? blocked) === ctx.setOffError ? "sr-only" : styles.nextNote}
        >
          <Icon icon={Lock} size={14} />
          {standingNote ?? blocked}
        </p>
      ) : checkFirst ? (
        <p className={styles.nextNote}>Check name and date of birth first, then collect.</p>
      ) : null}
    </div>
  );
}

export function renderDetail(movement: Movement, ctx: OfficerJobDetailContext) {
  const {
    destinationLabelFor,
    detailTab,
    setDetailTab,
    originShortFor,
    diversionOpen,
    diversionPlace,
    diversionReason,
    diversionDestination,
    setDiversionDestination,
    diversionPending,
    diversionError,
    recordDiversion,
    cancelDiversion,
    identityChecked,
    identityFor,
    now,
    dayZero,
    officerPatientName,
    originLabelFor,
    setDiversionPlace,
    setDiversionReason,
    toggleIdentityChecked,
    unitFor,
    zone,
  } = ctx;
  const transport = movement.transport;
  if (!transport) return null;
  const destinationUnit = unitFor(movement);
  const leg = officerLeg(transport);
  const legIndex = leg ? OFFICER_LEG_STEPS.indexOf(leg) : -1;
  const arrival = expectedArrival(movement);
  const eta = arrival?.at;
  // D-221: the one arrival-timing rule and phrase, as every desk shows it.
  const timing = arrivalTiming(movement, now);
  const lateWords = timing.state === "late" ? arrivalTimingWords(timing, now) : null;
  const canDivert =
    !movement.closure &&
    transport.collectedAt !== undefined &&
    transport.arrivedAt === undefined &&
    transport.diversion === undefined;
  const diversionReady = diversionReason !== undefined && diversionPlace !== undefined;

  const activity: TimelineItem[] = [];
  for (const entry of diversionHistory(transport).reverse()) {
    activity.push({ id: entry.key, at: formatInstantWithDay(entry.at, now), tone: "warning", text: entry.text });
  }
  if (transport.collectedAt !== undefined) {
    activity.push({
      id: "collected",
      at: formatInstantWithDay(transport.collectedAt, now),
      tone: "success",
      text: `Collected from ${originLabelFor(movement)}`,
    });
  }
  if (transport.enRouteAt !== undefined) {
    activity.push({
      id: "en-route",
      at: formatInstantWithDay(transport.enRouteAt, now),
      tone: "info",
      text: "Crew on the way to collect",
    });
  }
  // FLOW-15 (D-441 item 4): each in-place CAD number or ETA change, as the record keeps it.
  for (const line of amendmentLines(transport.amendments, now)) {
    activity.push({ id: `amended-${line.key}`, at: line.when, tone: "info", text: line.what });
  }
  if (transport.acceptedAt !== undefined) {
    activity.push({
      id: "accepted",
      at: formatInstantWithDay(transport.acceptedAt, now),
      tone: "info",
      text: `Accepted by ${transport.provider}`,
    });
  }
  for (const form of [...(movement.uploadedForms ?? [])].reverse()) {
    activity.push({
      id: form.id,
      at: formatInstantWithDay(form.uploadedAt, now),
      tone: "success",
      text: `${form.formName} recorded (${uploadedFileLabel(form)})`,
    });
  }

  // Transport mock-up (Josh, 1 Nov 2026): one panel at every width. Route and progress at the top,
  // then Details, Forms and Activity as tabs, and the one next step pinned in the foot.
  const roadRoute = referenceDistance(
    edById(movement.originEdId)?.referenceEdId,
    destinationUnit ? siteByCode(destinationUnit.siteCode)?.referenceSiteId : undefined,
  );
  const packOpen = packRequired(movement) ? PACK_SLOTS.length - packCount(movement) : 0;
  const tab = detailTab;
  const transportLoggedRecorded = transportLegalStatusLabel(transport) !== "Not recorded";

  // Drawer review (6 Nov 2026): one route line replaces the two-stop card, so progress shows once (the
  // stepper). The road caveat stays visible beside the minutes, never folded away.
  const journey = (
    <>
      <div className={styles.routeLine} data-testid={`ward-officer-route-${movement.id}`}>
        <p className={styles.routeTrip}>
          <b>{originShortFor(movement)}</b>
          <span aria-hidden="true">→</span>
          <span className="sr-only">to</span>
          <b>{destinationLabelFor(movement)}</b>
        </p>
        <p className={styles.routeMeta}>
          {transport.provider}
          {roadRoute ? ` · about ${roadRoute.min} min by road` : ""}
          {/* Audit three #9: when late, the late notice below carries the ETA, so it is said once. */}
          {lateWords || transport.diversion ? null : " · "}
          {lateWords || transport.diversion ? null : eta !== undefined ? (
            <>
              {/* States B review: " · " between the clock time and how late it is. */}
              ETA <b className={styles.mono}>{formatInstantWithDay(eta, now)}</b>
              {` · ${transportEtaRemainingLabel(eta, now)}`}
            </>
          ) : (
            "No ETA yet"
          )}
        </p>
        {/* REG-24 (26 Dec 2026): the one move sentence, the same on Home and Waiting. */}
        <MovementStatusSentence movement={movement} now={now} className={styles.routeMeta} />
        {roadRoute ? <p className={styles.routeCaveat}>{REFERENCE_DISTANCE_CAVEAT}</p> : null}
      </div>

      <ol className={styles.progress} aria-label={`Progress, ${Math.max(0, legIndex)} of 4 done`}>
        {TRANSPORT_PROGRESS_STEPS.map(({ label, at: field }, index) => {
          const diverted = transport.diversion !== undefined && index === 3;
          const done = !diverted && legIndex >= index + 1;
          const current = !diverted && index === legIndex;
          const at = transport[field];
          return (
            <li key={label} className={styles.progressStep} data-state={done ? "done" : current ? "now" : undefined}>
              <span className={styles.progressDot} aria-hidden="true">
                {done ? <Check size={12} strokeWidth={3} aria-hidden="true" /> : null}
              </span>
              {label}
              <small>{done && at !== undefined ? formatInstantWithDay(at, now) : current ? "next" : " "}</small>
            </li>
          );
        })}
      </ol>

      {/* #236 (Josh, 27 Oct 2026): the facts to check before Collected; a collection waits for the check
          (D-299). D-562 item 13: who is being collected shows from the first stage of the job, and the
          check can be ticked at any point before collection. On the way, the foot's big button is it. */}
      {leg !== undefined && leg !== "Collected" && transport.collectedAt === undefined && !movement.closure
        ? (() => {
            const identity = identityFor(movement);
            const checked = identityChecked(movement);
            return (
              <section
                className={styles.section}
                aria-label="Identity at collection"
                data-testid={`ward-officer-identity-${movement.id}`}
              >
                <h3 className={styles.sectionTitle}>Identity at collection</h3>
                <p>
                  {identity.name} · {identity.umrn} · DOB {identity.dob}
                </p>
                {checked ? (
                  <p data-testid={`ward-officer-identity-done-${movement.id}`}>
                    <StatusGlyph tone="success" size={9} /> {IDENTITY_CHECK_LABEL}{" "}
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label="Undo the identity check"
                      data-testid={`ward-officer-identity-undo-${movement.id}`}
                      onClick={() => toggleIdentityChecked(movement)}
                    >
                      Undo
                    </Button>
                  </p>
                ) : leg !== "On the way to collect" ? (
                  <OfficerOnly>
                    <Button
                      size="sm"
                      variant="sec"
                      data-testid={`ward-officer-identity-check-${movement.id}`}
                      onClick={() => toggleIdentityChecked(movement)}
                    >
                      {IDENTITY_CHECK_LABEL}
                    </Button>
                  </OfficerOnly>
                ) : null}
              </section>
            );
          })()
        : null}

      {movement.transport && !movement.transport.arrivedAt && !movement.closure ? ctx.lateField : null}

      {lateWords ? (
        <div
          className={styles.overdue}
          role="alert"
          data-testid={`ward-officer-overdue-alert-${movement.id}`}
          title={OPERATIONAL_DEFAULT_LABEL}
        >
          <StatusGlyph tone="danger" size={9} />
          <span>
            <strong>{lateWords.tag}.</strong> {lateWords.line} {zone}.
          </span>
        </div>
      ) : null}

      {/* Before collection the next step's own reason says it. */}
      {transport.collectedAt !== undefined && !movement.closure && examinationRevokedWhileBedHeld(movement) ? (
        <p className={styles.diverted} data-testid={`ward-officer-examination-${movement.id}`}>
          <StatusGlyph tone="warning" size={9} />
          {examinationBedHeldNotice(movement)}
        </p>
      ) : null}

      <CrewClashLine
        journey={movement}
        now={now}
        className={styles.diverted}
        testId={`ward-officer-crew-clash-${movement.id}`}
        nameOf={officerPatientName}
      />

      {transport.diversion ? (
        <p className={styles.diverted} data-testid={`ward-officer-diverted-${movement.id}`}>
          <StatusGlyph tone="warning" size={9} />
          Diverted: {transport.diversion.reason}. Where they are: {transport.diversion.place}.{" "}
          {newDestinationLine(transport.diversion)}.
        </p>
      ) : null}
      {transport.diversion ? (
        <OfficerOnly>
          <DiversionDestinationEdit
            movement={movement}
            role="officer"
            testId={`ward-officer-destination-${movement.id}`}
            onSaved={ctx.destinationSaved}
          />
        </OfficerOnly>
      ) : null}

      {canDivert && diversionOpen ? (
        <section className={styles.section} aria-label="Record a diversion">
          <h3 className={styles.sectionTitle}>Why divert</h3>
          <div className={styles.divertForm} data-testid={`ward-officer-diversion-${movement.id}`}>
            <label htmlFor={`ward-officer-diversion-reason-${movement.id}`}>Why was the journey diverted?</label>
            <Select
              id={`ward-officer-diversion-reason-${movement.id}`}
              data-testid={`ward-officer-diversion-reason-${movement.id}`}
              value={diversionReason ?? ""}
              disabled={diversionPending}
              onChange={(chosen) => {
                const value = chosen.target.value;
                setDiversionReason(
                  DIVERSION_REASONS.includes(value as DiversionReason) ? (value as DiversionReason) : undefined,
                );
              }}
            >
              <option value="">Choose a reason…</option>
              {DIVERSION_REASONS.map((reason) => (
                <option key={reason} value={reason}>
                  {reason}
                </option>
              ))}
            </Select>
            <label htmlFor={`ward-officer-diversion-place-${movement.id}`}>Where is the patient now?</label>
            <Select
              id={`ward-officer-diversion-place-${movement.id}`}
              data-testid={`ward-officer-diversion-place-${movement.id}`}
              value={diversionPlace ?? ""}
              disabled={diversionPending}
              onChange={(chosen) => {
                const value = chosen.target.value;
                setDiversionPlace(
                  TRANSPORT_WHEREABOUTS.includes(value as TransportWhereabouts)
                    ? (value as TransportWhereabouts)
                    : undefined,
                );
              }}
            >
              <option value="">Choose a place…</option>
              {TRANSPORT_WHEREABOUTS.map((place) => (
                <option key={place} value={place}>
                  {place}
                </option>
              ))}
            </Select>
            <DiversionDestinationField
              value={diversionDestination}
              onChange={setDiversionDestination}
              originalUnitId={movement.acceptedUnitId}
              disabled={diversionPending}
              testId={`ward-officer-diversion-destination-${movement.id}`}
            />
            <span className={styles.divertActions}>
              <Button
                variant="ghost"
                size="sm"
                disabledReason={diversionPending ? "Saving" : undefined}
                onClick={cancelDiversion}
              >
                Cancel
              </Button>
              <Button
                variant="pri"
                size="sm"
                data-testid={`ward-officer-record-diversion-${movement.id}`}
                disabledReason={diversionPending ? "Saving" : undefined}
                aria-disabled={diversionReady ? undefined : "true"}
                aria-describedby={diversionReady ? undefined : `ward-officer-diversion-blocked-${movement.id}`}
                title={diversionReady ? undefined : "Choose a reason and where the patient is first."}
                onClick={diversionReady ? () => recordDiversion(movement) : ignoreUnavailableActivation}
              >
                Record diversion
              </Button>
            </span>
            {diversionError ? (
              <p className={styles.muted} role="alert">
                {diversionError}
              </p>
            ) : null}
            {diversionReady ? null : (
              <span id={`ward-officer-diversion-blocked-${movement.id}`} className="sr-only">
                Choose a reason and where the patient is first.
              </span>
            )}
          </div>
        </section>
      ) : null}
    </>
  );

  const tabs = [
    { id: "details" as const, label: "Details" },
    { id: "forms" as const, label: "Forms" },
    { id: "activity" as const, label: "Activity", count: activity.length > 0 ? activity.length : undefined },
  ];

  const statusClash = transportStatusClashes(movement, transport.transportLegalStatus);
  const transportLoggedRow = (
    <div data-testid={`ward-officer-transport-legal-status-${movement.id}`}>
      <dt>Transport logged as</dt>
      <dd className={transportLoggedRecorded ? undefined : styles.factMuted}>
        {statusClash ? <StatusGlyph tone="warning" size={9} /> : null}
        {transportLegalStatusLabel(transport)}
        {statusClash ? `, Legal now ${legalNowText(movement)}` : null}
      </dd>
    </div>
  );
  const formFacts = (
    <>
      <dl className={styles.factList}>
        <div>
          <dt>{transport.formRequired ? "Form named at booking" : "Form on record"}</dt>
          <dd>{formRequiredLabel(movement)}</dd>
        </div>
        {statusClash ? null : transportLoggedRow}
      </dl>
      {ctx.openFormChecks ? (
        <Button
          variant="sec"
          size="sm"
          icon={ListChecks}
          data-testid={`ward-officer-inspect-form-${movement.id}`}
          onClick={(event) => ctx.openFormChecks?.(movement, event)}
        >
          Inspect form
        </Button>
      ) : null}
    </>
  );

  const details = (
    <section className={styles.detailTab} aria-label="Booking">
      {packOpen > 0 ? (
        <button type="button" className={styles.formsLine} onClick={() => setDetailTab("forms")}>
          <StatusGlyph tone="warning" size={8} />
          <span>
            {/* D6 (friction challenge): this banner is the one prompt (the Forms tab carries no second count).
                After collection it reads "still to upload", not a stale warning. */}
            {transport.collectedAt === undefined ? (
              <>
                <b>
                  {packOpen} {packOpen === 1 ? "form" : "forms"} to upload
                </b>{" "}
                before collection
              </>
            ) : (
              <b>
                {packOpen} {packOpen === 1 ? "form" : "forms"} still to upload
              </b>
            )}
          </span>
          <span className={styles.formsLineGo}>View</span>
        </button>
      ) : null}
      <dl className={styles.factList}>
        {/* Drawer review (6 Nov 2026): the legal status leads the list, out of the head. */}
        <div data-testid={`ward-officer-legal-${movement.id}`}>
          <dt>Legal now</dt>
          {/* MR-15 (26 Dec 2026): the form's typed end travels with it, or that none was typed. */}
          <dd>{[legalNowText(movement), formEndWords(movement, now, dayZero)].filter(Boolean).join(" · ")}</dd>
        </div>
        <div>
          <dt>Collect from</dt>
          <dd>{originLabelFor(movement)}</dd>
        </div>
        <div>
          <dt>Provider</dt>
          <dd>
            {transport.provider}
            {/* TR2 (3 Nov 2026): the number sits with the provider, one tap to copy. */}
            <ProviderNumber provider={transport.provider} />
          </dd>
        </div>
        {/* Audit three #9: while the crew can add a CAD to follow, the field below is the one CAD line. */}
        <CadFactRow fieldShown={cadNumberToFollow(transport) && !movement.closure}>
          <div data-testid={`ward-officer-cad-number-${movement.id}`}>
            <dt>CAD number</dt>
            <dd className={styles.glyphLine}>
              {cadNumberToFollow(transport) ? (
                <span className={styles.factMuted}>{CAD_TO_FOLLOW}</span>
              ) : (
                <span className={styles.mono}>
                  {transport.cadNumber ??
                    (providerNeedsCadNumber(transport.provider) ? cadNumberLabel(transport) : "Not needed")}
                </span>
              )}
            </dd>
          </div>
        </CadFactRow>
        <div>
          <dt>Escort</dt>
          <dd>{escortValue(transport)}</dd>
        </div>
        {/* D-80 item 7: the referral's risk categories. Shown only when the referrer recorded some. */}
        {movement.collectionRiskFlags?.length ? (
          <div data-testid={`ward-officer-risk-flags-${movement.id}`}>
            <dt>Risk flags</dt>
            <dd>{movement.collectionRiskFlags.map((flag) => RISK_FLAG_LABELS[flag]).join(", ")}</dd>
          </div>
        ) : null}
        {/* Audit three #9: the form facts sit on the Forms tab; a status that clashes with the legal
            status now stays here, beside Legal now. */}
        {statusClash ? transportLoggedRow : null}
        {lateWords ? null : (
          <div data-testid={`ward-officer-estimated-at-${movement.id}`}>
            <dt>Estimated time</dt>
            <dd className={transport.estimatedAt === undefined ? styles.factMuted : undefined}>
              {transport.estimatedAt === undefined ? "Not recorded" : estimatedTimeLabel(transport, now)}
            </dd>
          </div>
        )}
        {/* Audit A4-2: the officer sees when the bed hold ends, and whether the ETA is after it. */}
        {movement.pullExpiresAt !== undefined && transport.collectedAt === undefined ? (
          <div data-testid={`ward-officer-hold-ends-${movement.id}`}>
            <dt>Bed pulled until</dt>
            <dd>
              {holdEndsBeforeEta(movement, transport.estimatedAt) !== undefined ? (
                <StatusGlyph tone="warning" size={9} />
              ) : null}
              {formatInstantWithDay(movement.pullExpiresAt, now)}
              {holdEndsBeforeEta(movement, transport.estimatedAt) !== undefined ? ", before the ETA" : null}
            </dd>
          </div>
        ) : null}
        {movement.arrivalDetails ? (
          <div data-testid={`ward-officer-arrival-details-${movement.id}`}>
            <dt>Ward ETA</dt>
            <dd title={OPERATIONAL_DEFAULT_LABEL}>
              {formatInstantWithDay(movement.arrivalDetails.estimatedArrivalAt, now)} {zone} ·{" "}
              {movement.arrivalDetails.mode} · late after{" "}
              {formatClockAmPmWithDay(movement.arrivalDetails.estimatedArrivalAt + ARRIVAL_LATE_GRACE_MINUTES, now)}
            </dd>
          </div>
        ) : null}
        {(transport.exceptions ?? []).map((exception) => (
          <div key={`${exception.step}-${exception.at}`} data-testid={`ward-officer-exception-${movement.id}`}>
            <dt>
              {TRANSPORT_EXCEPTION_STEP_LABELS[exception.step]} {formatInstantWithDay(exception.at, now)} with
            </dt>
            <dd>{transportExceptionText(exception)}</dd>
          </div>
        ))}
        {transport.identityChecked ? (
          <div data-testid={`ward-officer-identity-checked-${movement.id}`}>
            <dt>Identity checked</dt>
            <dd>With the sending team, {formatInstantWithDay(transport.identityChecked.at, now)}</dd>
          </div>
        ) : null}
      </dl>
      {/* CAD to follow (Josh, 27 Oct 2026): the officer often hears the number first. */}
      {cadNumberToFollow(transport) && !movement.closure ? (
        <OfficerOnly>
          <TransportCadToFollow
            movementId={movement.id}
            transportId={transport.id}
            role="officer"
            testId={`ward-officer-cad-to-follow-${movement.id}`}
          />
        </OfficerOnly>
      ) : null}
      {/* FLOW-15 (D-441 item 4): the officer corrects the CAD number or ETA in place before collection. */}
      {bookingCanBeAmended(transport, Boolean(movement.closure)) ? (
        <OfficerOnly>
          <TransportBookingAmend
            movementId={movement.id}
            job={transport}
            now={now}
            role="officer"
            testId={`ward-officer-amend-${movement.id}`}
          />
        </OfficerOnly>
      ) : null}
    </section>
  );

  const forms = (
    <>
      {formFacts}
      {packRequired(movement) ? (
        <FormsPack movement={movement} now={now} who={officerPatientName(movement)} />
      ) : (
        <section className={styles.section} aria-label="Forms">
          <span className={styles.muted}>None needed for a voluntary transfer.</span>
        </section>
      )}
    </>
  );

  const activityPanel =
    activity.length > 0 ? (
      <Timeline items={activity} holdNew={false} label={`Activity for ${officerPatientName(movement)}`} />
    ) : (
      <p className={styles.muted}>Nothing recorded yet.</p>
    );

  const panel = tab === "forms" ? forms : tab === "activity" ? activityPanel : details;
  return {
    tabs,
    panel:
      tab === "details" ? (
        <>
          {journey}
          {panel}
        </>
      ) : (
        panel
      ),
  };
}

/** Audit three #9: the CAD fact row, left out while the crew's add-a-CAD field below says it. */
function CadFactRow({ fieldShown, children }: { fieldShown: boolean; children: ReactNode }) {
  const crewLimit = crewLimitFor(useEffectiveWardAccess());
  return fieldShown && !crewLimit ? null : <>{children}</>;
}
