"use client";

/**
 * Decide a referral on Home (friction pass item 6a, Josh's approval, 9 Nov 2026). The Referrals
 * board's own decision view (`ReferralMatchView`), not a copy: the same wards, the same Accept and
 * Decline with the same role rules and the same Undo, drawn in Home's placement drawer so the
 * coordinator stays on Home. Accept and Decline land in the drawer's pinned foot.
 */
import Link from "next/link";
import { useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Button, buttonClass, focusIsLost } from "@/components/wf";
import { referralBoardHref } from "@/components/ward-management/ed/ed-bed-search-step";
import type { AcceptedAwaitingPull } from "@/components/ward-management/referrals/accepted-ward-referral";
import { unitHref } from "@/components/ward-management/shell/ward-facade";
import { useWardFlowClock, useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import type { Referral } from "@/components/ward-management/ward-model";
import { HistoryFoldProvider } from "@/components/ward-management/referrals/folded-history-context";
import { ReferralMatchView } from "@/components/ward-management/referrals/referral-match-lazy";
import { useReferralDecisionUndo } from "@/components/ward-management/referrals/use-referral-decision-undo";
import { useRouteRole } from "@/components/ward-management/ward-role-gate";
import styles from "./home-referral-decision.module.css";

export function HomeReferralDecision({
  referral,
  patientInfo,
  footSlot,
  otherDesk,
}: {
  referral: Referral;
  patientInfo: { displayName: string; umrn: string };
  /** The placement drawer's pinned foot, where Accept and Decline render. */
  footSlot: HTMLElement | null | undefined;
  /** What a desk other than the coordinator sees instead: the Decide link to the board (WS-04). */
  otherDesk: ReactNode;
}) {
  return useRouteRole() === "coordinator" ? (
    <Decision referral={referral} patientInfo={patientInfo} footSlot={footSlot} />
  ) : (
    <>{otherDesk}</>
  );
}

/** The referral's note: accepted guidance when accepted, or awaiting-decision guidance by desk. */
export function HomeReferralNote({
  className,
  referral,
  acceptedEntry,
}: {
  className: string;
  referral: Referral;
  acceptedEntry?: AcceptedAwaitingPull;
}) {
  const here = useRouteRole() === "coordinator";
  if (acceptedEntry) {
    return (
      <p className={className}>
        {acceptedEntry.startsJourney
          ? `Accepted at ${acceptedEntry.unitName}. Pull the bed when ready to start the transfer.`
          : `Accepted at ${acceptedEntry.unitName}. Open the ward's bed board to finish the transfer.`}
      </p>
    );
  }
  return (
    <p className={className}>
      {referralAskSentence(referral)}
      {here ? "" : " Accept or decline it on the Referrals board."}
    </p>
  );
}

/** Pinned drawer action or full decision view for a queued or accepted referral. */
export function HomeReferralPlacementAction({
  referral,
  acceptedEntry,
  patientLabel,
  umrn,
  buttonClassName,
  actionsClassName,
  footerSlot,
  onPullAccepted,
}: {
  referral: Referral;
  acceptedEntry?: AcceptedAwaitingPull;
  patientLabel: string;
  umrn: string;
  buttonClassName: string;
  actionsClassName: string;
  footerSlot?: HTMLElement | null;
  onPullAccepted?: (entry: AcceptedAwaitingPull) => void;
}) {
  const decide = (
    <Link
      href={referralBoardHref(referral.id)}
      className={buttonClass({ variant: "pri", className: buttonClassName })}
      aria-label={`Decide on this referral for ${patientLabel}`}
      data-testid="ward-referral-placement-decide"
    >
      Decide on this referral
    </Link>
  );
  if (!acceptedEntry) {
    return (
      <HomeReferralDecision
        referral={referral}
        patientInfo={{ displayName: patientLabel, umrn }}
        footSlot={footerSlot}
        otherDesk={footerSlot ? createPortal(decide, footerSlot) : <div className={actionsClassName}>{decide}</div>}
      />
    );
  }
  const action = !acceptedEntry.startsJourney ? (
    <Link
      href={`${unitHref(acceptedEntry.unitId)}?tab=board`}
      className={buttonClass({ variant: "pri", className: buttonClassName })}
      aria-label={`Open bed board for ${patientLabel} at ${acceptedEntry.unitName}`}
      data-testid="ward-referral-placement-pull"
    >
      Open bed board
    </Link>
  ) : onPullAccepted ? (
    <Button
      variant="pri"
      className={buttonClassName}
      aria-label={`Pull the bed for ${patientLabel} at ${acceptedEntry.unitName}`}
      data-testid="ward-referral-placement-pull"
      onClick={() => onPullAccepted(acceptedEntry)}
    >
      Pull the bed
    </Button>
  ) : (
    decide
  );
  return footerSlot ? createPortal(action, footerSlot) : <div className={actionsClassName}>{action}</div>;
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
}: {
  referral: Referral;
  patientInfo: { displayName: string; umrn: string };
  footSlot: HTMLElement | null | undefined;
}) {
  const { units, dispatch, rejections } = useWardFlowSelect("units", "dispatch", "rejections");
  const now = useWardFlowClock();
  // Home's decisions are the coordinator's, as on the board (CO-D2), so Undo is too.
  const watchDecision = useReferralDecisionUndo("coordinator");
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
            watchDecision(referral.id, `${title} · ${patientInfo.displayName}`, completion);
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
