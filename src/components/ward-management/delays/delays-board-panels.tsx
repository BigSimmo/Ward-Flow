"use client";

// The Delays board's panels: the person's drawer for the open row (kit PanelDrawer, drawer review
// 6 Nov 2026), and the registers rail (escalated, attention, closed today). Split out of delays-board.tsx to keep that file under the
// line cap.
//
// Waiting redesign (round 8, approved 31 Oct 2026): Summary and Wards tabs, pinned links, and the
// recorded form time as typed, with no countdown (D-93).
import { useNoEligibleIds } from "@/components/ward-management/use-no-eligible-ward";
import { waitPlaceWords } from "@/components/ward-management/ward-movement-origin";
import {
  ESCALATION_CONTACTS,
  ESCALATION_RECORDED_ONLY,
  escalationContactLabel,
} from "@/components/ward-management/ward-change-reasons";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Ban, CircleCheck, Flag, Hospital, MoonStar, ChevronRight, Stethoscope, TriangleAlert } from "lucide-react";
import {
  ignoreUnavailableActivation,
  DrawerFootRow,
  PanelDrawer,
  ShowMoreRow,
  buttonClass,
  type DrawerPagerProps,
  Units,
} from "@/components/wf";
import { formatInstantWithDay, type Instant, splitDuration } from "@/components/ward-management/ward-clock";
import { currentLegalDueAt } from "@/components/ward-management/ward-legal-form-progression";
import { stageCopy } from "@/components/ward-management/ward-derivations";
import { useDueSoonThresholds, useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { usePatientOf } from "@/components/ward-management/ward-patient-name";
import {
  BLOCKERS_MEANING_NOTHING_IS_BLOCKING,
  type Movement,
  type Unit,
} from "@/components/ward-management/ward-model";
import { legalFormName } from "@/components/ward-management/ward-legal-forms";
import { urgencyTierLabel } from "@/components/ward-management/ward-priority";
import { TierTile, useIsPhone } from "@/components/wf";
import { answerSilenceReminder, isCleared } from "./delays-derivations";
import { Glyph } from "./delays-board-parts";
import { rowReason } from "./delays-board-stores";
import { useWaitingDeskWords } from "./waiting-desk-words";
import { PatientPeekLink } from "@/components/ward-management/patients/patient-peek-link";
import {
  askWardsHref,
  movementNextStep,
  nextStepAction,
} from "@/components/ward-management/movements/movement-next-step";
import { MovementStatusSentence } from "@/components/ward-management/movement-status-sentence";
import {
  SILENT_MINUTES,
  hoursWord,
  catchmentName,
  wardLines,
  candidateWards,
  type BoardRow,
} from "./delays-board-model";
import { seesNetworkBedFigures } from "@/components/ward-management/ward-role-access";
import { useEffectiveWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { requestToolsTool } from "@/components/ward-management/tools/ward-tools-open";
import { useCanOpenHref } from "@/components/ward-management/shell/ward-access";
import { useRoleGate } from "@/components/ward-management/ward-role-gate";
import { useSenderPresentation } from "@/components/ward-management/ward-sender-presentation";
import { edHref, movementHref, unitHref } from "@/components/ward-management/shell/ward-facade";
import styles from "./delays-board.module.css";
import { RowTimeline, ago, originLabel } from "./delays-board-rows";
import { CoordinatorFootMenu, EdBoardFootPeek, MovementRecordLink } from "./delays-board-foot";
import { typedTimeStanding } from "@/components/ward-management/legal-forms/legal-forms-view";
import { typedTimePhrase } from "@/components/ward-management/ward-legal-time-as-typed";
import redesign from "./waiting.module.css";
import polish from "./waiting-polish.module.css";
import { ED_ARRIVAL_NOT_RECORDED, edWaitStart, edWaitWords } from "@/components/ward-management/ward-shared-figures";
import {
  escalationHistory,
  escalationNextLabel,
  escalationSentence,
  escalationRecords,
} from "@/components/ward-management/movements/escalation-history";
import { refusalDeclines } from "@/components/ward-management/ward-waitlist";
import { LOCKED_WARD_LABEL } from "@/components/ward-management/ward-choice-checks";
import { useShowAll } from "@/components/ward-management/use-printing";
import { useAddressPick } from "@/components/ward-management/ward-url-state";

type RegisterTab = "escalated" | "attention" | "resolved";
const REGISTER_TABS: readonly RegisterTab[] = ["escalated", "attention", "resolved"];

/** Round 7: candidate wards shown before Show more. */
const CANDIDATE_LIMIT = 5;

export function PersonPanel({
  row,
  units,
  now,
  onClose,
  onEscalate,
  initialTab,
  pager,
}: {
  row: BoardRow;
  units: Unit[];
  now: Instant;
  onClose: () => void;
  onEscalate: (movement: Movement) => void;
  /** Audit four #31: the kit pager in the head, through the list in view. */
  pager?: DrawerPagerProps;
  /** Note 8, issue 4: the tab a person opens on when another part of the page asks (default Summary). */
  initialTab?: "summary" | "wards";
}) {
  const { referrals, setFocusMovementId, dayZero } = useWardFlowSelect("referrals", "setFocusMovementId", "dayZero");
  const patientOf = usePatientOf();
  const noEligibleIds = useNoEligibleIds(now);
  const roleGate = useRoleGate();
  const escalationGate = roleGate("RECORD_ESCALATION");
  // Role views (`waiting-desk-words.ts`): "on you" is said from the desk's side. A ward desk does not
  // get the coordinator's tools (other wards that could take the person, override, escalate,
  // statewide delays; FD-23).
  const desk = useWaitingDeskWords(units);
  const { wardDesk, edDesk } = desk;
  // DA-09: a link this desk cannot open is not offered (the ED desk has no coordinator screen, the
  // ward desk no ED board), so none leads to "Not part of your role".
  const canOpen = useCanOpenHref();
  const router = useRouter();
  const { movement, cause } = row;
  const typedEnd = movement.legalForm === undefined ? undefined : currentLegalDueAt(movement);
  const thresholds = useDueSoonThresholds();
  const typedStanding = typedTimeStanding(movement, now, thresholds);
  const patient = patientOf(movement);
  // Item 28: the latest escalation and those before it, each with what happened next (derived),
  // all read from one list so the two never disagree.
  const escalations = escalationHistory(movement);
  const escalation = escalations.at(-1);
  const earlierEscalations = escalations.slice(0, -1);
  // R2-7-08: Escalate records the State bed desk and tells nobody. Once a ward accepts, no ring is owed.
  const stillToRing = escalation?.contact === ESCALATION_CONTACTS[0] && movement.acceptedUnitId === undefined;
  const unitNameFor = (unitId: string) => units.find((unit) => unit.id === unitId)?.name ?? "a ward";
  const triedUnits = (escalation?.triedUnitIds ?? [])
    .map((unitId) => units.find((unit) => unit.id === unitId))
    .filter((unit): unit is Unit => unit !== undefined);
  const blockerText = movement.blocker.trim();
  const activeBlocker =
    blockerText !== "" && !BLOCKERS_MEANING_NOTHING_IS_BLOCKING.some((inactive) => inactive === blockerText);
  const silenceReminder = answerSilenceReminder(movement, referrals, now);
  const cleared = isCleared(movement, referrals);
  const lines = wardLines(row, units);
  const candidates = useMemo(() => candidateWards(movement, units, now), [movement, units, now]);
  // Round 8 (Josh, 31 Oct 2026): "a lot of information". The panel opens on Summary; the ward
  // lists sit behind a Wards tab. A new person always opens on Summary.
  const [tabState, setTabState] = useState<{ id: string; tab: "summary" | "wards" }>({
    id: movement.id,
    tab: initialTab ?? "summary",
  });
  const panelTab = tabState.id === movement.id ? tabState.tab : (initialTab ?? "summary");
  const setPanelTab = (tab: "summary" | "wards") => setTabState({ id: movement.id, tab });
  // v10 phone: a journey bar from arrival to now leads the person sheet.
  const isPhonePanel = useIsPhone();
  const pullHolder = units.find((unit) => unit.id === movement.acceptedUnitId);
  const legalForm = movement.legalForm;

  // FLOW-1 (D-436): the filled button is the stage's next step, as the desktop Movement drawer's. With
  // no ward asked yet that is Ask wards (the placement peek, as the row's own Ask wards), and Escalate
  // steps down into the row below. Once a ward is asked, Escalate leads as before.
  // D-677: every ward asked having wait-listed the person counts as asking again, so Ask more wards leads.
  // REG-59 (D-675): with the clock, so a run-out pull is the coordinator's here as everywhere.
  const nextStep = movementNextStep(movement, now, noEligibleIds.has(movement.id));
  const askFirst =
    !wardDesk &&
    !edDesk &&
    roleGate("REFER_TO_UNITS").allowed &&
    escalation === undefined &&
    movement.acceptedUnitId === undefined &&
    nextStep?.kind === "refer";
  const escalateButton = (filled: boolean) => (
    // Hand check 099 (14 Nov 2026): a desk that can never escalate is not shown the button (D-192).
    <button
      type="button"
      className={buttonClass({ variant: filled && escalationGate.allowed ? "pri" : "sec", size: filled ? "md" : "sm" })}
      {...escalationGate.buttonProps}
      onClick={() => {
        if (!escalationGate.allowed) return;
        onEscalate(movement);
      }}
      data-testid={`delays-escalate-${movement.id}`}
      title="Escalate to State bed desk"
    >
      {/* Audit 11 Oct 2026: a short label; the toast names the desk. */}
      Escalate
      <span className="sr-only"> to State bed desk</span>
    </button>
  );
  // DA-021: with a More menu in the foot the ED board sits inside it; the ED desk, with none, keeps its button.
  const hasMore = !wardDesk && canOpen("/bedchart");
  const edBoard = movement.originEdId && canOpen(edHref(movement.originEdId)) ? edHref(movement.originEdId) : undefined;
  const canEscalate = !wardDesk && !escalationGate.never;

  // Drawer review (6 Nov 2026): one filled primary in the drawer foot. Escalate leads; once escalated
  // the foot says when, greyed. A ward desk does not escalate (FD-23), so its foot is the links alone.
  const primary = askFirst ? (
    <PatientPeekLink
      movementId={movement.id}
      href={askWardsHref(movement.id)}
      className={buttonClass({ variant: "pri", size: "md" })}
      data-testid={`delays-panel-ask-wards-${movement.id}`}
    >
      {nextStepAction(nextStep!)}
    </PatientPeekLink>
  ) : escalation !== undefined ? (
    <button
      type="button"
      className={buttonClass({ variant: "sec", size: "md" })}
      aria-disabled="true"
      onClick={ignoreUnavailableActivation}
    >
      {`Escalated ${ago(now - escalation.at)}`}
    </button>
  ) : canEscalate ? (
    escalateButton(true)
  ) : null;
  // Item 24 (30 Nov 2026 rulings, C1), words only: once a ward has accepted, nothing is left to ask,
  // so the Wards tab's count says Accepted rather than "N to ask" (the ward desk's count is unchanged). The candidate list below is unchanged
  // (hiding it changes what is drawn, so it waits for the mock-up).
  const wardsCount = wardDesk
    ? refusalDeclines(movement).length === 0
      ? undefined
      : `${refusalDeclines(movement).length} declined`
    : movement.acceptedUnitId !== undefined
      ? "Accepted"
      : refusalDeclines(movement).length > 0
        ? `${refusalDeclines(movement).length} declined · ${candidates.offerable.length} to ask`
        : `${candidates.offerable.length} to ask`;

  // Drawer review (6 Nov 2026): the person opens in the kit drawer at every width, as Transport, Out
  // of area and Referrals do, so the list keeps the full width and the page's one scroll. Head: the
  // name, one line (UMRN, from, catchment) and the tier tag, then Summary and Wards as kit tabs. Body:
  // the one scroll, with the row's timeline in Summary. Foot: Escalate, then Movement, Coordinator and
  // ED board as equal quiet buttons.
  return (
    <PanelDrawer
      open
      onClose={onClose}
      title={patient.formalName}
      // Look-check (5 Dec 2026): one part per fact, so a long origin ("St John of God Midland Emergency
      // Department") moves to the next line whole instead of being cut off at the sheet's edge.
      subtitle={[
        <span key="umrn" className={styles.num} data-testid="delays-panel-sub">
          {patient.umrn}
        </span>,
        ...[originLabel(movement), catchmentName(row.origin)].filter(Boolean),
      ]}
      tag={
        <span className={polish.pTier}>
          <TierTile tier={movement.urgency} label={urgencyTierLabel(movement.urgency)} />
        </span>
      }
      pager={pager}
      closeLabel="Close why this person is waiting"
      tabs={[
        { id: "summary" as const, label: "Summary" },
        { id: "wards" as const, label: "Wards", count: wardsCount },
      ]}
      tab={panelTab}
      onTabChange={setPanelTab}
      tabsLabel="Person details"
      bodyLabel="Why this person is waiting"
      testId={`delays-detail-${movement.id}`}
      foot={
        <>
          {primary ? <div className={polish.pPrimary}>{primary}</div> : null}
          {escalation === undefined && !wardDesk ? escalationGate.note : null}
          <DrawerFootRow className={polish.pFootRow}>
            {askFirst && canEscalate ? escalateButton(false) : null}
            <MovementRecordLink movement={movement} onOpen={onClose} />
            {/* Role views: the coordinator screen is the coordinator's tool. Audit four item 110: its
                actions sit under More (Find a bed, Open on Home); the Wards tab is already in view. */}
            {hasMore ? (
              <CoordinatorFootMenu
                movement={movement}
                onOpenHome={() => setFocusMovementId(movement.id)}
                extra={
                  edBoard
                    ? [{ id: "ed-board", icon: Hospital, label: "ED board", onSelect: () => router.push(edBoard) }]
                    : []
                }
              />
            ) : edBoard ? (
              <EdBoardFootPeek movement={movement} now={now} />
            ) : null}
            {/* No "Record" link here: archived D-14 keeps the patient link default-deny, and this panel is not on
                its allowlist. "Patient page" opens the movement, whose drawer names the person (O-16.3). */}
          </DrawerFootRow>
        </>
      }
    >
      <div className={`${styles.sideB} ${polish.pBody}`}>
        {isPhonePanel ? (
          <div className={styles.phJourney} data-testid={`delays-phone-journey-${movement.id}`}>
            <div className={styles.phJourneyBar} aria-hidden="true">
              {row.activity !== undefined && row.waited > 0 ? (
                <span
                  className={styles.phJourneyDone}
                  style={{ flexGrow: Math.max(0, row.waited - row.quiet), flexBasis: 0 }}
                />
              ) : null}
              <span className={styles.phJourneyQuiet} style={{ flexGrow: Math.max(1, row.quiet), flexBasis: 0 }} />
              <span className={styles.phJourneyNow} />
            </div>
            <div className={styles.phJourneyRow}>
              {/* Item 2c (D-296): no ED arrival recorded says so, never the raise time as the arrival. */}
              {edWaitStart(movement) === undefined ? (
                <span className={styles.mute}>{ED_ARRIVAL_NOT_RECORDED}</span>
              ) : (
                <span>
                  <b className={styles.num}>{formatInstantWithDay(movement.openedAt, now)}</b>
                  <span className={styles.mute}>Arrived</span>
                </span>
              )}
              <span className={styles.phJourneyEnd}>
                <b>
                  <Glyph tone={row.silent ? "warning" : undefined} /> Now
                </b>
                <span className={styles.mute}>
                  {row.activity === undefined
                    ? "Nothing since arrival"
                    : `Last: ${row.activity.what}, ${ago(row.quiet)}`}
                </span>
              </span>
            </div>
          </div>
        ) : null}
        <div className={`${styles.inset} ${styles.causeInset} ${polish.pCause}`}>
          <div className={styles.grow}>
            <b className={redesign.wrapTitle}>{rowReason(row, now, desk.causeTitle)}</b>
            <span className={polish.ownerTag} data-owner={desk.tagOwner(row.owner)}>
              {desk.moveWord(row.owner)}
            </span>
          </div>
          <span
            className={`${styles.wt} ${styles.num}`}
            data-testid="delays-panel-clock"
            data-urgent={cause === "legal_expiring" || cause === "legal_breached"}
          >
            {/* Item 2 (30 Nov 2026 rulings): no recorded ED arrival says so, never a wait. */}
            {row.arrivalNotRecorded ? (
              ED_ARRIVAL_NOT_RECORDED
            ) : (
              <Units>
                {edWaitWords(
                  row.movement,
                  now,
                  splitDuration,
                  (minutes) => `${splitDuration(minutes)} ${waitPlaceWords(movement)}`,
                )}
              </Units>
            )}
          </span>
        </div>

        {cause === "bed_pull_expired" ? (
          <p className={styles.reminder} data-testid={`delays-reserved-time-${movement.id}`}>
            <Glyph tone="warning" /> Pull expired, bed still pulled. Release the bed or set a new pull time limit.
          </p>
        ) : null}
        {silenceReminder !== undefined ? (
          <p className={styles.reminder} data-testid={`delays-silence-reminder-${movement.id}`}>
            <Glyph tone="warning" /> {silenceReminder}
          </p>
        ) : null}

        {/* Redesign (point 18 and decision 1, Josh 30 Oct 2026): the recorded form time as typed, as
            Legal forms shows it. No countdown; its colour compares the typed time with the user's
            warning settings and always carries its words. */}
        {legalForm !== undefined && typedEnd !== undefined ? (
          <div className={`${styles.inset} ${styles.clock}`} data-testid={`delays-legal-clock-${movement.id}`}>
            <div className={styles.grow}>
              <b>
                {typedStanding.word ? <Glyph tone={typedStanding.tone} /> : null}
                {`${legalFormName(legalForm)} ${typedTimePhrase(typedEnd, now, dayZero)}`}
              </b>
              {typedStanding.word ? <span className={styles.mute}>{typedStanding.word}</span> : null}
            </div>
          </div>
        ) : null}

        {/* Round 8: three lines. "From" is already in the header; bed and legal status share one. */}
        <dl className={`${styles.facts} ${polish.pFacts}`}>
          <dt>Last update</dt>
          <dd>
            <Glyph tone={row.silent ? "warning" : undefined} />
            {row.activity === undefined ? "Nothing recorded since arrival" : `${ago(row.quiet)}, ${row.activity.what}`}
          </dd>
          <dt>Needs</dt>
          <dd>{`${row.locked ? "A locked bed" : "An open bed"} · ${movement.legalStatus}`}</dd>
          <dt>Stage</dt>
          <dd data-testid="delays-panel-stage">{`${stageCopy[movement.stage].label} · held by ${movement.owner}`}</dd>
        </dl>

        {panelTab === "summary" ? (
          <>
            <div className={polish.pNotes}>
              {activeBlocker ? (
                <p className={`${styles.note} ${polish.pNote}`} data-testid="delays-blocker">
                  <Ban size={14} aria-hidden="true" className={polish.pNoteIcon} />
                  <span>
                    <strong>Blocked:</strong> {blockerText}
                  </span>
                </p>
              ) : null}
              {escalation !== undefined ? (
                <p className={`${styles.note} ${polish.pNote}`} data-testid="delays-escalation">
                  <Flag size={14} aria-hidden="true" className={polish.pNoteIcon} />
                  <span>
                    <strong>Escalated {ago(now - escalation.at)}</strong>
                    {` (${formatInstantWithDay(escalation.at, now)}) to ${escalationContactLabel(escalation.contact)}`}
                    {stillToRing ? ` · ${ESCALATION_RECORDED_ONLY}` : null}
                    {/* The three escalation facts stay on the note: when, who to, and which wards were
                    tried, by name, since a ward tried but never asked is named nowhere else. */}
                    {triedUnits.length === 0 ? (
                      <span data-testid="delays-tried-none">{" · No units recorded"}</span>
                    ) : (
                      <>
                        {" · tried "}
                        {triedUnits.map((unit, index) => (
                          <span key={unit.id} data-testid="delays-tried-unit">
                            {index > 0 ? ", " : ""}
                            {unit.name}
                          </span>
                        ))}
                      </>
                    )}
                    {earlierEscalations.length > 0 ? (
                      <span data-testid="delays-escalation-history">
                        {" · Earlier: "}
                        {earlierEscalations
                          .map(
                            (entry) =>
                              `${formatInstantWithDay(entry.at, now)}, ${escalationSentence(entry).replace(/^\w/u, (first) => first.toLowerCase())}, tried ${
                                entry.triedUnitIds.length > 0
                                  ? entry.triedUnitIds.map((unitId) => unitNameFor(unitId)).join(", ")
                                  : "no units recorded"
                              }, then ${escalationNextLabel(entry.next, unitNameFor, (at) =>
                                formatInstantWithDay(at, now),
                              ).replace(/^\w/u, (first) => first.toLowerCase())}`,
                          )
                          .join("; ")}
                      </span>
                    ) : null}
                  </span>
                </p>
              ) : null}

              <p
                className={`${styles.note} ${polish.pNote} ${cleared === false ? styles.noteWarn : ""}`}
                data-testid={`delays-clearance-${movement.id}`}
              >
                <Stethoscope size={14} aria-hidden="true" className={polish.pNoteIcon} />
                <span>
                  <strong>
                    {cleared === undefined ? "Not assessed" : cleared ? "Medically cleared" : "Not medically cleared"}
                  </strong>{" "}
                  {cleared === undefined
                    ? "Nobody has recorded whether this person is fit to travel."
                    : cleared
                      ? "Cleared to travel."
                      : "A bed becoming free does not release this person."}
                </span>
              </p>
            </div>

            {/* Drawer review (6 Nov 2026): the row's timeline moved here from under the table row. */}
            <section className={polish.pTimeline} aria-label="Timeline">
              <h3 className={styles.h4r}>Timeline</h3>
              <MovementStatusSentence movement={row.movement} now={now} className={styles.mute} />
              <RowTimeline row={row} units={units} now={now} />
            </section>
            {/* Q-12: delays with no named person are never dropped, so the note stays while a person is open. */}
            {wardDesk ? null : (
              <section aria-label="Delays with no named person" className={`${styles.personSystem} ${polish.pFoot}`}>
                <NoStatewideDelays />
              </section>
            )}
          </>
        ) : (
          <div className={polish.pWardsPane}>
            <div className={`${styles.sec} ${polish.pSec}`}>
              <h3 className={styles.h4r}>
                Asked
                {refusalDeclines(movement).length > 0 ? (
                  <span className={styles.mut}>{`${refusalDeclines(movement).length} declined`}</span>
                ) : null}
              </h3>
              {lines.length === 0 ? (
                <p className={styles.mute}>No ward yet</p>
              ) : (
                <ul className={styles.wards}>
                  {lines.map((line) => (
                    <li key={`${line.unitId}-${line.text}`}>
                      <span className={styles.lg}>
                        <Glyph tone={line.tone} />
                        <span className={styles.ell}>{line.name}</span>
                      </span>
                      <small className={styles.ell}>{line.text}</small>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {wardDesk ? null : (
              <div className={`${styles.sec} ${polish.pSec}`}>
                <h3 className={styles.h4r}>
                  Candidate wards <span className={styles.k}>{candidates.offerable.length}</span>
                </h3>
                <WaitingCandidates movement={movement} units={units} now={now} />
              </div>
            )}

            {cause === "bed_pull_expired" && pullHolder ? (
              <Link
                className={styles.inlineAction}
                href={unitHref(pullHolder.id)}
                data-testid={`delays-release-pull-${movement.id}`}
              >
                Open {pullHolder.name} to release the bed or set a new pull time limit
              </Link>
            ) : null}
            {refusalDeclines(movement).length > 0 && !wardDesk && canOpen("/bedchart") ? (
              <Link
                className={styles.inlineAction}
                href="/bedchart"
                data-testid={`delays-override-${movement.id}`}
                onClick={() => {
                  setFocusMovementId(movement.id);
                }}
              >
                Override a refusal on the coordinator screen
              </Link>
            ) : null}
          </div>
        )}
      </div>
    </PanelDrawer>
  );
}

/**
 * Candidate wards: the coordinator shortlist's own verdicts for the wards not yet asked. Eligible
 * and overridable wards are both actionable, so neither is collapsed or cut to a count (see
 * shortlistCandidates). Round 7 (Josh, 31 Oct 2026): the first five, then Show more. Wards no
 * reason can buy sit behind a disclosure that states how many, each with the gate that blocks it.
 * Shared by the phone person sheet's Wards tab and, in the simplification mock-up, the Movement
 * drawer that Waiting now opens (with the coordinator menu's onward links folded in, `links`).
 */
export function WaitingCandidates({
  movement,
  units,
  now,
  links = false,
  reveal = false,
  pullExpired = false,
}: {
  /** The row's cause is an expired pull: offer the ward that holds the bed. */
  pullExpired?: boolean;
  movement: Movement;
  units: Unit[];
  now: Instant;
  /** The Movement drawer: also the pull, override or Home link and Find a bed, from the old foot menu. */
  links?: boolean;
  /** Bring this list into view when it opens (the daily check asks for the wards). */
  reveal?: boolean;
}) {
  const { setFocusMovementId } = useWardFlowSelect("setFocusMovementId");
  const canOpen = useCanOpenHref();
  const findsBeds = seesNetworkBedFigures(useEffectiveWardAccess().role);
  const candidates = useMemo(() => candidateWards(movement, units, now), [movement, units, now]);
  const [unavailableOpen, setUnavailableOpen] = useState(false);
  const [allCandidates, setAllCandidates] = useShowAll();
  // D-675, FD-23: a site's copy never names other sites' wards asked, so the list says they may have been.
  const othersAsked = useSenderPresentation().movementFor(movement)?.destinationStatus === "awaiting_answer";
  const revealRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (reveal) revealRef.current?.scrollIntoView({ block: "nearest" });
  }, [reveal]);
  const pullHolder = units.find((unit) => unit.id === movement.acceptedUnitId);
  return (
    <div ref={revealRef} className={polish.pCandidates} data-testid={`delays-candidates-${movement.id}`}>
      {othersAsked ? <p className={styles.mute}>Other wards may already have been asked.</p> : null}
      {candidates.offerable.length === 0 ? (
        <p className={styles.mute}>No other ward could take this person now.</p>
      ) : (
        <ul className={`${styles.wards} ${polish.pWards}`} aria-label="Wards that could take this person">
          {(allCandidates ? candidates.offerable : candidates.offerable.slice(0, CANDIDATE_LIMIT)).map((candidate) => (
            <li key={candidate.unitId}>
              <span className={styles.lg}>
                <Glyph tone={candidate.tone} />
                <span className={styles.ell}>{candidate.name}</span>
              </span>
              <small>
                {candidate.locked ? (
                  <>
                    <Glyph tone="warning" /> {LOCKED_WARD_LABEL}.{" "}
                  </>
                ) : null}
                {candidate.text}
                {candidate.waitlist ? ". In catchment, waiting list for a locked bed" : ""}
              </small>
              {candidate.intakeNote ? <small>{candidate.intakeNote}</small> : null}
            </li>
          ))}
        </ul>
      )}
      {candidates.offerable.length > CANDIDATE_LIMIT ? (
        <ShowMoreRow onClick={() => setAllCandidates((current) => !current)} expanded={allCandidates}>
          {allCandidates ? "Show fewer" : `Show all ${candidates.offerable.length}`}
        </ShowMoreRow>
      ) : null}
      {candidates.unavailable.length > 0 ? (
        <>
          <button
            type="button"
            className={styles.lnk}
            aria-expanded={unavailableOpen}
            onClick={() => {
              setUnavailableOpen((open) => !open);
            }}
            data-testid={`delays-candidates-unavailable-${movement.id}`}
          >
            {`${candidates.unavailable.length} ${candidates.unavailable.length === 1 ? "ward cannot" : "wards cannot"} take this person`}
          </button>
          {unavailableOpen ? (
            <ul className={`${styles.wards} ${polish.pWards}`} aria-label="Wards that cannot take this person">
              {candidates.unavailable.map((ward) => (
                <li key={ward.unitId}>
                  <span className={styles.lg}>
                    <Glyph tone="closed" />
                    <span className={styles.ell}>{ward.name}</span>
                  </span>
                  <small>{`Unavailable: ${ward.reason}`}</small>
                  {ward.intakeNote ? <small>{ward.intakeNote}</small> : null}
                </li>
              ))}
            </ul>
          ) : null}
        </>
      ) : null}
      {links ? (
        <div className={polish.pOnward}>
          {pullExpired && pullHolder ? (
            <Link
              className={styles.inlineAction}
              href={unitHref(pullHolder.id)}
              data-testid={`delays-release-pull-${movement.id}`}
            >
              Open {pullHolder.name} to release the bed or set a new pull time limit
            </Link>
          ) : null}
          {findsBeds ? (
            <button
              type="button"
              className={styles.inlineAction}
              // L11-2 (approved 1 Dec 2026): the finder starts at this patient's age group and
              // gender; never their legal status.
              onClick={(event) =>
                requestToolsTool("bed-finder", event.currentTarget, {
                  cohort: movement.cohort,
                  gender: movement.gender,
                })
              }
            >
              Find a bed in Tools
            </button>
          ) : null}
          {canOpen("/bedchart") ? (
            <Link
              className={styles.inlineAction}
              href="/bedchart"
              data-testid={`delays-override-${movement.id}`}
              onClick={() => {
                setFocusMovementId(movement.id);
              }}
            >
              {refusalDeclines(movement).length > 0
                ? "Override a refusal on the coordinator screen"
                : "Open on coordinator Home"}
            </Link>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/**
 * Simplification mock-up (26 Nov 2026): why the person waits, for the head of the Movement drawer
 * that Waiting now opens. The cause and whose move it is, the last update, the reminders, fit to
 * travel and the row's timeline. The drawer itself already says the wait, the legal form, the stage,
 * the barrier and the escalation, so they are not said twice.
 */
export function WaitingDrawerLead({ row, units, now }: { row: BoardRow; units: Unit[]; now: Instant }) {
  const { referrals } = useWardFlowSelect("referrals");
  const desk = useWaitingDeskWords(units);
  const { movement, cause } = row;
  const silenceReminder = answerSilenceReminder(movement, referrals, now);
  const cleared = isCleared(movement, referrals);
  return (
    <div className={`${styles.sideB} ${polish.pBody} ${polish.pLead}`} data-testid={`delays-detail-${movement.id}`}>
      <div className={`${styles.inset} ${styles.causeInset} ${polish.pCause}`}>
        <div className={styles.grow}>
          <b className={redesign.wrapTitle}>{rowReason(row, now, desk.causeTitle)}</b>
          <span className={polish.ownerTag} data-owner={desk.tagOwner(row.owner)}>
            {desk.moveWord(row.owner)}
          </span>
          <span className={styles.mute}>
            <Glyph tone={row.silent ? "warning" : undefined} />
            {row.activity === undefined
              ? "Nothing recorded since arrival"
              : `Last update ${ago(row.quiet)}, ${row.activity.what}`}
          </span>
        </div>
      </div>
      {cause === "bed_pull_expired" ? (
        <p className={styles.reminder} data-testid={`delays-reserved-time-${movement.id}`}>
          <Glyph tone="warning" /> Pull expired, bed still pulled. Release the bed or set a new pull time limit.
        </p>
      ) : null}
      {silenceReminder !== undefined ? (
        <p className={styles.reminder} data-testid={`delays-silence-reminder-${movement.id}`}>
          <Glyph tone="warning" /> {silenceReminder}
        </p>
      ) : null}
      <p
        className={`${styles.note} ${polish.pNote} ${cleared === false ? styles.noteWarn : ""}`}
        data-testid={`delays-clearance-${movement.id}`}
      >
        <Stethoscope size={14} aria-hidden="true" className={polish.pNoteIcon} />
        <span>
          <strong>
            {cleared === undefined ? "Not assessed" : cleared ? "Medically cleared" : "Not medically cleared"}
          </strong>{" "}
          {cleared === undefined
            ? "Nobody has recorded whether this person is fit to travel."
            : cleared
              ? "Cleared to travel."
              : "A bed becoming free does not release this person."}
        </span>
      </p>
      <section className={polish.pTimeline} aria-label="Timeline">
        <h3 className={styles.h4r}>Timeline</h3>
        <MovementStatusSentence movement={row.movement} now={now} className={styles.mute} />
        <RowTimeline row={row} units={units} now={now} />
      </section>
    </div>
  );
}

function NoStatewideDelays() {
  // Role view (as ED clinician): an ED desk reads its own department, so "statewide" is dropped.
  const { edDesk } = useWaitingDeskWords();
  return (
    <p className={styles.empty}>
      <Glyph tone="success" />
      <span>
        <b>{edDesk ? "No delays recorded." : "No statewide delays recorded."}</b> Only delays on a movement are counted;
        ward closures and transport outages are not.
      </span>
    </p>
  );
}

/** A register line: opens the person's row when they are on this board, otherwise their journey. */
function RegisterItem({
  movement,
  onBoard,
  onPick,
  testId,
  children,
}: {
  movement: Movement;
  onBoard: boolean;
  onPick: (id: string) => void;
  testId: string;
  children: ReactNode;
}) {
  if (onBoard)
    return (
      <button
        type="button"
        className={styles.brow}
        onClick={() => {
          onPick(movement.id);
        }}
        data-testid={testId}
      >
        {children}
        <ChevronRight size={15} aria-hidden="true" className={polish.regGo} />
      </button>
    );
  return (
    <Link className={styles.brow} href={movementHref(movement.id)} data-testid={testId}>
      {children}
      <ChevronRight size={15} aria-hidden="true" className={polish.regGo} />
    </Link>
  );
}

export function Registers({
  escalated,
  attention,
  closedToday,
  rows,
  now,
  units,
  service,
  isOutsideService,
  silentPressed,
  onSilent,
  onPick,
  part = "all",
  titled = true,
  initialTab,
}: {
  /** Simplification mock-up: the laptop's Follow-up sheet opens on Escalated, as Attention is pinned in the list. */
  initialTab?: "escalated" | "attention" | "resolved";
  /** v10 phone: the registers and the longest quiet list each open in their own sheet. */
  part?: "all" | "registers" | "quiet";
  /** Design brief (Josh, 3 Nov 2026): a sheet that already names "Today's follow-up" drops the inner title. */
  titled?: boolean;
  escalated: Movement[];
  attention: { movement: Movement; title: string | undefined }[];
  closedToday: Movement[];
  rows: BoardRow[];
  now: Instant;
  units: Unit[];
  service: string | null;
  isOutsideService: (movement: Movement) => boolean;
  silentPressed: boolean;
  onSilent: () => void;
  onPick: (id: string) => void;
}) {
  const patientOf = usePatientOf();
  // Role views (`waiting-desk-words.ts`): "on you" is said from the desk's side.
  const desk = useWaitingDeskWords();
  // Diagnosed issues W3 (Josh, 3 Nov 2026): "Today's follow-up" opens on whatever needs acting on
  // first: the urgent list when it has anyone, else today's escalations.
  const [openingTab] = useState<RegisterTab>(initialTab ?? (attention.length > 0 ? "attention" : "escalated"));
  const [pickedTab, setTab] = useAddressPick("pane", REGISTER_TABS);
  const tab = pickedTab ?? openingTab;
  const onBoard = (id: string) => rows.some((row) => row.movement.id === id);
  // Round 4 (Josh, 31 Oct 2026): four register tabs, each an icon, its count and its name in one
  // column, so the choice reads at a glance; the open one is lifted with its colour underneath.
  const tabs = [
    {
      id: "attention",
      // Q-12 (owner ruling): the "Attention" tab is never dropped or renamed.
      label: "Attention",
      count: attention.length,
      tone: "danger",
      Icon: TriangleAlert,
      note: "Form ending soon or no suitable bed. Open a person to act.",
    },
    {
      id: "escalated",
      label: "Escalated",
      count: escalated.length,
      tone: "info",
      Icon: Flag,
      note: "Raised to another desk today. Open to see the reply.",
    },
    {
      id: "resolved",
      label: "Done today",
      count: closedToday.length,
      tone: "success",
      Icon: CircleCheck,
      note: "Placed or not proceeding today.",
    },
  ] as const;
  // Device audit (11 Oct 2026): the "Waiting on you" group already lists its own people beside this
  // rail, so Longest quiet names the quiet people under every other blocker instead of repeating them.
  // "Show all" still filters the table to everyone quiet, and says so.
  const allQuietRows = rows.filter((row) => row.silent);
  // Note 8, issue 3: nor does it repeat anyone already listed under Attention.
  const attentionIds = new Set(attention.map(({ movement }) => movement.id));
  const quietRows = allQuietRows
    .filter((row) => row.cause !== "awaiting_coordinator" && !attentionIds.has(row.movement.id))
    .sort((a, b) => b.quiet - a.quiet);
  const placedCount = closedToday.filter((movement) => movement.closure?.outcome === "arrived").length;
  const notProceededCount = closedToday.filter((movement) => movement.closure?.outcome === "did_not_proceed").length;
  const onTabKey = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const index = tabs.findIndex((entry) => entry.id === tab);
    const next =
      event.key === "ArrowRight"
        ? (index + 1) % tabs.length
        : event.key === "ArrowLeft"
          ? (index - 1 + tabs.length) % tabs.length
          : event.key === "Home"
            ? 0
            : event.key === "End"
              ? tabs.length - 1
              : -1;
    if (next < 0) return;
    event.preventDefault();
    setTab(tabs[next].id);
    window.requestAnimationFrame(() => document.getElementById(`delays-tab-${tabs[next].id}`)?.focus());
  };

  return (
    <section
      className={`${styles.card} ${styles.side}`}
      aria-label="Escalations and resolved"
      data-ward-primitive="panel"
      // Drawer review (6 Nov 2026): no `data-wf-rail`. The registers grow with the page, so the
      // page keeps one scroll; the person opens in the drawer, not in this column.
      data-part={part === "all" ? undefined : part}
    >
      <div className={`${styles.sideB} ${polish.regBody}`} hidden={part === "quiet"}>
        {titled ? <h3 className={polish.regTitle}>Today&apos;s follow-up</h3> : null}
        {/* eslint-disable-next-line jsx-a11y/interactive-supports-focus -- roving tab stop: arrow keys bubble up from the focused tab, option or item */}
        <div className={polish.regTabs} role="tablist" aria-label="Today's follow-up" onKeyDown={onTabKey}>
          {tabs.map((entry) => (
            <button
              key={entry.id}
              type="button"
              role="tab"
              id={`delays-tab-${entry.id}`}
              aria-controls={`delays-pane-${entry.id}`}
              aria-selected={tab === entry.id}
              tabIndex={tab === entry.id ? 0 : -1}
              className={polish.regTab}
              data-tone={entry.tone}
              data-empty={entry.count === 0 || undefined}
              onClick={() => {
                setTab(entry.id);
              }}
            >
              <span className={polish.regTabTop}>
                <entry.Icon size={15} aria-hidden="true" className={polish.regTabIcon} />
                <span className={`${polish.regTabCount} ${styles.num}`}>{entry.count}</span>
              </span>
              <span className={polish.regTabLabel}>{entry.label}</span>
            </button>
          ))}
        </div>
        {/* Note 8, issue 3 (Josh, 8 Nov 2026): the tab's one-line note is read out, not shown, so the
            rail opens straight on the people. */}
        <p className="sr-only">{tabs.find((entry) => entry.id === tab)?.note}</p>
        <div
          role="tabpanel"
          id="delays-pane-escalated"
          aria-labelledby="delays-tab-escalated"
          hidden={tab !== "escalated"}
          className={styles.regList}
        >
          {escalated.length === 0 ? (
            <p className={styles.empty}>Nobody has been escalated today.</p>
          ) : (
            escalated.map((movement) => {
              const escalation = movement.escalation;
              if (escalation === undefined) return null;
              return (
                <RegisterItem
                  key={movement.id}
                  movement={movement}
                  onBoard={onBoard(movement.id)}
                  onPick={onPick}
                  testId={`delays-escalation-item-${movement.id}`}
                >
                  <Glyph tone="info" />
                  <span className={styles.browText}>
                    <span className={styles.ell}>{patientOf(movement).formalName}</span>
                    <small className={styles.ell}>
                      {`To ${escalationContactLabel(escalation.contact)}, ${formatInstantWithDay(escalation.at, now)}`}
                      {escalationRecords(movement).length > 1
                        ? ` · escalated ${escalationRecords(movement).length} times`
                        : null}
                      {isOutsideService(movement) ? (
                        <span data-testid={`delays-escalation-outside-${movement.id}`}>{` · Outside ${service}`}</span>
                      ) : null}
                    </small>
                  </span>
                  <span className={styles.num}>{ago(now - escalation.at)}</span>
                </RegisterItem>
              );
            })
          )}
        </div>
        <div
          role="tabpanel"
          id="delays-pane-attention"
          aria-labelledby="delays-tab-attention"
          hidden={tab !== "attention"}
          className={styles.regList}
        >
          {attention.length === 0 ? (
            <p className={styles.empty}>No movements requiring urgent attention right now.</p>
          ) : (
            attention.map(({ movement, title }) => (
              <RegisterItem
                key={movement.id}
                movement={movement}
                onBoard={onBoard(movement.id)}
                onPick={onPick}
                testId={`delays-attention-item-${movement.id}`}
              >
                <Glyph tone="danger" />
                <span className={styles.browText}>
                  <span className={styles.ell}>{patientOf(movement).formalName}</span>
                  <small className={styles.ell}>
                    {title ?? "Urgent"}
                    {isOutsideService(movement) ? (
                      <span
                        data-testid={`delays-attention-outside-${movement.id}`}
                      >{` \u00b7 Outside ${service}`}</span>
                    ) : null}
                  </small>
                </span>
                <span className={styles.num}>
                  <Units>{edWaitWords(movement, now, splitDuration)}</Units>
                </span>
              </RegisterItem>
            ))
          )}
        </div>
        <div
          role="tabpanel"
          id="delays-pane-resolved"
          aria-labelledby="delays-tab-resolved"
          hidden={tab !== "resolved"}
          className={styles.regList}
        >
          {closedToday.length === 0 ? (
            <p className={styles.empty}>
              {service === null ? "Nobody resolved yet today." : `Nobody resolved yet today in ${service}.`}
            </p>
          ) : (
            <>
              <p className={styles.footNote} data-testid="delays-resolved-summary">
                {[
                  placedCount > 0
                    ? `${placedCount === 1 ? "One person" : `${placedCount} people`} who ${placedCount === 1 ? "was" : "were"} on this screen earlier ${placedCount === 1 ? "is" : "are"} now placed.`
                    : null,
                  notProceededCount > 0
                    ? `${notProceededCount === 1 ? "One person" : `${notProceededCount} people`} did not proceed.`
                    : null,
                ]
                  .filter((sentence) => sentence !== null)
                  .join(" ")}{" "}
                Kept until 7 am for handover.
              </p>
              {closedToday.map((movement) => {
                const closure = movement.closure;
                if (closure === undefined) return null;
                const placed = closure.outcome === "arrived";
                const where =
                  placed && movement.acceptedUnitId !== undefined
                    ? (units.find((unit) => unit.id === movement.acceptedUnitId)?.name ?? "Placed")
                    : placed
                      ? "Placed"
                      : "Did not proceed";
                return (
                  <div key={movement.id} className={`${styles.brow} ${styles.browStatic}`}>
                    <Glyph tone={placed ? "success" : "closed"} />
                    <span className={styles.browText}>
                      <span className={styles.ell}>{patientOf(movement).formalName}</span>
                      <small className={styles.ell}>{placed ? `Placed, ${where}` : where}</small>
                    </span>
                    <span className={`${styles.num} ${styles.mute}`}>{formatInstantWithDay(closure.at, now)}</span>
                  </div>
                );
              })}
            </>
          )}
        </div>
      </div>
      <div className={`${styles.sideB} ${styles.sideSplit} ${polish.regBody}`} hidden={part === "registers"}>
        <div className={styles.sec}>
          <h3 className={`${styles.h4r} ${polish.quietTitle}`}>
            <MoonStar size={15} aria-hidden="true" />
            Longest quiet <span className={styles.k}>{quietRows.length}</span>
          </h3>
          <p className={styles.mute}>{desk.notOnYou}</p>
          {quietRows.length === 0 ? (
            <p className={styles.mute}>
              {rows.length === 0
                ? "Nobody is waiting."
                : allQuietRows.length > 0
                  ? `Everyone quiet is ${desk.quietOnYou}, in the table.`
                  : `Everyone has had something recorded in the last ${hoursWord(SILENT_MINUTES)}.`}
            </p>
          ) : (
            quietRows.slice(0, 7).map((row) => (
              <button
                key={row.movement.id}
                type="button"
                className={`${styles.brow} ${styles.browQuiet}`}
                onClick={() => {
                  onPick(row.movement.id);
                }}
              >
                <span className={styles.browText}>
                  <span className={styles.ell}>{patientOf(row.movement).formalName}</span>
                  <small className={styles.ell}>{rowReason(row, now, desk.causeTitle)}</small>
                </span>
                <span className={`${styles.lg} ${styles.num} ${styles.qv}`}>
                  <Glyph tone="warning" />
                  {splitDuration(row.quiet)}
                </span>
              </button>
            ))
          )}
        </div>
        {allQuietRows.length > 0 ? (
          <button type="button" className={styles.chip} aria-pressed={silentPressed} onClick={onSilent}>
            {`Show all ${allQuietRows.length} quiet in the table`}
          </button>
        ) : null}
      </div>
      {/* W3: the old System tab was nearly always 0. Note 8, issue 3: it is the card's quiet foot line. */}
      {part === "quiet" ? null : (
        <section aria-label="Delays with no named person" className={polish.regSystem}>
          <NoStatewideDelays />
        </section>
      )}
    </section>
  );
}
