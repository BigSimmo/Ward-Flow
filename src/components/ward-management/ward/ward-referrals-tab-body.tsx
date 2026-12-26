"use client";

// The Referrals tab's contents, split from `ward-screen-referrals-tab.tsx` (14 Dec 2026, ward page
// trim) so they load as their own chunk when the tab is first chosen, like the ward's other tab
// bodies (PERF-05). Moved unchanged: the tab panel itself stays on the first load.

import { useState } from "react";
import { Inbox } from "lucide-react";
import { EmptyState, useOptionalToast, WindowWord } from "@/components/wf";
import { useUndoableStep } from "../use-undoable-step";
import { useWardFlowClock, useWardFlowSelect } from "../ward-flow-provider";
import { plural } from "../ward-plural";
import type { Unit } from "../ward-model";
import { useRouteRole } from "../ward-role-gate";
import { wardSafeRejectionReason } from "./ward-rejection-text";
import { useAcceptThenPull } from "./use-accept-pull-offer";
import styles from "./ward-screen-referrals-tab.module.css";
import { WardAnswerInReferrals, WardReferralInbox } from "./ward-screen-lazy";
import { WardRequestLeftNotice } from "./ward-request-left-notice";
import { WardRecentAnswersFold, wardRecentAnswers } from "./ward-recent-answers";
import { WardWaitList, wardWaitListEntries } from "./ward-wait-list";

export type WardReferralsTabBodyProps = {
  unit: Unit;
  waiting: number;
  bedRequests: number;
  namedMovementId?: string;
  onAccept: (movementId: string, unitId: string, extendedHold: boolean, report: (recorded?: boolean) => void) => void;
  onPull: (movementId: string) => void;
};

export function WardReferralsTabBody({
  unit,
  waiting,
  bedRequests,
  namedMovementId,
  onAccept,
  onPull,
}: WardReferralsTabBodyProps) {
  const { wardReferralInbox, movements, dispatch, rejections } = useWardFlowSelect(
    "wardReferralInbox",
    "movements",
    "dispatch",
    "rejections",
  );
  // FE-16: the answer panel goes once the last request is answered, so the tab raises its message and Undo.
  const toastRegion = useOptionalToast();
  const step = useUndoableStep({
    dispatch,
    rejections,
    now: useWardFlowClock(),
    routeRole: useRouteRole(),
    sayRefusal: wardSafeRejectionReason,
  }).run;
  // Q4 (D-330): held here, not in the answer card, because the card goes with its request once accepted.
  const pullToo = useAcceptThenPull(movements, onPull, onAccept);
  // R2-11-7: an Accept box still open when its panel goes was answered by someone else. This desk's
  // own accept closes the box first, so it never reads as a colleague's.
  const [acceptOpen, setAcceptOpen] = useState(false);
  const acceptStep: typeof step = (...args) => {
    setAcceptOpen(false);
    return step(...args);
  };
  const acceptAndPull: typeof pullToo = (...args) => {
    setAcceptOpen(false);
    return pullToo(...args);
  };
  const entries = wardReferralInbox?.(unit.id) ?? [];
  // Audit three #24 (28 Nov 2026): with nothing waiting, on the wait list or answered for an ED, the
  // tab says so once: one empty state with the ready mark, then "Show N answered" if any.
  const quiet =
    waiting === 0 &&
    bedRequests === 0 &&
    !namedMovementId &&
    wardWaitListEntries(movements, entries, unit.id).length === 0 &&
    wardRecentAnswers(movements, unit.id).length === 0;
  return (
    // Wave 4 (D-191, notes 3 and 6, review FS-12): the mock-up's two parts. The referrals to answer,
    // headed "N To answer · now", and a "This ward's answers" rail that holds the wait list
    // ("N Wait list · now"), each window the kit's WindowWord.
    <div className={styles.stack}>
      {waiting + bedRequests > 0 ? (
        <p className={styles.total} data-testid="ward-referrals-total">
          <b>{waiting + bedRequests} to answer</b>
          <span>
            {plural(bedRequests, "bed request", "bed requests")} · {plural(waiting, "ward referral", "ward referrals")}
          </span>
        </p>
      ) : null}
      {/* Simplification 26 Nov 2026 (area 3, item 2): most urgent first, a bed request from an
        emergency department is answered here, one by one, so the separate Answer screen is
        not needed. A named request opens itself, or says it has gone; it never swaps. */}
      {bedRequests > 0 || namedMovementId ? (
        <div className={styles.answerCard} data-testid="ward-referrals-bed-requests">
          <WardAnswerInReferrals
            key={namedMovementId ?? "queue"}
            unitId={unit.id}
            movementId={namedMovementId}
            onAcceptAndPull={acceptAndPull}
            acceptStep={toastRegion ? acceptStep : undefined}
            onAcceptOpenChange={setAcceptOpen}
          />
        </div>
      ) : acceptOpen ? (
        <WardRequestLeftNotice onClose={() => setAcceptOpen(false)} />
      ) : null}
      <div className={styles.layout} data-quiet={quiet || undefined}>
        <div className={styles.wrap}>
          <div className={styles.listCard}>
            <div className={styles.listHead}>
              <h2 className={styles.title} id="ward-referrals-heading">
                Referrals to {unit.name}
              </h2>
              <span className={styles.quiet} data-testid="ward-referrals-to-answer">
                <b>{waiting}</b> To answer
                <WindowWord word="now" />
              </span>
            </div>
            {quiet ? (
              <>
                <EmptyState
                  className={styles.quietEmpty}
                  icon={Inbox}
                  title="Nothing waiting for this ward's answer."
                  meta={`New referrals and bed requests to ${unit.name} show here.`}
                  action={<WardWaitList unit={unit} readyOnly />}
                />
                {entries.length > 0 ? <WardReferralInbox unitId={unit.id} embedded /> : null}
              </>
            ) : entries.length === 0 ? (
              <EmptyState icon={Inbox} title="No referrals yet." meta="Referrals sent to this ward show here." />
            ) : (
              <>
                {/* Simplification 26 Nov 2026 (perfection): with every referral answered, the card
                    says so in one plain sentence instead of showing only "Show N answered". */}
                {waiting === 0 ? (
                  <EmptyState
                    icon={Inbox}
                    title="Nothing waiting for this ward's answer."
                    meta="New referrals to this ward show here."
                  />
                ) : null}
                <WardReferralInbox unitId={unit.id} embedded />
              </>
            )}
          </div>
        </div>
        {quiet ? null : (
          <section className={styles.rail} aria-labelledby="ward-answers-heading" data-testid="ward-referrals-answers">
            <div className={styles.listHead}>
              <h2 className={styles.title} id="ward-answers-heading">
                This ward&rsquo;s answers
              </h2>
            </div>
            {/* Ward wait list (Josh, 9 Nov 2026): who this ward waitlisted, and its ready mark. */}
            <WardWaitList unit={unit} embedded />
            {/* Recent answers moved from the Answer screen, folded (area 3, item 2). */}
            <WardRecentAnswersFold unitId={unit.id} />
          </section>
        )}
      </div>
    </div>
  );
}
