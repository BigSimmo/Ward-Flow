"use client";

/**
 * Decide a referral on Home (friction pass item 6a, Josh's approval, 9 Nov 2026). The Referrals
 * board's own decision view (`ReferralMatchView`), not a copy: the same wards, the same Accept and
 * Decline with the same role rules and the same Undo, drawn in Home's placement drawer so the
 * coordinator stays on Home. Accept and Decline land in the drawer's pinned foot.
 */
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Button, StatusGlyph, buttonClass, focusIsLost } from "@/components/wf";
import drawer from "@/components/ward-management/movements/movement-drawer.module.css";
import { NEEDS_ANOTHER_WARD } from "@/components/ward-management/referral-asked-words";
import { referralBoardHref } from "@/components/ward-management/ed/ed-bed-search-step";
import { NO_BED_READY_YET, type AcceptedAwaitingPull } from "@/components/ward-management/ward-accepted-awaiting-pull";
import type { WardCommandDispatch } from "@/components/ward-management/ward-shared-client";
import { movementHref, unitHref } from "@/components/ward-management/shell/ward-facade";
import { useWardFlowClock, useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import type { Referral } from "@/components/ward-management/ward-model";
import { HistoryFoldProvider } from "@/components/ward-management/referrals/folded-history-context";
import { ReferralMatchView } from "@/components/ward-management/referrals/referral-match-lazy";
import { useReferralDecisionUndo } from "@/components/ward-management/referrals/use-referral-decision-undo";
import { useRouteRole } from "@/components/ward-management/ward-role-gate";
import styles from "./home-referral-decision.module.css";
import type { HomeReferralPlacement } from "./home-referral-placement-state";

type DecisionOutcome = (title: string, completion: ReturnType<WardCommandDispatch>) => void;

/** Keep the decision status in place when accepting a referral removes the focused control. */
export function HomeReferralPlacementStatus({
  placement,
  waitingLabel,
  needsAnotherWard = false,
}: {
  placement: HomeReferralPlacement;
  waitingLabel: string;
  /** REG-111: every asked ward has declined, so nobody owes a decision: another ward has to be asked. */
  needsAnotherWard?: boolean;
}) {
  const pending = placement.kind === "pending";
  const wasPending = useRef(pending);
  const statusRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    // Accept removes the focused control. The status survives the footer swap.
    if (wasPending.current && !pending && focusIsLost()) statusRef.current?.focus({ preventScroll: true });
    wasPending.current = pending;
  }, [pending]);
  return (
    <p ref={statusRef} tabIndex={-1} className={drawer.statusLine} data-testid="ward-referral-placement-status">
      <StatusGlyph tone={pending ? "info" : "success"} size={9} />
      <strong>
        {pending
          ? needsAnotherWard
            ? NEEDS_ANOTHER_WARD
            : "Awaiting a decision"
          : `Accepted at ${placement.ward.unitName}`}
      </strong>
      <span className={drawer.spacer} />
      <span className={drawer.waitValue}>{waitingLabel}</span>
    </p>
  );
}

/** The referral's note distinguishes accepted placement from the next action. */
export function HomeReferralNote({
  className,
  referral,
  placement,
}: {
  className: string;
  referral: Referral;
  placement: HomeReferralPlacement;
}) {
  const here = useRouteRole() === "coordinator";
  const note =
    placement.kind === "pending"
      ? `${referralAskSentence(referral)}${here ? "" : " Accept or decline it on the Referrals board."}`
      : placement.kind === "transfer"
        ? "A transfer is recorded. Open it to review the next step."
        : placement.kind === "held"
          ? "A bed is already held. Open the ward's bed board to review the placement."
          : placement.kind === "pull" && placement.entry.noBedReady
            ? `${NO_BED_READY_YET}. The pull appears when this ward has one.`
            : placement.kind === "pull" && placement.entry.startsJourney
              ? "Pull the bed when ready to start the transfer."
              : "Open the ward's bed board to review the placement.";
  return <p className={className}>{note}</p>;
}

/** Only the visible footer swaps. Its confirmation and Undo remain mounted. */
export function HomeReferralPlacementAction({
  referral,
  placement,
  patientLabel,
  umrn,
  buttonClassName,
  actionsClassName,
  footerSlot,
  onPullAccepted,
}: {
  referral: Referral;
  placement: HomeReferralPlacement;
  patientLabel: string;
  umrn: string;
  buttonClassName: string;
  actionsClassName: string;
  footerSlot?: HTMLElement | null;
  onPullAccepted?: (entry: AcceptedAwaitingPull) => void;
}) {
  const here = useRouteRole() === "coordinator";
  const watchDecision = useReferralDecisionUndo("coordinator");
  const primary = buttonClass({ variant: "pri", className: buttonClassName });
  const pin = (action: ReactNode) =>
    footerSlot ? createPortal(action, footerSlot) : <div className={actionsClassName}>{action}</div>;
  if (placement.kind === "pending") {
    return here ? (
      <Decision
        referral={referral}
        patientInfo={{ displayName: patientLabel, umrn }}
        footSlot={footerSlot}
        onDecision={(title, completion) => watchDecision(referral.id, `${title} · ${patientLabel}`, completion)}
      />
    ) : (
      pin(
        <Link
          href={referralBoardHref(referral.id)}
          className={primary}
          aria-label={`Decide on this referral for ${patientLabel}`}
          data-testid="ward-referral-placement-decide"
        >
          Decide on this referral
        </Link>,
      )
    );
  }
  if (placement.kind === "transfer") {
    return pin(
      <Link
        href={movementHref(placement.movementId)}
        className={primary}
        aria-label={`Open transfer for ${patientLabel}`}
        data-testid="ward-referral-placement-transfer"
      >
        Open transfer
      </Link>,
    );
  }
  // D-809: no bed ready on that ward, so the drawer offers the record, never a pull.
  if (placement.kind === "pull" && placement.entry.noBedReady) {
    return pin(
      <Link
        href={referralBoardHref(referral.id)}
        className={primary}
        aria-label={`Open referral for ${patientLabel}`}
        data-testid="ward-referral-placement-no-bed"
      >
        Open referral
      </Link>,
    );
  }
  if (placement.kind === "pull" && placement.entry.startsJourney && onPullAccepted) {
    return pin(
      <Button
        variant="pri"
        className={buttonClassName}
        aria-label={`Pull the bed for ${patientLabel} at ${placement.ward.unitName}`}
        data-testid="ward-referral-placement-pull"
        onClick={() => onPullAccepted(placement.entry)}
      >
        Pull the bed
      </Button>,
    );
  }
  return pin(
    <Link
      href={`${unitHref(placement.ward.unitId)}?tab=board`}
      className={primary}
      aria-label={`Pull the bed for ${patientLabel} at ${placement.ward.unitName}`}
      data-testid="ward-referral-placement-pull"
    >
      {/* Audit tidy (13 Dec 2026): one label for the pull step; the link still opens the bed board. */}
      Pull the bed
    </Link>,
  );
}

/** U34: the note's first sentence names what was asked, so an ED review never reads as a bed request. */
export function referralAskSentence(referral: Pick<Referral, "destinations">): string {
  const kinds = new Set(referral.destinations.map((addressing) => addressing.destination.kind));
  if (kinds.has("psychiatric_ward")) return "A request for a bed.";
  if (kinds.has("emergency_department")) return "A request for a psychiatric review in the ED, not a bed.";
  if (kinds.has("community_team")) return "A request for a community team, not a bed.";
  return "A request for a bed.";
}

function Decision({
  referral,
  patientInfo,
  footSlot,
  onDecision,
}: {
  referral: Referral;
  patientInfo: { displayName: string; umrn: string };
  footSlot: HTMLElement | null | undefined;
  onDecision: DecisionOutcome;
}) {
  const { units, dispatch, rejections } = useWardFlowSelect("units", "dispatch", "rejections");
  const now = useWardFlowClock();
  const [historyOpen, setHistoryOpen] = useState(false);
  const region = useRef<HTMLElement>(null);
  return (
    <section
      ref={region}
      tabIndex={-1}
      className={styles.decision}
      aria-label={`Decide on this referral for ${patientInfo.displayName}`}
      data-testid="ward-referral-placement-decide"
    >
      <HistoryFoldProvider value={{ open: historyOpen, onToggle: () => setHistoryOpen((open) => !open) }}>
        <ReferralMatchView
          key={referral.id}
          referral={referral}
          units={units}
          now={now}
          dispatch={dispatch}
          rejections={rejections}
          patientInfo={patientInfo}
          hideDossierHeader
          onDecision={(title, completion) => {
            onDecision(title, completion);
            // BA-1, as on the board: the pressed button goes, so focus moves to the outcome.
            window.requestAnimationFrame(() => {
              if (focusIsLost()) region.current?.focus({ preventScroll: true });
            });
          }}
          footSlot={footSlot ?? undefined}
        />
      </HistoryFoldProvider>
    </section>
  );
}
