"use client";

import { Button, buttonClass } from "@/components/wf";
import { useRoleGate } from "@/components/ward-management/ward-role-gate";
import styles from "./ward-home-tab.module.css";

/**
 * Opens placing and moving (the bed board) inside Ward home. Josh, 27 Oct 2026: the Ward page has
 * two views, Ward home and Decisions. Bed board is no longer a tab, as Every bed already shows the
 * beds, so the board opens from here: a button in the Every bed head on desktop, and a full-width button
 * by the round on a phone. Both carry the `ward-open-bed-board` test id; only one renders at a time.
 */
export function WardPlaceOrMove({
  variant,
  waiting,
  onOpen,
}: {
  variant: "head" | "phone";
  /** People accepted for this ward and waiting to be placed in a bed. */
  waiting: number;
  /** Without it, nothing renders. */
  onOpen: (() => void) | undefined;
}) {
  // Mock-up U17 (30 Nov 2026): a desk that can never place a patient (the site bed manager) sees the
  // button where it was, with its count, in the kit's disabled style. The page's one lock line says
  // why, so the reason is the tooltip here, never a second drawn line.
  const placeGate = useRoleGate()("PLACE_IN_BED");
  if (!onOpen) return null;
  if (!placeGate.allowed && placeGate.never) {
    return (
      <Button
        variant={waiting > 0 ? "tint" : "ghost"}
        size="sm"
        disabledReason={placeGate.reason ?? "The ward or the bed coordinator places patients."}
        reasonDisplay="page"
        aria-label={waiting > 0 ? `Place or move, ${waiting} waiting to be placed in a bed` : "Place or move beds"}
        data-testid="ward-open-bed-board"
      >
        Place or move{" "}
        {waiting > 0 ? (
          <span className={styles.placeCount} aria-hidden="true">
            {waiting}
          </span>
        ) : null}
      </Button>
    );
  }
  if (variant === "phone") {
    return (
      <button
        type="button"
        className={styles.phoneBoardButton}
        aria-label={waiting > 0 ? `Place or move beds, ${waiting} waiting to be placed in a bed` : undefined}
        data-testid="ward-open-bed-board"
        onClick={onOpen}
      >
        Place or move beds{" "}
        {waiting > 0 ? (
          <span className={styles.placeCount} aria-hidden="true">
            {waiting}
          </span>
        ) : null}
      </button>
    );
  }
  return (
    <button
      type="button"
      className={buttonClass({ variant: waiting > 0 ? "tint" : "ghost", size: "sm" })}
      // axe 4.14: the name starts with the words and count the button shows ("Place or move 2").
      aria-label={waiting > 0 ? `Place or move, ${waiting} waiting to be placed in a bed` : "Place or move beds"}
      data-testid="ward-open-bed-board"
      onClick={onOpen}
    >
      {/* Mock-up (main-coord-1440): words only, so the Every bed head keeps one row at 1440. */}
      Place or move{" "}
      {waiting > 0 ? (
        <span className={styles.placeCount} aria-hidden="true">
          {waiting}
        </span>
      ) : null}
    </button>
  );
}
