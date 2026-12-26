"use client";

import { isWardTransferJourney } from "@/components/ward-management/ward-left-on-transfer";
import { usePatientNameDisplay } from "@/components/ward-management/settings/discreet-names";
import { useEffectiveWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { movementHref, unitHref } from "@/components/ward-management/shell/ward-facade";
import { formatInstantWithDay, type Instant } from "@/components/ward-management/ward-clock";
import { useOptionalWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { wardRaise } from "@/components/ward-management/ward-flow-raise";
import type { WardFlowRole } from "@/components/ward-management/ward-flow-roles";
import { heldBedElsewhereOf } from "@/components/ward-management/ward-held-bed-elsewhere";
import { type Movement, type Referral, type Unit } from "@/components/ward-management/ward-model";
import { referralPresentation } from "@/components/ward-management/ward-partial-view-presenters";
import { resolveSubjectPatient } from "@/components/ward-management/ward-patient-resolver";
import type { Patient } from "@/components/ward-management/ward-patients";
import { urgencyTierLabel } from "@/components/ward-management/ward-priority";
import { acceptedAddressing } from "@/components/ward-management/ward-referrals";
import { useSenderPresentation } from "@/components/ward-management/ward-sender-presentation";
import { WardTable } from "@/components/ward-management/ward-table/ward-table";
import { referralDecisionUndoFor, undoRoleRefusal, undoWindowRefusal } from "@/components/ward-management/ward-undo";
import {
  Button,
  CardHead,
  Count,
  EmptyState,
  Segmented,
  ShowMoreRow,
  StatusGlyph,
  TierTile,
  buttonClass,
  cx,
} from "@/components/wf";
import { BedSingle, Undo2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { acceptedReferralsAwaitingPull, acceptedWardOf, type AcceptedAwaitingPull } from "./accepted-awaiting-pull";
import {
  ALSO_CANCELLED_LEAD,
  ALSO_REFUSED_LEAD,
  decidedWaitLabel,
  outcomeLabel,
  presentationDecidedAt,
} from "./referral-board-model";
import a from "./referral-board.module.css";
import { outcomeDetail } from "./referral-ward-names";
import styles from "./referrals.module.css";
import { WithdrawReferralAcceptance } from "./withdraw-referral-acceptance";
import { useShowAll } from "@/components/ward-management/use-printing";

/**
 * The detail cell's parts, rendered so a coordinator cannot mistake one for another: the outcome
 * first, at the cell's own weight, then the refusals, then the cancellations, each quieter and led
 * by a word that says what it is. Never joined into one run — "Bunbury adult ward · Emergency
 * department: Belongs to another service" reads as two outcomes, which is the new defect a
 * straight concatenation would have created. The lead word carries the distinction in TEXT, so
 * nothing here depends on the quieter colour being noticed as quieter.
 */
function OutcomeDetail({
  referral,
  units,
  refusalsTestId,
  cancelledTestId,
}: {
  referral: Referral;
  units: Unit[];
  refusalsTestId: string;
  cancelledTestId: string;
}) {
  const sender = useSenderPresentation();
  const detail = outcomeDetail(referral, units, sender.referralFor(referral));
  return (
    <>
      <span className={styles.outcomeDetailPrimary}>{detail.outcome}</span>
      {detail.alsoRefused.length > 0 ? (
        <span className={styles.outcomeDetailRefusals} data-testid={refusalsTestId}>
          {`${ALSO_REFUSED_LEAD} — ${detail.alsoRefused.join(" · ")}`}
        </span>
      ) : null}
      {detail.alsoCancelled.length > 0 ? (
        <span className={styles.outcomeDetailRefusals} data-testid={cancelledTestId}>
          {`${ALSO_CANCELLED_LEAD} — ${detail.alsoCancelled.join(" · ")}`}
        </span>
      ) : null}
    </>
  );
}

export function DecidedSection({
  decided,
  displayDecided = decided,
  decidedTotal,
  units,
  movements = [],
  patients = [],
  now,
  selectedId,
  onSelect,
  onResetFilters,
  undoRole,
  actingUnitId,
  onPull,
}: {
  decided: Referral[];
  displayDecided?: Referral[];
  decidedTotal: number;
  units: Unit[];
  /** RQ7: the desk that may take a recent decision back from its row. Left out, no Undo shows. */
  undoRole?: WardFlowRole;
  actingUnitId?: string;
  /** RQ7: pulls the bed for an accepted ward referral from its row. Left out, no Pull bed shows. */
  onPull?: (item: AcceptedAwaitingPull) => void;
  movements?: Movement[];
  patients?: Patient[];
  now: Instant;
  selectedId?: string;
  onSelect: (id: string) => void;
  onResetFilters?: () => void;
}) {
  // Audit PS-07: one state object, so the resolver's identity-keyed index is built once per render,
  // not once per row (a fresh object per row rebuilt the whole patient index for every row).
  const decidedResolverState = useMemo(
    () => ({ patients, referrals: decided, movements }),
    [patients, decided, movements],
  );
  const nameFor = usePatientNameDisplay();
  const sender = useSenderPresentation();
  // Community desk (Josh, 31 Oct 2026): the History tab above carries the count, and the note on
  // what an acceptance does is the coordinator's reminder, so both are left out. A long list opens
  // on its first rows, then Show more (owner rule).
  const communityDesk = useEffectiveWardAccess().role === "community";
  const [showAll, setShowAll] = useShowAll();
  // RQ7 (Josh, 3 Nov 2026): History is where a decision's next step is taken, not just read.
  // Each row carries its own next step: Pull bed (an accepted ward bed with none pulled yet), Open
  // movement (once a journey exists) and Undo (in the undo window, for the desk allowed to).
  const toPull = useMemo(() => {
    const items = onPull ? acceptedReferralsAwaitingPull(decided, units, movements) : [];
    return new Map(items.map((item) => [item.referral.id, item]));
  }, [onPull, decided, units, movements]);
  // Every accepted ward bed still to pull: the coordinator's pull sheet items, plus any other
  // accepted ward arm with no bed held and no journey raised.
  const pullIds = useMemo(() => {
    if (!onPull) return new Set<string>();
    return new Set(
      decided
        .filter((referral) => {
          if (toPull.has(referral.id)) return true;
          const accepted = acceptedAddressing(referral);
          if (!accepted || accepted.heldBedNumber !== undefined || accepted.withdrawnAt !== undefined) return false;
          if (movements.some((movement) => movement.referralId === referral.id)) return false;
          return acceptedWardOf(referral, units) !== undefined;
        })
        .map((referral) => referral.id),
    );
  }, [onPull, decided, toPull, movements, units]);
  const declinedCount = decided.filter((referral) =>
    referral.destinations.every((line) => line.state === "declined" || line.withdrawnAt !== undefined),
  ).length;
  const [chosenOnly, setOnly] = useState<"all" | "pull" | "declined">("all");
  // A filter with no rows left (last bed pulled, last decline undone) falls back to All.
  const only =
    (chosenOnly === "pull" && pullIds.size === 0) || (chosenOnly === "declined" && declinedCount === 0)
      ? "all"
      : chosenOnly;
  const shownDecided =
    only === "pull"
      ? displayDecided.filter((referral) => pullIds.has(referral.id))
      : only === "declined"
        ? displayDecided.filter((referral) =>
            referral.destinations.every((line) => line.state === "declined" || line.withdrawnAt !== undefined),
          )
        : displayDecided;
  const hiddenRows = communityDesk && !showAll ? Math.max(0, shownDecided.length - FIRST_DECIDED) : 0;
  const listed = hiddenRows > 0 ? shownDecided.slice(0, FIRST_DECIDED) : shownDecided;
  const rowActions = (referral: Referral, suffix = "") => (
    <DecidedRowActions
      referral={referral}
      now={now}
      suffix={suffix}
      units={units}
      movements={movements}
      toPull={toPull.get(referral.id)}
      onPull={onPull}
      undoRole={undoRole}
      actingUnitId={actingUnitId}
    />
  );
  return (
    <section className={cx(styles.v6Section, styles.v6Decided)} data-testid="ward-referral-board-decided">
      <CardHead
        eyebrow
        title={
          <>
            Recently decided
            {communityDesk ? null : (
              <>
                {" "}
                <Count n={decided.length < decidedTotal ? `${decided.length} of ${decidedTotal}` : decidedTotal} />
              </>
            )}
          </>
        }
      />
      {communityDesk ? null : (
        <p className={styles.v6Note} data-testid="ward-referral-board-decided-note">
          Acceptance records the decision only. No bed is pulled, no patient is moved and no transport is arranged.
        </p>
      )}
      {pullIds.size > 0 || declinedCount > 0 ? (
        <div className={a.decidedFilter}>
          <Segmented
            label="Show decided referrals"
            value={only}
            onChange={setOnly}
            items={[
              { id: "all", label: "All", count: displayDecided.length },
              ...(pullIds.size > 0 ? [{ id: "pull" as const, label: "Bed to pull", count: pullIds.size }] : []),
              ...(declinedCount > 0 ? [{ id: "declined" as const, label: "Declined", count: declinedCount }] : []),
            ]}
          />
        </div>
      ) : null}
      {decided.length === 0 ? (
        <p className={styles.v6Empty} data-testid="ward-referral-board-decided-empty">
          None decided yet.
        </p>
      ) : displayDecided.length === 0 ? (
        <EmptyState
          className={styles.v6EmptyState}
          title="No decided referrals match the current search or filters."
          action={
            onResetFilters ? (
              <Button variant="sec" size="sm" onClick={onResetFilters}>
                Reset filters
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          <WardTable
            className={styles.table}
            wrapperClassName={styles.tableScroll}
            testId="ward-referral-board-decided-table"
          >
            <thead>
              <tr>
                <th scope="col">Referral</th>
                <th scope="col">Outcome</th>
                <th scope="col">Detail</th>
                <th scope="col" className={a.durationCol}>
                  Waited
                </th>
                <th scope="col">Decided</th>
                <th scope="col">
                  <span className="sr-only">Next step</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {shownDecided.map((referral) => {
                const patientInfo = resolveSubjectPatient(referral, decidedResolverState);
                return (
                  <tr
                    key={referral.id}
                    className={referral.id === selectedId ? styles.selectedRow : undefined}
                    data-testid={`ward-referral-board-decided-row-${referral.id}`}
                  >
                    <td>
                      <button
                        type="button"
                        className={styles.rowSelectButton}
                        data-testid={`ward-referral-board-select-decided-${referral.id}`}
                        aria-pressed={referral.id === selectedId}
                        onClick={() => onSelect(referral.id)}
                      >
                        {patientInfo.umrn}
                      </button>
                    </td>
                    <td>
                      <div>{outcomeLabel(referral, sender.referralFor(referral))}</div>
                      <span className={styles.decidedPatientName}>
                        <strong>{nameFor(patientInfo.formalName, patientInfo.umrn)}</strong>
                      </span>
                    </td>
                    <td data-testid={`ward-referral-board-decided-detail-${referral.id}`}>
                      <OutcomeDetail
                        referral={referral}
                        units={units}
                        refusalsTestId={`ward-referral-board-decided-refusals-${referral.id}`}
                        cancelledTestId={`ward-referral-board-decided-cancelled-${referral.id}`}
                      />
                    </td>
                    <td className={a.durationCol}>{decidedWaitLabel(referral, sender.referralFor(referral))}</td>
                    <td>
                      {presentationDecidedAt(referral, sender.referralFor(referral)) !== undefined
                        ? formatInstantWithDay(presentationDecidedAt(referral, sender.referralFor(referral))!, now)
                        : "Not recorded"}
                    </td>
                    <td className={a.decidedActionsCell}>{rowActions(referral)}</td>
                  </tr>
                );
              })}
            </tbody>
          </WardTable>

          <ul className={cx(styles.cardList, styles.v6List)} data-testid="ward-referral-board-decided-cards">
            {listed.map((referral) => {
              const patientInfo = resolveSubjectPatient(referral, decidedResolverState);
              const presentation = referralPresentation(referral, sender.referralFor(referral));
              const accepted = presentation.kind !== "unavailable" && presentation.state === "accepted";
              const decidedAt = presentationDecidedAt(referral, sender.referralFor(referral));
              const selected = referral.id === selectedId;
              // Community desk: a referral asked of the team names only the team, so an accepted
              // row drops the repeated "to <team>" and the name gets the line.
              const ownTeamRow =
                communityDesk && referral.destinations.every((line) => line.destination.kind === "community_team");
              return (
                <li
                  key={referral.id}
                  className={cx(styles.v6Item, a.decidedItem, selected && styles.v6ItemOn)}
                  data-testid={`ward-referral-board-decided-card-${referral.id}`}
                >
                  <button
                    type="button"
                    className={cx(styles.v6Row, styles.v6RowDecided)}
                    data-testid={`ward-referral-board-select-decided-card-${referral.id}`}
                    aria-pressed={selected}
                    onClick={() => onSelect(referral.id)}
                  >
                    <span className={styles.v6RowTier} title={urgencyTierLabel(referral.urgency)}>
                      <TierTile tier={referral.urgency} />
                    </span>
                    <span className={styles.v6RowMain}>
                      <span className={styles.v6RowLine}>
                        <StatusGlyph tone={accepted ? "success" : "closed"} size={10} />
                        <span className="sr-only">{outcomeLabel(referral, sender.referralFor(referral))}, </span>
                        <strong>{nameFor(patientInfo.formalName, patientInfo.umrn)}</strong>
                        {ownTeamRow && accepted ? null : (
                          <>
                            {" "}
                            {accepted ? "to " : ""}
                            <span
                              className={styles.v6RowOutcome}
                              data-testid={`ward-referral-board-decided-detail-card-${referral.id}`}
                            >
                              <OutcomeDetail
                                referral={referral}
                                units={units}
                                refusalsTestId={`ward-referral-board-decided-refusals-card-${referral.id}`}
                                cancelledTestId={`ward-referral-board-decided-cancelled-card-${referral.id}`}
                              />
                            </span>
                          </>
                        )}
                      </span>
                    </span>
                    <span className={styles.v6RowTime}>
                      {decidedAt !== undefined ? (
                        <>
                          <span className="sr-only">Decided </span>
                          {/* Community desk: the day alone ("30 days ago"), so the name is not cut;
                              the clock time stays in the tooltip, and the spoken label drops it once the
                              decision is not from today (ROLES-2). */}
                          {communityDesk ? (
                            <span title={formatInstantWithDay(decidedAt, now)}>
                              <span className="sr-only">{dayOnly(formatInstantWithDay(decidedAt, now))}</span>
                              <span aria-hidden="true">{dayOnly(formatInstantWithDay(decidedAt, now))}</span>
                            </span>
                          ) : (
                            formatInstantWithDay(decidedAt, now)
                          )}
                        </>
                      ) : (
                        "Not recorded"
                      )}
                    </span>
                  </button>
                  {rowActions(referral, "-card")}
                </li>
              );
            })}
          </ul>
          {communityDesk && shownDecided.length > FIRST_DECIDED ? (
            <ShowMoreRow expanded={showAll} onClick={() => setShowAll((value) => !value)}>
              {showAll ? "Show fewer" : `Show ${hiddenRows} more`}
            </ShowMoreRow>
          ) : null}
        </>
      )}
    </section>
  );
}

/** Community desk: decided rows shown before Show more (owner rule). */
const FIRST_DECIDED = 8;

/**
 * "10:42 am, 30 days ago" read as "30 days ago": the clock time of a decision weeks ago is noise on a
 * row. D-285: the clock face now carries "am" or "pm", which the old pattern missed, so every row
 * showed its time; "10:42 am yesterday" reads "yesterday". A decision today keeps its clock time.
 */
function dayOnly(when: string): string {
  return when.replace(/^\d{1,2}:\d{2}(?:\s?[ap]\.?m\.?)?,? (?=\d|yesterday|tomorrow|in )/iu, "");
}

/**
 * RQ7: a decided row's next step. Open movement once a journey exists, Pull bed for an accepted
 * ward bed with none pulled, and Undo while the decision is inside the undo window for a desk that
 * may take it back. Nothing shows when there is no next step.
 */
function DecidedRowActions({
  referral,
  units,
  movements,
  toPull,
  onPull,
  undoRole,
  actingUnitId,
  now,
  suffix = "",
}: {
  referral: Referral;
  now: Instant;
  /** Test id suffix, as the table and the card list draw the same row. */
  suffix?: string;
  units: readonly Unit[];
  movements: readonly Movement[];
  toPull: AcceptedAwaitingPull | undefined;
  onPull?: (item: AcceptedAwaitingPull) => void;
  undoRole?: WardFlowRole;
  actingUnitId?: string;
}) {
  // The Undo confirmation can stay open while the clock moves; dispatch the time it resolves at.
  const nowRef = useRef(now);
  useEffect(() => {
    nowRef.current = now;
  }, [now]);
  // Optional: a board drawn outside the provider (a test or the redesign preview) offers no Undo.
  const flow = useOptionalWardFlowSelect("undoRecords", "dispatch");
  const people = useOptionalWardFlowSelect("admissions", "patients", "referrals");
  const undoRecords = flow?.undoRecords;
  const record = undoRole ? referralDecisionUndoFor(undoRecords, referral.id) : undefined;
  const canUndo =
    record !== undefined &&
    undoRole !== undefined &&
    undoWindowRefusal(record.at, now) === null &&
    undoRoleRefusal(record, undoRole, actingUnitId) === null;
  const movement =
    movements.find((item) => item.referralId === referral.id && item.closure === undefined) ??
    // A journey that did not proceed is no next step; the referral is back on the pull list instead.
    movements.find((item) => item.referralId === referral.id && item.closure?.outcome !== "did_not_proceed");
  // Any other accepted ward bed with no bed held yet: the same link the decide panel gives, to the
  // accepting ward's bed board, where the bed is held.
  const accepted = acceptedAddressing(referral);
  // Q1 (1 Dec 2026): a listed referral no journey can start from has no sheet; it takes this link too.
  const pullHere = toPull?.startsJourney ? toPull : undefined;
  const wardToHold =
    !movement &&
    !pullHere &&
    onPull &&
    accepted &&
    // PJ-02: a ward's transfer with only a bed number still needs its bed pulled.
    (accepted.heldBedNumber === undefined || toPull !== undefined) &&
    !accepted.withdrawnAt
      ? acceptedWardOf(referral, units)
      : undefined;
  // M11 and owner question 8 (D-210 (Josh, 14 Nov 2026)): the coordinator's Home flag opens here.
  // A bed still held for this referral while the person is in a bed elsewhere is offered back.
  // Coordinator only, as the flag is: it says the person is in a bed somewhere else.
  const heldElsewhere =
    undoRole === "coordinator" && flow && people
      ? heldBedElsewhereOf({ ...people, movements }, referral.id)
      : undefined;
  // D-334 (Josh, 2 Dec 2026): once the Undo has run out, the coordinator may still take back a
  // ward's "yes" on a referral with no bed journey and nobody in a bed for it.
  // PJ-02: a transfer's pulled bed goes back with it, until transport is booked.
  const openJourney = movements.some(
    (item) =>
      item.referralId === referral.id &&
      item.closure === undefined &&
      !(
        item.stage === "pulled" &&
        (item.transport === undefined || item.transport.cancelledAt !== undefined) &&
        isWardTransferJourney(item, [referral])
      ),
  );
  const withdrawable =
    undoRole === "coordinator" &&
    flow &&
    !canUndo &&
    !openJourney &&
    accepted?.destination.kind === "psychiatric_ward" &&
    accepted.withdrawnAt === undefined &&
    !(people?.admissions ?? []).some(
      (stay) => stay.referralId === referral.id && (stay.state === "pulled" || stay.state === "occupied"),
    )
      ? accepted
      : undefined;
  const withdrawUnitId =
    withdrawable?.destination.kind === "psychiatric_ward"
      ? (withdrawable.acceptedUnitId ?? withdrawable.destination.unitId)
      : undefined;
  const withdrawWard = units.find((unit) => unit.id === withdrawUnitId);
  if (!canUndo && !movement && !pullHere && !wardToHold && !heldElsewhere && !withdrawable) return null;
  return (
    <span className={a.decidedActions} data-testid={`ward-referral-board-decided-actions-${referral.id}${suffix}`}>
      {heldElsewhere ? (
        <Button
          variant="ghost"
          size="sm"
          icon={BedSingle}
          data-testid={`ward-referral-board-release-held-bed-${referral.id}${suffix}`}
          onClick={() => {
            if (!flow) return;
            wardRaise(
              flow.dispatch,
              "coordinator",
              nowRef.current,
            )("RELEASE_REFERRAL_BED", { referralId: referral.id, unitId: heldElsewhere.unitId });
          }}
        >
          Release held bed
        </Button>
      ) : null}
      {canUndo ? (
        <Button
          variant="ghost"
          size="sm"
          icon={Undo2}
          data-testid={`ward-referral-board-decided-undo-${referral.id}${suffix}`}
          onClick={() => {
            if (!undoRole || !flow) return;
            wardRaise(
              flow.dispatch,
              undoRole,
              nowRef.current,
            )("UNDO_REFERRAL_DECISION", {
              recordSeq: record.seq,
              referralId: referral.id,
              actingUnitId,
            });
          }}
        >
          Undo
        </Button>
      ) : null}
      {movement ? (
        <Link
          href={movementHref(movement.id)}
          className={buttonClass({ variant: "ghost", size: "sm" })}
          data-testid={`ward-referral-board-decided-movement-${referral.id}${suffix}`}
        >
          Open movement
        </Link>
      ) : pullHere && onPull ? (
        <Button
          variant="ghost"
          size="sm"
          icon={BedSingle}
          data-testid={`ward-referral-board-decided-pull-${referral.id}${suffix}`}
          onClick={() => onPull(pullHere)}
        >
          Pull bed
        </Button>
      ) : wardToHold ? (
        <Link
          href={`${unitHref(wardToHold.unitId)}?tab=board`}
          className={buttonClass({ variant: "ghost", size: "sm" })}
          title={`Open ${wardToHold.unitName} bed board`}
          data-testid={`ward-referral-board-decided-hold-${referral.id}${suffix}`}
        >
          <BedSingle size={14} strokeWidth={1.75} aria-hidden="true" />
          Pull bed
        </Link>
      ) : null}
      {withdrawable ? (
        <WithdrawReferralAcceptance
          wardName={withdrawWard?.name ?? "The accepting ward"}
          heldBedNumber={withdrawable.heldBedNumber}
          testId={`ward-referral-board-withdraw-acceptance-${referral.id}${suffix}`}
          onWithdraw={(reason) => {
            if (!flow || !undoRole) return undefined;
            return wardRaise(
              flow.dispatch,
              undoRole,
              nowRef.current,
            )("WITHDRAW_REFERRAL_ACCEPTANCE", {
              referralId: referral.id,
              reason,
            });
          }}
        />
      ) : null}
    </span>
  );
}
