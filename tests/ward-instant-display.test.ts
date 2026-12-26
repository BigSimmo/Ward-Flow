import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { stripSourceComments } from "./helpers/strip-source-comments";

const WARD_DIR = "src/components/ward-management";

/**
 * A bare clock face silently asserts TODAY, and this is the list of places allowed to make that
 * claim.
 *
 * WHY THIS EXISTS. `formatInstant` renders `14:00` whatever day the instant falls on - it wraps with
 * `((instant % 1440) + 1440) % 1440`. The wrap was never the whole defect: the defect is a display
 * making a claim about the day without checking it, so a patient who arrived three days ago reads as
 * this morning. `formatInstantWithDay(instant, now)` says the day out loud whenever it is not today,
 * and history surfaces were moved onto it on 2026-08-30.
 *
 * The sweep changed nothing visible, and that is exactly why this file exists. Every instant in the
 * current fixture falls on the opening day, so `formatInstantWithDay` returns the same bare clock
 * face everywhere and not one test moved. **A sweep no test can see is a sweep that silently
 * un-sweeps**, one helpful edit at a time, and nothing would go red.
 *
 * So the guard is on the CALL SITES rather than on rendered output: every remaining bare
 * `formatInstant` argument is named here with the reason it may assert today. A new one fails until
 * somebody decides which it is.
 */
const MAY_ASSERT_TODAY = new Map([
  [
    "receivedAt",
    'The bed meeting sheet\'s "As at" line (N-36, 26 Dec 2026): the full weekday and date of the same instant are printed straight after the time.',
  ],
  [
    "shell.now",
    'The printed page\'s own "Printed by" line (26 Dec 2026): the time is when the page is printed, and the full date is printed straight after it.',
  ],
  [
    "expected",
    'Bed meeting agenda, discharges today and tomorrow (D-339 item 5, 3 Dec 2026): the row only holds a stay expected out today or tomorrow, and its caption beside the time says which ("today" or "tomorrow").',
  ],
  [
    "hours * 60 + minutes",
    "Community team sample times (D-269, 19 Nov 2026): team-home, team-clinicians and community-screen-panels format fixed clock times of day (clinic hours, a sample call time) through the shared clock, so they read am/pm. The value is a minute of the day, never an instant on another day.",
  ],
  [
    "minuteOfDayFromClockText(preset.time",
    "Leave return preset chips (D-269, 19 Nov 2026): the chip formats a fixed clock time of day for its label, and a preset for the next day says Tomorrow in the same label.",
  ],
  [
    "position.typedEndAt",
    "Patient page legal document row (D-254, 16 Nov 2026): the bare face is used only when no board clock is known (now is 0), so no day can be said; with a clock it names the day.",
  ],
  [
    "row.followUpDueAt",
    'Community follow-up due (F-33, RC 2.3, 13 Nov 2026): demoEgressAt prints it only when relativeDay says the due time is today, after the words "Due today".',
  ],
  [
    "intake.from",
    "Tonight's intake window (item 13, 10 Nov 2026): the line or card heading says Tonight, and the event keeps the window inside one intake day.",
  ],
  [
    "intake.to",
    "Tonight's intake window (item 13): the closing end of the same window, read under the same Tonight label.",
  ],
  ["next.from", "Ward intake window control (item 13): the confirmation line ends with the word tonight."],
  ["next.to", "Ward intake window control (item 13): the closing end of the same line."],
  [
    "changedAt",
    "TV change mark (item 43, D-137): shows only while under 15 minutes old, so its clock face is today or the last minutes before midnight.",
  ],
  ["countedAt", "Count breakdown (item 5): the time the figure was counted, which is now."],
  [
    "lastNightStart",
    'Night shift first look (batch 3 item 11, 10 Nov 2026): the words say "Since last night at", which name the day; the instant is always the previous night shift\'s start.',
  ],
  [
    "expectedAt",
    "Weekend discharges (feature 14, 9 Nov 2026): the clock face follows perthDayLabel(expectedAt), which names the day.",
  ],
  [
    "byLane.tomorrow[0].expectedArrivalAt",
    "Capacity Planned moves (3 Nov 2026): the note sits inside the lane headed Tomorrow, and the lane only holds bookings due tomorrow.",
  ],
  [
    "planned.expectedArrivalAt",
    "Capacity Planned moves (3 Nov 2026): the row's time tile prints the day (Today, Tomorrow or the date) directly under the time.",
  ],
  [
    "exactAt",
    "Capacity planned move drawer (D-701): the booked arrival when its time is known. The drawer prints the day beside the time.",
  ],
  [
    "activeRecord.expectedDischargeAt",
    "Clock-only value for an HTML time input; its separately recorded date is preserved on save, and the visible departure display still names the day.",
  ],
  ["now", "the current instant - today by definition"],
  // Live walk (16 Nov 2026, item 13): minute-of-day settings and patterns, not instants, so they
  // name a time on every day and no day applies.
  ["minutesFromMidnight", "Settings morning bed numbers time: a daily setting, a minute of the day."],
  ["morningRollupDeadlineMinutes", "Ward morning bed numbers due time: the daily setting, a minute of the day."],
  [
    "configuredMinuteOfDay",
    "Reports pilot measures (WORDS-11, D-436): the configured daily bed-numbers deadline, a minute of the day rather than a point in history.",
  ],
  [
    "nonEmergencyOpensMinute",
    "Transport provider hours (item 126, D-491): the provider's fixed daily booking window, a minute of the day rather than a point in history.",
  ],
  ["nonEmergencyClosesMinute", "Transport provider hours: the closing end of the same fixed daily window."],
  [
    "hearingMinuteOfDay",
    "Legal forms hearings week (18 Dec 2026): a typed hearing time of day, shown beside its own written day (hearingDayWords), so the row still names the day.",
  ],
  ["quiet.start", "Alert quiet hours: a daily window the person chose, a minute of the day."],
  ["quiet.end", "Alert quiet hours: the closing end of the same daily window."],
  [
    "shift.startMinute",
    "The shift pattern's start (SHIFT_PATTERN): a minute of the day, said on the ward and Waiting.",
  ],
  ["shift.endMinute", "The shift pattern's end: the closing end of the same daily shift."],
  ["mod(minute", "On-call line hours: each line's daily window, a minute of the day wrapped past midnight."],
  [
    "at",
    "Patient Documents register (1 Nov 2026): moment() shows the bare clock only when dayOf(at) equals dayOf(now), and prefixes the Perth date on any other day, so the row still names the day.",
  ],
  ["liveNow", "the morning page's live view; the current instant under another name"],
  ["boardNow", "On-call page top (9 Nov 2026): the Live pill's age, the board's current instant under another name"],
  ["props.now", "Bed board page top (9 Nov 2026): the Live pill's age, the current instant passed down"],
  ["view.now", "Community page top (9 Nov 2026): the Live pill's age, the view's current instant"],
  [
    "network.asAt.now",
    "Executive capacity report (PR #1659): the report's own current instant, which a paused report holds; the Beds by ward card's clock sits under the hero pill that prints the same instant with its day, year and zone (formatSheetMoment).",
  ],
  ["MORNING_HANDOVER_MINUTES", "08:00 of the day being shown, a constant time of day rather than a point in history"],
  [
    "DAY_SHIFT_END_MINUTE",
    "the day shift's 15:00 end named as the handover time on the board and beds matrix, a constant time of day rather than a point in history",
  ],
  ["confirmedAt", "ward-freshness renders a capacity confirmation beside its own staleness figure"],
  ["unit.allocatable.confirmedAt", "STILL TO SWEEP - a capacity confirmed yesterday would read as this morning"],
  ["detail.allocatable.confirmedAt", "STILL TO SWEEP - same field, network detail panel"],
  ["release.expectedAt", "STILL TO SWEEP - an expected release can fall tomorrow"],
  [
    "min",
    'STILL TO SWEEP - patient pages\' clock() (patient-now-records.ts). It printed hours since day zero ("681:04", stress test F3, 14 Nov 2026); it now wraps the face. The cross-day lines the test saw (Accepted, Pull time limit, Cleared, Flags late, Runs to, Since) use formatInstantWithDay; the other callers still to move.',
  ],
  ["latestRefreshRequest.at", "STILL TO SWEEP - a refresh asked for yesterday reads as this morning"],
  ["legalForm.dueAt", "STILL TO SWEEP - needs `now` threaded into legalFormReadinessLine"],
  ["referral.localBedSought.at", "referral surface, owned by another session"],
  [
    "typedAt",
    "Legal times as typed (time audit D1, 13 Nov 2026): typedClockParts returns this clock face with its day (yesterday, tomorrow or the Perth date) whenever it is not today, and every caller shows both.",
  ],
  [
    "base.estimatedAt",
    'FLOW-15 (D-441 item 4, 14 Dec 2026): the CAD/ETA change box is prefilled with the booked clock time as editable text and compared with what is typed; the field\'s help line names the day ("Reads as Mon 2:40 pm") and a time already passed asks Today or tomorrow, so the form still says which day.',
  ],
  [
    "draft.base.estimatedAt",
    'FLOW-15 (D-441 item 4, 14 Dec 2026): the CAD/ETA change box is prefilled with the booked clock time as editable text and compared with what is typed; the field\'s help line names the day ("Reads as Mon 2:40 pm") and a time already passed asks Today or tomorrow, so the form still says which day.',
  ],
  [
    "job.estimatedAt",
    'FLOW-15 (D-441 item 4, 14 Dec 2026): the CAD/ETA change box is prefilled with the booked clock time as editable text and compared with what is typed; the field\'s help line names the day ("Reads as Mon 2:40 pm") and a time already passed asks Today or tomorrow, so the form still says which day.',
  ],
  [
    "record.estimatedAt",
    "Out of area This shift: the clock sits above departureDayLabel, which names the departure's day (Yesterday, Today, Tomorrow or a day count), so the row still names the day.",
  ],
  [
    "instant",
    'Reports: reportMoment prefixes reportDay ("Sat 10 Oct 10:42"), and the chronology\'s clockOrMissing sits under a day-group heading (reportDay) on desktop and phone, so the row still names the day.',
  ],
  [
    "addedAt",
    "Add patient phone list (11 Oct 2026): the bare clock is only compared with formatInstantWithDay's text to say Today or Yesterday in front of it; any other day returns formatInstantWithDay's text, so the row still names the day.",
  ],
  [
    "toldAt",
    "Support told shortcut (19 Oct 2026): the bare clock fills an HTML time input whose day is set beside it in the Day selector, which toldAgo fills in the same tap, so the saved record and its display still name the day.",
  ],
  [
    "closedAt",
    "Legal forms phone history (11 Oct 2026): the clock sits beside a time label taken from formatInstantWithDay (today, yesterday or the day), so the row still names the day.",
  ],
  [
    "row.occurredAt",
    "Patient chronology phone list (11 Oct 2026): every row sits under its day-group heading, so the row still names the day.",
  ],
  [
    "stepAt + UNDO_WINDOW_MINUTES",
    "Undo until (D-192 item 4, 13 Nov 2026): the time is at most five minutes after the step, and the message and row Undo are shown only until then, so the clock face always means the next few minutes.",
  ],
  [
    "stamped",
    'Print attribution (F-109, A14-23, 13 Nov 2026): the clock is followed by "board time" and the day words from formatInstantWithDay, so the line still names the day.',
  ],
  [
    "at.getUTCHours(",
    'Triage see-by time (item 13, 5 Dec 2026): the clock is always followed by "today" or "tomorrow", or preceded by the weekday and date, so it names the day.',
  ],
  [
    "start.getUTCHours(",
    "Triage see-by basis (item 13, 5 Dec 2026): the reviewed clock is shown bare only when the review was today; on any other day the weekday and date come first.",
  ],
  [
    "hour * 60 + minute",
    'Triage reviewed-time text (M18, item 13, 5 Dec 2026): the clock follows the full "DD/MM/YYYY" date in the same string, so it names the day.',
  ],
  [
    "selectedPatient.openedAtInstant",
    "Patient search Latest timeline: the clock sits in the time column and withDay adds the day from formatInstantWithDay to the event text beside it, so the row still names the day.",
  ],
]);

function walk(dir: string): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) found.push(...walk(full));
    else found.push(full);
  }
  return found;
}

function bareCallArguments(): string[] {
  const found: string[] = [];
  for (const file of walk(WARD_DIR).filter((name) => /\.tsx?$/.test(name))) {
    if (file.endsWith("ward-clock.ts")) continue;
    for (const match of readFileSync(file, "utf8").matchAll(/(?<!WithDay)\bformatInstant\(([^)]*)\)/g)) {
      found.push(match[1].trim());
    }
  }
  return found;
}

describe("nothing renders a bare clock face unless it is entitled to assert today", () => {
  it("knows what it is scanning, so it cannot pass by finding nothing", () => {
    // The canary. The assertion below passes by finding no unapproved argument, which reads
    // identically to a scan that matched no files or a regex that matched nothing at all.
    expect(bareCallArguments().length).toBeGreaterThan(15);
    expect(MAY_ASSERT_TODAY.size).toBeGreaterThan(10);
  });

  it("names every place still allowed to say a time without saying which day", () => {
    const unapproved = [...new Set(bareCallArguments())].filter((argument) => !MAY_ASSERT_TODAY.has(argument));

    expect(
      unapproved.sort(),
      "a new bare formatInstant call renders a clock face that ASSERTS today without checking. If " +
        "the instant can fall on another day, use formatInstantWithDay(instant, now). If it genuinely " +
        "cannot, add it to MAY_ASSERT_TODAY with the reason - which is a decision rather than a " +
        "formality, because the entries marked STILL TO SWEEP are exactly the ones somebody once " +
        "thought were safe.",
    ).toEqual([]);
  });

  it("keeps the swept surfaces swept, counting calls rather than mentions", () => {
    /*
     * The other direction, and its first draft was itself a check that could barely fail: it asserted
     * the file CONTAINED the string "formatInstantWithDay", which an unused import satisfies. Proved
     * by mutation - reverting the escalation board to a bare clock face left this green, because the
     * import line survived the edit. Counting CALLS is the property; mentioning the helper is not.
     *
     * These five files render history, and every instant in the fixture falls on the opening day, so
     * nothing here would go red from rendered output if a helpful edit put `formatInstant` back.
     */
    const swept = [
      "movements/movement-workspace-derivations.ts",
      "movements/movement-workspace-cockpit.tsx",
      // Governance no longer renders the change-audit history on this screen. The remaining
      // clock in ward-management-modes.tsx is formatInstant(now), which is today by definition.
      "coordinator/shortlist-panel.tsx",
      "ward/ward-screen.tsx",
    ];
    for (const file of swept) {
      const source = readFileSync(join(WARD_DIR, file), "utf8");
      // Counted with a plain split rather than a regex: the first attempt at this line carried a
      // literal 0x08 backspace byte where a word boundary was intended, so it matched nothing and
      // reported every swept file as unswept. An escape that silently becomes a control character
      // is invisible in every diff and every review.
      //
      // Comments are stripped FIRST. Proved by mutation on 2026-09-04: with the real call in
      // escalation-board.tsx removed (a bare `formatInstant`, no day awareness) and replaced by
      // nothing but a line comment reading `// formatInstantWithDay(`, the un-stripped split count
      // still hit 1 and this assertion went green with zero real calls in the file. Counting calls
      // in raw source text still counts a comment quoting the call - stripping first is what makes
      // "counting calls rather than mentions" true rather than aspirational.
      //
      // Known narrow gap, not closed: `stripSourceComments` strips a line comment only when the
      // line begins with `//` (see that helper's own doc comment), so a TRAILING
      // `formatInstantWithDay(...) // some note` keeps its call counted correctly, but a bare
      // trailing `// formatInstantWithDay(` appended after real code on the same line would survive
      // stripping and could still inflate the count. None of the five swept files do this today;
      // widening the helper's line-comment rule is out of scope here (it is deliberately narrow to
      // avoid eating a `//` inside a URL or regex) - flagging the shape rather than closing it.
      // Narrowed, not closed: a TRAILING `//` comment still survives stripping.
      // Pinned executably in tests/ward-guard-comment-blindness.test.ts (CHARACTERISATION).
      const dayAware = stripSourceComments(source).split("formatInstantWithDay(").length - 1;
      expect(
        dayAware,
        `${file} renders history and no longer calls formatInstantWithDay. An entry from another ` +
          `day must say so rather than reading as this morning - and an import alone does not count, ` +
          `which is how the first version of this assertion passed a mutation it should have caught.`,
      ).toBeGreaterThan(0);
    }
  });
});
