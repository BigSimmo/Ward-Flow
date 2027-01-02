import type { Instant } from "@/components/ward-management/ward-clock";
import { isSyntheticReferralTimelineBase } from "@/components/ward-management/ward-referral-seed-time";

/**
 * Shifts a seeded Ward Flow state onto a different anchor, preserving every relative offset.
 *
 * WHY THIS EXISTS. The whole fixture is authored relative to `NOW_ANCHOR` (10:42), so a
 * demonstration opened at any other hour showed a board stuck at 10:42 — and, worse, seeded
 * discharge predictions read as already overdue after about forty-five minutes of a live session,
 * because the clock ticked forward while the fixture stayed where it was authored. Task 1 of the
 * truthfulness plan moves the demo clock to the real time of page load with "the seeded relative
 * offsets preserved so the fixture's shape is unchanged". Shifting every instant by one offset is
 * exactly that: durations, gaps, overdue-ness and ordering are all differences, and differences are
 * invariant under a shift.
 *
 * WHY THE SHIFT HAPPENS HERE AND NOT IN THE SEED FILES. Making `NOW_ANCHOR` itself read the wall
 * clock would re-anchor the seeds for free - and would make all 53 test files that read it
 * non-deterministic, with outcomes depending on the hour the suite happened to run. The seeds stay
 * authored against a fixed constant, the provider re-anchors what it hands the app, and the tests
 * keep the frozen night they were measured against. That is why `WardFlowProvider` applies this and
 * nothing else does.
 *
 * WHAT IT DELIBERATELY DOES NOT TOUCH. `clockOffsetMinutes` is a DURATION the user has added with
 * the advance-clock control, not a point in time, so shifting it would double-count. Durations are
 * already invariant. The rule is mechanical rather than a judgement: only the field names in
 * `INSTANT_FIELDS` move, and that set is pinned to the model's own type declarations by
 * `tests/ward-reanchor.test.ts`, which fails if a new `Instant` field appears in `ward-model.ts`
 * without being considered here. A missed field is the failure mode that matters: it would leave one
 * timestamp on the old anchor, silently, on a screen that a clinician reads as a data error rather
 * than a bug.
 */

/**
 * Every field name whose value is an `Instant` - a point on the synthetic day, as opposed to a
 * duration or a count. Kept as names rather than a typed walk because the state is a tree of plain
 * seeded objects and the shift is uniform; the guard test is what keeps the list honest.
 *
 * ⚠️ **"THE GUARD TEST KEEPS THIS HONEST" WAS TRUE OF ONE FILE AND FALSE OF THE OTHER, FOR MONTHS.**
 * `tests/ward-reanchor.test.ts` scanned `ward-model.ts` and nothing else, while `Admission` lives
 * in `ward-admissions.ts` — which `ward-model.ts` does not even import. So the guard was green and
 * blind: of the seven `Instant` fields on `Admission`, exactly ONE (`arrivedAt`) was in this set,
 * and six were silently left on the old anchor while `now` moved away from them.
 *
 * ⚠️ **THAT PRODUCED WRONG NUMBERS ON A CLINICAL SCREEN, NOT A LATENT RISK.** The offset is
 * `wallClockNow() - NOW_ANCHOR`, so it ranges from −642 to +797 minutes and is zero only during the
 * single minute of 10:42. `ward-board.tsx` computes "At an emergency department for N hours — the
 * bed is still theirs" from `now - awayAtEmergencyDepartmentSince`, and that field was unshifted:
 * somebody two hours in an ED read as fifteen hours in an evening session. `pulledAt` was the same
 * shape and also ordered the incoming list, so the ordering was wrong too.
 *
 * Measured against the real seed at a 500-minute offset before the fix: `arrivedAt` moved 500,
 * every other `Admission` instant moved 0.
 *
 * The fix is these names plus a guard that reads BOTH files — see that test. Adding a field to
 * either one now fails the guard rather than quietly producing a plausible wrong duration.
 */
export const INSTANT_FIELDS: ReadonlySet<string> = new Set([
  "flaggedAt",
  // D-339 item 3 (3 Dec 2026): the typed real time of a step entered late after an outage.
  "happenedAt",
  // Psychiatry review steps (`Movement.psychReview`) and a ward ready for its next patient
  // (`Unit.readyForNextAt`), 9 Nov 2026.
  "registrarSeenAt",
  "consultantSeenAt",
  "readyForNextAt",
  "auditCaptureStartedAt",
  // v10 pass 2: when Add patient created a record (`Patient.addedAt`).
  "addedAt",
  // PJ-02 (26 Dec 2026): when the sending ward recorded a transfer leaving.
  "sendingWardLeftAt",
  "acceptedAt",
  "waitlistedAt",
  "referredAt",
  "referralDecisionOpenedAt",
  // Stream A, 9 Oct 2026: a snooze's return time (inbox snooze history and its audit entry).
  "until",
  "arrivedAt",
  // 31 Oct 2026: when a bed release's discharge blocker was last recorded (site sign-off review).
  "blockerRecordedAt",
  "at",
  "pullExpiresAt",
  // Global alerts (10 Oct 2026): a Pull now's answer time and a ward's "bed ready at".
  "answerBy",
  "readyAt",
  // 2026-09-26, with `Movement.plannedMoveAt`: a planned move time must move with the demo clock.
  "plannedMoveAt",
  "cancelledAt",
  "collectedAt",
  // Item 9 (10 Nov 2026): a police or ambulance crew's typed times (`Movement.crew*At`).
  "crewArrivedAt",
  "crewHandedOverAt",
  "crewReleasedAt",
  /**
   * A notice's read-time. ⚠️ **NOTHING WRITES IT TODAY** — `Notice.readAt` is `undefined` until an
   * addressed viewer reads the notice, and the phase that raised notices deliberately built no read
   * affordance. So including it here changes nothing that can currently be observed, and a reader
   * must not take its presence as evidence the re-anchoring is exercised.
   *
   * 🔴 **It is here because the guard's question is about the MODEL's declaration, not about who
   * writes it.** The moment a read affordance lands, a `readAt` left out of this set would sit on
   * the old anchor while every other timestamp moved — in a feature whose whole purpose is telling
   * somebody something, a message read at a time that cannot be reconciled with the events around
   * it. Adding it now costs nothing and closes that before it can open.
   */
  "readAt",
  // Item 5 (9 Nov 2026): the day a stay was recorded clinically ready for discharge.
  "clinicallyReadySince",
  // D-333 item 2: the day a held-up discharge is to be chased by moves with its ready day.
  "delayedDischargeChaseBy",
  "delayedDischargeChasedAt",
  "confirmedAt",
  // Batch 4 item 25 (D-142): the ward's own last bed confirm, kept for its outage catch-up.
  "wardConfirmedAt",
  "dayFirstConfirmedAt",
  "decidedAt",
  "dueAt",
  "previousDueAt",
  "enRouteAt",
  "expectedAt",
  // Closing-the-loop package B (24 Oct 2026): the time a discharge plan change moved away from.
  "previousEstimatedAt",
  "previousExpectedAt",
  // Feature 6 (9 Nov 2026): the first expected discharge date on a stay's date trail.
  "firstExpectedAt",
  "expectedReturn",
  "formedAt",
  "formWrittenAt",
  "openedAt",
  "raisedAt",
  // Item 2 (D-296): when the bed request was made, now kept apart from the ED clock start `openedAt`.
  "requestedAt",
  // D-80: the discharge a ward copy's readmission flag points back to (`Movement.readmissionDischargedAt`).
  "readmissionDischargedAt",
  /**
   * FD-5's withdrawal time on a `ReferralAddressing` (O-17.11, 2026-09-12). ⚠️ **Found by this set's
   * own guard, not by remembering** — the field landed in `ward-model.ts` and the test went red
   * naming it, which is exactly the failure mode the set exists for.
   *
   * 🔴 **And it is the kind that would have been worst to miss.** A withdrawal sitting on the old
   * anchor would read as having happened up to thirteen hours away from the referral it belongs to —
   * a referral withdrawn, on screen, BEFORE it was raised. Nothing would go red; a clinician would
   * read a data error.
   */
  "withdrawnAt",
  // Closing-the-loop package A: a promised answer time and a next callback time on a commitment entry.
  "promisedFor",
  "nextCallbackAt",
  // ── `Admission`, in `ward-admissions.ts`. Absent until 2026-08-31 because the guard test never
  //    looked at that file; see this set's own comment for what each one was getting wrong.
  "pulledAt",
  "awayAtEmergencyDepartmentSince",
  "expectedDischargeAt",
  "dischargeDateSetAt",
  "dischargeConfirmedAt",
  "leftAt",
  // Feature 14 (9 Nov 2026): the weekend a discharge review tick belongs to moves with the clock.
  "weekendStart",
  // Item 4 (11 Nov 2026): the typed time the Chief Psychiatrist was notified (`Admission.chiefPsychiatristNotice`).
  "notifiedAt",
  // Nested one level down, inside `Admission.followUp`. `shift` recurses, so a name is still all
  // it takes — but a nested instant is exactly the kind this set loses track of, which is why it is
  // named here rather than left for the reader to notice.
  "recordedAt",
  // Care appointments, contact facts and checked paper dates move with the same anchor.
  "appointmentAt",
  "contactedAt",
  "writtenAt",
  // 2026-08-30, with `Referral.triagedAt`. Added because the guard test refused the commit
  // that introduced it, which is the whole point of that test: a triage instant left on the
  // old anchor would put a patient in the department for an extra day, beside a referral time
  // that had moved — and "18h in department" beside "40m since referral" reads as a data
  // error, not a bug, to the person looking at it.
  "triagedAt",
  "undoneAt",
  // 2026-09-07, with `Referral.inDepartmentAt`. Added because the guard refused the commit without
  // it — and the guard is right: an instant the model declares and this list omits stays on the OLD
  // anchor when the demo clock re-anchors, so one arrival time would disagree with every other
  // clock on the screen and nothing would go red. It is the same reason `triagedAt` is here.
  "inDepartmentAt",
  // Added with legal form and stop transport model fields
  "legalFormReceivedAt",
  "receivedAt",
  "stoppedAt",
  "clearedAt",
  "leftDepartmentAt",
  // LegalForm.reviewBy (4 Nov 2026): the review date typed from the paper form. It is a point on
  // the day, so it moves with every other instant when the demo clock re-anchors.
  "reviewBy",
  // 2026-09-17, with `CORRECT_LEGAL_FORM_RECEIPT`'s audit details on `ward-audit.ts`
  // (`AuditEvent["details"]["correctedReceivedAt"]`). It names the ORIGINAL receipt instant being
  // corrected away, so it must move with every other instant or the audit trail would show a
  // correction reaching back to a receipt time that disagrees with the rest of the re-anchored day.
  // LegalForm.continuedBy (Form 5B continuing 5A, 25 Sept 2026): when the continuation began and
  // when the continued form falls due. Both are points on the day.
  "startedAt",
  "continuedFormDueAt",
  "correctedReceivedAt",
  // Owner's third ruling, 2026-09-17: `TransportJob.estimatedAt`, the estimated time a person was
  // given when logging a phone-made transport booking. Left out here it would sit on the old
  // anchor while `openedAt`, `acceptedAt` and every other clock on the same movement moved — an
  // "estimated" time that reads as already passed, or hours ahead of the booking that produced it.
  "estimatedAt",
  "estimatedArrivalAt",
  // The latest edit to an arrival plan (`MovementArrivalDetails.updatedAt`, 20 Oct 2026).
  "updatedAt",
  "uploadedAt",
  "arrivalLateNotifiedAt",
  "openWarningAt",
  "dispatchedAt",
  "expiresAt",
  "extendedHoldAt",
  "wardRangAt",
  "stoodDownAt",
  // D-34: re-clearance resumes a paused movement at a point in time, never a duration.
  "resumedAt",
  // D-38: when an absence without leave was recorded. Its steps carry `at`, already listed above.
  "since",
  // D-38/D-40: when a community treatment order ended, on the order and on each earlier one.
  "endedAt",
  // Stream D, 9 Oct 2026: a planned admission's booked, changed, expected-arrival and arrival
  // times. Left out, a booking would sit on the old anchor and read as overdue or days away.
  "expectedArrivalAt",
  "bookedAt",
  "changedAt",
  "convertedAt",
  // D-60/D-64: when discharge criteria were set and when each was ticked met. Left out, seeded or
  // recorded criteria would sit on the old anchor and could read as lapsed in an offset demo.
  "setAt",
  "metAt",
  // The criteria status's derived lapse time. Never stored, but declared as an Instant beside them.
  "lapsesAt",
  // Closing-the-loop (package E): a home service return's request, answer and review day.
  "requestedAt",
  // Batch 3 items 21 and 23 (10 Nov 2026): when work was handed on, and a carer callback's
  // best-after time and when it was made (`handover/handover-work-events.ts`).
  "handedAt",
  "bestAfter",
  "madeAt",
  // Staff needed (feature 10): a request's shift start and when it was closed.
  "shiftStartAt",
  "closedAt",
  "answeredAt",
  "nextReviewAt",
  // WS-15: when a closed bed was reopened. The mark keeps it so a stay seated during the closure
  // stays put.
  "reopenedAt",
  // Item 6: when to look at a closed bed again, a prompt only.
  "reviewAt",
  // Item 13, tonight's intake window (`Unit.intakeWindow`), 10 Nov 2026. No other model field is a
  // numeric `from` or `to`, so naming them here moves only the window's two ends.
  "from",
  "to",
]);

/**
 * Returns a structurally identical copy with every `INSTANT_FIELDS` number moved by `offsetMinutes`.
 *
 * An offset of zero returns an equivalent copy rather than the original: the pinned path (tests,
 * deterministic renders) and the live path then differ only in the offset, never in whether a copy
 * was taken. A path that is only exercised when the offset is non-zero is a path no test runs.
 */
export function shiftInstants<T>(value: T, offsetMinutes: number): T {
  return shift(value, offsetMinutes) as T;
}

function shift(value: unknown, offsetMinutes: number, path: string[] = []): unknown {
  if (Array.isArray(value)) return value.map((entry) => shift(entry, offsetMinutes, path));
  if (value === null || typeof value !== "object") return value;

  const result: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    // Form targets are ISO strings; shift only these structured intake fields, never prose.
    const isoTarget =
      path.at(-2) === "intake" &&
      ((path.at(-1) === "medicalClearance" && key === "expectedAt") ||
        (path.at(-1) === "arrival" && key === "estimatedAt"));
    if (
      isoTarget &&
      isSyntheticReferralTimelineBase((value as Record<string, unknown>).syntheticTimelineBase) &&
      typeof entry === "string" &&
      offsetMinutes !== 0 &&
      Number.isFinite(Date.parse(entry))
    ) {
      // An offset that carries the date outside the representable range leaves the text as written
      // rather than throwing: the numeric instants beside it simply become large numbers.
      const moved = new Date(Date.parse(entry) + offsetMinutes * 60_000);
      if (Number.isFinite(moved.getTime())) {
        result[key] = moved.toISOString();
        continue;
      }
    }
    result[key] =
      INSTANT_FIELDS.has(key) && typeof entry === "number"
        ? ((entry + offsetMinutes) as Instant)
        : shift(entry, offsetMinutes, [...path, key]);
  }
  return result;
}
