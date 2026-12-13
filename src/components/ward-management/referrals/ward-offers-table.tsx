"use client";

import { placeDisplayName, placeShortCode } from "@/components/ward-management/ward-place-names";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { lazy, Suspense, useId, useMemo, useRef, useState } from "react";

import type { Instant } from "@/components/ward-management/ward-clock";
import type { Movement, Referral, Unit } from "@/components/ward-management/ward-model";
import type { Patient } from "@/components/ward-management/ward-patients";
import { resolveSubjectPatient } from "@/components/ward-management/ward-patient-resolver";
import { usePatientNameDisplay } from "@/components/ward-management/settings/discreet-names";
import { offersAwaitingDeskAnswer, wardOffersOutsideQueue } from "./home-ward-offers";
import { movementHref } from "@/components/ward-management/shell/ward-facade";
import { useEffectiveWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { Button, Count, StateLine, StatusGlyph, cx, durMinutes } from "@/components/wf";
import { openMeetingAction } from "@/components/ward-management/bed-meeting/bed-meeting-actions";
import { formatInstantWithDay } from "@/components/ward-management/ward-clock";
import { useBedMeetingRecord } from "@/components/ward-management/bed-meeting/use-bed-meeting-done";
import { useOptionalWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { movementOfferNoReplyWaits } from "./referral-no-reply";
import { EscalateNoReply, NoReplyTimer } from "./referral-no-reply-timers";
import { awaitingWardAnswer, waitlistStands } from "@/components/ward-management/ward-waitlist";
import { nextDischargeWords, waitListAhead } from "@/components/ward-management/ward/ward-wait-list";

import styles from "./referral-page.module.css";
import { queueWaitStartedAt } from "@/components/ward-management/ward-priority";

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
  const offers = useMemo(() => wardOffersOutsideQueue(movements, referrals), [movements, referrals]);
  const resolverState = useMemo(() => ({ patients, referrals, movements }), [patients, referrals, movements]);
  const nameFor = usePatientNameDisplay();
  const titleId = useId();
  // ROLE BRANCH (ward): an offer on this desk is to this ward, so it is the ward's own to answer.
  const access = useEffectiveWardAccess();
  const role = access.role;
  const wardDesk = role === "ward";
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
  const sentAt = (movement: Movement) => queueWaitStartedAt(movement);
  const longest = Math.max(1, now - sentAt(offers[0]));
  const declinedTotal = offers.reduce(
    (sum, movement) =>
      sum +
      movement.declines.filter(
        (decline) => movement.referredUnitIds.includes(decline.unitId) && !waitlistStands(movement, decline.unitId),
      ).length,
    0,
  );
  // Items 24 and 41 (30 Nov 2026 rulings, C2), words only: when every offer here stands on the
  // ward's own wait list, the ward has answered them all, so the note says so.
  const allOnWaitList =
    wardDesk && access.scope.kind === "ward" && offersAwaitingDeskAnswer(offers, access.scope.unitIds).length === 0;
  // Review fix (5 Dec 2026): every ward the desk holds, not only the first, so an offer to any of them
  // gets its Answer button; the drawer answers for the ward the offer awaits.
  const deskUnitIds = wardDesk && access.scope.kind === "ward" ? access.scope.unitIds : [];
  const ownWardId = deskUnitIds[0];
  const awaitingAnswerIds = new Set(offersAwaitingDeskAnswer(offers, deskUnitIds).map((movement) => movement.id));
  const unitToAnswer = (movement: Movement) =>
    movement.referredUnitIds.find((unitId) => deskUnitIds.includes(unitId) && awaitingWardAnswer(movement, unitId));
  const chasedTotal = offers.filter((movement) => openMeetingAction(movement.meetingActions, "chase_ward")).length;
  return (
    <section className={styles.offers} data-testid="ward-referral-board-ward-offers" aria-labelledby={titleId}>
      <h2 id={titleId} className={styles.offersTitle}>
        {wardDesk ? "Offered to your ward" : "Offered to wards"} <Count n={offers.length} />
        <span className={styles.offersSummary} data-testid="ward-referral-board-ward-offers-summary">
          <span>
            Longest <b className={styles.mono}>{durMinutes(now - sentAt(offers[0]))}</b>
          </span>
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
            {wardDesk ? (allOnWaitList ? "On your wait list" : "Waiting on your answer") : "Waiting on a ward"}
          </span>
        </span>
      </h2>
      <table className={styles.offersTable}>
        <thead>
          <tr>
            <th scope="col">Patient</th>
            <th scope="col">Wards asked and their answer</th>
            <th scope="col" className={styles.offerWaitHead}>
              Waiting
            </th>
            {coordinatorDesk || ownWardId ? (
              <th scope="col" className={styles.offerActionsHead}>
                <span className="sr-only">Actions</span>
              </th>
            ) : null}
          </tr>
        </thead>
        <tbody>
          {offers.map((movement) => {
            const who = resolveSubjectPatient(movement, resolverState);
            const declined = new Set(movement.declines.map((decline) => decline.unitId));
            const toAnswer = movement.referredUnitIds.find((unitId) => !declined.has(unitId));
            const chased = openMeetingAction(movement.meetingActions, "chase_ward");
            const waited = now - sentAt(movement);
            const waits = configuration ? movementOfferNoReplyWaits(movement, now, configuration, units) : [];
            const overdue = waits.find((wait) => wait.pastLimit);
            return (
              <tr key={movement.id} data-testid={`ward-referral-board-ward-offer-${movement.id}`}>
                <th scope="row" className={styles.offerName}>
                  <Link href={movementHref(movement.id)} className={styles.offerLink}>
                    {nameFor(who.formalName, who.umrn)}
                  </Link>
                  <span className={styles.offerSub}>
                    <span className={styles.mono}>{who.umrn}</span>
                  </span>
                </th>
                <td className={styles.offerWards}>
                  {/* Note 11: one chip per ward asked, carrying that ward's own answer. */}
                  <span className={styles.offerChips}>
                    {movement.referredUnitIds.map((unitId) => {
                      // Ward wait list (Josh, 9 Nov 2026): a wait list answer keeps the referral live,
                      // so it reads as "wait list", never as a decline.
                      const listed = waitlistStands(movement, unitId);
                      const no = declined.has(unitId) && !listed;
                      // Offered-to-wards look check (5 Dec 2026): the pill keeps the short word ("wait list");
                      // the place in line and the next expected discharge sit as muted text under it.
                      const ahead = listed ? waitListAhead(movements, unitId, movement.id) : undefined;
                      return (
                        <span key={unitId} className={styles.offerWard}>
                          <span className={cx(styles.offerChip, no && styles.offerChipNo)}>
                            <StatusGlyph tone={no ? "closed" : "neutral"} size={8} />
                            {wardName(unitId)}
                            {listed ? <span className={styles.offerSent}>wait list</span> : null}
                            <span className="sr-only">
                              {no ? ", declined" : listed ? ", on its wait list" : ", awaiting answer"}
                            </span>
                            {(() => {
                              const wait = waits.find((entry) => entry.unitId === unitId);
                              return wait ? (
                                <NoReplyTimer wait={wait} testId={`ward-offer-timer-${movement.id}-${unitId}`} />
                              ) : null;
                            })()}
                          </span>
                          {ahead !== undefined ? (
                            <span
                              className={styles.offerWardNote}
                              data-testid={`ward-offer-wait-place-${movement.id}-${unitId}`}
                            >
                              {ahead === 0 ? "Next in line" : `${ahead} ahead`},{" "}
                              {nextDischargeWords(admissions, unitId, now)}
                            </span>
                          ) : null}
                        </span>
                      );
                    })}
                  </span>
                </td>
                <td className={styles.offerWait}>
                  <span className={styles.mono}>{durMinutes(waited)}</span>
                  <span className={styles.offerBar} aria-hidden="true">
                    <span style={{ width: `${Math.min(100, Math.round((waited / longest) * 100))}%` }} />
                  </span>
                  <span className={styles.offerSent}>sent {formatInstantWithDay(sentAt(movement), now)}</span>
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
                              <span className={styles.offerChaseCode}> {wardCode(toAnswer)}</span>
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
          })}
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
