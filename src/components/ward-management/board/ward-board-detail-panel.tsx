"use client";

// Drawer review (6 Nov 2026): the bed's record opens in the kit right drawer (PanelDrawer) at every
// width, as Transport, Out of area and Discharges do, so the bed grid keeps the page's full width and
// one scroll. A sheet rising from the foot on a phone. The drawer is titled with the person, not
// "Who is in this bed"; the one main action ("Record that they have left") is the foot's primary.
// Split out of ward-board.tsx to keep that file under the line cap; WardBoard still owns every value.
import { absenceWords } from "@/components/ward-management/ward-absence-words";
import type { ComponentProps } from "react";
import { useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import {
  ColleagueEntryLine,
  dischargeDateEntry,
  REPLACE_LABEL,
  useColleagueEntry,
} from "@/components/ward-management/ward-colleague-entry";
import type { WardCommandDispatch } from "@/components/ward-management/ward-shared-client";
import {
  DrawerFootRow,
  Field,
  PanelDrawer,
  Segmented,
  Select,
  StatusGlyph,
  StatusPill,
  TIME_FIELD_ERROR,
  TimeField,
  buttonClass,
  cx,
} from "@/components/wf";
import {
  LEAVING_DESTINATIONS,
  type Admission,
  type LeavingDestination,
  type DelayedDischargeReason,
} from "@/components/ward-management/ward-admissions";
import { DischargeDateMoveReason } from "@/components/ward-management/discharge-date-move-reason";
import { calendarDateOf, MINUTES_PER_DAY, type Instant } from "@/components/ward-management/ward-clock";
import { resolveSubjectPatient, type ResolvedPatientInfo } from "@/components/ward-management/ward-patient-resolver";
import type { Movement, Unit } from "@/components/ward-management/ward-model";
import { BED_STATE_LABELS } from "@/components/ward-management/ward-bed-states";
import { BED_RELEASE_BLOCKERS, type BedReleaseBlocker } from "@/components/ward-management/ward-change-reasons";
import { parseReleaseDayInstant } from "@/components/ward-management/ward/release-day";
import styles from "./board.module.css";
import redesign from "./ward-board-panels.module.css";
import { departureTimeInputValue, type Occupant, type ShiftTileItem, type Tile } from "./ward-board-model";

import { useState, type Dispatch, type ReactNode, type RefObject, type SetStateAction } from "react";
import { useStayStepUndo } from "@/components/ward-management/use-stay-step-undo";
import type { WardRaise } from "@/components/ward-management/ward-flow-raise";
import type { Patient } from "@/components/ward-management/ward-patients";
import { PersonEntry } from "./ward-board-person-entry";
import { WardDiagnosisControl } from "./ward-board-ward-diagnosis";
import { ClinicallyReadyControl } from "./ward-board-clinically-ready";
import {
  readyLinkedReason,
  whyNotLeavingAnswer,
  whyNotLeavingShown,
} from "@/components/ward-management/ward-why-not-leaving";
import Link from "next/link";
import { WardStepDownRequest } from "@/components/ward-management/referrals/step-down-request";
import dynamic from "next/dynamic";
import { withLoadRetry } from "@/components/ward-management/load-retry";
import { DischargeDateForecastNote } from "@/components/ward-management/discharge-date-forecast-note";
import { useRoleGate } from "@/components/ward-management/ward-role-gate";
import { usePermitFor } from "@/components/ward-management/shell/use-permit";
import type { Change } from "@/components/ward-management/ward-permit";
import { asksReceivingWard } from "@/components/ward-management/ward-departure-choice";
// Batch 3 item 23: a carer call back, from the ward's bed record. Loaded with the open drawer.
const CarerCallbackCard = dynamic(
  withLoadRetry(() => import("@/components/ward-management/carer-callback-card").then((m) => m.CarerCallbackCard)),
);

/** Redesign: the record's buttons are the kit's, so the panel matches the rest of the page. */
// Long labels ("Away at an ED" and others) wrap inside the panel
// instead of running past its edge (QA 31 Oct 2026).
const SEC_BUTTON = cx(buttonClass({ variant: "sec" }), redesign.detailButtonWrap);
/** The foot's buttons: one filled primary across the drawer, then equal-height quiet ones. */
const FOOT_PRIMARY = cx(buttonClass({ variant: "pri" }), redesign.footPrimary);
const FOOT_SECONDARY = buttonClass({ variant: "sec" });

/** The drawer's title for a tile that stands for a class of bed rather than a person. */
function bedClassTitle(kind: Tile["kind"]): string {
  if (kind === "waiting") return "A bed spoken for";
  if (kind === "empty") return "An empty bed";
  if (kind === "closed") return "A closed bed";
  return "A bed out of service";
}

/** One status tag in the head (D-94: tone lives in the tag, never in a banner or stripe). */
function recordTag(tile: Tile, occupant: Occupant | null): ReactNode {
  if (tile.kind === "empty")
    return tile.preparing ? (
      <StatusPill tone="neutral">{BED_STATE_LABELS.beingMadeReady}</StatusPill>
    ) : (
      <StatusPill tone="success">{BED_STATE_LABELS.ready}</StatusPill>
    );
  if (tile.kind === "closed") return <StatusPill tone="closed">Closed</StatusPill>;
  if (tile.kind !== "occupied" && tile.kind !== "waiting")
    return <StatusPill tone="neutral">Out of service</StatusPill>;
  if (tile.kind === "waiting")
    return <StatusPill tone="neutral">{tile.reserved ? "Spoken for" : "Not arrived"}</StatusPill>;
  if (occupant === null) return null;
  // The passed discharge date was a red "PAST DATE" badge; it is the head's status pill now.
  if (occupant.pastDate) return <StatusPill tone="warning">Past date</StatusPill>;
  if (occupant.awayAtEdHours !== null) return <StatusPill tone="info">At an ED</StatusPill>;
  if (occupant.expectedDays !== null && occupant.confirmed) return <StatusPill tone="success">Confirmed</StatusPill>;
  return null;
}

/** Parts of the one-line subtitle, joined by a quiet dot that never starts a wrapped line. */
function joinSubtitle(parts: ReactNode[]): ReactNode {
  return parts.filter(Boolean).flatMap((part, index) =>
    index === 0
      ? [part]
      : [
          <span key={`dot-${index}`} aria-hidden="true">
            ·
          </span>,
          part,
        ],
  );
}

export function WardBoardDetailPanel({
  admissions,
  blockedTileCount,
  cardName,
  closeDetail,
  closedTileCount,
  constraint,
  dateEdit,
  dayZero,
  dialogTriggerRef,
  dispatchAndReport,
  clearReady,
  emptyTileCount,
  leavingDestination,
  movements,
  nameFor,
  now,
  patients,
  raise,
  recordDepartureAndReport,
  recordWardDeparture,
  requireConfirmation,
  resolvePatientIdentity,
  selectedOccupant,
  selectedTile,
  setBlockerDialogItem,
  setDateEdit,
  setLeavingDestination,
  setPendingConfirm,
  setSelectedBlocker,
  transportPending = false,
  unit,
}: {
  admissions: Admission[];
  blockedTileCount: number;
  /** The tile's own card line (surname and initial), the title when no full name resolves. */
  cardName: string | undefined;
  closeDetail: () => void;
  closedTileCount: number;
  constraint: string | null;
  dateEdit: { admissionId: string; time: string; day: "recorded" | "today" | "tomorrow" } | null;
  dayZero: Date;
  dialogTriggerRef: RefObject<HTMLElement | null>;
  dispatchAndReport: (record: () => ReturnType<WardCommandDispatch>, success: string, who?: string) => void;
  /** REG-95: clears the clinically ready record and offers its Undo. */
  clearReady: ComponentProps<typeof ClinicallyReadyControl>["onClear"];
  emptyTileCount: number;
  leavingDestination: LeavingDestination | "";
  movements: Movement[];
  nameFor: (admissionId: string | undefined) => string;
  now: Instant;
  patients: Patient[];
  raise: WardRaise;
  recordDepartureAndReport: (
    record: () => ReturnType<WardCommandDispatch>,
    success: string,
    admissionId: string,
    who?: string,
  ) => void;
  recordWardDeparture: (
    admissionId: string,
    actingUnitId: string,
    leavingDestination: LeavingDestination,
  ) => ReturnType<WardCommandDispatch>;
  requireConfirmation: boolean;
  resolvePatientIdentity: (subject: Parameters<typeof resolveSubjectPatient>[0]) => ResolvedPatientInfo;
  selectedOccupant: Occupant | null;
  selectedTile: Tile | null;
  setBlockerDialogItem: Dispatch<SetStateAction<ShiftTileItem | null>>;
  setDateEdit: Dispatch<
    SetStateAction<{ admissionId: string; time: string; day: "recorded" | "today" | "tomorrow" } | null>
  >;
  setLeavingDestination: (destination: LeavingDestination) => void;
  setPendingConfirm: Dispatch<
    SetStateAction<{
      kind: "leaving" | "away_at_ed";
      who: string;
      item?: ShiftTileItem;
      admissionId?: string;
      offerTransport?: boolean;
    } | null>
  >;
  setSelectedBlocker: Dispatch<SetStateAction<BedReleaseBlocker>>;
  /** Item 18: the selected stay's transport is still pending, so leaving asks about it (Codex, #1608). */
  transportPending?: boolean;
  unit: Unit;
}) {
  const [dateTimeWrong, setDateTimeWrong] = useState(false);
  // D-339 item 4: the optional reason for moving a recorded date.
  const [moveReason, setMoveReason] = useState<DelayedDischargeReason | null>(null);
  // Demo-Actions-AC1-1/2/3: the bed steps here are offered only to a desk whose role may take them
  // (the permission matrix). The site bed manager keeps Record hold-up and sees no step that would
  // save nothing (DESIGN-SYSTEM.md, Actions; F-54).
  // D-223: permit() also asks this ward's place, so a desk outside it is offered none of them.
  const roleGate = useRoleGate();
  const permitFor = usePermitFor();
  const offerDateUndo = useStayStepUndo("ward");
  const may = (eventType: Parameters<typeof roleGate>[0]) =>
    roleGate(eventType).allowed && permitFor({ type: eventType, actingUnitId: unit.id } as Change).kind !== "never";
  // Nothing chosen: no drawer. The bed grid itself is the prompt (drawer review, 6 Nov 2026).
  const { leaveBeds } = useWardFlowSelect("leaveBeds");
  // R2-11-2: the date a colleague saved while this form was open.
  const colleagueDate = useColleagueEntry(
    dateEdit !== null && selectedTile !== null ? selectedTile.key : null,
    dischargeDateEntry(
      admissions.find((row) => row.id === selectedTile?.key),
      leaveBeds,
      now,
    ),
  );
  if (selectedTile === null) return null;

  // D-115: a named bed with no stay yet is a bed class, never an unreadable admission record.
  const isPerson =
    selectedTile.kind === "occupied" || (selectedTile.kind === "waiting" && selectedTile.reserved !== true);
  const tileWho = selectedTile.kind === "occupied" ? selectedTile.who : undefined;
  // Walkthrough D9: a referral-linked stay read "Unknown Patient". Resolved through the ward-scoped
  // identity projection (never the full referral array); still unresolved means the name is not
  // recorded, and the drawer falls back to the card's own line.
  const selectedAdmission = isPerson ? admissions.find((a) => a.id === selectedTile.key) : undefined;
  const resolved = isPerson
    ? resolvePatientIdentity
      ? resolvePatientIdentity(selectedAdmission)
      : resolveSubjectPatient(selectedAdmission, { patients, movements })
    : null;
  const resolvedForEntry =
    resolved === null
      ? undefined
      : resolved.patient
        ? resolved
        : { ...resolved, displayName: "Not recorded", formalName: "Not recorded" };
  const title = !isPerson
    ? bedClassTitle(selectedTile.kind)
    : resolved?.patient
      ? resolved.formalName
      : cardName || tileWho || nameFor(selectedTile.key);

  // One quiet line: the UMRN in Geist Mono, then the stay. Bed classes name the ward.
  const subtitle = isPerson
    ? joinSubtitle([
        resolved?.umrn ? (
          <span key="umrn" className={redesign.mono}>
            {resolved.umrn}
          </span>
        ) : null,
        selectedOccupant === null || selectedOccupant.days === null ? (
          <span key="stay">No stay yet</span>
        ) : (
          <span key="stay">
            <span className={redesign.mono} data-testid={`ward-board-selected-person-${selectedOccupant.key}-days`}>
              {selectedOccupant.dayNumber === 1
                ? "Arrived today"
                : `${selectedOccupant.days} day${selectedOccupant.days === 1 ? "" : "s"}`}
            </span>
            {selectedOccupant.dayNumber === 1 ? null : " here"}
          </span>
        ),
      ])
    : unit.name;

  const editingDate = dateEdit?.admissionId === selectedTile.key;
  const occupied = selectedTile.kind === "occupied" && selectedOccupant !== null ? selectedOccupant : null;
  // A2 / CP 23a: the one answer, read-only here, and the bed record where it is chosen.
  const whyStored = {
    blockReason: occupied?.blockReason ?? null,
    dischargeBarrier: occupied?.dischargeBarrier ?? null,
  };
  const whyAnswer = whyNotLeavingAnswer(whyStored);
  // FE-40 (D-763): the clinically ready record's own reason, shown read only beside the answer.
  const whyShown = whyNotLeavingShown(whyStored, occupied?.clinicallyReady?.reason);
  const bedRecordHref = `/bedchart/ward/${encodeURIComponent(unit.id)}${
    selectedAdmission?.bedNumber !== undefined ? `?bed=${selectedAdmission.bedNumber}` : ""
  }`;

  const startDateEdit = () => {
    if (editingDate) {
      setDateEdit(null);
      return;
    }
    const admission = admissions.find((row) => row.id === selectedTile.key);
    setDateTimeWrong(false);
    setMoveReason(null);
    if (admission)
      setDateEdit({
        admissionId: admission.id,
        time: departureTimeInputValue(admission.expectedDischargeAt ?? now),
        day: admission.expectedDischargeAt === null ? "today" : "recorded",
      });
    // The form opens in the drawer body while this button sits in the foot, so take focus to it (CodeRabbit, #1497).
    setTimeout(() => {
      const field = document.querySelector<HTMLElement>("#ward-board-date-edit :is(input, select, button)");
      field?.scrollIntoView?.({ block: "nearest" });
      field?.focus();
    }, 0);
  };

  const mayLeave = may("RECORD_LEAVING");
  const mayMoveDate = may("UPDATE_EXPECTED_DISCHARGE");
  const foot =
    occupied !== null ? (
      <>
        {mayLeave ? (
          <button
            type="button"
            className={FOOT_PRIMARY}
            data-testid="ward-board-record-leaving-submit"
            onClick={(e) => {
              const executeLeaving = (leavingDestination: LeavingDestination) => {
                recordDepartureAndReport(
                  () =>
                    recordWardDeparture
                      ? recordWardDeparture(selectedTile.key, unit.id, leavingDestination)
                      : raise("RECORD_LEAVING", {
                          admissionId: selectedTile.key,
                          actingUnitId: unit.id,
                          leavingDestination,
                        }),
                  `Recorded discharge: ${tileWho || nameFor(selectedTile.key)} has left the ward.`,
                  selectedTile.key,
                  tileWho || nameFor(selectedTile.key),
                );
                closeDetail();
              };

              // Audit CS3-07: with no destination chosen yet, the confirmation asks for one.
              // Item 18: with transport still pending, it always asks whether they are waiting for it.
              const settled = leavingDestination !== "" && !asksReceivingWard(leavingDestination);
              if (!requireConfirmation && settled && !transportPending) {
                executeLeaving(leavingDestination);
                return;
              }

              dialogTriggerRef.current = e.currentTarget;
              setPendingConfirm({
                kind: "leaving",
                who: tileWho || nameFor(selectedTile.key),
                admissionId: selectedTile.key,
                ...(transportPending ? { offerTransport: true } : {}),
              });
            }}
          >
            Record discharge
          </button>
        ) : null}
        <DrawerFootRow className={redesign.footRow}>
          <button
            type="button"
            className={FOOT_SECONDARY}
            onClick={() => {
              dialogTriggerRef.current =
                typeof document !== "undefined" ? (document.activeElement as HTMLElement | null) : null;
              setSelectedBlocker(BED_RELEASE_BLOCKERS[0]);
              setBlockerDialogItem({
                key: `occupant-${occupied.key}`,
                selectableKey: occupied.key,
                label: occupied.confirmed ? "Confirmed discharge" : "Expected discharge",
                tone: "warn",
                when: "Discharge",
                chip: "Hold-up",
                text: `Recording what is holding up discharge for ${nameFor(occupied.key)}`,
                acts: [],
              });
            }}
          >
            Record held-up reason
          </button>
          {mayMoveDate ? (
            <button
              type="button"
              className={FOOT_SECONDARY}
              aria-expanded={editingDate}
              aria-controls={editingDate ? "ward-board-date-edit" : undefined}
              onClick={startDateEdit}
            >
              Move the date
            </button>
          ) : null}
        </DrawerFootRow>
      </>
    ) : undefined;

  return (
    <PanelDrawer
      open
      onClose={closeDetail}
      title={title}
      titleId="ward-board-detail-heading"
      subtitle={<span className={redesign.drawerSubtitle}>{subtitle}</span>}
      tag={recordTag(selectedTile, selectedOccupant)}
      closeLabel="Close bed record"
      testId="ward-board-detail"
      className={redesign.recordDrawer}
      bodyClassName={redesign.recordDrawerBody}
      foot={foot}
    >
      {/* The drawer is portalled out of `.screen`, so this wrapper carries the Ward tokens the
          record's own styles read. */}
      <div className={styles.detailSheetBody} data-detail-kind={selectedTile.kind}>
        {isPerson ? (
          selectedOccupant !== null ? (
            <div className={redesign.record} data-testid="ward-board-detail-person">
              <PersonEntry
                occupant={selectedOccupant}
                idPrefix="ward-board-selected-person"
                displayDate={calendarDateOf(now, dayZero)}
                resolvedPatient={resolvedForEntry}
              />
              {/* Rule 2 spelled out where a reader is looking at one person rather than at the
                  grid: this bed is gone from the ward's count, and the person is not here. */}
              {selectedTile.kind === "waiting" && (
                <p className={styles.personLine}>Bed given away. Nobody has arrived yet.</p>
              )}
              {selectedOccupant?.absentWithoutLeave && (
                <p className={styles.personLine} data-testid="ward-board-selected-awol">
                  <StatusPill tone={absenceWords(selectedOccupant.absenceVoluntary === true).tone}>
                    {absenceWords(selectedOccupant.absenceVoluntary === true).words}
                  </StatusPill>{" "}
                  Their bed is held for them.
                </p>
              )}
              {occupied !== null && (
                <section className={redesign.recordSection} aria-labelledby="ward-board-record-heading">
                  <h3 id="ward-board-record-heading" className={redesign.recordHeading}>
                    Record for this stay
                  </h3>
                  {editingDate && dateEdit !== null && mayMoveDate ? (
                    <form
                      id="ward-board-date-edit"
                      className={styles.dateEditForm}
                      onSubmit={(event) => {
                        event.preventDefault();
                        const admission = admissions.find((row) => row.id === selectedTile.key);
                        const today = parseReleaseDayInstant(
                          now,
                          dateEdit.day === "tomorrow" ? "tomorrow" : "today",
                          dateEdit.time,
                        );
                        if (!admission) return;
                        // An unfinished or not-real time stops the save with words (PR #1474 review).
                        if (today === undefined) {
                          setDateTimeWrong(true);
                          return;
                        }
                        const expectedDischargeAt =
                          dateEdit.day === "recorded" && admission.expectedDischargeAt !== null
                            ? today +
                              (Math.floor(admission.expectedDischargeAt / MINUTES_PER_DAY) -
                                Math.floor(now / MINUTES_PER_DAY)) *
                                MINUTES_PER_DAY
                            : today;
                        // Bug-hunt card 4 (7 Dec 2026): the new date comes back from its toast.
                        const completion = raise("UPDATE_EXPECTED_DISCHARGE", {
                          actingUnitId: unit.id,
                          admissionId: admission.id,
                          expectedDischargeAt,
                          ...(admission.expectedDischargeAt !== null && moveReason !== null
                            ? { reason: moveReason }
                            : {}),
                        });
                        offerDateUndo("discharge-date", admission.id, unit.id, completion);
                        // R2-11-2: a shared save that is refused keeps the form, so the person sees what
                        // a colleague saved before replacing it.
                        if (completion && "then" in completion)
                          void completion.then((outcome) => {
                            if (outcome?.status === "accepted") setDateEdit(null);
                          });
                        else setDateEdit(null);
                      }}
                    >
                      <DischargeDateForecastNote />
                      <Field label="Discharge day">
                        <Select
                          aria-label="Discharge day"
                          value={dateEdit.day}
                          onChange={(event) =>
                            setDateEdit({
                              ...dateEdit,
                              day: event.target.value as "recorded" | "today" | "tomorrow",
                            })
                          }
                        >
                          <option value="recorded">Keep recorded day</option>
                          <option value="today">Today</option>
                          <option value="tomorrow">Tomorrow</option>
                        </Select>
                      </Field>
                      <Field
                        label="Expected discharge time"
                        hint="HH:MM or am/pm"
                        error={dateTimeWrong ? TIME_FIELD_ERROR : undefined}
                      >
                        <TimeField
                          aria-label="Expected discharge time"
                          required
                          value={dateEdit.time}
                          onValueChange={(time) => {
                            setDateTimeWrong(false);
                            setDateEdit({ ...dateEdit, time });
                          }}
                        />
                      </Field>
                      {admissions.find((row) => row.id === selectedTile.key)?.expectedDischargeAt != null ? (
                        <DischargeDateMoveReason value={moveReason} onChange={setMoveReason} />
                      ) : null}
                      <ColleagueEntryLine entry={colleagueDate} now={now} />
                      <button type="submit" className={SEC_BUTTON}>
                        {colleagueDate ? REPLACE_LABEL : "Save departure date"}
                      </button>
                      <button type="button" className={SEC_BUTTON} onClick={() => setDateEdit(null)}>
                        Cancel date change
                      </button>
                    </form>
                  ) : null}
                  {may(
                    occupied.awayAtEdHours === null
                      ? "RECORD_AWAY_AT_EMERGENCY_DEPARTMENT"
                      : "RECORD_RETURNED_FROM_EMERGENCY_DEPARTMENT",
                  ) ? (
                    <div data-testid="ward-board-away-at-ed" className={styles.awayAtEdBlock}>
                      {occupied.awayAtEdHours === null ? (
                        <button
                          type="button"
                          className={`${SEC_BUTTON} ${styles.fullWidthBtn}`}
                          data-testid="ward-board-record-away-submit"
                          onClick={(e) => {
                            const executeAway = () => {
                              dispatchAndReport(
                                () =>
                                  raise("RECORD_AWAY_AT_EMERGENCY_DEPARTMENT", {
                                    admissionId: selectedTile.key,
                                    actingUnitId: unit.id,
                                  }),
                                `Recorded: ${nameFor(selectedTile.key)} is currently away at an emergency department. Their bed is still held.`,
                                nameFor(selectedTile.key),
                              );
                            };

                            if (!requireConfirmation) {
                              executeAway();
                              return;
                            }

                            dialogTriggerRef.current = e.currentTarget;
                            setPendingConfirm({
                              kind: "away_at_ed",
                              who: nameFor(selectedTile.key),
                              admissionId: selectedTile.key,
                            });
                          }}
                        >
                          Away at an ED
                        </button>
                      ) : (
                        <button
                          type="button"
                          className={`${SEC_BUTTON} ${styles.fullWidthBtn}`}
                          data-testid="ward-board-record-returned-submit"
                          onClick={() =>
                            dispatchAndReport(
                              () =>
                                raise("RECORD_RETURNED_FROM_EMERGENCY_DEPARTMENT", {
                                  admissionId: selectedTile.key,
                                  actingUnitId: unit.id,
                                }),
                              `Returned to ward: ${nameFor(selectedTile.key)} marked back from the emergency department.`,
                              nameFor(selectedTile.key),
                            )
                          }
                        >
                          Record that they are back on the ward
                        </button>
                      )}
                      <p className={`${styles.personLine} ${styles.awayAtEdNote}`}>This trip does not free the bed.</p>
                    </div>
                  ) : null}
                  {may("RECORD_WARD_DIAGNOSIS") ? (
                    <WardDiagnosisControl
                      key={occupied.key}
                      occupant={occupied}
                      unitId={unit.id}
                      raise={raise}
                      dispatchAndReport={(record, success) => dispatchAndReport(record, success, nameFor(occupied.key))}
                    />
                  ) : null}
                  {may("SET_STEP_DOWN_CANDIDATE") ? (
                    <div data-testid="ward-board-stepdown-container" className={styles.fullRowSpaced}>
                      <button
                        type="button"
                        className={`${SEC_BUTTON} ${styles.fullWidthBtn}`}
                        aria-pressed={occupied.stepDownCandidate}
                        data-testid="ward-board-stepdown-toggle"
                        onClick={() => {
                          const nextStepDown = !occupied.stepDownCandidate;
                          dispatchAndReport(
                            () =>
                              raise("SET_STEP_DOWN_CANDIDATE", {
                                actingUnitId: unit.id,
                                admissionId: occupied.key,
                                stepDownCandidate: nextStepDown,
                              }),
                            nextStepDown
                              ? `Marked ${nameFor(occupied.key)} as step-down candidate for subacute care.`
                              : `Removed step-down candidate flag for ${nameFor(occupied.key)}.`,
                            nameFor(occupied.key),
                          );
                        }}
                      >
                        {occupied.stepDownCandidate ? (
                          <>
                            <StatusGlyph tone="success" /> Marked for step-down
                          </>
                        ) : (
                          "Mark for step-down"
                        )}
                      </button>
                      {/* Feature 12 (9 Nov 2026): the ward asks a step-down ward through its own referral. */}
                      <WardStepDownRequest
                        admission={admissions.find((admission) => admission.id === occupied.key)}
                        fullWidthClassName={styles.fullWidthBtn}
                      />
                    </div>
                  ) : null}
                  <CarerCallbackCard admissionId={occupied.key} />
                  {/* A2 / CP 23a (Josh, 5 Dec 2026): the answer to "why not leaving" is chosen once, on the
                      bed record; the board shows it and links there instead of a second list. */}
                  {occupied.days !== null ? (
                    <p className={cx(styles.personLine, styles.fullRowSpaced)} data-testid="ward-board-why-not-leaving">
                      <span className={cx(styles.leavingLabel, redesign.fieldLabel)}>Held-up reason</span>{" "}
                      {whyShown.length > 0 ? whyShown.join(" · ") : "None recorded"}{" "}
                      <Link href={bedRecordHref} data-testid="ward-board-why-not-leaving-link">
                        {whyShown.length > 0 ? "Change on the bed record" : "Record on the bed record"}
                      </Link>
                    </p>
                  ) : null}
                  {occupied.days !== null && may("SET_CLINICALLY_READY") && (
                    <ClinicallyReadyControl
                      key={`${occupied.key}-${occupied.clinicallyReady?.since ?? ""}-${occupied.clinicallyReady?.reason ?? ""}`}
                      occupant={occupied}
                      arrivedAt={admissions.find((a) => a.id === occupied.key)?.arrivedAt ?? null}
                      unitId={unit.id}
                      now={now}
                      dayZero={dayZero}
                      raise={raise}
                      dispatchAndReport={dispatchAndReport}
                      onClear={clearReady}
                      nameFor={nameFor}
                      linkedReason={readyLinkedReason(whyStored)}
                      holdUp={whyAnswer[0]}
                    />
                  )}
                </section>
              )}
              {/* Where they are going sits last in the body, right above the foot's primary that
                  records it. */}
              {occupied !== null && mayLeave && (
                <section className={cx(styles.leaving, redesign.recordSection)} data-testid="ward-board-record-leaving">
                  <LeavingDestinationField
                    id="ward-board-leaving-destination"
                    value={leavingDestination}
                    onChange={setLeavingDestination}
                  />
                </section>
              )}
            </div>
          ) : (
            /* Unreachable while the grid and the list are built from the same two calls, and said
               rather than rendered blank if it ever is: an empty panel would read as a loading
               failure, and inventing a person to fill it is the one thing this board must never do. */
            <p className={styles.personLine}>No record could be read for this bed.</p>
          )
        ) : (
          <div data-testid="ward-board-detail-bed-class">
            <p className={styles.detailLead}>
              {selectedTile.kind === "waiting"
                ? "Named for an accepted referral or an incoming patient. Not ready for anyone else."
                : selectedTile.kind === "empty"
                  ? selectedTile.preparing
                    ? "Empty and still being made ready. Not counted as ready, but a patient can still be pulled into it."
                    : `Ready bed, one of ${emptyTileCount}.`
                  : selectedTile.kind === "closed"
                    ? `Closed bed, one of ${closedTileCount}.`
                    : `Out of service, one of ${blockedTileCount}.`}
            </p>
            {/* The constraint the header already carries, repeated here only where it bites: a
                reader looking at a fillable bed is exactly the reader who needs to know what will
                and will not go in it. `constraintSentence` returns null when nothing constrains. */}
            {selectedTile.kind === "empty" && constraint !== null && <p className={styles.personLine}>{constraint}</p>}
            {/*
             * THE LINE THAT KEEPS SELECTION HONEST. `Unit.blocked` is a count and the Closed/Ready
             * split is derived from two more counts; no record anywhere says WHICH bed. So a reader
             * who has just clicked one of these tiles is told that they have selected a class of bed
             * and not a location.
             */}
            <p className={styles.detailNotLocation}>Bed location not recorded.</p>
          </div>
        )}
      </div>
    </PanelDrawer>
  );
}

/**
 * Where a person went when they left the ward (audit CS3-07): starts blank, with no default, so a
 * departure is never recorded to a destination nobody chose.
 */
export function LeavingDestinationField({
  id,
  value,
  onChange,
}: {
  id: string;
  value: LeavingDestination | "";
  onChange: (destination: LeavingDestination) => void;
}) {
  return (
    <>
      <label className={cx(styles.leavingLabel, redesign.fieldLabel)} htmlFor={id}>
        Where are they going?
      </label>
      <Select
        id={id}
        data-testid={id}
        value={value}
        required
        onChange={(changed) => onChange(changed.target.value as LeavingDestination)}
      >
        <option value="" disabled>
          Choose where they are going
        </option>
        {LEAVING_DESTINATIONS.map((destination) => (
          <option key={destination.id} value={destination.id}>
            {destination.label}
          </option>
        ))}
      </Select>
    </>
  );
}

/** Item 18: asked only while transport is pending; never defaulted, so the ward chooses each time. */
export function TransportWaitField({
  id,
  value,
  onChange,
}: {
  id: string;
  value: boolean | undefined;
  onChange: (awaitingTransport: boolean) => void;
}) {
  // Kit radio choices, not a drop-down (Q36). Nothing is chosen until the person answers.
  return (
    <div data-testid={id}>
      <p className={cx(styles.leavingLabel, redesign.fieldLabel)} aria-hidden="true">
        Has their transport come?
      </p>
      <Segmented
        label="Has their transport come?"
        items={TRANSPORT_WAIT_ITEMS}
        value={value === undefined ? "" : value ? "waiting" : "collected"}
        onChange={(choice) => onChange(choice === "waiting")}
      />
    </div>
  );
}

const TRANSPORT_WAIT_ITEMS: { id: "" | "waiting" | "collected"; label: string }[] = [
  { id: "waiting", label: "Still waiting" },
  { id: "collected", label: "Gone with transport" },
];
