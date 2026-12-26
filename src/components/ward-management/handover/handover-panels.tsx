"use client";

/**
 * The side panels of the refined Handover page: the patient flow panel (what a coordinator needs
 * for one journey) and the sign-off sheet, which is what the panel shows when no patient is picked
 * (Josh, 9 Oct 2026: "the placeholder on the right is a sign off sheet for the handover").
 */
import { ESCALATION_RECORDED_ONLY } from "@/components/ward-management/ward-change-reasons";
import { PatientPeekLink } from "@/components/ward-management/patients/patient-peek-link";
import Link from "next/link";
import { ESCALATION_RECORDED_ONLY, escalationContactLabel } from "@/components/ward-management/ward-change-reasons";
import { withWardRang } from "@/components/ward-management/ward-rang";
import { movementHref } from "../shell/ward-facade";
import dynamic from "next/dynamic";
import { withLoadRetry } from "@/components/ward-management/load-retry";
import { useId } from "react";
import { Ambulance, Check, ClipboardCopy, Route, UserRound } from "lucide-react";
import {
  Button,
  Card,
  Count,
  DrawerFootRow,
  Icon,
  PanelDrawer,
  SrOnly,
  StatusGlyph,
  StatusPill,
  buttonClass,
  durMinutes,
  Units,
} from "@/components/wf";
import { agoMinutes } from "@/components/ward-management/ward-ago-text";
import { formatInstant, formatInstantWithDay, type Instant } from "@/components/ward-management/ward-clock";
import { typedClock } from "@/components/ward-management/ward-legal-time-as-typed";
import type { MovementStage } from "@/components/ward-management/ward-model";
import { CHROME_ROLE_LABELS, type WardChromeRole } from "@/components/ward-management/ward-chrome-role";
import type { WardFlowRole } from "@/components/ward-management/ward-flow-roles";
import { rowTone, type ColumnContext } from "./handover-columns";
import { bedHold } from "@/components/ward-management/ward-bed-hold";
import { noFormWords } from "@/components/ward-management/ward-legal-status";
import { deliveredAwaitingWard, divertedAwaitingRelease } from "@/components/ward-management/ward-stage-copy";
import {
  isbarLines,
  handoverEscortWords,
  transportNotAccepted,
  isCollected,
  legalLong,
  nextStep,
  obsLong,
  pullHasLapsed,
  STAGE_LABEL,
  wardIsStale,
  type HandoverRow,
  type HandoverWard,
} from "./handover-model";
import { arrivalTimingPhrase } from "@/components/ward-management/ward-arrival-timing";
import { useEffectiveWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { handoverScopeValue } from "./handover-scope";
import { ED_ARRIVAL_NOT_RECORDED, edWaitStart } from "@/components/ward-management/ward-shared-figures";
import styles from "./handover-refined.module.css";

/* Q40, Q61 to Q63 (Josh, 31 Oct 2026): the site bed manager's own site sign-off. Its code loads only
   for that login, so no other desk's first load grows. */
const SiteSignOff = dynamic(
  withLoadRetry(() => import("./handover-site-sign-off").then((m) => m.HandoverSiteSignOff)),
  {
    loading: () => null,
  },
);

/** The site sign-off, shown only to a site bed manager at its own site; nothing for any other desk. */
export function HandoverSiteSignOffSlot({
  phone,
  scope,
  onScope,
}: {
  phone: boolean;
  /** FE-51: what the sheet shows now; when it is one ward, that ward's row offers the way back to everyone. */
  scope: { kind: string; id?: string };
  onScope: (scopeValue: string | null) => void;
}) {
  const access = useEffectiveWardAccess();
  if (access.role !== "bed_manager" || access.scope.kind !== "site") return null;
  return (
    <SiteSignOff
      siteCode={access.scope.siteCode}
      phone={phone}
      shownUnitId={scope.kind === "ward" ? scope.id : undefined}
      onOpenWard={(id) => {
        onScope(id === null ? null : handoverScopeValue({ kind: "ward", id }));
        // The sheet sits below this card, so the choice takes the reader to it.
        document
          .querySelector(phone ? "#ward-handover-phone-panel-pts" : '[data-testid="ward-handover-sheet"]')
          ?.scrollIntoView?.({ block: "start" });
      }}
    />
  );
}

const STEPS: { stage: MovementStage; label: string }[] = [
  { stage: "placement_requested", label: "Referred" },
  { stage: "destination_review", label: "Review" },
  { stage: "accepted_awaiting_bed", label: "Accepted" },
  { stage: "pulled", label: "Pulled" },
  { stage: "handover_ready", label: "Ready" },
  { stage: "moving", label: "Moving" },
];

function Stepper({ stage }: { stage: MovementStage }) {
  const current = STEPS.findIndex((step) => step.stage === stage);
  return (
    <ol className={styles.stepper} aria-label={`Movement, ${STAGE_LABEL[stage]}`}>
      {STEPS.map((step, index) => (
        <li
          key={step.stage}
          className={index < current ? styles.stepDone : index === current ? styles.stepCurrent : undefined}
          aria-current={index === current ? "step" : undefined}
        >
          <span className={styles.stepDot}>{index < current ? <Check size={11} aria-hidden="true" /> : null}</span>
          <span className={styles.stepLabel}>{step.label}</span>
        </li>
      ))}
    </ol>
  );
}

function WardCapacity({ ward, now }: { ward: HandoverWard | undefined; now: Instant }) {
  if (ward === undefined) return null;
  const stale = wardIsStale(ward, now);
  return (
    <span className={styles.cap}>
      <span className={`${styles.ready} ${ward.ready > 0 ? styles.readyOn : ""}`}>{ward.ready} ready</span>
      {ward.pendingPreparation > 0 ? <span>{ward.pendingPreparation} being made ready</span> : null}
      <span>
        {ward.occupied} of {ward.beds} in beds
      </span>
      <span className={stale ? styles.stale : undefined}>
        {stale ? <StatusGlyph tone="warning" size={8} /> : null}
        {agoMinutes(now - ward.confirmedAt)} ago
      </span>
    </span>
  );
}

/**
 * One patient's flow, in the kit right drawer at every width above a phone (drawer review, 6 Nov
 * 2026). It used to sit in the sticky "Patient flow" rail beside the list, which would scroll on its
 * own as it grew; now the list keeps the full width and one page scroll. The head names the patient
 * with one line (UMRN, ED, time waiting) and the tier as the tag; the foot holds Quick look, then
 * Copy ISBAR and Movements. J and K still step through the list while it is open (handover-page.tsx).
 */
export function HandoverFlowPanel({
  open,
  row,
  ctx,
  wardOf,
  openPatientHref,
  onClose,
  onCopyIsbar,
  onStep,
  position,
}: {
  open: boolean;
  row: HandoverRow;
  ctx: ColumnContext;
  wardOf: (unitId: string) => HandoverWard | undefined;
  /** Built by the page, the one handover file allowed to read a patient link. */
  openPatientHref?: string;
  onClose: () => void;
  onCopyIsbar: (row: HandoverRow) => void;
  /** Note 12: previous and next patient in the visible order, the same steps as J and K. */
  onStep?: (direction: 1 | -1) => void;
  /** Where this patient sits in the visible order, for the step buttons. */
  position?: { index: number; total: number };
}) {
  const { now } = ctx;
  const step = nextStep(row, now, ctx.cutoff, ctx.readyBeds);
  const hold = row.pullExpiresAt === undefined ? null : row.pullExpiresAt - now;
  const arrivalWords = arrivalTimingPhrase(row.movement, now);
  const facts: [string, string][] = [
    ["Legal", legalLong(row)],
    [
      "Form time",
      row.formCode
        ? row.formDueAt !== undefined
          ? typedClock(row.formDueAt, now, ctx.dayZero, ctx.face)
          : "None typed"
        : noFormWords(row.legalStatus),
    ],
    ["Observation", obsLong(row)],
    [
      "Bed pull",
      row.pullExpiresAt === undefined
        ? row.stage === "pulled"
          ? "No pull time recorded"
          : "None"
        : isCollected(row)
          ? deliveredAwaitingWard(row.movement)
            ? `Pulled; the patient has arrived at the ward (until ${formatInstantWithDay(row.pullExpiresAt, now)})`
            : divertedAwaitingRelease(row.movement)
              ? "Pulled; the patient was diverted, so the bed is to be released"
              : `Pulled while the patient is in transit (until ${formatInstantWithDay(row.pullExpiresAt, now)})`
          : hold !== null && pullHasLapsed(row, now)
            ? `${bedHold(row.pullExpiresAt, now)!.label}, at ${formatInstantWithDay(row.pullExpiresAt, now)}`
            : `Until ${formatInstantWithDay(row.pullExpiresAt, now)}, ${bedHold(row.pullExpiresAt, now)!.short}`,
    ],
    [
      "Transport",
      row.transport
        ? `${row.transport.leg ?? "Booked"}${transportNotAccepted(row, now) ? ", not accepted" : ""}, ${handoverEscortWords(row.transport)}`
        : "Not booked",
    ],
    // PJ-16: the shared arrival words, whatever the stage, so a late job says so here too.
    ...(arrivalWords ? ([["Arrival", arrivalWords]] as [string, string][]) : []),
    ["Owner", row.owner],
    [
      "Escalated",
      row.movement.escalation
        ? `${escalationContactLabel(row.movement.escalation.contact)}. ${ESCALATION_RECORDED_ONLY}`
        : "No",
    ],
    ["Referred", formatInstantWithDay(row.openedAt, now)],
  ];
  // Item 2c: no ED arrival recorded shows the words in place of the wait (D-296).
  const waitStart = edWaitStart(row);
  const stepIcon =
    step.tone === "act" ? (
      <StatusGlyph tone="danger" size={9} />
    ) : step.tone === "due" ? (
      <StatusGlyph tone="warning" size={9} />
    ) : (
      <Icon icon={Route} size={14} />
    );

  return (
    <PanelDrawer
      open={open}
      onClose={onClose}
      title={row.name}
      subtitle={
        <>
          <span className={styles.mono}>{row.umrn}</span> · {row.edShort} ·{" "}
          {waitStart === undefined ? (
            <span>{ED_ARRIVAL_NOT_RECORDED}</span>
          ) : (
            <>
              <span className={styles.mono} title={`Waiting since ${formatInstantWithDay(waitStart, now)}`}>
                <Units>{durMinutes(now - waitStart)}</Units>
              </span>{" "}
              waiting
            </>
          )}
        </>
      }
      tag={
        <span className={styles.flowHeadTag}>
          <StatusPill tone={rowTone(row, ctx)}>Tier {row.tier}</StatusPill>
        </span>
      }
      // Audit four #31: the kit pager in the head, in place of the hand-built steps.
      {...(onStep && position && position.total > 1
        ? { pager: { index: position.index, total: position.total, noun: "patient", onStep } }
        : {})}
      closeLabel="Close patient"
      bodyLabel={`Patient flow, ${row.name}`}
      testId="ward-handover-flow-panel"
      bodyClassName={styles.flowDrawerBody}
      foot={
        <>
          {openPatientHref ? (
            <PatientPeekLink
              movementId={row.movement.id}
              href={openPatientHref}
              className={buttonClass({ variant: "pri" })}
            >
              <Icon icon={UserRound} size={16} />
              Quick look
            </PatientPeekLink>
          ) : (
            <Button variant="pri" disabledReason="UMRN not recorded">
              Quick look
            </Button>
          )}
          <DrawerFootRow>
            <Button variant="sec" icon={ClipboardCopy} onClick={() => onCopyIsbar(row)}>
              Copy ISBAR for EMR
            </Button>
            <Link href={movementHref(row.movement.id)} className={buttonClass({ variant: "sec" })}>
              <Icon icon={Ambulance} size={16} />
              Movement
            </Link>
          </DrawerFootRow>
        </>
      }
    >
      <div className={`${styles.next_box} ${styles[`box_${step.tone}`]}`}>
        <span className={styles.nextLabel}>
          {stepIcon}
          Next step
        </span>
        <span className={styles.nextText}>{step.text}</span>
      </div>

      <Stepper stage={row.stage} />

      <div className={styles.section}>
        <span className={styles.sectionHead}>Route</span>
        <div className={styles.route}>
          <span className={`${styles.pin} ${styles.pinFrom}`} />
          <span className={styles.routeBody}>
            <b>{row.edFull}</b>
            <span className={styles.cap}>
              {waitStart === undefined
                ? ED_ARRIVAL_NOT_RECORDED
                : `Waiting since ${formatInstantWithDay(waitStart, now)}`}
            </span>
          </span>
          <span className={styles.routeTime}>From</span>
        </div>
        {row.to ? (
          <div className={styles.route}>
            <span className={`${styles.pin} ${styles.pinTo}`} />
            <span className={styles.routeBody}>
              <b>{row.to.name}</b>
              <WardCapacity ward={wardOf(row.to.unitId)} now={now} />
            </span>
            <span className={styles.routeTime}>
              {row.stage === "moving" && row.eta !== undefined
                ? `ETA ${formatInstantWithDay(row.eta, now)}`
                : row.stage === "pulled"
                  ? "Bed pulled"
                  : withWardRang("Accepted", row.wardRang)}
            </span>
          </div>
        ) : row.asked.length ? (
          row.asked.map((ward) => (
            <div className={styles.route} key={ward.unitId}>
              <span className={`${styles.pin} ${styles.pinAsk}`} />
              <span className={styles.routeBody}>
                <b>{ward.name}</b>
                <WardCapacity ward={wardOf(ward.unitId)} now={now} />
              </span>
              <span className={styles.routeTime}>{ward.waitlisted ? "Wait-listed" : "Reviewing"}</span>
            </div>
          ))
        ) : (
          <div className={styles.route}>
            <span className={`${styles.pin} ${styles.pinNone}`} />
            <span className={styles.routeBody}>
              <b className={styles.off}>{row.declines.length ? "No ward reviewing now" : "No ward yet"}</b>
            </span>
            <span />
          </div>
        )}
      </div>

      {row.declines.length ? (
        <div className={styles.section}>
          <span className={styles.sectionHead}>
            Declined <Count n={row.declines.length} />
          </span>
          <ul className={styles.timeline}>
            {[...row.declines].reverse().map((decline) => (
              <li key={`${decline.unitId}-${decline.at}`}>
                <span className={styles.mono}>{formatInstantWithDay(decline.at, now)}</span>
                <StatusGlyph tone="neutral" size={8} />
                <span>
                  {decline.name}, {decline.reason.toLowerCase()}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className={styles.section}>
        <dl className={styles.facts}>
          {facts.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd title={value}>{value}</dd>
            </div>
          ))}
        </dl>
      </div>

      <div className={styles.section}>
        <span className={styles.sectionHead}>ISBAR</span>
        <dl className={styles.isbar}>
          {isbarLines(row, now, ctx.readyBeds, ctx.dayZero).map((line) => (
            <div key={line.key}>
              <dt title={line.label}>{line.key}</dt>
              <dd title={line.text}>{line.text}</dd>
            </div>
          ))}
        </dl>
      </div>
    </PanelDrawer>
  );
}

export type SignOffCheck = {
  id: string;
  done: boolean;
  text: string;
  action?: { label: string; onClick: () => void };
  /** U26 (30 Nov 2026): a check that never blocks sign-off, drawn without the amber weight. */
  optional?: true;
};

/** Who a sign-off names: the role on its record once signed (as History does), else the viewer. */
export function signOffSignerLabel(
  signedAt: Instant | null,
  signedBy: WardFlowRole | null,
  viewerRole: WardChromeRole,
): string {
  // Codex P2 on #707: a recorded sign-off names the role on its record, never the desk viewing it.
  const signer = signedAt !== null && signedBy !== null ? signedBy : viewerRole;
  return signer === "coordinator" ? "Bed coordinator" : signer === "demo" ? "Demo" : CHROME_ROLE_LABELS[signer];
}

const OPEN_ACT_NAMES_SHOWN = 5;

/** The five checks under "Before you sign", with the meter; shared by the drawer card and the dialog. */
function SignOffChecks({ checks, openActNow = [] }: { checks: SignOffCheck[]; openActNow?: readonly string[] }) {
  return (
    <>
      {/* Clinical hazard H-38 (5 Dec 2026): the open Act now rows, count and names, come before the
          checks and the sign button, so a handover is never signed with them unseen. */}
      {openActNow.length > 0 ? (
        <div data-testid="ward-handover-sign-off-open-act">
          <span className={styles.sectionHead}>{`Still open: ${openActNow.length} Act now`}</span>
          <ul className={styles.checks}>
            {openActNow.slice(0, OPEN_ACT_NAMES_SHOWN).map((name, index) => (
              <li key={`${name}-${index}`}>
                <StatusGlyph tone="danger" size={9} />
                <span>{name}</span>
              </li>
            ))}
            {openActNow.length > OPEN_ACT_NAMES_SHOWN ? (
              <li>
                <span>{`and ${openActNow.length - OPEN_ACT_NAMES_SHOWN} more`}</span>
              </li>
            ) : null}
          </ul>
        </div>
      ) : null}
      {/* Audit three #29: the bar is the one progress readout; its count is for screen readers. */}
      <span className={styles.sectionHead}>
        Before you sign
        <SrOnly>{`, ${checks.filter((check) => check.done).length} of ${checks.length} clear`}</SrOnly>
      </span>
      <span className={styles.checkMeter} aria-hidden="true">
        {checks.map((check) => (
          <i key={check.id} data-done={check.done ? "true" : undefined} />
        ))}
      </span>
      <ul className={styles.checks} data-testid="ward-handover-sign-off-checks">
        {checks.map((check) => (
          <li key={check.id}>
            <StatusGlyph tone={check.done ? "success" : check.optional ? "neutral" : "warning"} size={9} />
            <span>
              {check.text}
              {!check.done && check.optional ? <span className={styles.checkOptional}> · optional</span> : null}
            </span>
            {check.action ? (
              <Button variant="ghost" size="sm" onClick={check.action.onClick}>
                {check.action.label}
              </Button>
            ) : null}
          </li>
        ))}
      </ul>
    </>
  );
}

export function HandoverSignOffPanel({
  title,
  subtitle,
  checks,
  signedAt,
  signedBy = null,
  viewerRole = "coordinator",
  now,
  canSignOff,
  cannotSignReason,
  onSignOff,
  onUndoSignOff,
  inDialog = false,
  openActNow,
}: {
  /** H-38: names of the Act now rows still open, listed before the checks. */
  openActNow?: readonly string[];
  /**
   * Audit four item 37: in the small kit Sign off dialog the dialog names the handover and holds the
   * filled step in its foot, so the panel drops its card, head and foot and keeps the five checks.
   */
  inDialog?: boolean;
  title: string;
  subtitle: string;
  checks: SignOffCheck[];
  signedAt: Instant | null;
  /** The role recorded on this shift's sign-off, as History shows it; null while unsigned. */
  signedBy?: WardFlowRole | null;
  /** The desk viewing the page, who would sign an unsigned handover. */
  viewerRole?: WardChromeRole;
  now: Instant;
  canSignOff: boolean;
  cannotSignReason?: string;
  onSignOff: () => void;
  /** Takes back this shift's sign-off. Once signed, the foot offers this instead of a second sign-off. */
  onUndoSignOff: () => void;
}) {
  const baseId = useId();
  const signerLabel = signOffSignerLabel(signedAt, signedBy, viewerRole);
  if (inDialog) {
    return (
      <div className={styles.signDialogBody} data-testid="ward-handover-sign-off">
        <SignOffChecks checks={checks} openActNow={openActNow} />
        {signedAt !== null ? (
          <div className={styles.signed} data-testid="ward-handover-sign-off-visible-status">
            <StatusGlyph tone="success" size={9} />
            <span role="status">
              Signed off at {formatInstantWithDay(signedAt, now)} as {signerLabel.toLowerCase()}. Recorded in History.
            </span>
            <span className={styles.signedCounts} data-testid="ward-handover-sign-off-counts">
              {checks.filter((check) => check.done).length} of {checks.length} checks clear
            </span>
          </div>
        ) : null}
      </div>
    );
  }
  return (
    <Card
      as="section"
      className={styles.panel}
      aria-labelledby={`${baseId}-ward-handover-sign-off-title`}
      data-testid="ward-handover-sign-off"
    >
      <div className={styles.panelHead}>
        <Icon icon={Check} size={16} />
        <div className={styles.panelName}>
          <b id={`${baseId}-ward-handover-sign-off-title`}>{title}</b>
          <span>{subtitle}</span>
        </div>
      </div>
      <div className={styles.section}>
        <SignOffChecks checks={checks} openActNow={openActNow} />
      </div>
      {signedAt !== null ? (
        <div className={styles.section}>
          <div className={styles.signed} data-testid="ward-handover-sign-off-visible-status">
            <StatusGlyph tone="success" size={9} />
            <span role="status">
              Signed off at {formatInstantWithDay(signedAt, now)} as {signerLabel.toLowerCase()}. Recorded in History.
            </span>
            <span className={styles.signedCounts} data-testid="ward-handover-sign-off-counts">
              {checks.filter((check) => check.done).length} of {checks.length} checks clear
            </span>
          </div>
        </div>
      ) : null}
      <div className={styles.signFoot}>
        {signedAt !== null ? (
          // A4-27 (audit round 2): once signed, no second primary. The signed time shows above.
          <Button variant="ghost" size="sm" onClick={onUndoSignOff} data-testid="ward-handover-sign-off-undo">
            Undo sign-off
          </Button>
        ) : (
          <Button
            variant="pri"
            size="sm"
            icon={Check}
            onClick={onSignOff}
            disabledReason={!canSignOff ? (cannotSignReason ?? "Complete sign-off checks first") : cannotSignReason}
            data-testid="ward-handover-sign-off-button"
          >
            {/* Audit three #29: who signs is named in the button, so the record still shows it. */}
            {`Sign off as ${signerLabel} at ${formatInstant(now)}`}
          </Button>
        )}
      </div>
    </Card>
  );
}
