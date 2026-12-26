"use client";

import { useId, useState } from "react";

import { ignoreUnavailableActivation } from "@/components/ui-primitives";
import {
  ENDED_ACCEPTANCE_WORDS,
  EndAcceptanceOffer,
  useEndAcceptance,
} from "@/components/ward-management/end-acceptance-offer";
import type { useUndoableStep } from "@/components/ward-management/use-undoable-step";
import {
  changeReasonLabels,
  type ReleasePullReason,
} from "@/components/ward-management/ward-change-reasons";
import type { Instant } from "@/components/ward-management/ward-clock";
import type { WardFlowRole } from "@/components/ward-management/ward-flow-roles";

import styles from "./patient-transit-operations.module.css";

/** The patient page's "Release bed pull" fold: the reason, the FE-10 acceptance tick, and the release with Undo. */
export function PatientReleasePullFold({
  movementId,
  reasons,
  routeRole,
  acting,
  now,
  patientName,
  identity,
  collected,
  jobActive,
  canCancelTransport,
  runStep,
  noteAttempt,
}: {
  movementId: string;
  /** The reasons this pull may be released for now (`releasePullReasonsFor`, REG-254). */
  reasons: readonly ReleasePullReason[];
  routeRole: WardFlowRole;
  acting: { actingUnitId?: string };
  now: Instant;
  patientName: string;
  identity: string;
  collected: boolean;
  jobActive: boolean;
  canCancelTransport: boolean;
  runStep: ReturnType<typeof useUndoableStep>["run"];
  noteAttempt: () => void;
}) {
  const baseId = useId();
  const [releaseReason, setReleaseReason] = useState<ReleasePullReason | "">("");
  const endAcceptance = useEndAcceptance(routeRole, releaseReason);
  // The button stays focusable and points at this reason, so keyboard and screen-reader users hear why.
  const releasePullBlocked = !releaseReason
    ? "Choose a release reason first"
    : collected
      ? "The bed cannot be released after the patient has been collected"
      : jobActive
        ? "Cancel the transport job before releasing the bed"
        : (endAcceptance.blocked ?? null);
  return (
    <details>
      <summary>Release bed pull</summary>
      <label>
        Release reason
        <select
          value={releaseReason}
          onChange={(e) => {
            setReleaseReason(e.target.value as ReleasePullReason);
            endAcceptance.reset();
          }}
        >
          <option value="">Choose reason</option>
          {reasons.map((r) => (
            <option value={r} key={r}>
              {changeReasonLabels[r]}
            </option>
          ))}
        </select>
      </label>
      <EndAcceptanceOffer offer={endAcceptance} />
      {releasePullBlocked ? (
        <span id={`${baseId}-release-pull-disabled-guidance`} className="sr-only">
          {releasePullBlocked}
        </span>
      ) : null}
      {/* Audit 24-7 (CT-19): the final button sits beside the name and UMRN of the patient
                    whose pulled bed is released. */}
      <p className={styles.deckHint} id={`${baseId}-release-pull-who`} data-testid="ward-release-pull-who">
        For {identity}
      </p>
      <button
        type="button"
        className={styles.secondary}
        aria-disabled={releasePullBlocked ? "true" : undefined}
        aria-describedby={
          releasePullBlocked
            ? `${baseId}-release-pull-who ${baseId}-release-pull-disabled-guidance`
            : `${baseId}-release-pull-who`
        }
        onClick={(e) => {
          if (releasePullBlocked || !releaseReason) {
            ignoreUnavailableActivation(e);
            return;
          }
          noteAttempt();
          const ended = endAcceptance.event(now, movementId);
          runStep(
            ended ?? {
              type: "RELEASE_PULL",
              role: routeRole,
              ...acting,
              now,
              movementId,
              reason: releaseReason,
            },
            {
              success: ended ? ENDED_ACCEPTANCE_WORDS.success : "Pulled bed released",
              who: patientName,
              undo: (at) => ({
                type: "UNDO_RELEASE_STEP",
                role: routeRole,
                ...acting,
                now: at,
                movementId,
              }),
              undone: ended ? ENDED_ACCEPTANCE_WORDS.undone : "Undone: The bed is pulled again",
            },
          );
          setReleaseReason("");
          endAcceptance.reset();
        }}
      >
        Release pull
      </button>
      {jobActive && (
        <p className={styles.deckHint}>
          {canCancelTransport
            ? "Cancel transport above before releasing the bed."
            : "The team that booked transport cancels it before the bed can be released."}
        </p>
      )}
    </details>
  );
}
