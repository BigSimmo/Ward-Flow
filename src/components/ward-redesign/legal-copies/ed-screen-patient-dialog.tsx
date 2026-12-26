"use client";
// Fork of src/components/ward-management/ed/ed-screen-patient-dialog.tsx for the redesign mock-ups.
// The change: the recorded legal form reads "Form 4C (Transfer order) · ends 15:42 as typed" with the
// not-legally-checked tag, never "(3h 20m left)" or "(passed … ago)" (Josh, 31 Oct 2026).

// The patient record dialog opened from a list name, a Needs you item or "Open patient". Split out
// of `ed-screen.tsx` unchanged (fix list 2.5 and 9.6, 15 Oct 2026).
import { useId } from "react";
import { elapsedLabel } from "@/components/ward-management/ward-derivations";
import { ED_ARRIVAL_NOT_RECORDED, edWaitStart } from "@/components/ward-management/ward-shared-figures";
import { formatInstantWithDay, splitDuration } from "@/components/ward-management/ward-clock";
import type { Movement } from "@/components/ward-management/ward-model";
import { NAME_NOT_RECORDED } from "@/components/ward-management/ward-patient-resolver";
import { urgencyTierLabel } from "@/components/ward-management/ward-priority";
import { LATE_ARRIVAL_GRACE_MINUTES } from "@/components/ward-management/ward-operational-defaults";
import {
  arrivalEtaLabel,
  arrivalModeLabel,
  canSetArrivalPlan,
  isArrivalLate,
} from "@/components/ward-management/referrals/arrival-plan-read";
import { JourneyStrip } from "@/components/wf";
import { edJourneyStages } from "@/components/ward-management/ed/ed-journey";
import { EdObservationControl } from "@/components/ward-management/ed/ed-observation-control";
import { askBeforeLosingObservation } from "@/components/ward-management/ward/observation-discard";
import type { EdScreenContext } from "@/components/ward-management/ed/ed-screen-context";
import { movementMedicalClearance, outstandingItem } from "@/components/ward-management/ed/ed-screen-model";
import { formExpiryWithName } from "./ed-form-expiry";
import { edStageLabel } from "@/components/ward-management/ed/ed-referral-status";
import { observationEditingToken } from "@/components/ward-management/ward-flow-observation-events";
import styles from "@/components/ward-management/ed/ed.module.css";

export function EdPatientDialog({ ctx, selectedPatient }: { ctx: EdScreenContext; selectedPatient: Movement }) {
  const {
    now,
    department,
    site,
    referrals,
    patientDialogRef,
    setSelectedPatientId,
    openArrivalPlanFromRecord,
    selectedPatientInfo,
    selectedPatientJourneyEvents,
    raise,
  } = ctx;
  const baseId = useId();
  return (
    <aside className={styles.pxDrawer} aria-labelledby={`${baseId}-pxTitle`}>
      {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions -- light dismiss outside the native dialog, and Escape closes it from the keyboard */}
      <dialog
        ref={patientDialogRef}
        className={`${styles.menuPanel} ${styles.patientDialog}`}
        aria-labelledby={`${baseId}-pxTitle`}
        onCancel={(event) => {
          // MR-25 (clinical sitting 26 Dec 2026): ask before a chosen observation level is lost.
          if (!askBeforeLosingObservation(() => setSelectedPatientId(null))) event.preventDefault();
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) {
            const rect = event.currentTarget.getBoundingClientRect();
            if (
              event.clientX < rect.left ||
              event.clientX > rect.right ||
              event.clientY < rect.top ||
              event.clientY > rect.bottom
            )
              askBeforeLosingObservation(() => setSelectedPatientId(null));
          }
        }}
      >
        <div className={styles.popHead}>
          {/* Owner, 26 Sept 2026: the patient's name, not the WF journey number. */}
          <h2 id={`${baseId}-pxTitle`}>{selectedPatientInfo?.displayName ?? NAME_NOT_RECORDED}</h2>
          <span className={styles.count}>
            UMRN: <strong>{selectedPatientInfo?.umrn}</strong> &middot; {selectedPatient.cohort} &middot;{" "}
            {selectedPatient.sex}
          </span>
          <button
            type="button"
            className={styles.closeBtn}
            onClick={() => void askBeforeLosingObservation(() => setSelectedPatientId(null))}
            aria-label="Close patient details"
          >
            Close
          </button>
          <p className={`${styles.fresh} ${styles.meta}`}>
            <span>{site?.name ?? department.name}</span>
            <span>{selectedPatient.legalStatus}</span>
            <span>{urgencyTierLabel(selectedPatient.urgency)}</span>
          </p>
        </div>
        <div className={`${styles.popBody} ${styles.pxBody}`}>
          <section className={styles.pxBlock} data-testid="ward-ed-person-journey">
            <h3>Where their time went</h3>
            <JourneyStrip
              stages={edJourneyStages(
                selectedPatient,
                movementMedicalClearance(selectedPatient, referrals),
                edStageLabel(selectedPatient.stage),
                now,
              )}
              formatDuration={splitDuration}
              label="Time in the department"
            />
          </section>
          <section className={styles.pxBlock}>
            <h3>Where they are up to</h3>
            <dl className={styles.pairs}>
              {selectedPatient.legalForm && (
                <div className={styles.pair}>
                  <dt>Recorded legal form</dt>
                  <dd>{formExpiryWithName(selectedPatient.legalForm, now)}</dd>
                </div>
              )}
              <div className={styles.pair}>
                <dt>Recorded medical clearance</dt>
                <dd>
                  {movementMedicalClearance(selectedPatient, referrals) === undefined
                    ? "Not recorded"
                    : movementMedicalClearance(selectedPatient, referrals)?.cleared
                      ? "Yes"
                      : "No"}
                </dd>
              </div>
              {selectedPatient.referredUnitIds.length > 0 && (
                <div className={styles.pair}>
                  <dt>Since referral</dt>
                  <dd>
                    {selectedPatient.referredAt === undefined
                      ? "Referral time not recorded"
                      : splitDuration(Math.max(now - selectedPatient.referredAt, 0))}
                  </dd>
                </div>
              )}

              {selectedPatient.arrivalMode === "police" && (
                <div className={styles.pair}>
                  <dt>Police presence</dt>
                  <dd>Police in attendance</dd>
                </div>
              )}
              <div className={styles.pair}>
                <dt>Gender</dt>
                <dd>{selectedPatient.gender ?? "Not yet recorded"}</dd>
              </div>
              <div className={styles.pair}>
                <dt>Patient</dt>
                <dd>
                  <b>{selectedPatientInfo?.displayName}</b> (UMRN: <strong>{selectedPatientInfo?.umrn}</strong>)
                </dd>
              </div>
              <div className={styles.pair}>
                <dt>In the department</dt>
                <dd>
                  {/* Item 2c (D-296): no recorded ED arrival says so, never the raise time as arrival. */}
                  {edWaitStart(selectedPatient) === undefined ? (
                    ED_ARRIVAL_NOT_RECORDED
                  ) : (
                    <>
                      <b>{elapsedLabel(selectedPatient, now)}</b>, from{" "}
                      {formatInstantWithDay(selectedPatient.openedAt, now)}
                    </>
                  )}
                </dd>
              </div>
              <div className={styles.pair}>
                <dt>Bay</dt>
                <dd className={styles.bayNumber}>Not recorded</dd>
              </div>
              <div className={styles.pair}>
                <dt>Legal status</dt>
                <dd>{selectedPatient.legalStatus}</dd>
              </div>
              <div className={styles.pair}>
                <dt>Stage</dt>
                <dd>{edStageLabel(selectedPatient.stage)}</dd>
              </div>
              <div className={styles.pair}>
                <dt>Outstanding item</dt>
                <dd>
                  {outstandingItem(selectedPatient).label} — {outstandingItem(selectedPatient).detail}
                </dd>
              </div>
              {selectedPatient.arrivalDetails ? (
                <>
                  <div className={styles.pair}>
                    <dt>Arrival mode</dt>
                    <dd>{arrivalModeLabel(selectedPatient.arrivalDetails.mode)}</dd>
                  </div>
                  <div className={styles.pair}>
                    <dt>Tracking number</dt>
                    <dd>{selectedPatient.arrivalDetails.trackingNumber ?? "Not recorded"}</dd>
                  </div>
                  <div className={styles.pair}>
                    <dt>Estimated ward time</dt>
                    <dd>{arrivalEtaLabel(selectedPatient.arrivalDetails.estimatedArrivalAt, now)}</dd>
                  </div>
                </>
              ) : null}
            </dl>
            {isArrivalLate(selectedPatient, now) ? (
              <p
                className={styles.arrivalLate}
                role="status"
                data-testid={`ward-ed-drawer-arrival-late-${selectedPatient.id}`}
              >
                Arrival late — more than {LATE_ARRIVAL_GRACE_MINUTES} minutes past the estimated ward time. Not marked
                arrived.
              </p>
            ) : null}
            {canSetArrivalPlan(selectedPatient) ? (
              <div className={styles.actionRow}>
                <button
                  type="button"
                  data-testid={`ward-ed-drawer-arrival-plan-toggle-${selectedPatient.id}`}
                  className={styles.acceptButton}
                  onClick={() => {
                    // This native modal dialog makes everything outside it inert, so it closes
                    // first and reopens when the arrival modal closes (review on PR #365).
                    setSelectedPatientId(null);
                    openArrivalPlanFromRecord(selectedPatient.id);
                  }}
                >
                  {selectedPatient.arrivalDetails ? "Edit arrival plan" : "Set arrival plan"}
                </button>
              </div>
            ) : null}
          </section>
          {selectedPatient.closure ? null : (
            <section className={styles.pxBlock} data-testid="ward-ed-observation">
              <h3>Observation level</h3>
              <EdObservationControl
                key={selectedPatient.id}
                observation={selectedPatient.observation}
                now={now}
                editingToken={observationEditingToken(
                  "movement",
                  selectedPatient.id,
                  selectedPatient.observation,
                  selectedPatient.observationChanges?.length ?? 0,
                )}
                onSave={(observation, expected) =>
                  raise("RECORD_OBSERVATION_LEVEL", {
                    target: { kind: "movement", movementId: selectedPatient.id },
                    observation,
                    expected,
                  })
                }
              />
            </section>
          )}
          <section className={styles.pxBlock}>
            <h3>Notes</h3>
            <p className={styles.pxP}>
              <b>Presenting:</b> {outstandingItem(selectedPatient).label} — {outstandingItem(selectedPatient).detail}
            </p>
            <p className={styles.pxP}>
              <b>Plan:</b> {edStageLabel(selectedPatient.stage)}
            </p>
          </section>
          <section className={styles.pxBlock}>
            <h3>The movement the record holds</h3>
            {selectedPatientJourneyEvents.length === 0 ? (
              <p className={styles.none}>No movement events recorded.</p>
            ) : (
              <ol className={`${styles.tl} ${styles.tlTight}`}>
                {selectedPatientJourneyEvents.map((e, index) => (
                  <li key={index} className={styles.tlRow} data-tone={e.tone ?? "quiet"}>
                    <span className={styles.tlAt}>
                      <b>{formatInstantWithDay(e.min, now)}</b>
                    </span>
                    <span className={styles.tlMark} aria-hidden="true">
                      <span className={styles.tick} data-tone={e.tone ?? "quiet"}>
                        <span className={styles.tickGlyph}>
                          {e.tone === "danger" ? "▲" : e.tone === "warn" ? "■" : e.tone === "good" ? "✓" : "●"}
                        </span>
                      </span>
                    </span>
                    <span className="sr-only">
                      {e.tone === "danger"
                        ? "Urgent: "
                        : e.tone === "warn"
                          ? "Warning: "
                          : e.tone === "good"
                            ? "Completed: "
                            : "Event: "}
                    </span>
                    <span className={styles.tlWhat}>{e.what}</span>
                    <span className={styles.tlBy}>{e.by ?? ""}</span>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>
        <div className={styles.popFoot}>
          <span>This record shows recorded clinical state. Table drafts are not saved.</span>
        </div>
      </dialog>
    </aside>
  );
}
