"use client";

import { wardAskedAt } from "@/components/ward-management/movement-referral-time";
import { placeDisplayName, placeShortCode } from "@/components/ward-management/ward-place-names";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { lazy, Suspense, useId, useMemo, useRef, useState } from "react";

import type { Instant } from "@/components/ward-management/ward-clock";
import type { Movement, Referral, Unit } from "@/components/ward-management/ward-model";
import type { Patient } from "@/components/ward-management/ward-patients";
import { resolveSubjectPatient } from "@/components/ward-management/ward-patient-resolver";
import { usePatientNameDisplay } from "@/components/ward-management/ward-discreet-names";
import { offersAwaitingDeskAnswer, wardOffersOutsideQueue } from "./home-ward-offers";
import { movementNextStep } from "@/components/ward-management/movements/movement-next-step";
import { movementHref } from "@/components/ward-management/shell/ward-facade";
import { useEffectiveWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { Button, buttonClass, Count, StateLine, TierTile, cx, durMinutes, Units } from "@/components/wf";
import { edById } from "@/components/ward-management/ward-sites";
import { movementOriginLabel } from "@/components/ward-management/ward-movement-origin";
import { openMeetingAction } from "@/components/ward-management/bed-meeting/bed-meeting-actions";
import { formatInstantWithDay } from "@/components/ward-management/ward-clock";
import { useBedMeetingRecord } from "@/components/ward-management/bed-meeting/use-bed-meeting-done";
import { useOptionalWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { movementOfferNoReplyWaits } from "./referral-no-reply";
import { EscalateNoReply, NoReplyTimer } from "./referral-no-reply-timers";
import {
  awaitingWardAnswer,
  noBedAnswerStands,
  noBedWithoutPlaceStands,
  waitlistStands,
  wardsOwingAnswer,
} from "@/components/ward-management/ward-waitlist";
import { wardReferralInboxEntries } from "./referral-inbox";
import { nextDischargeWords, waitListAhead } from "@/components/ward-management/ward/ward-wait-list";

import board from "./referral-board.module.css";
import styles from "./referral-page.module.css";
import { REFERRAL_TIME_NOT_RECORDED } from "@/components/ward-management/ward-shared-figures";

// K12 (friction challenge, D-375): the ward's own answer card (Ward home, Referrals tab) opens in a
// drawer from each row, so the page named for the job can do the job. Loaded only when pressed.
// React.lazy, not next/dynamic: the Referrals page loads no other next/dynamic panel, and its runtime
// would add about 2 KB to the phone script for one drawer (D-375 budget trim).
const AnswerDrawer = lazy(() =>
  import("./ward-offer-answer-drawer")
    .then((m) => ({ default: m.WardOfferAnswerDrawer }))
    .catch(() => ({ default: AnswerDrawerUnavailable })),
);

/** A failed fetch of the drawer says so in place, and closing it lets the row be pressed again. */
function AnswerDrawerUnavailable({ onClose }: { onClose: () => void }) {
  return (
    <StateLine
      kind="error"
      compact
      title="This answer card did not load. Close it and try again."
      action={{ label: "Close and try again", onAction: onClose }}
    />
  );
}

/**
 * The ward offers sent straight from Home, as a table instead of loose lines: patient, the ward
 * asked, how long it has waited and what the wards have answered. Each row opens the movement,
 * where the answer is recorded. They wait on a ward, not on the coordinator, so they sit apart
 * from the queue and its count, as today.
 */
export function WardOffersTable({
  movements,
  referrals,
  units,
  patients,
  now,
}: {
  movements: Movement[];
  referrals: Referral[];
  units: Unit[];
  patients: Patient[];
  now: Instant;
}) {
  const allOffers = useMemo(() => wardOffersOutsideQueue(movements, referrals), [movements, referrals]);
  const resolverState = useMemo(() => ({ patients, referrals, movements }), [patients, referrals, movements]);
  const nameFor = usePatientNameDisplay();
  const titleId = useId();
  // ROLE BRANCH (ward): an offer on this desk is to this ward, so it is the ward's own to answer.
  const access = useEffectiveWardAccess();
  const role = access.role;
  const wardDesk = role === "ward";
  // D-446 (Josh, 14 Dec 2026): a ward desk sees only offers actually referred to one of its wards,
  // in its rows, its count, its summary and whether the section shows at all.
  const scopeUnitIds = wardDesk && access.scope.kind === "ward" ? access.scope.unitIds : null;
  const offers = useMemo(
    () =>
      scopeUnitIds
        ? allOffers.filter((movement) => movement.referredUnitIds.some((unitId) => scopeUnitIds.includes(unitId)))
        : allOffers,
    [allOffers, scopeUnitIds],
  );
  // R4 (Josh, 3 Nov 2026): the coordinator can act on each offer from here. Chase puts a "Chase ward
  // answer" action, due in 2 hours, on the first ward still to answer; Manage opens the movement,
  // where an offer is withdrawn or sent to another ward.
  // Polish (Josh, 3 Nov 2026): the whole row opens the movement (the name is the link), so Chase is
  // the row's one button.
  const coordinatorDesk = role === "coordinator";
  // Chase Undo (Josh, 3 Nov 2026): the toast offers Undo, so a Chase tapped by mistake comes back.
  const recordAction = useBedMeetingRecord("coordinator");
  const chasedFocus = useRef<string | null>(null);
  // Referral response timer (Josh, 9 Nov 2026): the Settings answer limit, read once for every row.
  const [answering, setAnswering] = useState<{ movementId: string; name: string; unitId: string } | null>(null);
  const configuration = useOptionalWardFlowSelect("configuration")?.configuration;
  const admissions = useOptionalWardFlowSelect("admissions")?.admissions ?? [];
  if (offers.length === 0) return null;
  const wardName = (unitId: string) => placeDisplayName(unitId, units).split(" — ")[0];
  // Item 24: at tablet width the Chase button names the ward by its short code ("BTY"); the full name stays in the row.
  const wardCode = (unitId: string) => placeShortCode(unitId, units);
  // Note 11 (Josh, 9 Nov 2026): the list's state before its rows. Offers are oldest first, so the
  // first one is the longest wait; the bar on each row compares against it (no threshold, no colour).
  // REG-136 (D-210 item 4): only a recorded referral time is "sent"; ED arrival never stands in.
  // With no time on the journey, the linked referral's own time is read.
  const sentAt = (movement: Movement) =>
    wardAskedAt(
      movement,
      referrals.find((referral) => referral.id === movement.referralId),
    );
  const longest = Math.max(0, ...offers.flatMap((movement) => sinceSent(sentAt(movement), now) ?? []));
  const anySent = offers.some((movement) => sentAt(movement) !== undefined);
  const declinedTotal = offers.reduce(
    (sum, movement) =>
      sum +
      movement.declines.filter(
        (decline) => movement.referredUnitIds.includes(decline.unitId) && !noBedAnswerStands(movement, decline.unitId),
      ).length,
    0,
  );
  // Items 24 and 41 (30 Nov 2026 rulings, C2), words only: when every offer here stands on the
  // ward's own wait list (or answered "no bed yet"), the ward has answered them all, so the note says so.
  const allAnswered =
    wardDesk && access.scope.kind === "ward" && offersAwaitingDeskAnswer(offers, access.scope.unitIds).length === 0;
  // Review fix (5 Dec 2026): every ward the desk holds, not only the first, so an offer to any of them
  // gets its Answer button; the drawer answers for the ward the offer awaits.
  const deskUnitIds = wardDesk && access.scope.kind === "ward" ? access.scope.unitIds : [];
  const ownWardId = deskUnitIds[0];
  const onOwnWaitList = (movement: Movement) => deskUnitIds.some((unitId) => waitlistStands(movement, unitId));
  const awaitingAnswerIds = new Set(offersAwaitingDeskAnswer(offers, deskUnitIds).map((movement) => movement.id));
  const unitToAnswer = (movement: Movement) =>
    movement.referredUnitIds.find((unitId) => deskUnitIds.includes(unitId) && awaitingWardAnswer(movement, unitId));
  const chasedTotal = offers.filter((movement) => openMeetingAction(movement.meetingActions, "chase_ward")).length;
  const originLabelFor = (movement: Movement) => movementOriginLabel(movement, edById(movement.originEdId)?.name);
  const renderRow = (movement: Movement) => {
    const who = resolveSubjectPatient(movement, resolverState);
    const declined = new Set(movement.declines.map((decline) => decline.unitId));
    const toAnswer = movement.referredUnitIds.find((unitId) => !declined.has(unitId));
    const chased = openMeetingAction(movement.meetingActions, "chase_ward");
    const askMore = movementNextStep(movement, now)?.kind === "refer";
    const waited = sinceSent(sentAt(movement), now);
    const waits = configuration ? movementOfferNoReplyWaits(movement, now, configuration, units) : [];
    const overdue = waits.find((wait) => wait.pastLimit);
    return (
      <tr key={movement.id} data-testid={`ward-referral-board-ward-offer-${movement.id}`}>
        <td className={styles.offerTier}>
          <TierTile tier={movement.urgency} />
        </td>
        <th scope="row" className={styles.offerName}>
          <Link href={movementHref(movement.id)} className={styles.offerLink}>
            {nameFor(who.formalName, who.umrn)}
          </Link>
          <span className={styles.offerSub}>
            <span className={styles.mono}>{who.umrn}</span>
          </span>
        </th>
        <td className={styles.offerWait}>
          {waited === undefined ? (
            <span className={cx(styles.offerSent, styles.offerUnrecorded)}>{REFERRAL_TIME_NOT_RECORDED}</span>
          ) : (
            <>
              <span className={styles.mono}>
                <Units>{durMinutes(waited)}</Units>
              </span>
              <span className={styles.offerBar} aria-hidden="true">
                <span style={{ width: `${Math.min(100, Math.round((waited / Math.max(1, longest)) * 100))}%` }} />
              </span>
              <span className={styles.offerSent}>sent {formatInstantWithDay(now - waited, now)}</span>
            </>
          )}
        </td>
        <td className={styles.offerFrom} title={originLabelFor(movement)}>
          <span className={styles.mono}>{edById(movement.originEdId)?.siteCode ?? originLabelFor(movement)}</span>
        </td>
        <td className={styles.offerWards}>
          {/* One line per ward asked: its name, its answer and its time, in lined-up columns. */}
          {movement.referredUnitIds.map((unitId) => {
            // Ward wait list (Josh, 9 Nov 2026): a wait list answer keeps the referral live,
            // so it reads as "Wait list", never as a decline.
            const listed = waitlistStands(movement, unitId);
            // R2-7-14: "No suitable bed" with no wait list place is an answer, not a decline.
            const noBed = noBedWithoutPlaceStands(movement, unitId);
            const no = declined.has(unitId) && !listed && !noBed;
            // MR-23: a desk that cannot see everyone on the list is never told a place in it.
            const ahead =
              listed && role === "coordinator"
                ? waitListAhead(movements, unitId, movement.id, wardReferralInboxEntries(referrals, unitId))
                : undefined;
            const wait = waits.find((entry) => entry.unitId === unitId);
            return (
              <span key={unitId} className={styles.answer}>
                <span className={styles.answerWard}>{wardName(unitId)}</span>
                <span className={styles.answerWord}>
                  <span className="sr-only">: </span>
                  {no ? "Declined" : listed ? "Wait list" : noBed ? "No bed yet" : "No answer"}
                </span>
                {wait ? (
                  <span className={styles.answerTime}>
                    <NoReplyTimer wait={wait} testId={`ward-offer-timer-${movement.id}-${unitId}`} />
                  </span>
                ) : null}
                {ahead !== undefined ? (
                  <span className={styles.answerNote} data-testid={`ward-offer-wait-place-${movement.id}-${unitId}`}>
                    {ahead === 0 ? "Next in line" : `${ahead} ahead`}, {nextDischargeWords(admissions, unitId, now)}
                  </span>
                ) : null}
              </span>
            );
          })}
        </td>
        {coordinatorDesk ? (
          <td className={styles.offerActions}>
            <div className={styles.offerActionRow}>
              {chased ? (
                <span
                  className={styles.offerChased}
                  data-testid={`ward-offer-chased-${movement.id}`}
                  // Stress test (3 Nov 2026): the Chase button goes away, so focus lands on what replaced it.
                  tabIndex={-1}
                  ref={(node) => {
                    if (node && chasedFocus.current === movement.id) {
                      chasedFocus.current = null;
                      node.focus();
                    }
                  }}
                >
                  Chased · due {formatInstantWithDay(chased.dueAt, now)}
                </span>
              ) : askMore ? (
                // D-677: every ward asked has wait-listed them, so there is nobody left to chase.
                <Link
                  href={movementHref(movement.id)}
                  className={buttonClass({ variant: "sec", size: "sm", className: styles.offerAction })}
                  data-testid={`ward-offer-ask-more-${movement.id}`}
                >
                  Ask more wards
                  <span className="sr-only"> for {nameFor(who.formalName, who.umrn)}</span>
                </Link>
              ) : (
                <Button
                  variant="sec"
                  size="sm"
                  className={styles.offerAction}
                  aria-disabled={toAnswer === undefined ? "true" : undefined}
                  onClick={() => {
                    if (toAnswer === undefined) return;
                    chasedFocus.current = movement.id;
                    recordAction({
                      subject: { kind: "movement", id: movement.id },
                      action: "chase_ward",
                      owner: "ward",
                      unitId: toAnswer,
                      dueAt: now + 120,
                      success: `Chased ${wardName(toAnswer)}`,
                    });
                  }}
                  data-testid={`ward-offer-chase-${movement.id}`}
                  title={toAnswer ? `Chase ${wardName(toAnswer)}` : undefined}
                >
                  Chase
                  {toAnswer ? (
                    <>
                      <span className={styles.offerChaseCode} aria-hidden="true">
                        {" "}
                        {wardCode(toAnswer)}
                      </span>
                      <span className={styles.offerChaseWard}> {wardName(toAnswer)}</span>
                    </>
                  ) : null}
                  <span className="sr-only"> for {nameFor(who.formalName, who.umrn)}</span>
                </Button>
              )}
              {/* V3-10 (D-436): Escalate always holds its place beside Chase; before a ward's
                  answer is late it is a quiet unavailable button that says why. */}
              <EscalateNoReply
                movement={movement}
                wait={overdue}
                now={now}
                personName={nameFor(who.formalName, who.umrn)}
                holdPlace={toAnswer !== undefined && !chased}
              />
              <ChevronRight className={styles.offerChevron} size={16} aria-hidden="true" />
            </div>
          </td>
        ) : ownWardId ? (
          <td className={styles.offerActions}>
            <div className={styles.offerActionRow}>
              {awaitingAnswerIds.has(movement.id) ? (
                <Button
                  variant="sec"
                  size="sm"
                  className={styles.offerAction}
                  onClick={() => {
                    const unitId = unitToAnswer(movement);
                    if (unitId)
                      setAnswering({
                        movementId: movement.id,
                        name: nameFor(who.formalName, who.umrn),
                        unitId,
                      });
                  }}
                  data-testid={`ward-offer-answer-${movement.id}`}
                >
                  Answer
                  <span className="sr-only"> for {nameFor(who.formalName, who.umrn)}</span>
                </Button>
              ) : null}
            </div>
          </td>
        ) : null}
      </tr>
    );
  };
  // ROLES-3 (13 Dec 2026 audit): on a ward desk the offers still waiting on this ward's answer come
  // first under "To answer", and the ones the ward already put on its wait list follow under a
  // quieter "On your wait list", so the tab, the rail and the rows all count the same 1.
  const toAnswerRows = ownWardId ? offers.filter((movement) => awaitingAnswerIds.has(movement.id)) : [];
  // D-446: `offers` already holds only this desk's wards' offers, so the rest are its wait list, less
  // any it answered with no wait list place (R2-7-14).
  const answeredRows = ownWardId ? offers.filter((movement) => !awaitingAnswerIds.has(movement.id)) : [];
  const waitListRows = answeredRows.filter(onOwnWaitList);
  const noBedRows = answeredRows.filter((movement) => !onOwnWaitList(movement));
  const grouped =
    [toAnswerRows, waitListRows, noBedRows].filter((rows) => rows.length > 0).length > 1 && ownWardId !== undefined;
  const columnCount = coordinatorDesk || ownWardId ? 6 : 5;
  return (
    <section className={styles.offers} data-testid="ward-referral-board-ward-offers" aria-labelledby={titleId}>
      <h2 id={titleId} className={styles.offersTitle}>
        {wardDesk ? "Offered to your ward" : "Offered to wards"} <Count n={offers.length} />
        <span className={styles.offersSummary} data-testid="ward-referral-board-ward-offers-summary">
          {anySent ? (
            <span>
              Longest{" "}
              <b className={styles.mono}>
                <Units>{durMinutes(longest)}</Units>
              </b>
            </span>
          ) : null}
          {declinedTotal > 0 ? (
            <span>
              Declined so far <b className={styles.mono}>{declinedTotal}</b>
            </span>
          ) : null}
          {coordinatorDesk && chasedTotal > 0 ? (
            <span>
              Chased <b className={styles.mono}>{chasedTotal}</b>
            </span>
          ) : null}
          <span className={styles.offersNote}>
            {!wardDesk
              ? offers.some((movement) => wardsOwingAnswer(movement).length > 0)
                ? "Waiting on a ward"
                : "Wait-listed, ask more wards"
              : !allAnswered
                ? "Waiting on your answer"
                : offers.every(onOwnWaitList)
                  ? "On your wait list"
                  : "No bed yet"}
          </span>
        </span>
      </h2>
      <table className={styles.offersTable}>
        {/* The To decide table's own first four columns, so the two lists line up down the page. */}
        <colgroup>
          <col className={cx(board.colTier, styles.offerTier)} />
          <col className={board.colPatient} />
          <col className={board.colWait} />
          <col className={cx(board.colFrom, styles.offerFrom)} />
          <col />
          {coordinatorDesk || ownWardId ? (
            <col className={coordinatorDesk ? styles.colActions : styles.colAnswer} />
          ) : null}
        </colgroup>
        <thead>
          <tr>
            {/* V3-4 (13 Dec 2026 audit): Tier and From lead, as in the To decide table above. */}
            <th scope="col" className={styles.offerTier}>
              Tier
            </th>
            <th scope="col">Patient</th>
            <th scope="col" className={styles.offerWaitHead}>
              Since sent
            </th>
            <th scope="col" className={styles.offerFrom}>
              From
            </th>
            <th scope="col">Wards asked and their answer</th>
            {coordinatorDesk || ownWardId ? (
              <th scope="col" className={styles.offerActionsHead}>
                <span className="sr-only">Actions</span>
              </th>
            ) : null}
          </tr>
        </thead>
        <tbody>
          {grouped ? (
            <>
              {toAnswerRows.length > 0 ? (
                <OfferGroupRow label="To answer" count={toAnswerRows.length} columns={columnCount} />
              ) : null}
              {toAnswerRows.map(renderRow)}
              {waitListRows.length > 0 ? (
                <OfferGroupRow label="On your wait list" count={waitListRows.length} columns={columnCount} quiet />
              ) : null}
              {waitListRows.map(renderRow)}
              {noBedRows.length > 0 ? (
                <OfferGroupRow label="No bed yet" count={noBedRows.length} columns={columnCount} quiet />
              ) : null}
              {noBedRows.map(renderRow)}
            </>
          ) : (
            offers.map(renderRow)
          )}
        </tbody>
      </table>
      {answering ? (
        <Suspense fallback={null}>
          <AnswerDrawer
            unitId={answering.unitId}
            movementId={answering.movementId}
            name={answering.name}
            onClose={() => setAnswering(null)}
          />
        </Suspense>
      ) : null}
    </section>
  );
}

/** Minutes since the wards were asked, or nothing when that time was never recorded. */
function sinceSent(referredAt: Instant | undefined, now: Instant): number | undefined {
  return referredAt === undefined ? undefined : Math.max(0, now - referredAt);
}

/** ROLES-3: a group heading row inside the offers table ("To answer 1", "On your wait list 2"). */
function OfferGroupRow({
  label,
  count,
  columns,
  quiet = false,
}: {
  label: string;
  count: number;
  columns: number;
  quiet?: boolean;
}) {
  return (
    <tr className={styles.offerGroupRow} data-quiet={quiet ? "true" : undefined} data-testid="ward-offer-group">
      <th scope="colgroup" colSpan={columns}>
        {label} <Count n={count} />
      </th>
    </tr>
  );
}
