"use client";

import { byRecordOrder } from "@/components/ward-management/ward-record-order";
import Link from "next/link";
import { useMemo } from "react";
import { Button, StatusGlyph, WindowWord, cx, Units } from "@/components/wf";
import { formatInstantWithDay, splitDuration, type Instant } from "@/components/ward-management/ward-clock";
import type { Movement, Unit } from "@/components/ward-management/ward-model";
import { legalFormNowWords } from "@/components/ward-management/ward-legal-form-progression";
import {
  useWardFlowClock,
  useWardFlowSelect,
  type WardFlowContextValue,
} from "@/components/ward-management/ward-flow-provider";
import { resolveSubjectPatient } from "@/components/ward-management/ward-patient-resolver";
import { usePatientNameDisplay } from "@/components/ward-management/ward-discreet-names";
import { movementHref, patientHref } from "@/components/ward-management/shell/ward-facade";
import { useWardRecordActors } from "@/components/ward-management/shell/ward-access";
import { useUndoableStep } from "@/components/ward-management/use-undoable-step";
import { isAwaitingAnswer } from "@/components/ward-management/ward-referrals";
import { waitlistStands } from "@/components/ward-management/ward-waitlist";
import type { Admission } from "@/components/ward-management/ward-admissions";
import styles from "./ward-wait-list.module.css";
import { queueWaitStartedAt } from "@/components/ward-management/ward-priority";

/** When the person was first asked about: the referral, else when the journey opened (as the offers table). */
function waitListSince(movement: Movement): Instant {
  return queueWaitStartedAt(movement);
}

/**
 * WARD WAIT LIST (Josh, 9 Nov 2026): the people whose wait list answer for this ward still stands,
 * oldest referral first. A neutral first-in, first-out order by the time each was asked about: it
 * scores, ranks and suggests no one, and nobody is pulled from here.
 */
export function wardWaitList(movements: readonly Movement[], unitId: string): Movement[] {
  return movements
    .filter((movement) => !movement.closure && waitlistStands(movement, unitId))
    .sort((a, b) => waitListSince(a) - waitListSince(b) || byRecordOrder(a, b));
}

/** This ward's own copy of a referral, as the provider's `wardReferralInbox` hands it out. */
type InboxEntry = ReturnType<WardFlowContextValue["wardReferralInbox"]>[number];

/** One person on a ward's wait list: a journey, or a referral the ward wait-listed before any journey. */
export type WaitListEntry =
  | { id: string; since: Instant; movement: Movement; referral?: undefined }
  | { id: string; since: Instant; movement?: undefined; referral: InboxEntry };

/**
 * R2-3-3 (Josh: "A named row stays until a person closes it"): the ward's whole wait list. A referral
 * the ward put on its waiting list joins the journeys, in the same oldest-first order. `inbox` is
 * this ward's own referrals (`wardReferralInbox`), never where else a person was referred (FD-23).
 */
export function wardWaitListEntries(
  movements: readonly Movement[],
  inbox: readonly InboxEntry[],
  unitId: string,
): WaitListEntry[] {
  const journeys = wardWaitList(movements, unitId).map((movement): WaitListEntry => ({
    id: movement.id,
    since: waitListSince(movement),
    movement,
  }));
  const listed = new Set(journeys.map((entry) => entry.movement?.referralId));
  const asked = inbox
    .filter((entry) => entry.waitlistedAt !== undefined && isAwaitingAnswer(entry) && !listed.has(entry.id))
    .map((referral): WaitListEntry => ({ id: referral.id, since: referral.raisedAt, referral }));
  return [...journeys, ...asked].sort((a, b) => a.since - b.since || a.id.localeCompare(b.id));
}

/**
 * 0.5 (approved 1 Dec 2026): the ward's next expected discharge, from the dates its stays already
 * hold (`expectedDischargeAt`, the ward's own plan): the earliest still to come, else, when every
 * date has passed, the earliest passed one, said as passed. `undefined` when no stay has a date.
 * Read only; it promises no bed.
 */
export function nextExpectedDischarge(
  admissions: readonly Admission[],
  unitId: string,
  now: Instant,
): { at: Instant; passed: boolean } | undefined {
  let coming: Instant | undefined;
  let passed: Instant | undefined;
  for (const admission of admissions) {
    const at = admission.expectedDischargeAt;
    if (admission.unitId !== unitId || admission.state !== "occupied" || at === null) continue;
    if (at >= now) coming = coming === undefined ? at : Math.min(coming, at);
    else passed = passed === undefined ? at : Math.min(passed, at);
  }
  if (coming !== undefined) return { at: coming, passed: false };
  return passed === undefined ? undefined : { at: passed, passed: true };
}

/** The discharge in a few words: "next expected discharge 2:00 pm tomorrow". */
export function nextDischargeWords(admissions: readonly Admission[], unitId: string, now: Instant): string {
  const next = nextExpectedDischarge(admissions, unitId, now);
  if (!next) return "no discharge date recorded";
  return next.passed
    ? `expected discharge passed ${formatInstantWithDay(next.at, now)}`
    : `next expected discharge ${formatInstantWithDay(next.at, now)}`;
}

/**
 * 0.5: where one person stands on one ward's wait list: how many are ahead of them in the list's own
 * oldest-first order. `undefined` when they are not on that list. It ranks no one.
 */
export function waitListAhead(
  movements: readonly Movement[],
  unitId: string,
  movementId: string,
  inbox: readonly InboxEntry[] = [],
): number | undefined {
  const ahead = wardWaitListEntries(movements, inbox, unitId).findIndex((entry) => entry.id === movementId);
  return ahead < 0 ? undefined : ahead;
}

/** The legal status as recorded on the journey, with its form code when one is recorded. */
function legalAsRecorded(movement: Movement): string {
  const status = movement.legalStatus ?? "Legal status not recorded";
  // 1.1 (K1): the one current legal position ("Form 3B ended" once a person records the end).
  const form = legalFormNowWords(movement);
  return form ? `${status}, ${form}` : status;
}

/**
 * NEW-40: a referral with no journey yet shows the legal status the sender stated on it; the patient
 * record stands in only when the referral stated none.
 */
export function referralRowLegalStatus(stated: string | undefined, onRecord: string | undefined): string {
  const sent = stated?.trim();
  if (sent && !/^not recorded$/i.test(sent)) return sent;
  return onRecord ?? "Legal status not recorded";
}

/**
 * The ward's Wait list card and its "Ready for next patient" mark. Marking ready tells the
 * coordinator, as a fact on Home; the coordinator still chooses and pulls by hand.
 */
export function WardWaitList({
  unit,
  embedded = false,
  readyOnly = false,
}: {
  unit: Unit;
  /** Inside the Referrals tab's "This ward's answers" card: no card of its own. */
  embedded?: boolean;
  /** Only the "Ready for next patient" mark, for an empty Referrals tab. */
  readyOnly?: boolean;
}) {
  const { movements, referrals, wardReferralInbox, patients, dispatch, rejections, admissions } = useWardFlowSelect(
    "movements",
    "referrals",
    "wardReferralInbox",
    "patients",
    "dispatch",
    "rejections",
    "admissions",
  );
  const now = useWardFlowClock();
  const nameFor = usePatientNameDisplay();
  const actors = useWardRecordActors();
  const actor = actors.find(
    (entry) => entry.role === "coordinator" || (entry.role === "ward" && entry.actingUnitId === unit.id),
  );
  const role = actor?.role === "ward" ? "ward" : "coordinator";
  const { run } = useUndoableStep({ dispatch, rejections, now, routeRole: role });
  const list = useMemo(
    () => wardWaitListEntries(movements, wardReferralInbox?.(unit.id) ?? [], unit.id),
    [movements, wardReferralInbox, unit.id],
  );
  const nextDischarge = nextDischargeWords(admissions, unit.id, now);
  const resolverState = useMemo(() => ({ patients, referrals, movements }), [patients, referrals, movements]);
  const mark = (cancel: boolean) => {
    if (!actor) return;
    run(
      {
        type: "MARK_WARD_READY_FOR_NEXT",
        role,
        now,
        unitId: unit.id,
        ...(actor.role === "ward" ? { actingUnitId: actor.actingUnitId } : {}),
        ...(cancel ? { cancel: true as const } : {}),
      },
      { success: cancel ? `${unit.name} no longer marked ready.` : `${unit.name} marked ready for next patient.` },
    );
  };
  const ready = unit.isClosed ? undefined : unit.readyForNextAt;
  const readyMark = (
    <span className={styles.readyMark} data-testid="ward-ready-for-next">
      {ready !== undefined ? (
        <>
          <span className={styles.readyLine}>
            <StatusGlyph tone="success" size={8} /> Ready for next patient since{" "}
            <b className={styles.mono}>{formatInstantWithDay(ready, now)}</b>
          </span>
          {actor ? (
            <Button variant="ghost" size="sm" onClick={() => mark(true)} data-testid="ward-ready-for-next-cancel">
              Cancel
            </Button>
          ) : null}
        </>
      ) : actor ? (
        <Button
          variant="sec"
          size="sm"
          disabledReason={unit.isClosed ? `${unit.name} is closed to admissions.` : undefined}
          onClick={() => mark(false)}
          data-testid="ward-ready-for-next-mark"
        >
          Ready for next patient
        </Button>
      ) : null}
    </span>
  );
  // Audit three #24 (28 Nov 2026): the Referrals tab's one empty state carries only the ready mark.
  if (readyOnly) return readyMark;
  return (
    <section
      className={cx(styles.card, embedded && styles.embedded)}
      aria-labelledby="ward-wait-list-heading"
      data-testid="ward-wait-list"
    >
      <div className={styles.head}>
        {/* Wave 4 (D-191, notes 3): "N Wait list · now", as the mock-up heads the group. */}
        <h3 className={styles.groupHead} id="ward-wait-list-heading">
          <b className={styles.n}>{list.length}</b> Wait list
          <WindowWord word="now" />
        </h3>
        {list.length > 0 ? (
          <span className={styles.note} data-testid="ward-wait-list-note">
            {/* 0.5 (approved 1 Dec 2026): when the queue may move on, from the stays' own plans. */}
            Oldest referral first, {nextDischarge}
          </span>
        ) : null}
        {readyMark}
      </div>
      {list.length === 0 ? (
        <p className={styles.empty}>Nobody is on this ward&rsquo;s wait list.</p>
      ) : (
        <table className={styles.table} aria-labelledby="ward-wait-list-heading">
          <thead>
            <tr>
              <th scope="col">Patient</th>
              <th scope="col">Legal status</th>
              <th scope="col" className={styles.end}>
                Waiting
              </th>
            </tr>
          </thead>
          <tbody>
            {list.map(({ id, since, movement, referral }) => {
              const who = resolveSubjectPatient(movement ?? referral, resolverState);
              const name = nameFor(who.formalName, who.umrn);
              const href = movement ? movementHref(movement.id) : who.patient ? patientHref(who.patient.id) : undefined;
              return (
                <tr key={id} data-testid={`ward-wait-list-row-${id}`}>
                  <th scope="row">
                    {href ? (
                      <Link href={href} className={styles.name}>
                        {name}
                      </Link>
                    ) : (
                      <span className={styles.name}>{name}</span>
                    )}
                    <span className={styles.sub}>
                      <span className={styles.mono}>{who.umrn}</span> ·{" "}
                      {movement ? `${movement.cohort} · ${movement.security}` : "Referral, no movement yet"}
                    </span>
                  </th>
                  <td>
                    {movement
                      ? legalAsRecorded(movement)
                      : referralRowLegalStatus(referral.intake?.legalStatus, who.patient?.legalStatus)}
                  </td>
                  <td className={styles.end}>
                    <b className={styles.mono}>
                      <Units>{splitDuration(Math.max(0, now - since))}</Units>
                    </b>
                    <span className={styles.sub}>since {formatInstantWithDay(since, now)}</span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </section>
  );
}
