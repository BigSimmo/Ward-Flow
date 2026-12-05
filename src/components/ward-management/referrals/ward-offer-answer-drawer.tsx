"use client";

import { PanelDrawer } from "@/components/wf/drawer";
import styles from "./ward-offer-answer-drawer.module.css";
import { WardAnswerView } from "@/components/ward-management/ward/ward-answer-view";

/**
 * K12 (friction challenge, mock-up): the ward's existing answer card (Accept in principle, Decline,
 * the pull time limit) in the kit drawer, opened on the row's own referral. Nothing new is decided
 * here: it is the same card the Ward home Referrals tab draws, so the two paths use the same words.
 */
export function WardOfferAnswerDrawer({
  unitId,
  movementId,
  name,
  onClose,
}: {
  unitId: string;
  movementId: string;
  name: string;
  onClose: () => void;
}) {
  return (
    <PanelDrawer
      open
      onClose={onClose}
      title={name}
      closeLabel="Close answer (Esc)"
      bodyLabel="Answer this referral"
      testId="ward-offer-answer-drawer"
      className={styles.panel}
    >
      <WardAnswerView unitId={unitId} initialMovementId={movementId} embedded stacked />
    </PanelDrawer>
  );
}
