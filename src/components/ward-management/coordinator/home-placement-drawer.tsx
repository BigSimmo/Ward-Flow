"use client";

/**
 * Home's Placement (H7 to H10, approved by Josh 3 Nov 2026; mock-up in the redesign viewer). It
 * opens in the kit's `PanelDrawer` (`wf/drawer.tsx`, promoted from this drawer, plan item 2c) on
 * every screen size, with the patient pop-up's tier, wait and journey styles
 * (`movements/movement-drawer.module.css`): the patient in
 * the head, the chosen alert as one tinted block under the name (H8), the wait against its tier
 * target and the journey, then the task for this alert. Every action sits in the light band pinned
 * to the foot, so none has to be scrolled to.
 *
 * - A patient (from an alert or a list row) keeps the real placement panel for its body; its next
 *   step and Refer toolbar are drawn into the foot (`footerSlot`), so they still work as before.
 * - A referral (H9) shows its facts in the drawer's grid, with Decide pinned.
 * - An alert with no journey (a booking, H10) shows its facts, with its own action pinned.
 */
import { wardAskedAt } from "@/components/ward-management/movement-referral-time";
import { PatientPeekLink } from "@/components/ward-management/patients/patient-peek-link";
import { BedSingle, ChevronRight, FileText } from "lucide-react";
import { ageBandWords } from "@/components/ward-management/ward-model-vocabulary";
import { HOME_REGION_NOT_RECORDED } from "@/components/ward-management/ward-model";
import Link from "next/link";
import { BookingsPeekLink } from "@/components/ward-management/alerts/bookings-peek";
import { useId, useState } from "react";

import { ownerShort, useQueueEntryTone, type QueueEntry } from "@/components/ward-management/alerts/alerts-queue";
import d from "@/components/ward-management/movements/movement-drawer.module.css";
import { MovementStatusSentence } from "@/components/ward-management/movement-status-sentence";
import { movementHref, patientHref, wardBoardHref } from "@/components/ward-management/shell/ward-facade";
import { useCanOpenHref } from "@/components/ward-management/shell/ward-access";
import { formatInstantWithDay, splitDuration, type Instant } from "@/components/ward-management/ward-clock";
import { useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import type { Movement, Referral } from "@/components/ward-management/ward-model";
import { resolveSubjectPatient } from "@/components/ward-management/ward-patient-resolver";
import { edById } from "@/components/ward-management/ward-sites";
import { originName } from "@/components/ward-management/ward-movement-origin";
import {
  buttonClass,
  DrawerFacts,
  DrawerFootRow,
  PanelDrawer,
  StatusGlyph,
  type DrawerPagerProps,
  TierTile,
  Units,
} from "@/components/wf";

import type { AcceptedAwaitingPull } from "@/components/ward-management/ward-accepted-awaiting-pull";
import { homeReferralPlacement } from "./home-referral-placement-state";
import { ChosenAlertCard } from "./chosen-alert-card";
import p from "./home-placement-drawer.module.css";
import {
  ED_ARRIVAL_NOT_RECORDED,
  minutesInEd,
  REFERRAL_TIME_NOT_RECORDED,
  tierOverdueAfterMinutes,
  tierWaitFromReferral,
} from "@/components/ward-management/ward-shared-figures";
import { ReferralPlacementPanel, ShortlistPanel } from "./shortlist-panel-lazy";

const STEPS: { stage: Movement["stage"]; label: string }[] = [
  { stage: "placement_requested", label: "Referred" },
  { stage: "destination_review", label: "Review" },
  { stage: "accepted_awaiting_bed", label: "Accepted" },
  { stage: "pulled", label: "Pulled" },
  { stage: "handover_ready", label: "Ready to move" },
  { stage: "moving", label: "Moving" },
];

/** What Placement is open for: an alert from My list, a patient row, or a referral to decide. */
export type PlacementSubject =
  | { kind: "alert"; entry: QueueEntry }
  | { kind: "movement"; movement: Movement }
  | { kind: "referral"; referral: Referral };

export function HomePlacementDrawer({
  subject,
  now,
  onClose,
  selectedUnitId,
  onSelectUnit,
  onRefer,
  onPullAccepted,
  networkNote,
  pager,
}: {
  subject: PlacementSubject;
  now: Instant;
  onClose: () => void;
  selectedUnitId: string | undefined;
  onSelectUnit: (unitId: string) => void;
  onRefer: (movement: Movement, unitIds: string[]) => void;
  /** Opens the one-step Pull the bed sheet when an accepted referral has no movement yet. */
  onPullAccepted?: (entry: AcceptedAwaitingPull) => void;
  /** Shown when a service is chosen: the shortlist still weighs every ward in the network. */
  networkNote?: string;
  /** Audit four #31: the kit pager in the head, through My list in its order. */
  pager?: DrawerPagerProps;
}) {
  const titleId = useId();
  // The foot band is the drawer's own; the placement panel draws its next step and Refer into it.
  const [slot, setSlot] = useState<HTMLDivElement | null>(null);
  const flow = useWardFlowSelect(
    "units",
    "bedReleases",
    "leaveBeds",
    "admissions",
    "referrals",
    "dispatch",
    "configuration",
    "patients",
    "movements",
  );

  const entry = subject.kind === "alert" ? subject.entry : undefined;
  // D-562 item 3: the chosen alert's colour, as its row in My list.
  const entryTone = useQueueEntryTone(entry, now);
  // A retained discharge task belongs to the departed stay, even when its old journey remains.
  const movement =
    subject.kind === "movement" ? subject.movement : entry?.item.admissionId ? undefined : entry?.movement;
  const referral = subject.kind === "referral" ? subject.referral : undefined;
  const lookup = { patients: flow.patients, referrals: flow.referrals, movements: flow.movements };
  const personSubject = entry ? undefined : (movement ?? referral);
  const person = personSubject ? resolveSubjectPatient(personSubject, lookup) : undefined;

  const name = entry ? entry.subject.displayName : person?.patient ? person.formalName : "Not recorded";
  const umrn = entry ? entry.subject.umrn : (person?.umrn ?? "UMRN not recorded");
  const where = movement
    ? (edById(movement.originEdId)?.name ?? (movement.originUnitId ? originName(movement) : entry?.subject.from))
    : entry
      ? entry.subject.from
      : referral
        ? `${ageBandWords(referral.ageBand)} · ${referral.homeRegion ?? HOME_REGION_NOT_RECORDED}`
        : undefined;
  const tier = movement?.urgency ?? referral?.urgency;
  const canOpenHref = useCanOpenHref();
  const recordHref =
    entry?.subject.patientHref ??
    (person?.patient ? patientHref(person.patient.id) : movement ? movementHref(movement.id) : undefined);
  const referralPlacement = referral ? homeReferralPlacement(referral, flow.units, flow.movements, flow) : undefined;
  const acceptedUnitId =
    movement?.acceptedUnitId ??
    (referralPlacement && referralPlacement.kind !== "pending" ? referralPlacement.ward.unitId : undefined);
  const accepted = acceptedUnitId ? flow.units.find((unit) => unit.id === acceptedUnitId) : undefined;
  const title = referralPlacement
    ? referralPlacement.kind === "pending"
      ? "Decide referral"
      : "Placement"
    : movement
      ? "Placement"
      : "Alert";

  const foot = (
    <>
      <div ref={setSlot} className={p.slot} data-testid="home-placement-foot" />
      {/* An alert with no patient journey acts on its own page, its one primary in the band. */}
      {entry && !movement && entry.action.kind === "link" && entry.action.bookingsUnitId !== undefined ? (
        <BookingsPeekLink
          unitId={entry.action.bookingsUnitId}
          href={entry.action.href}
          className={buttonClass({ variant: "pri", className: d.wide })}
        >
          {entry.action.label}
          <ChevronRight size={14} strokeWidth={1.75} aria-hidden="true" />
        </BookingsPeekLink>
      ) : entry && !movement && entry.action.kind === "link" ? (
        <Link href={entry.action.href} className={buttonClass({ variant: "pri", className: d.wide })}>
          {entry.action.label}
          <ChevronRight size={14} strokeWidth={1.75} aria-hidden="true" />
        </Link>
      ) : null}
      <DrawerFootRow className={p.links}>
        {recordHref ? (
          <PatientPeekLink
            movementId={movement?.id}
            className={buttonClass({ variant: "sec", size: "sm" })}
            href={recordHref}
          >
            <FileText size={14} strokeWidth={1.75} aria-hidden="true" />
            {/* Audit two #4 (O24): the words say where a plain click goes. */}
            {movement && canOpenHref(movementHref(movement.id)) ? "Quick look" : "Patient page"}
          </PatientPeekLink>
        ) : null}
        {accepted ? (
          <Link
            className={buttonClass({ variant: "sec", size: "sm" })}
            href={wardBoardHref(accepted.id)}
            title={`Open the ${accepted.name} bed board`}
          >
            <BedSingle size={14} strokeWidth={1.75} aria-hidden="true" />
            {/* Audit two #5 (O25). */}
            Open ward
          </Link>
        ) : null}
      </DrawerFootRow>
    </>
  );

  return (
    <PanelDrawer
      open
      onClose={onClose}
      titleId={titleId}
      eyebrow={title}
      title={name}
      pager={pager}
      // Round 3: a list, so the kit gives the ID and the ED name their own parts, a dot between and an
      // ellipsis on a long name (as one fragment they ran together on a tablet, with no gap).
      subtitle={[
        <span key="id" className={d.mono}>
          {umrn}
        </span>,
        ...(where ? [where] : []),
      ]}
      tag={
        tier !== undefined ? (
          <TierTile
            tier={tier}
            label="Urgency tier"
            className={d.tierTile}
            data-tier={tier}
            title={`Urgency tier ${tier}`}
          />
        ) : undefined
      }
      closeLabel="Close placement"
      testId="home-placement-drawer"
      // Tests and journeys find Placement by this region and prove which movement it is for.
      region={{ label: title, testId: "ward-home-placement", "data-subject-movement": movement?.id }}
      foot={foot}
      footProps={{ className: p.foot, "data-has-alert": entry ? "" : undefined }}
    >
      {/* Item 169: the alert, then the wait with its referral-time and journey step lines, on every width
          (Josh, 19 Dec 2026, kept the step line on the phone). The ward list below scrolls with the sheet. */}
      {entry || movement ? (
        <div className={p.summary} data-testid="home-placement-summary" data-tone={entry ? entryTone : undefined}>
          {entry ? <ChosenAlertCard entry={entry} now={now} /> : null}
          {movement ? (
            <WaitStatus
              movement={movement}
              askedAt={wardAskedAt(
                movement,
                flow.referrals.find((entry) => entry.id === movement.referralId),
              )}
              now={now}
            />
          ) : null}
        </div>
      ) : null}
      {networkNote ? (
        <p className={p.networkNote} data-testid="ward-shortlist-not-scoped">
          {networkNote}
        </p>
      ) : null}
      {referral && referralPlacement ? (
        <ReferralPlacementPanel
          referral={referral}
          placement={referralPlacement}
          now={now}
          footerSlot={slot}
          onPullAccepted={onPullAccepted}
        />
      ) : null}
      {entry && !movement ? <AlertFacts entry={entry} /> : null}
      {movement ? (
        <>
          <div className={p.task}>
            <ShortlistPanel
              variant="drawer"
              footerSlot={slot}
              movement={movement}
              now={now}
              units={flow.units}
              bedReleases={flow.bedReleases}
              leaveBeds={flow.leaveBeds}
              admissions={flow.admissions}
              referrals={flow.referrals}
              selectedUnitId={selectedUnitId}
              onSelectUnit={onSelectUnit}
              dispatch={flow.dispatch}
              parallelReferralCap={flow.configuration.parallelReferralCap}
              onRefer={(unitIds) => onRefer(movement, unitIds)}
            />
          </div>
        </>
      ) : null}
    </PanelDrawer>
  );
}

/**
 * The wait against its tier target, drawn as the patient pop-up draws it. Audit M5, D-210 (Josh,
 * 14 Nov 2026): the target's tone and meter count from the referral (`tierWaitFromReferral`), as the
 * queue row does; the figure is still the time in ED, and no referral time is said, not guessed.
 */
function WaitStatus({
  movement,
  askedAt,
  now,
}: {
  movement: Movement;
  /** REG-136: when a ward was asked, read from the linked referral when the journey has no time. */
  askedAt: Instant | undefined;
  now: Instant;
}) {
  // Item 2c (D-296): undefined when no ED arrival is recorded; the line says so instead.
  const waited = minutesInEd(movement, now);
  const overdue = tierOverdueAfterMinutes(movement.urgency);
  const tierWait = tierWaitFromReferral(movement, now);
  // D-562 item 4 (Josh, 31 Dec 2026): past the tier target is amber with words, never red.
  const overTarget = tierWait.recorded && tierWait.overdue;
  const tone = overTarget || (tierWait.recorded && tierWait.dueSoon) ? "warning" : undefined;
  const sinceReferral = tierWait.recorded ? tierWait.waited : 0;
  return (
    <div className={`${d.status} ${p.waitStatus}`}>
      <p className={`${d.statusLine} ${p.waitLine}`}>
        <strong>{movement.originUnitId ? "Waiting for a bed" : "Waiting in ED"}</strong>
        <span className={d.spacer} />
        {tone ? <StatusGlyph tone={tone} size={9} /> : null}
        <span className={d.waitValue}>
          <Units>{waited === undefined ? ED_ARRIVAL_NOT_RECORDED : splitDuration(waited)}</Units>
        </span>
        {waited === undefined && !overTarget ? null : (
          <span className={d.waitWord} data-tone={tone}>
            {overTarget ? "over target" : "waited"}
          </span>
        )}
      </p>
      <span
        className={`${d.meter} ${p.waitMeter}`}
        data-tone={tone}
        data-empty={tierWait.recorded ? undefined : "true"}
        aria-hidden="true"
      >
        <i style={{ width: `${Math.min(100, (sinceReferral / overdue) * 100).toFixed(0)}%` }} />
      </span>
      <span className={`${d.ticks} ${p.waitTicks}`}>
        <span>
          {askedAt !== undefined
            ? `Referred ${formatInstantWithDay(askedAt, now)}`
            : movement.originUnitId === undefined
              ? REFERRAL_TIME_NOT_RECORDED
              : null}
        </span>
        <span>
          T{movement.urgency} target {splitDuration(overdue)}
        </span>
      </span>
      <Journey movement={movement} now={now} />
    </div>
  );
}

function Journey({ movement, now }: { movement: Movement; now: Instant }) {
  const current = STEPS.findIndex((step) => step.stage === movement.stage);
  return (
    <div className={p.stage}>
      <ol className={p.stageBars} aria-label="Journey stage">
        {STEPS.map((step, index) => (
          <li
            key={step.stage}
            data-state={index < current ? "done" : index === current ? "current" : undefined}
            aria-current={index === current ? "step" : undefined}
          >
            <span className="sr-only">{step.label}</span>
          </li>
        ))}
      </ol>
      <p className={p.stageLine} aria-hidden="true">
        <strong>{current >= 0 ? STEPS[current]!.label : "Stage not recorded"}</strong>
        {current >= 0 ? (
          <span>
            Step {current + 1} of {STEPS.length}
          </span>
        ) : null}
      </p>
      {/* REG-24 (26 Dec 2026): the one move sentence, the same on Waiting and Transport. */}
      <MovementStatusSentence movement={movement} now={now} className={p.stageLine} />
    </div>
  );
}

/** H10: an alert with no journey (a booking): where it is and who has it, never the name again. */
function AlertFacts({ entry }: { entry: QueueEntry }) {
  const owner = ownerShort(entry.owner);
  return (
    <DrawerFacts
      items={[
        { id: "from", label: "From", value: entry.subject.from },
        { id: "to", label: "To", value: entry.subject.to ?? "No destination yet" },
        ...(owner !== entry.subject.from ? [{ id: "owner", label: "Owner", value: owner }] : []),
      ]}
    />
  );
}
