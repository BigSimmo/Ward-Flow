import { byRecordOrder } from "@/components/ward-management/ward-record-order";
import { stayIsHeldUp } from "@/components/ward-management/ward-bed-availability";
import { durMinutes } from "@/components/wf";

import type { Admission } from "../ward-admissions";
import { dayOf, formatInstant, formatInstantWithDay, workingDayOf, type Instant } from "../ward-clock";
import type { BedRelease, Movement, Unit } from "../ward-model";
import { edById } from "../ward-sites";
import { outOfAreaLedger } from "../ward-referrals-out-of-area";
import { longStaySummaries, strandedFlags, strandedPromptText } from "../ward-stranded";
import { isWaitingInEd } from "../ward-ed-presence";
import { ED_ARRIVAL_NOT_RECORDED, edWaitStart, requestMadeAt } from "../ward-shared-figures";
import { closedBedsPastReview } from "../ward-bed-closure-review";
import { PULL_NO_LIMIT_RECORDED } from "../ward-bed-hold";
import type { BedMeetingAction, BedMeetingSubject } from "./bed-meeting-actions";

/**
 * BED MEETING AGENDA (smart features idea 5, 19 Oct 2026). Built from fixed rules over what is
 * already recorded, never typed: the longest ED waits, held beds soonest to run out, stranded
 * stays, people out of area, and the actions agreed last time. Read only.
 */
const DEFAULT_ITEMS_PER_SECTION = 5;

export type AgendaItem = {
  subject: BedMeetingSubject;
  record: Movement | Admission;
  /** The ward a ward-owned action would go to, if one is known. */
  unitId?: string;
  detail: string;
  /** V1-32: a one-chip form of `detail` for the row ("No date set"); the long form stays as the row's title. */
  shortDetail?: string;
  /** The one figure the meeting reads first (the wait, the time left), shown at the row's end. */
  value?: string;
  /** A word under the figure saying what it counts ("waiting", "left"). */
  caption?: string;
};

export type AgendaSection = { id: string; title: string; total: number; items: AgendaItem[] };

export type MeetingActionRow = { subject: BedMeetingSubject; record: Movement | Admission; action: BedMeetingAction };

export type MeetingActionSummary = {
  /** Marked done in the last day. */
  doneLastDay: number;
  overdue: MeetingActionRow[];
  open: MeetingActionRow[];
};

function edLine(edId: string | undefined): string {
  const name = edById(edId)?.name;
  return name ? `In ${name.replace(/ Emergency Department$/, " ED")}` : "In ED";
}

const movementSubject = (movement: Movement): BedMeetingSubject => ({ kind: "movement", id: movement.id });
const admissionSubject = (admission: Admission): BedMeetingSubject => ({ kind: "admission", id: admission.id });

export function bedMeetingAgenda(
  input: {
    movements: readonly Movement[];
    admissions: readonly Admission[];
    bedReleases: readonly BedRelease[];
    units: readonly Unit[];
  },
  now: Instant,
  /** How many people each list keeps. The agenda page keeps everyone and folds with Show more. */
  limit: number = DEFAULT_ITEMS_PER_SECTION,
): AgendaSection[] {
  const { movements, admissions, bedReleases, units } = input;
  const open = movements.filter((movement) => !movement.closure && movement.stage !== "arrived");

  const edWaits = open
    .filter(isWaitingInEd)
    // Item 2c (D-296): no recorded ED arrival sorts by when the bed request was made, never last.
    .sort((a, b) => edSortStart(a) - edSortStart(b) || byRecordOrder(a, b))
    .map((movement) => {
      const start = edWaitStart(movement);
      return {
        subject: movementSubject(movement),
        record: movement,
        ...(movement.acceptedUnitId !== undefined ? { unitId: movement.acceptedUnitId } : {}),
        // Polish (Josh, 3 Nov 2026): the wait is the row's figure, so the line names where they wait.
        // REG-134 (26 Dec 2026): somebody a ward has accepted, but with no bed pulled, says so.
        detail: `${edLine(movement.originEdId)}${movement.stage === "accepted_awaiting_bed" ? ", accepted, bed not pulled" : ""}`,
        // Item 2c (D-296): no recorded ED arrival shows the words, without the "waiting" caption, as a
        // pull with no limit recorded does.
        ...(start === undefined
          ? { value: ED_ARRIVAL_NOT_RECORDED }
          : { value: durMinutes(now - start), caption: "waiting" }),
      };
    });

  const holds = open
    // Every held bed, soonest to run out first: no invented cut-off decides which ones matter.
    // D-187 (F-46): a pull with no limit recorded is still a held bed; it comes last and says so.
    .filter((movement) => movement.stage === "pulled")
    .sort(
      (a, b) =>
        (a.pullExpiresAt ?? Number.POSITIVE_INFINITY) - (b.pullExpiresAt ?? Number.POSITIVE_INFINITY) ||
        a.id.localeCompare(b.id),
    )
    .map((movement) => {
      if (movement.pullExpiresAt === undefined)
        return {
          subject: movementSubject(movement),
          record: movement,
          ...(movement.acceptedUnitId !== undefined ? { unitId: movement.acceptedUnitId } : {}),
          detail: "Pulled bed",
          value: PULL_NO_LIMIT_RECORDED,
        };
      const left = movement.pullExpiresAt - now;
      return {
        subject: movementSubject(movement),
        record: movement,
        ...(movement.acceptedUnitId !== undefined ? { unitId: movement.acceptedUnitId } : {}),
        detail: left > 0 ? "Pulled bed" : `Pull expired ${durMinutes(-left)} ago`,
        value: left > 0 ? durMinutes(left) : "Expired",
        caption: left > 0 ? "left" : `${durMinutes(-left)} ago`,
      };
    });

  const admissionById = new Map(admissions.map((admission) => [admission.id, admission]));
  const summaryById = new Map(longStaySummaries(admissions, now, bedReleases).map((s) => [s.flag.admissionId, s]));
  const stranded = strandedFlags(admissions, now, bedReleases).flatMap((flag) => {
    const admission = admissionById.get(flag.admissionId);
    if (!admission) return [];
    return [
      {
        subject: admissionSubject(admission),
        record: admission,
        unitId: admission.unitId,
        // D-339 item 3: a held-up stay also says how far past its expected date it is and when the
        // escalation point falls, read from the summary the handover uses (D-329 wording).
        detail: [strandedPromptText(flag), heldUpTimingText(summaryById.get(flag.admissionId), now)]
          .filter((part) => part !== "")
          .join(" · "),
        shortDetail: strandedShortText(flag, summaryById.get(flag.admissionId)),
        value: `${flag.days} d`,
        caption: "in hospital",
      },
    ];
  });

  const discharges = dischargesTodayAndTomorrow(admissions, bedReleases, units, now).map((entry) => ({
    subject: admissionSubject(entry.admission),
    record: entry.admission,
    unitId: entry.admission.unitId,
    detail: entry.detail,
    value: entry.value,
    caption: entry.caption,
  }));

  const outOfArea = outOfAreaLedger([...admissions], [...units], now)
    .entries.sort((a, b) => b.sinceArrival - a.sinceArrival || a.admission.id.localeCompare(b.admission.id))
    .map((entry) => ({
      subject: admissionSubject(entry.admission),
      record: entry.admission,
      unitId: entry.admission.unitId,
      detail: entry.unit.name,
      value: durMinutes(entry.sinceArrival),
      caption: "away",
    }));

  return [
    { id: "ed-waits", title: "Longest ED waits", items: edWaits },
    { id: "holds", title: "Pulled beds, soonest to expire", items: holds },
    { id: "stranded", title: "Stranded stays", items: stranded },
    // D-339 item 5: after the first three lists, so the hero's three figures stay as they were.
    { id: "discharges", title: "Discharges today and tomorrow", items: discharges },
    { id: "out-of-area", title: "Out of area", items: outOfArea },
  ].map((section) => ({
    ...section,
    total: section.items.length,
    items: section.items.slice(0, limit),
  }));
}

/** Item 6 (10 Nov 2026): one bed still closed whose review time has passed. A bed, not a person. */
export type ClosedBedReviewItem = {
  unitId: string;
  wardName: string;
  bedNumber: number;
  closedAt: Instant;
  reviewAt: Instant;
};

/**
 * Item 6: "Closed beds past review", its own small section kind, since an agenda item is about a
 * person (`AgendaItem.record`). Wards in the neutral service-then-name order. A prompt only: the
 * ward reopens a bed on its own page.
 */
export function closedBedsReviewSection(
  units: readonly Unit[],
  now: Instant,
): { id: "closed-beds-review"; title: string; total: number; items: ClosedBedReviewItem[] } {
  const items = closedBedsPastReview(units, now).map(({ unit, mark }) => ({
    unitId: unit.id,
    wardName: unit.name,
    bedNumber: mark.bedNumber,
    closedAt: mark.at,
    reviewAt: mark.reviewAt!,
  }));
  return { id: "closed-beds-review", title: "Closed beds past review", total: items.length, items };
}

/** Every recorded action, where it stands now. Overdue is shown, never escalated. */
export function meetingActionSummary(
  movements: readonly Movement[],
  admissions: readonly Admission[],
  now: Instant,
): MeetingActionSummary {
  const rows: MeetingActionRow[] = [
    ...movements.flatMap((record) =>
      (record.meetingActions ?? []).map((action) => ({ subject: movementSubject(record), record, action })),
    ),
    ...admissions.flatMap((record) =>
      (record.meetingActions ?? []).map((action) => ({ subject: admissionSubject(record), record, action })),
    ),
  ];
  const notDone = rows.filter((row) => row.action.doneAt === undefined).sort((a, b) => a.action.dueAt - b.action.dueAt);
  return {
    doneLastDay: rows.filter((row) => row.action.doneAt !== undefined && now - row.action.doneAt <= 24 * 60).length,
    overdue: notDone.filter((row) => row.action.dueAt < now),
    open: notDone.filter((row) => row.action.dueAt >= now),
  };
}

/** The ED wait's sort key: the recorded ED arrival, or when the request was made (item 2c, D-296). */
function edSortStart(movement: Movement): Instant {
  return edWaitStart(movement) ?? requestMadeAt(movement);
}

/** V1-32: "No date set", "Date passed 24 h", "Held up: RACF / Aged care" in place of the long sentence. */
function strandedShortText(
  flag: ReturnType<typeof strandedFlags>[number],
  summary: ReturnType<typeof longStaySummaries>[number] | undefined,
): string {
  const parts: string[] = [];
  if (flag.reasons.includes("no-expected-date")) parts.push("No date set");
  if (flag.reasons.includes("date-passed")) {
    parts.push(summary?.hoursPastExpected === undefined ? "Date passed" : `Date passed ${summary.hoursPastExpected} h`);
  }
  // The same filtered hold `strandedFlags` reads: a same-day blocker is not a stranded reason.
  const held = flag.waitingOn;
  if (held !== null) parts.push(`Held up: ${held.replace(/^Awaiting /, "")}`);
  return parts.join(" · ");
}

/**
 * D-339 item 3: "Held up. Past expected date by 30 h · escalate from 2:00 pm". Empty when the stay has
 * no recorded expected date, because nothing is read that was not recorded. On-screen times read
 * am/pm (D-254); the escalation point is the ward's own expected date plus the registered hours.
 */
function heldUpTimingText(summary: ReturnType<typeof longStaySummaries>[number] | undefined, now: Instant): string {
  if (!summary || summary.escalationAt === undefined) return "";
  const parts: string[] = [];
  if (summary.hoursPastExpected !== undefined) parts.push(`Past expected date by ${summary.hoursPastExpected} h`);
  parts.push(
    summary.escalationReached
      ? `escalation point passed ${formatInstantWithDay(summary.escalationAt, now)}`
      : `escalate from ${formatInstantWithDay(summary.escalationAt, now)}`,
  );
  const text = parts.join(" · ");
  return stayIsHeldUp(summary) || summary.hoursPastExpected !== undefined ? `Held up. ${text}` : text;
}

export type DischargeAgendaEntry = { admission: Admission; detail: string; value: string; caption: string };

/** The calendar word beside a time, by days from today. */
const DAY_WORD: Record<number, string> = { [-1]: "yesterday", 0: "today", 1: "tomorrow" };

/**
 * D-339 item 5: stays whose expected discharge falls on today or tomorrow (the 7:00 am to
 * 7:00 am day, D-338 item 3, as the TV "Going out" panel counts it), by expected time, so today
 * comes before tomorrow and the most overdue lead (card 28, 26 Dec 2026). The caption is still the
 * calendar day, so a time reads true. The expected time is the open release's, when one is recorded,
 * else the stay's own date. A
 * "Held up" reason is shown as recorded: the ward's hold, else the D-101 delay reason of a
 * clinically ready person. Read only; nothing is inferred.
 */
export function dischargesTodayAndTomorrow(
  admissions: readonly Admission[],
  bedReleases: readonly BedRelease[],
  units: readonly Unit[],
  now: Instant,
): DischargeAgendaEntry[] {
  const today = workingDayOf(now);
  const unitOrder = new Map(units.map((unit, index) => [unit.id, index]));
  const unitName = new Map(units.map((unit) => [unit.id, unit.name]));
  const rows: { admission: Admission; expected: Instant; entry: DischargeAgendaEntry }[] = [];
  for (const admission of admissions) {
    if (admission.state !== "occupied") continue;
    const release = bedReleases.find((r) => r.admissionId === admission.id && r.state !== "discharged");
    const expected = release?.expectedAt ?? admission.expectedDischargeAt;
    if (expected === null || expected === undefined || !Number.isFinite(expected)) continue;
    const dayDifference = workingDayOf(expected) - today;
    if (dayDifference !== 0 && dayDifference !== 1) continue;
    const reason =
      release?.blocker ??
      admission.blockReason ??
      (admission.clinicallyReadySince != null ? (admission.delayedDischargeReason ?? null) : null);
    const ward = unitName.get(admission.unitId);
    rows.push({
      admission,
      expected,
      entry: {
        admission,
        detail: [ward, reason ? `Held up: ${reason}` : null].filter((part) => part).join(" · "),
        // Time and day apart, so the row fits a phone as the other agenda rows do.
        value: formatInstant(expected),
        caption: DAY_WORD[dayOf(expected) - dayOf(now)] ?? "",
      },
    });
  }
  rows.sort(
    (a, b) =>
      a.expected - b.expected ||
      (unitOrder.get(a.admission.unitId) ?? Number.MAX_SAFE_INTEGER) -
        (unitOrder.get(b.admission.unitId) ?? Number.MAX_SAFE_INTEGER) ||
      a.admission.id.localeCompare(b.admission.id),
  );
  return rows.map((row) => row.entry);
}
