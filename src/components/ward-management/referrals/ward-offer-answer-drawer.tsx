"use client";

import { PanelDrawer } from "@/components/wf/drawer";
import styles from "./ward-offer-answer-drawer.module.css";
import { WardAnswerView } from "@/components/ward-management/ward/ward-answer-view";

/**
 * K12 (friction challenge, D-375): the ward's existing answer card (Accept in principle, Decline,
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
      {/* K12 (D-375): one column at every width; ward-answer-view.module.css keys its grids on data-stacked. */}
      <div data-stacked="true" style={{ display: "contents" }}>
        <WardAnswerView unitId={unitId} initialMovementId={movementId} embedded />
      </div>
    </PanelDrawer>
  );
}
