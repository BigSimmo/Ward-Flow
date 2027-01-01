"use client";
// Referrals redesign, round 4 (Josh, 31 October 2026): the right-hand patient panel's new parts.
// LiveDecisionClock is a fork of DecisionClock in
// src/components/ward-management/referrals/referral-board-parts.tsx. Changed: a pulsing live dot
// and the clock time say the wait is still counting, the bar is green, amber then red, and a "due"
// tick marks the end of the tier's window. The drawer head carries the pager; it replaced the panel's footer row (Summary, Next)
// with one compact row under the header: previous and next with "n of N", then Summary and Patient.

import { ReferralOpenedLine } from "./referral-no-reply-flag";
import workedOn from "./referral-worked-on.module.css";
import { formatInstantWithDay, type Instant } from "@/components/ward-management/ward-clock";
import { ageBandWords } from "@/components/ward-management/ward-model-vocabulary";
import type { Referral } from "@/components/ward-management/ward-model";
import { referralClocks } from "@/components/ward-management/ward-referrals";
import { isOverdue, overdueByMinutes, wardArm } from "./referral-board-parts";
import { dueWords, referralDue } from "@/components/ward-management/ward-referral-due";
import { useReplyRules } from "@/components/ward-management/use-ward-reply-rules";
import { demographicLabel } from "./referral-board-model";
import { ReferralAlsoOpen } from "./referral-also-open";
import { ReferralWorkedOn } from "./referral-worked-on-note";
import { useSenderPresentation } from "@/components/ward-management/ward-sender-presentation";
import { referralPresentation } from "@/components/ward-management/ward-partial-view-presenters";
import { StatusGlyph, durMinutes, Units } from "@/components/wf";

import s from "./referral-panel.module.css";

/** A small pulsing dot: the time beside it is still counting. Still under reduced motion. */
export function LiveDot({ tone = "success" }: { tone?: "success" | "warning" | "danger" | "neutral" }) {
  return <span className={s.liveDot} data-tone={tone} aria-hidden="true" />;
}

export function LiveDecisionClock({ referral, now }: { referral: Referral; now: Instant }) {
  const sender = useSenderPresentation();
  const rules = useReplyRules();
  const summary = sender.referralFor(referral);
  const presentation = referralPresentation(referral, summary);
  if (presentation.kind === "unavailable") return <p role="status">Referral progress unavailable.</p>;
  const settled =
    summary !== undefined && (presentation.state !== "queued" || presentation.withdrawn || presentation.closed);
  const base = referralClocks(
    referral,
    settled ? (presentation.decidedAt ?? referral.triagedAt ?? referral.raisedAt) : now,
  );
  const running = base.sinceReferralRunning && !settled;
  const due = referralDue(referral, now, rules);
  const window = due.limitMinutes;
  // D-566: a community team's closed hours are not counted, so its bar fills by the counted time.
  // Left out where this desk is not told it, and then no bar is drawn.
  const known = due.community && running ? due.countedMinutes : base.sinceReferral;
  const counted = known ?? 0;
  const windowWords = due.community ? "reply limit" : `tier ${referral.urgency} decision window`;
  const overdue = isOverdue(referral, now, rules);
  // The bar is drawn against the window plus a quarter, so the due tick sits inside it and an
  // overdue wait visibly runs past it.
  const scale = window * 1.25;
  const used = Math.min(100, Math.round((counted / scale) * 100));
  const share = Math.round((counted / window) * 100);
  const late = overdue ? overdueByMinutes(referral, now, rules) : undefined;
  const near = running && !overdue && share >= 75;
  const tone = !running ? "neutral" : overdue ? "danger" : near ? "warning" : "success";
  return (
    <div
      className={s.clock}
      data-tone={tone}
      data-testid={`ward-referral-clock-${referral.id}`}
      title={`Sent ${formatInstantWithDay(referral.raisedAt, now)}. ${windowWords[0]!.toUpperCase()}${windowWords.slice(1)} ${durMinutes(window)}.`}
    >
      <div className={s.clockTop}>
        <span className={s.clockWait}>
          {running ? <LiveDot tone={tone} /> : null}
          <b className={s.mono}>
            <Units>{durMinutes(base.sinceReferral)}</Units>
          </b>{" "}
          waiting
        </span>
        <span className={s.clockLeft}>
          {!running ? (
            "Clock stopped at triage"
          ) : overdue ? (
            <>
              <StatusGlyph tone="danger" size={12} />
              {late === undefined ? null : (
                <>
                  <b className={s.mono}>
                    <Units>{durMinutes(late)}</Units>
                  </b>{" "}
                </>
              )}
              overdue
            </>
          ) : due.dueAt === undefined || due.dueAt <= now ? (
            dueWords(due, now)
          ) : (
            <>
              <b className={s.mono}>
                <Units>{durMinutes(due.dueAt - now)}</Units>
              </b>{" "}
              left
            </>
          )}
        </span>
      </div>
      {known === undefined ? null : (
        <div className={s.clockTrack} role="img" aria-label={`${Math.min(share, 999)}% of the ${windowWords} used`}>
          <i style={{ width: `${used}%` }} />
          <span className={s.clockDue} style={{ left: `${Math.round((window / scale) * 100)}%` }} />
        </div>
      )}
      {/* Audit three #8: waiting and overdue are said once, on the bar. The sent time is in the
          title and the Timeline tab. */}
      {/* Smart features idea 3: who has this in hand. A courtesy note; the clock keeps running. */}
      <ReferralWorkedOn referral={referral} />
      <ReferralAlsoOpen id={referral.id} />
      {/* Item 111: the quiet receipt, "Opened by the ward 10:42". */}
      <ReferralOpenedLine
        referral={referral}
        now={now}
        className={workedOn.note}
        testId={`ward-referral-clock-opened-${referral.id}`}
      />
    </div>
  );
}

/**
 * The line under a name. REG-275: a referral that asks for no ward bed holds no sex, and says so rather
 * than leaving a gap beside rows that show one.
 *
 * NEW-38: a sending desk is not sent the ward line that holds the sex, so it says nothing about it.
 */
export function personLine(referral: Referral, senderView = false): string {
  if (wardArm(referral)) return demographicLabel(referral);
  return senderView ? ageBandWords(referral.ageBand) : `${ageBandWords(referral.ageBand)}, sex not recorded`;
}
