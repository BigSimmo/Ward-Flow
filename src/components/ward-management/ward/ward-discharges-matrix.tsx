"use client";

import { HoldUpChaseText } from "@/components/ward-management/ward-hold-up-chase-text";
import React, { useState, useTransition } from "react";
import Link from "next/link";
import styles from "./ward-discharges-matrix.module.css";
import type { Unit, BedRelease, LeaveBed } from "@/components/ward-management/ward-model";
import { leaveStateWords } from "@/components/ward-management/ward-model-leave";
import { bedReleaseStateLabels, BED_RELEASE_BLOCKED_LABEL } from "@/components/ward-management/ward-derivations";
import { HELD_UP_BY_TOMORROW_LABEL } from "@/components/ward-management/ward-held-up";
import { handoverScopeValue } from "@/components/ward-management/handover/handover-page";
import { formatInstantWithDay, splitDuration, type Instant } from "@/components/ward-management/ward-clock";
import { useOptionalToast } from "@/components/wf";
import { undoneToastTitle } from "@/components/ward-management/use-undoable-step";
import { UNDO_WINDOW_TOAST_MS } from "@/components/ward-management/ward-operational-defaults";
import { undoWindowUntil } from "@/components/ward-management/ward-undo-until";
import type { BedItem } from "./ward-bed-tone";
import type { DecisionReport } from "./ward-decisions-cockpit";
import { undoableToast } from "./ward-undo-toast";
import { morningDischargeCounts, notDueTodayWords } from "../ward-morning-discharges";
import { DischargeBackToExpected } from "../discharges/discharge-back-to-expected";
import { SuburbTeamPanel } from "./suburb-team-panel";
import { useRoleGate } from "@/components/ward-management/ward-role-gate";
import { onRowTap } from "@/components/ward-management/row-tap-guard";

interface WardDischargesMatrixProps {
  unit: Unit;
  releasesCountedToday: BedRelease[];
  unitLeaveBeds: LeaveBed[];
  /** The ward's beds, for the one word a voluntary patient's absence reads (D-493). */
  bedsList?: readonly BedItem[];
  blockedReleases: BedRelease[];
  now: Instant;
  confirmBedRelease: (id: string, report?: DecisionReport) => void;
  clearBedReleaseBlock: (id: string) => void;
  endLeaveBed: (id: string) => void;
  /** Who a row is about: "Name (bed)" and the UMRN, from the screen's scoped resolver (N-04). */
  personOf?: (admissionId: string) => { label: string; umrn?: string };
}

export function WardDischargesMatrix({
  unit,
  releasesCountedToday,
  unitLeaveBeds,
  bedsList,
  blockedReleases,
  now,
  confirmBedRelease,
  clearBedReleaseBlock,
  endLeaveBed,
  personOf,
}: WardDischargesMatrixProps) {
  const [subTab, setSubTab] = useState<"all" | "scheduled" | "leave" | "barriers" | "suburb">("all");
  const [, startTransition] = useTransition();
  // Demo-Actions-AC1-2: a desk whose role may not end a leave bed (the site bed manager) is not
  // offered Ended, which saved nothing (DESIGN-SYSTEM.md, Actions; F-54).
  const mayEndLeave = useRoleGate()("END_LEAVE_BED").allowed;

  // N-04 (26 Dec 2026): every row names its person, UMRN and bed, beside the button that acts on them.
  const personLine = (admissionId: string) => {
    const person = personOf?.(admissionId);
    return person ? (
      <div className={styles.dischargePatientTitle} data-testid="ward-discharge-row-person">
        <span>{person.label}</span>
        {person.umrn ? <span className={styles.metaMuted}>{person.umrn}</span> : null}
      </div>
    ) : null;
  };

  const morning = morningDischargeCounts(releasesCountedToday, now);
  // FE-47 (D-129 M37, D-192 item 3): the sign-off says it was recorded and offers the same Undo as
  // Ward Decisions. A refusal is already said by the screen.
  const toast = useOptionalToast();
  function confirmReady(releaseId: string) {
    confirmBedRelease(releaseId, (recorded, undo) => {
      if (recorded === false) return;
      toast?.push(
        undo
          ? undoableToast("Discharge confirmed", undefined, {
              until: undoWindowUntil(now),
              durationMs: UNDO_WINDOW_TOAST_MS,
              onUndo: () =>
                undo((undone) => {
                  if (undone !== false) toast.push({ tone: "info", title: undoneToastTitle("Discharge confirmed") });
                }),
            })
          : { tone: "success", title: "Discharge confirmed" },
      );
    });
  }

  const leaveCardWords = (leaveBed: LeaveBed) => {
    const voluntary = bedsList?.find((bed) => bed.admissionId === leaveBed.admissionId)?.leaveBack?.voluntary;
    const words = leaveStateWords(leaveBed, now, voluntary);
    return words === "On leave" ? "Bed on leave" : words;
  };

  return (
    <div className={styles.dischargesWrap}>
      {/* Header */}
      <div className={styles.panelHead}>
        <div className={styles.headingGroup}>
          {/* A9-30 (F-27, 13 Nov 2026): a plain title, and the counts below say "by tomorrow", because
              they stop there (`releasesCountedToday`) while Ward flow counts every date. */}
          <h2 className={styles.title}>Discharges by tomorrow</h2>
        </div>
      </div>

      {/* Stream Tabs */}
      <nav className={styles.streamTabs} aria-label="Discharge streams">
        <button
          type="button"
          className={styles.streamTabBtn}
          data-active={subTab === "all"}
          onClick={() => startTransition(() => setSubTab("all"))}
        >
          All ({releasesCountedToday.length + unitLeaveBeds.length})
        </button>
        <button
          type="button"
          className={styles.streamTabBtn}
          data-active={subTab === "scheduled"}
          onClick={() => startTransition(() => setSubTab("scheduled"))}
        >
          Due by tomorrow ({releasesCountedToday.length})
        </button>
        <button
          type="button"
          className={styles.streamTabBtn}
          data-active={subTab === "leave"}
          onClick={() => startTransition(() => setSubTab("leave"))}
        >
          Leave, not back and absent without leave ({unitLeaveBeds.length})
        </button>
        <button
          type="button"
          className={styles.streamTabBtn}
          data-active={subTab === "barriers"}
          onClick={() => startTransition(() => setSubTab("barriers"))}
        >
          {HELD_UP_BY_TOMORROW_LABEL} ({blockedReleases.length})
        </button>
        <button
          type="button"
          className={styles.streamTabBtn}
          data-active={subTab === "suburb"}
          onClick={() => startTransition(() => setSubTab("suburb"))}
        >
          Catchment team lookup
        </button>
      </nav>

      {/* Scheduled Departures Stream */}
      {(subTab === "all" || subTab === "scheduled") && (
        <div className={styles.dischargeStream}>
          {/* Sitting 26 Dec 2026, Q20: "today" is due today only, so the list names each part. */}
          <div className={styles.streamHeading}>
            Due by tomorrow: {[`${morning.dueToday} due today`, ...notDueTodayWords(morning)].join(", ")}
          </div>
          {releasesCountedToday.length === 0 ? (
            <p className={styles.placeholder}>None due by tomorrow.</p>
          ) : (
            releasesCountedToday.map((release) => (
              <div
                key={release.id}
                className={styles.dischargeStrip}
                data-tone={release.state === "confirmed" ? "good" : "warn"}
                data-testid={`ward-today-release-${release.id}`}
              >
                <div className={styles.dischargeLeft}>
                  {personLine(release.admissionId)}
                  <div className={styles.dischargePatientTitle}>
                    <span data-testid={`ward-today-release-state-${release.id}`} className={styles.releaseStateLabel}>
                      {bedReleaseStateLabels[release.state]}
                    </span>
                    <span className={styles.metaMuted}>Expected {formatInstantWithDay(release.expectedAt, now)}</span>
                  </div>
                  <div className={styles.dischargeMetaRow}>
                    {release.waitingOn ? (
                      <>
                        <span>
                          Waiting on: <strong>{release.waitingOn}</strong>
                        </span>
                        <span>&middot;</span>
                      </>
                    ) : null}
                    <span>
                      Held up by: <strong>{release.blocker ?? "None recorded"}</strong>
                    </span>
                    {release.blocker ? <HoldUpChaseText admissionId={release.admissionId} /> : null}
                  </div>
                </div>

                <div>
                  {release.state === "expected" ? (
                    <button
                      type="button"
                      className={styles.btnDischargeAction}
                      data-testid={`ward-today-release-confirm-${release.id}`}
                      onClick={() => onRowTap(() => confirmReady(release.id))}
                    >
                      Confirm ready
                    </button>
                  ) : (
                    <span className={styles.chkChip}>{bedReleaseStateLabels[release.state]}</span>
                  )}
                  <DischargeBackToExpected release={release} />
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Leave Monitoring Stream */}
      {(subTab === "all" || subTab === "leave") && (
        <div className={styles.dischargeStream}>
          <div className={styles.streamHeading}>Leave monitoring ({unitLeaveBeds.length})</div>
          {unitLeaveBeds.length === 0 ? (
            <p className={styles.placeholder}>Nobody on leave.</p>
          ) : (
            unitLeaveBeds.map((leaveBed) => (
              <div
                key={leaveBed.id}
                className={styles.dischargeStrip}
                data-tone="warn"
                data-testid={`ward-leave-card-${leaveBed.id}`}
              >
                <div className={styles.dischargeLeft}>
                  {personLine(leaveBed.admissionId)}
                  <div className={styles.dischargePatientTitle}>
                    <span>{leaveCardWords(leaveBed)}</span>
                    <span className={styles.metaMuted}>
                      {leaveBed.absentWithoutLeave
                        ? `Absent since ${formatInstantWithDay(leaveBed.absentWithoutLeave.since, now)}`
                        : `${leaveBed.returnTimeNotKnown ? "Return time not known. Check by" : "Expected return"} ${formatInstantWithDay(leaveBed.expectedReturn, now)}`}
                    </span>
                  </div>
                  <div className={styles.dischargeMetaRow}>
                    <span>Recorded {formatInstantWithDay(leaveBed.confirmedAt, now)}.</span>
                  </div>
                </div>
                <div>
                  <span>
                    Open <strong>{splitDuration(Math.max(now - leaveBed.confirmedAt, 0))}</strong>
                  </span>
                </div>
                <div>
                  {mayEndLeave ? (
                    <button
                      type="button"
                      className={`${styles.btnDischargeAction} ${styles.btnSec}`}
                      onClick={() => onRowTap(() => endLeaveBed(leaveBed.id))}
                    >
                      Ended
                    </button>
                  ) : null}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Discharge Barriers Stream */}
      {(subTab === "all" || subTab === "barriers") && (
        <div className={styles.dischargeStream}>
          <div className={styles.streamHeading}>
            {HELD_UP_BY_TOMORROW_LABEL} ({blockedReleases.length})
          </div>
          {blockedReleases.length === 0 ? (
            <p className={styles.placeholder}>Nothing held up due by tomorrow.</p>
          ) : (
            blockedReleases.map((release) => (
              <div
                key={release.id}
                className={styles.dischargeStrip}
                data-tone="critical"
                data-testid={`ward-barrier-${release.id}`}
              >
                <div className={styles.dischargeLeft}>
                  {personLine(release.admissionId)}
                  <div className={styles.dischargePatientTitle}>
                    <span className={styles.blockedLabel}>{BED_RELEASE_BLOCKED_LABEL}</span>
                    <span>&middot; {bedReleaseStateLabels[release.state]}</span>
                    <span className={styles.metaMuted}>Expected {formatInstantWithDay(release.expectedAt, now)}</span>
                  </div>
                  <div className={styles.dischargeMetaRow}>
                    <span>
                      <strong>Held up by:</strong> {release.blocker}
                    </span>
                    <HoldUpChaseText admissionId={release.admissionId} />
                    {release.blockedBy ? <span>recorded by {release.blockedBy}</span> : null}
                  </div>
                </div>
                <div>
                  <button
                    type="button"
                    className={`${styles.btnDischargeAction} ${styles.btnSec}`}
                    onClick={() => onRowTap(() => clearBedReleaseBlock(release.id))}
                  >
                    No longer held up
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Catchment Suburb Lookup */}
      {(subTab === "all" || subTab === "suburb") && (
        <div className={styles.suburbWrap}>
          <SuburbTeamPanel />
        </div>
      )}

      {/* Preserved test contract for handover link and summary */}
      <div className={styles.visuallyHidden} data-testid="ward-handover-block">
        <h2 id="ward-handover-heading">Print handover</h2>
        <p>
          Ward census, movements, confirmed figures and discharge flags. Nothing about a person beyond what this ward
          already shows.
        </p>
        <Link
          data-testid="ward-handover-link"
          href={`/bedchart/handover?scope=${encodeURIComponent(handoverScopeValue({ kind: "ward", id: unit.id }))}`}
        >
          Open this ward&rsquo;s handover sheet
        </Link>
      </div>
    </div>
  );
}
