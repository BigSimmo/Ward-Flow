"use client";

// The patient page's transport dispatch section: the booking summary and the booking form, shown in
// the Transport sheet. Split out of `patient-now-screen.tsx`, which calls it during render.
import type { TransportExceptionReason } from "@/components/ward-management/ward-model";
import {
  ESCORT_NOT_ANSWERED,
  escortNotAnsweredOnWardMove,
  extendOrRebookWords,
  holdEndsBeforeEta,
  legalNowText,
  stillMissingForBooking,
  stillMissingLine,
  transportExceptionText,
  transportStatusClashes,
  TRANSPORT_EXCEPTION_STEP_LABELS,
  type TransportBookingAnswers,
  type TransportSiteUnits,
} from "@/components/ward-management/ward-transport-checks";
import type { TransportBookingSubmission } from "@/components/ward-management/transport/transport-booking-form";
import type { WardFlowEventType } from "@/components/ward-management/ward-role-permissions";
import type { WardFlowRole } from "@/components/ward-management/ward-flow-events";
import { CAD_TO_FOLLOW, cadNumberToFollow } from "@/components/ward-management/ward-cad-number";
import {
  transportOrderSightedWords,
  uploadedTransportOrder,
} from "@/components/ward-management/ward-transport-paperwork";
import { formatInstantWithDay } from "@/components/ward-management/ward-clock";
import { clockOn } from "./patient-now-records";
import { amendmentLines, bookingCanBeAmended } from "@/components/ward-management/transport-booking-amend-model";
import styles from "./patient-now.module.css";
import { Ambulance } from "lucide-react";
import { Button, StatusGlyph } from "@/components/wf";
import type { Dispatch, SetStateAction } from "react";
import type { Movement, Rejection, TransportProvider } from "@/components/ward-management/ward-model";
import type { PatientMode } from "./patient-mode";
import type { RoleGate } from "@/components/ward-management/ward-role-gate";
import dynamic from "next/dynamic";
import { useEffect, useRef } from "react";
import { withLoadRetry } from "@/components/ward-management/load-retry";
import { preloadWhenIdle } from "@/components/ward-management/preload-when-idle";

// Phone script budget (28 Nov 2026): the booking form draws only after Record booking, and the CAD
// to follow field only on a booking still waiting for its number, so their code (with the kit text
// and select inputs) loads on its own and is fetched when the browser is idle. The server still
// draws either one when it shows.
const loadBookingForm = () => import("@/components/ward-management/transport/transport-booking-form");
const loadCadToFollow = () => import("@/components/ward-management/transport/transport-cad-to-follow");
const TransportBookingForm = dynamic(withLoadRetry(() => loadBookingForm().then((m) => m.TransportBookingForm)));
const TransportCadToFollow = dynamic(withLoadRetry(() => loadCadToFollow().then((m) => m.TransportCadToFollow)));
// FLOW-15 (D-441 item 4): the in-place CAD number and ETA change loads only when a booking shows.
const loadBookingAmend = () => import("@/components/ward-management/transport-booking-amend");
const TransportBookingAmend = dynamic(withLoadRetry(() => loadBookingAmend().then((m) => m.TransportBookingAmend)));
const loadOrderSighted = () => import("@/components/ward-management/transport-order-sighted");
const TransportOrderSighted = dynamic(withLoadRetry(() => loadOrderSighted().then((m) => m.TransportOrderSighted)));
preloadWhenIdle(loadBookingForm, loadCadToFollow, loadOrderSighted, loadBookingAmend);

/** Keeps "10:07 am" together: a line never breaks between the time and am or pm. */
const keepTimes = (text: string) => text.replace(/(\d) (am|pm)\b/gu, "$1\u00a0$2");

/** The transport order row: its state, and the one-tap Sighted for the sending ED or ward. */
function TransportOrderFact({
  movementId,
  order,
  now,
  sightedWords,
  canSight,
  role,
}: {
  movementId: string;
  order: NonNullable<ReturnType<typeof uploadedTransportOrder>>;
  now: Parameters<typeof formatInstantWithDay>[1];
  sightedWords: string | undefined;
  canSight: boolean;
  role: WardFlowRole;
}) {
  // The Sighted button goes once the tap is saved; focus moves to the state line that says so.
  const stateRef = useRef<HTMLSpanElement>(null);
  const focusState = useRef(false);
  useEffect(() => {
    if (focusState.current && sightedWords) {
      stateRef.current?.focus();
      focusState.current = false;
    }
  }, [sightedWords]);
  return (
    <div className={styles.transportFact} data-testid="ward-patient-transport-order">
      <span className={styles.transportFactLabel}>Transport order</span>
      <span
        ref={stateRef}
        role="status"
        tabIndex={-1}
        className={styles.transportFactValue}
        data-testid="ward-patient-transport-order-state"
      >
        {sightedWords ? (
          keepTimes(sightedWords)
        ) : (
          <>
            <StatusGlyph tone="warning" size={9} />{" "}
            {keepTimes(`Uploaded ${formatInstantWithDay(order.uploadedAt, now)}, not yet sighted`)}
          </>
        )}
      </span>
      {!sightedWords && canSight ? (
        <TransportOrderSighted
          movementId={movementId}
          formId={order.id}
          role={role}
          testId="ward-patient-record-sighted"
          onRecorded={() => {
            focusState.current = true;
          }}
        />
      ) : null}
    </div>
  );
}

/** The test ids the patient page's tests and release gate already use. */
const PATIENT_PART_NAMES = {
  provider: "select-provider",
  escort: "escort",
  cad: "input-cad",
  legal: "legal",
  "legal-reason": "legal-reason",
  time: "input-eta",
  presets: "eta-presets",
  hold: "eta-after-hold",
  confirm: "confirm-transport-btn",
} as const;

/** The transport booking state and handlers `PatientNowScreen` passes to its dispatch section. */
export type PatientTransportSectionContext = {
  bookingRejection: Rejection | undefined;
  transportPending: boolean;
  transportSaveError: string | undefined;
  displayCadNumber: string | undefined;
  displayEscort: string | undefined;
  displayEta: string | undefined;
  displayLegalStatus: string;
  displayProvider: "Not recorded" | TransportProvider;
  displayName: string;
  gate: (eventType: WardFlowEventType, key?: string) => RoleGate;
  /** The wards, to read which site the move goes to for the transport order rule (item 118). */
  units: TransportSiteUnits;
  /** The desk this page acts as, and a ward's sending unit, for adding a CAD number to follow. */
  routeRole: WardFlowRole;
  transportActingUnitId: string | undefined;
  isTransportBooked: boolean;
  liveMovement: Movement | undefined;
  mode: PatientMode;
  now: number;
  openTransportForm: () => void;
  saveTransportBooking: (booking: TransportBookingSubmission) => void;
  setShowTransportForm: Dispatch<SetStateAction<boolean>>;
  setTransportAnswers: Dispatch<SetStateAction<TransportBookingAnswers>>;
  setTransportLegalReason: Dispatch<SetStateAction<TransportExceptionReason | "">>;
  showTransportForm: boolean;
  transportAnswers: TransportBookingAnswers;
  transportLegalReason: TransportExceptionReason | "";
};

export function renderTransportSection(ctx: PatientTransportSectionContext) {
  const {
    bookingRejection,
    transportPending,
    transportSaveError,
    displayCadNumber,
    displayEscort,
    displayEta,
    displayLegalStatus,
    displayProvider,
    displayName,
    gate,
    routeRole,
    transportActingUnitId,
    isTransportBooked,
    liveMovement,
    mode,
    now,
    openTransportForm,
    saveTransportBooking,
    setShowTransportForm,
    setTransportAnswers,
    setTransportLegalReason,
    showTransportForm,
    transportAnswers,
    transportLegalReason,
    units,
  } = ctx;
  const bookGate = gate("BOOK_TRANSPORT");
  const cadGate = gate("RECORD_TRANSPORT_CAD");
  const amendGate = gate("AMEND_TRANSPORT_BOOKING");
  const cadToFollow = cadNumberToFollow(liveMovement?.transport);
  // Desks-R3-10: a ward books only as the sending ward; for a person sent from ED the server
  // always refuses it, so the ward is not offered the form.
  const canBook = !(routeRole === "ward" && transportActingUnitId === undefined);
  // FLOW-15: the in-place CAD/ETA change shows for a desk that books; the note says so only when it is allowed.
  const amendOffered =
    canBook && liveMovement !== undefined && bookingCanBeAmended(liveMovement.transport, Boolean(liveMovement.closure));
  const amendShown = amendOffered && amendGate.allowed;
  // H-31 (D-392): the sending ED, or the sending ward, records that it sighted the uploaded order.
  const order = liveMovement ? uploadedTransportOrder(liveMovement) : undefined;
  const sightedWords = order && liveMovement ? transportOrderSightedWords(liveMovement, now) : undefined;
  const canSight = canBook && (routeRole === "ed" || routeRole === "ward") && gate("RECORD_ORDER_SIGHTED").allowed;
  const amendments = amendmentLines(liveMovement?.transport?.amendments, now);
  // Item 118 (D-491): one grey line naming what the booking still lacks; nothing when complete.
  const missingLine =
    isTransportBooked && liveMovement ? stillMissingLine(stillMissingForBooking(liveMovement, units)) : undefined;
  return (mode === "held" || mode === "transit") && liveMovement ? (
    <section
      className={`${styles.sec} ${styles.transportSec}`}
      aria-labelledby="pnTransportHeading"
      data-testid="ward-patient-transport-section"
    >
      <div className={styles.transportHeader}>
        <div className={styles.transportTitleCluster}>
          <span className={styles.transportIcon} aria-hidden="true">
            <Ambulance size={16} strokeWidth={1.75} aria-hidden="true" />
          </span>
          <h3 id="pnTransportHeading" className={`${styles.secH} ${styles.secHFlush}`}>
            {liveMovement ? "Transport dispatch" : "Transport"}
          </h3>
        </div>
        {liveMovement && (
          <div className={styles.transportStatusCluster}>
            <span
              className={styles.transportBadge}
              data-booked={isTransportBooked ? "true" : "false"}
              data-testid="ward-patient-transport-badge"
            >
              {isTransportBooked ? (
                <>
                  <StatusGlyph tone="success" /> Transport Booked
                </>
              ) : (
                "Awaiting Transport Booking"
              )}
            </span>
            {canBook && !showTransportForm && !isTransportBooked && (
              <Button
                type="button"
                variant="pri"
                className={styles.transportActionBtn}
                onClick={openTransportForm}
                data-testid="ward-patient-book-transport-btn"
              >
                Record booking
              </Button>
            )}
          </div>
        )}
      </div>

      {/* 37c (Josh, 5 Dec 2026): a ward-to-ward move of a person who is not voluntary, with no escort
          answer. A warning only: Record booking stays available. The booking form asks it itself. */}
      {!showTransportForm && escortNotAnsweredOnWardMove(liveMovement) ? (
        <p className={styles.transportFieldNote} role="status" data-testid="ward-patient-escort-not-answered">
          <StatusGlyph tone="warning" size={9} />
          {ESCORT_NOT_ANSWERED}
        </p>
      ) : null}

      {isTransportBooked && (
        <p className={styles.transportEmptyText} data-testid="ward-patient-transport-edit-note">
          {liveMovement.transport?.collectedAt !== undefined
            ? "Booking details cannot be edited after collection. Ask the bed coordinator."
            : // FLOW-15 (D-441 item 4): the CAD number and ETA change here; the rest is cancel and rebook.
              // A9-12 (Audit 9, 13 Nov 2026): name the control that is really there.
              // The first sentence only when the change control is really on this screen.
              `${amendShown ? "The provider, CAD number and ETA can be changed here. For anything else, " : "To change the booking, "}${
                routeRole === "coordinator" || routeRole === "ed"
                  ? "cancel transport under Destination, then book again."
                  : "ask the bed coordinator or the team that booked it."
              }`}
        </p>
      )}
      {missingLine && !showTransportForm ? (
        <p className={styles.transportEmptyText} data-testid="ward-patient-transport-still-missing">
          {missingLine}
        </p>
      ) : null}
      {/* A34: the one transport booking form every screen uses. */}
      {canBook && liveMovement && showTransportForm && (
        <div data-testid="ward-patient-transport-form" aria-busy={transportPending || undefined}>
          <TransportBookingForm
            answers={transportAnswers}
            onAnswers={setTransportAnswers}
            legalReason={transportLegalReason}
            onLegalReason={setTransportLegalReason}
            record={liveMovement}
            patientName={displayName}
            now={now}
            testIds={{ prefix: "ward-patient", names: PATIENT_PART_NAMES }}
            blockedReason={bookGate.allowed ? undefined : (bookGate.reason ?? "You cannot book transport here.")}
            pending={transportPending}
            // A save error is shown as written, as the other screens show it: it may say the save is
            // uncertain. Only the engine's own refusal is a definite "not recorded".
            error={
              transportSaveError ??
              (bookingRejection ? `Booking was not recorded: ${bookingRejection.reason}` : undefined)
            }
            note={bookGate.note}
            onSubmit={saveTransportBooking}
            onCancel={() => setShowTransportForm(false)}
          />
        </div>
      )}

      {/* Display booked facts */}
      {isTransportBooked && !showTransportForm && (
        <div className={styles.transportGrid} data-testid="ward-patient-transport-details">
          <div className={styles.transportFact}>
            <span className={styles.transportFactLabel}>CAD (dispatch) number</span>
            <span
              className={styles.transportFactValue}
              data-identifier={cadToFollow || !displayCadNumber ? undefined : true}
              data-testid="ward-patient-cad-number"
            >
              {cadToFollow ? (
                <>
                  <StatusGlyph tone="warning" size={9} /> {CAD_TO_FOLLOW}
                </>
              ) : (
                displayCadNumber || "Not recorded"
              )}
            </span>
          </div>
          <div className={styles.transportFact}>
            <span className={styles.transportFactLabel}>Quoted ETA</span>
            <span className={styles.transportFactValue} data-testid="ward-patient-transport-eta">
              {displayEta || "Not recorded"}
            </span>
          </div>
          <div className={styles.transportFact}>
            <span className={styles.transportFactLabel}>Transport Provider</span>
            <span className={styles.transportFactValue} data-testid="ward-patient-transport-provider">
              {displayProvider}
            </span>
          </div>
          <div className={styles.transportFact}>
            <span className={styles.transportFactLabel}>Authority / Escort</span>
            <span className={styles.transportFactValue} data-testid="ward-patient-transport-authority">
              {displayLegalStatus} {displayEscort === undefined ? "· Escort not recorded" : `· ${displayEscort}`}
            </span>
          </div>
          {liveMovement.transport &&
          transportStatusClashes(liveMovement, liveMovement.transport.transportLegalStatus) ? (
            <div className={styles.transportFact} data-testid="ward-patient-transport-legal-clash">
              <span className={styles.transportFactLabel}>Legal now</span>
              <span className={styles.transportFieldNote}>
                <StatusGlyph tone="warning" size={9} />
                {legalNowText(liveMovement)}, differs from the booking
              </span>
            </div>
          ) : null}
          {holdEndsBeforeEta(liveMovement, liveMovement.transport?.estimatedAt) !== undefined ? (
            <div className={styles.transportFact} data-testid="ward-patient-transport-hold-before-eta">
              <span className={styles.transportFactLabel}>Pull time limit</span>
              <span className={styles.transportFieldNote}>
                <StatusGlyph tone="warning" size={9} />
                Ends {clockOn(liveMovement.pullExpiresAt!, now)}, before the ETA.{" "}
                {extendOrRebookWords(gate("EXTEND_PULL").allowed)}
              </span>
            </div>
          ) : null}
          {/* FLOW-15 (D-441 item 4): the record's own changes, newest first, then the in-place change. */}
          {amendments.length > 0 ? (
            <div
              className={`${styles.transportFact} ${styles.transportFactWide}`}
              data-testid="ward-patient-transport-changes"
            >
              <span className={styles.transportFactLabel}>Changes</span>
              <ul className={styles.transportChanges}>
                {amendments.map((line) => (
                  <li key={line.key}>
                    <span>{line.what}</span>
                    <span className={styles.transportChangeWhen}>{line.when}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {amendOffered ? (
            <div className={styles.transportFact}>
              <TransportBookingAmend
                movementId={liveMovement.id}
                job={liveMovement.transport!}
                now={now}
                role={routeRole}
                actingUnitId={transportActingUnitId}
                unavailable={
                  amendGate.allowed
                    ? undefined
                    : (amendGate.reason ?? "You cannot change the booking here. Ask the bed coordinator.")
                }
                testId="ward-patient-transport-amend"
              />
            </div>
          ) : null}
          {/* CAD to follow (Josh, 27 Oct 2026): the number is added here once the provider gives it. */}
          {cadToFollow ? (
            <div className={styles.transportFact}>
              <TransportCadToFollow
                movementId={liveMovement.id}
                transportId={liveMovement.transport!.id}
                role={routeRole}
                actingUnitId={transportActingUnitId}
                unavailable={cadGate.allowed ? undefined : (cadGate.reason ?? "You cannot add the CAD number here.")}
                testId="ward-patient-cad-to-follow"
              />
            </div>
          ) : null}
          {order ? (
            <TransportOrderFact
              movementId={liveMovement.id}
              order={order}
              now={now}
              sightedWords={sightedWords}
              canSight={canSight}
              role={routeRole}
            />
          ) : null}
          {(liveMovement.transport?.exceptions ?? []).map((exception) => (
            <div
              key={`${exception.step}-${exception.at}`}
              className={styles.transportFact}
              data-testid="ward-patient-transport-exception"
            >
              <span className={styles.transportFactLabel}>
                {TRANSPORT_EXCEPTION_STEP_LABELS[exception.step]} {clockOn(exception.at, now)} with
              </span>
              <span className={styles.transportFieldNote}>{transportExceptionText(exception)}</span>
            </div>
          ))}
        </div>
      )}

      {/* Empty state when not booked */}
      {!liveMovement || (!isTransportBooked && !showTransportForm) ? (
        <div className={styles.transportEmptyState}>
          <p className={styles.transportEmptyText}>
            {liveMovement ? "No transport booked yet." : "No linked transport record displayed."}
          </p>
        </div>
      ) : null}
    </section>
  ) : null;
}
