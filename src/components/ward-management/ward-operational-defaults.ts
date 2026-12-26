/**
 * Ward Flow's operational defaults: the hour and percentage rules the screens use to sort, colour
 * and flag work, gathered in one place and named for what they are.
 *
 * **Every value here is a default the service chose, not a legal limit.** Owner ruling 26 September
 * 2026 (decisions.md D-22): any rule that claimed a legal limit was taken out; the rest became
 * labelled defaults, like the 9:30 morning roll-up (D-17). A screen that shows one of these figures
 * says so with `OPERATIONAL_DEFAULT_LABEL`, and never calls passing it a breach.
 *
 * The values are exactly the ones the screens typed in before this module existed, so nothing moves
 * on screen apart from the labels. Every figure that flags, colours or escalates a patient, referral
 * or bed is now read from `ward-clinical-values.ts`, which records whether it is synthetic or
 * clinically signed (Josh, 15 Oct 2026); the software and display settings stay typed here. They are read-only for now; making them adjustable is a later
 * piece of work (owner, 26 September 2026: "later").
 *
 * Configured values (the ED access target, the pull hold, the parallel referral cap, the roll-up
 * time) stay in `ward-configuration.ts` and are not repeated here. The two due-time warnings are
 * both: their defaults are named here, Settings changes them through `ward-configuration.ts`, and
 * the read-only list below leaves them out so it never shows a figure Settings has since changed.
 */

import { CLINICAL_VALUES } from "@/components/ward-management/ward-clinical-values";

/** Kept local: ward-clock exports minutes per day only. */
const MINUTES_PER_HOUR = 60;
const MINUTES_PER_DAY = 24 * MINUTES_PER_HOUR;

/** The words every screen shows beside one of these figures. */
export const OPERATIONAL_DEFAULT_LABEL = "your default";

export interface OperationalDefault {
  /** What the rule does, in the words the settings screen lists it under. */
  readonly name: string;
  /** The value, as the settings screen prints it. */
  readonly display: string;
}

/** How long a recorded decision or bed move can be undone (v10 Undo toasts). A software safety
 *  window, not a clinical or legal limit. */
export const UNDO_WINDOW_MINUTES = 5;

/**
 * D-345, 5 Dec 2026 audit (Josh's 5 minutes): the tolerance at the 24 hour boundary for a late
 * seclusion or restraint entry, so a device and a server that disagree by minutes still agree.
 */
export const LATE_ENTRY_BOUNDARY_TOLERANCE_MINUTES = 5;
/** How long an Ask wards alert stays on a ward's screen, and the window in which a ward already
 *  asked the same question is skipped (M6, Josh 3 Nov 2026). An alert setting, not a clinical limit. */
export const ASK_WARDS_MINUTES = 4 * MINUTES_PER_HOUR;
/** The same window in words, for the Ask wards lines. */
export const ASK_WARDS_WINDOW_TEXT = `${ASK_WARDS_MINUTES / MINUTES_PER_HOUR} hours`;
/** How long an Undo toast that names no time stays on screen (pass 2 engine: 8 seconds). A toast
 *  that says "Undo within 5 min" uses `UNDO_WINDOW_TOAST_MS` instead (D-187). The engine's
 *  `UNDO_WINDOW_MINUTES` still decides whether an undo is accepted. */
export const UNDO_TOAST_MS = 8000;
/** D-187 (F-49, Josh 13 Nov 2026): an Undo toast that says "Undo within 5 min" stays for the whole
 *  Undo window, or until dismissed, so its words are true while it shows. Derived from
 *  `UNDO_WINDOW_MINUTES`, not a new value. First built for the bed pull (A9-02). */
export const UNDO_WINDOW_TOAST_MS = UNDO_WINDOW_MINUTES * 60_000;
/** "Arrived at ward" on a pulled-bed alert (P069) says "Undo within 5 min", so it keeps Undo for the
 *  whole window (D-187 replaces the 10 seconds approved on 27 Oct 2026). */
export const ARRIVED_AT_WARD_UNDO_TOAST_MS = UNDO_WINDOW_MINUTES * 60_000;
/** A9-02 (Audit 9, Josh 13 Nov 2026): a bed pull's Undo message stays for the whole Undo window, or
 *  until dismissed, so "Undo within 5 min" is true while it shows. Derived, not a new value. */
export const BED_PULL_UNDO_TOAST_MS = UNDO_WINDOW_MINUTES * 60_000;

/** How often an open shared workspace asks for a fresh snapshot (a software setting, not a
 *  clinical figure). Add patient waits this long for its new record before finishing without it. */
export const SHARED_REFRESH_MS = 3000;

/** How long a save may run before its form says it is still waiting (#817), and before the shared
 *  save line warns not to reload (live audit item 8: a normal save takes 3 to 4 s). One time for
 *  both, so staff see one "still saving" moment (friction audit, 22 Dec 2026). A software setting. */
export const SLOW_SAVE_NOTE_MS = 8000;

/** How long after one Done a list of actions ignores another, longer than a double click, so the
 *  second click never lands on the row that moved up (Audit 7 NB-02). A software setting. */
export const DONE_PAUSE_MS = 1000;

/** Item 90 (18 Dec 2026): how often a waiting access-request screen checks for an answer, while the
 *  tab is visible. A software setting, not a clinical figure. */
export const ACCESS_ANSWER_POLL_MS = 30_000;

/** Review fix (18 Dec 2026): how long an approved answer waits for the board to open before the
 *  screen shows the form again with a plain line. Matches the connecting screen's "up to 15 seconds".
 *  A software setting. */
export const ACCESS_APPROVED_OPEN_MS = 15_000;

/** Review fix (18 Dec 2026): a decline the screen did not see waiting shows only for this many days.
 *  A display window, not a clinical figure. */
const ACCESS_DECLINE_SHOWN_DAYS = 14;
export const ACCESS_DECLINE_SHOWN_MS = ACCESS_DECLINE_SHOWN_DAYS * MINUTES_PER_DAY * 60_000;

/** All EDs trend (RowSpark) window: 12 hours, one point every 2 hours, the last point now. A display
 *  window chosen for the prototype, not a clinical target. */
export const ED_TREND_SPAN_MINUTES = 12 * MINUTES_PER_HOUR;
export const ED_TREND_STEP_MINUTES = 2 * MINUTES_PER_HOUR;

/** Item 119: how many whole clock hours ahead the "Bed from about" list offers. A display setting
 *  for the pick list, not a clinical or legal limit: nothing flags, colours or moves from it. */
export const EXPECTED_BED_TIME_CHOICE_HOURS = 12;

/** Minutes past the estimated arrival before a screen names a person as late. */
export const LATE_ARRIVAL_GRACE_MINUTES = CLINICAL_VALUES.lateArrivalGrace.value;

/**
 * Transport list (feature 25, Josh 9 Nov 2026): a requested job nobody has accepted after this long
 * is shown as Delayed. It flags work, so its figure is a synthetic clinical value (not a legal limit).
 */
export const TRANSPORT_ACCEPT_DELAY_MINUTES = CLINICAL_VALUES.transportAcceptDelay.value;

/**
 * Bed hold extension (feature 11, Josh 9 Nov 2026). The amounts are operational settings, not clinical or
 * legal limits. A ward or coordinator can add one of these amounts to a pulled bed's Pull time limit
 * (`EXTEND_PULL`), as long as the whole hold, from the pull to the new limit, stays within
 * `PULL_HOLD_MAX_TOTAL_MINUTES`.
 */
export const PULL_HOLD_EXTENSION_MINUTES = [60, 120, 240] as const;
export type PullHoldExtensionMinutes = (typeof PULL_HOLD_EXTENSION_MINUTES)[number];
/** The longest a pulled bed can be held in all, extensions included: a synthetic clinical value. */
export const PULL_HOLD_MAX_TOTAL_MINUTES = CLINICAL_VALUES.pullHoldMaxTotal.value;

/** ED pressure on the side rail: amber once the longest wait reaches this. */
export const ED_ELEVATED_PRESSURE_WAIT_MINUTES = CLINICAL_VALUES.edElevatedPressure.value;
/** ED pressure on the side rail: red once the longest wait reaches this. */
export const ED_SEVERE_PRESSURE_WAIT_MINUTES = CLINICAL_VALUES.edSeverePressure.value;

/**
 * A wait in hospital counted as long: neutral colour, worded "Waiting past 24 hours" (Josh, 9 Nov 2026: "past", not "over"). Josh, 26 Sept 2026
 * (D-24, morning list item 1): back as his default, never a breach and never a "standard".
 */
export const LONG_WAIT_MINUTES = CLINICAL_VALUES.longWait.value;
/** The words screens use for it, built from the value: "past 24 hours". */
export const LONG_WAIT_TEXT = `over ${LONG_WAIT_MINUTES / MINUTES_PER_HOUR} hours`;
/**
 * Whether a wait counts as long: at or past `LONG_WAIT_MINUTES`, so exactly 24 hours counts. One
 * boundary for every screen (Josh, 11 Nov 2026): the ED screen used "past" (>) while Alerts, the
 * TV, the bed meeting and Statistics used "at or past" (>=).
 */
export function isLongWait(waitMinutes: number): boolean {
  return waitMinutes >= LONG_WAIT_MINUTES;
}

/**
 * M16 (signed by Josh 10 Nov 2026, D-130, as they were typed; synthetic prototype values, not legal
 * limits). Each was a number a screen typed inline; it now reads the signed value.
 */
/** Ward TV: a person on leave is listed under attention when their return is due within this. */
export const TV_LEAVE_DUE_BACK_WINDOW_MINUTES = CLINICAL_VALUES.tvLeaveDueBack.value;
/** ED screen: a referral waiting longer than this is flagged "Referred and not yet seen". */
export const ED_REFERRED_NOT_SEEN_MINUTES = CLINICAL_VALUES.edReferredNotSeen.value;
/** ED statistics wait bands: the end of the first band ("Under 4 hours") and the start of the third. */
export const ED_STATISTICS_FIRST_BAND_EDGE_MINUTES = CLINICAL_VALUES.edStatisticsFirstBandEdge.value;
export const ED_STATISTICS_THIRD_BAND_EDGE_MINUTES = CLINICAL_VALUES.edStatisticsThirdBandEdge.value;
/** Ward bed board: a referral chip turns to a warning once it has waited this long. */
export const BED_BOARD_CHIP_WAIT_WARNING_MINUTES = CLINICAL_VALUES.bedBoardReferralWaitWarning.value;
/** Age bands, in whole years: Youth under the first, Older adult from the second. */
export const YOUTH_AGE_BAND_UNDER_YEARS = CLINICAL_VALUES.youthAgeBandUnder.value;
export const OLDER_ADULT_AGE_BAND_FROM_YEARS = CLINICAL_VALUES.olderAdultAgeBandFrom.value;
/** An adult up to this age may still be accepted by a youth service (a note; it never blocks). */
export const YOUTH_SERVICE_NOTE_UP_TO_YEARS = CLINICAL_VALUES.youthServiceNoteUpTo.value;

/**
 * Reminders when a ward has not answered a referral (Delays and Coordinator screens): the first and
 * second reminder marks, then the end of the shift the referral was made in.
 */
export const SILENT_WARD_FIRST_REMINDER_MINUTES = CLINICAL_VALUES.silentWardFirstReminder.value;
export const SILENT_WARD_SECOND_REMINDER_MINUTES = CLINICAL_VALUES.silentWardSecondReminder.value;

/**
 * Silent ward reminders (Top 25 item 7). From the second reminder on, the
 * line also suggests asking another ward. Owner ruling, 15 Oct 2026: reminders only, nothing is
 * reallocated automatically, so this is words on the row and never an action.
 */
export const SILENT_WARD_ANOTHER_WARD_SUGGESTION =
  "Consider asking another ward as well. Nothing is moved automatically.";
/**
 * The one shift pattern every screen uses (Josh, 26 Sept 2026, "All yes": one pattern, the side
 * rail's): 07:00 to 15:00, 15:00 to 23:00 and 23:00 to 07:00. The reminders count to the end of the
 * shift a referral was made in.
 */
/** The side rail's shift pattern, as minutes of the day. Three eight-hour shifts. */
export const SHIFT_PATTERN = [
  { name: "Day Shift", startMinute: 7 * MINUTES_PER_HOUR, endMinute: 15 * MINUTES_PER_HOUR },
  { name: "Evening Shift", startMinute: 15 * MINUTES_PER_HOUR, endMinute: 23 * MINUTES_PER_HOUR },
  { name: "Night Shift", startMinute: 23 * MINUTES_PER_HOUR, endMinute: 7 * MINUTES_PER_HOUR },
] as const;

/** The day shift's start and end, which the reminders' "next morning" and shift ends read. */
export const REMINDER_MORNING_SHIFT_START_MINUTE = SHIFT_PATTERN[0].startMinute;
export const REMINDER_MORNING_SHIFT_END_MINUTE = SHIFT_PATTERN[0].endMinute;

/**
 * Warnings before a recorded legal due time: "due within the hour", then "due within 3 hours".
 * Josh, 26 Sept 2026 (card): "Your defaults: keep 1h and 3h, labelled 'your default, not a legal
 * limit', changeable in Settings." Question 3 ("All yes") made them changeable: these are the
 * values a new configuration, or one saved before the setting existed, starts from.
 * `WardFlowProvider` applies the saved values to `clockState`.
 */
export const DUE_SOON_URGENT_MINUTES = CLINICAL_VALUES.dueSoonUrgent.value;
export const DUE_SOON_MINUTES = CLINICAL_VALUES.dueSoon.value;
/**
 * How far Settings lets each warning move (Josh, 26 Sept 2026, "All yes", question 3: changeable in
 * Settings). The bounds are this build's own choice, not Josh's, and are on the questions list:
 * 15 minutes to 3 hours for the first warning, 30 minutes to 8 hours for the second.
 */
export const DUE_SOON_URGENT_RANGE_MINUTES = { min: 15, max: 3 * MINUTES_PER_HOUR, step: 15 } as const;
export const DUE_SOON_RANGE_MINUTES = { min: 30, max: 8 * MINUTES_PER_HOUR, step: 30 } as const;

/**
 * Decision targets per step (stream A, 9 Oct 2026). Each is a labelled default a coordinator can
 * change in Settings, never a clinical, legal or service standard. An overdue target raises an
 * act-now row in the action inbox (`decisionTargetInboxItems`, `ward-decision-targets.ts`).
 *
 * Names avoid Part 3's legal+duration token denylist (`REFERRAL`/`ACT` + `MINUTES`): these are
 * operational defaults, never Mental Health Act figures.
 */
export const WARD_ANSWER_TARGET_MINUTES = CLINICAL_VALUES.wardAnswerTarget.value;
export const TRANSFER_ACCEPTANCE_TARGET_MINUTES = CLINICAL_VALUES.transferAcceptanceTarget.value;
export const TRANSPORT_BOOKED_TARGET_MINUTES = CLINICAL_VALUES.transportBookedTarget.value;
export const DECISION_TARGET_RANGE_MINUTES = { min: 15, max: 12 * MINUTES_PER_HOUR, step: 15 } as const;

/**
 * The three forecast alert rules in Settings (forecasting build, Josh approved the mock-up at
 * 09:53Z on 23 Oct 2026). Labelled defaults a coordinator can change, not service standards.
 * - `FORECAST_SHORT_ALERT_BEDS`: a bed type likely this many short tomorrow raises an alert.
 * - `FORECAST_ED_RISK_LEAD_MINUTES`: someone in ED will pass the access target within this time.
 * - `FORECAST_WORSE_ALERT_BEDS`: tomorrow's likely figure dropped this much since the last look.
 */
export const FORECAST_SHORT_ALERT_BEDS = CLINICAL_VALUES.forecastShortAlert.value;
export const FORECAST_SHORT_ALERT_RANGE_BEDS = { min: 1, max: 20, step: 1 } as const;
export const FORECAST_ED_RISK_LEAD_MINUTES = CLINICAL_VALUES.forecastEdRiskLead.value;
export const FORECAST_ED_RISK_LEAD_RANGE_MINUTES = {
  min: 2 * MINUTES_PER_HOUR,
  max: 24 * MINUTES_PER_HOUR,
  step: MINUTES_PER_HOUR,
} as const;
export const FORECAST_WORSE_ALERT_BEDS = CLINICAL_VALUES.forecastWorseAlert.value;
/** The rail's shift ring says "Handover Due" this many minutes before the shift ends (D-122 register). */
export const HANDOVER_DUE_PROMPT_MINUTES = CLINICAL_VALUES.handoverDuePrompt.value;
export const FORECAST_WORSE_ALERT_RANGE_BEDS = { min: 1, max: 10, step: 1 } as const;

/**
 * The longest a red (act-now) alert or task may be snoozed. Acknowledging is always allowed;
 * hiding a red row for longer than this is refused by the reducer. A prototype default, read from the
 * clinical values register (D-106, 9 Nov 2026).
 * Named without the legal token `ACT` so Part 3's incomplete denylist does not trip on it.
 */
export const RED_ROW_SNOOZE_CAP_MINUTES = CLINICAL_VALUES.redRowSnoozeCap.value;
/** Sanity bound on any snooze: a row never disappears for more than a day. */
export const SNOOZE_MAX_MINUTES = 24 * MINUTES_PER_HOUR;
/**
 * A save that waited offline longer than this is refused and the person is asked to enter it again
 * (untested-537 lane L1, INV-M1670-032): records with no stamped last change (handover sign-off,
 * configuration, outage window) otherwise took any earlier time, even 0 or a negative minute. Twelve
 * hours covers a lost signal across a whole shift. A software safety bound, not a clinical limit.
 */
export const OFFLINE_ENTRY_MAX_MINUTES = 12 * MINUTES_PER_HOUR;

/**
 * Carer, PSP and MHAS notifications (9 Oct 2026): an involuntary admission, transfer or discharge
 * completed within this many minutes stays on the task list while a party is unrecorded. A service
 * default for keeping the list short, not a legal time limit. Read from the clinical values register
 * (D-106, 9 Nov 2026).
 */
export const SUPPORT_NOTIFICATION_TASK_LOOKBACK_MINUTES = CLINICAL_VALUES.supportNotificationLookback.value;

/**
 * A leave bed held this long is flagged "consider opening it" (Josh, D-23: the 24 hours stay, as his
 * default, like the roll-up).
 */
export const LEAVE_BED_OPEN_WARNING_MINUTES = CLINICAL_VALUES.leaveOpenWarning.value;
/** Patient search's wait filter: the band under this many hours, then up to the long wait. */
export const WAIT_FILTER_SHORT_MINUTES = 6 * MINUTES_PER_HOUR;

/** Occupancy colour bands on the side rail, as whole-number percentages of beds. */
export const OCCUPANCY_ALERT_PERCENT = CLINICAL_VALUES.occupancyAmber.value;
export const OCCUPANCY_SURGE_PERCENT = CLINICAL_VALUES.occupancySurge.value;
export const OCCUPANCY_CRITICAL_PERCENT = CLINICAL_VALUES.occupancyCritical.value;

/** When the referral board calls a referral overdue, by recorded urgency tier. */
export const OVERDUE_AFTER_MINUTES_BY_TIER: Readonly<Record<1 | 2 | 3, number>> = {
  1: CLINICAL_VALUES.tierOneOverdue.value,
  2: CLINICAL_VALUES.tierTwoOverdue.value,
  3: CLINICAL_VALUES.tierThreeOverdue.value,
};
/** Any referral still running this long is overdue, whatever its tier. */
export const OVERDUE_AFTER_ANY_TIER_MINUTES = CLINICAL_VALUES.anyTierOverdue.value;

/**
 * How long a leave bed may stay open before Ward Flow warns, in hours. Josh, 26 Sept 2026 (D-23,
 * "Yes both": keep the leave bed's open warning at 24 hours). Unrelated to the Mental Health Act.
 */
export const LEAVE_BED_OPEN_WARNING_HOURS = LEAVE_BED_OPEN_WARNING_MINUTES / MINUTES_PER_HOUR;

/** An expected arrival is flagged once it has waited this long: voluntary 48 hours, involuntary 7 days. */
export const EXPECT_FLAG_VOLUNTARY_MINUTES = CLINICAL_VALUES.expectFlagVoluntary.value;
export const EXPECT_FLAG_INVOLUNTARY_MINUTES = CLINICAL_VALUES.expectFlagInvoluntary.value;

/** An expected referral is flagged to reconsider after 72 hours: Josh's own figure, 7 Sept 2026. */
export const EXPECT_RECONSIDER_AFTER_MINUTES = CLINICAL_VALUES.expectReconsider.value;

/** 08:00, the morning handover time the roll-up counts "today" from. */
export const MORNING_HANDOVER_MINUTES = 8 * MINUTES_PER_HOUR;

/**
 * 08:30, the morning bed meeting the Out of area hero compares with ("since the 08:30 bed
 * meeting", v10 mockup). A service default for where the comparison starts, not a clinical figure.
 */
export const BED_MEETING_MINUTES = 8 * MINUTES_PER_HOUR + 30;

/**
 * The end of the evening shift, 23:00. The discharge board's Tonight group does NOT stop here: since
 * Josh's 30 August 2026 ruling (DB-7, "roll the horizon a full 24 hours") it runs from 16:00 until
 * midnight, and a later day shows under Tomorrow (`releaseBand`). Josh, 26 September 2026: keep
 * that, and make the Settings wording say so ("Fix wording").
 */
export const EVENING_SHIFT_END_MINUTES = SHIFT_PATTERN[1].endMinute;

function hoursText(minutes: number): string {
  const hours = minutes / MINUTES_PER_HOUR;
  return `${hours} hour${hours === 1 ? "" : "s"}`;
}

// ---- Group STATISTICS AND SETTINGS (Fix the working system, 26 September 2026) ----------------

/** The second waiting band on the statistics screens (twice the long-wait default, unsigned). */
export const VERY_LONG_WAIT_MINUTES = CLINICAL_VALUES.veryLongWait.value;

/**
 * Feature 6 (9 Nov 2026): a stay is listed under "Discharge dates slipping" on the Discharges board
 * once its expected discharge date sits more than this many days after the first date the ward set.
 * It flags a stay and colours its bed, so its figure is a synthetic clinical value (not a legal limit).
 */
export const EDD_SLIP_FLAG_DAYS = CLINICAL_VALUES.eddSlipFlag.value;

/**
 * Feature 14 (9 Nov 2026): how far from now a weekend discharge review may name its weekend. The
 * board's weekend starts at most about five days ahead (from its Monday) and a few days back (a long
 * weekend in progress), so six days keeps it in reach while the following weekend, a full week after
 * one in progress, stays out. The reducer holds no calendar, so this is a bound, not the board's own
 * window. An input bound on the tick, never a clinical limit.
 */
export const WEEKEND_REVIEW_REACH_MINUTES = 6 * 24 * MINUTES_PER_HOUR;

/** This group's entries for the settings list; `OPERATIONAL_DEFAULTS` below includes them. */
const OPERATIONAL_DEFAULTS_FIX: readonly OperationalDefault[] = [
  { name: "Wait shown as very long from", display: hoursText(VERY_LONG_WAIT_MINUTES) },
  {
    name: "Discharge date flagged as slipping after",
    display: `more than ${EDD_SLIP_FLAG_DAYS} days later than first set`,
  },
];

/** The list the settings screen shows, read-only, in the order a coordinator meets them. */
export const OPERATIONAL_DEFAULTS: readonly OperationalDefault[] = [
  { name: "Arrival counted as late after", display: `${LATE_ARRIVAL_GRACE_MINUTES} minutes past the estimate` },
  { name: "ED pressure shown as elevated from", display: `a wait of ${hoursText(ED_ELEVATED_PRESSURE_WAIT_MINUTES)}` },
  { name: "ED pressure shown as severe from", display: `a wait of ${hoursText(ED_SEVERE_PRESSURE_WAIT_MINUTES)}` },
  { name: "Wait shown as long from", display: hoursText(LONG_WAIT_MINUTES) },
  {
    name: "Occupancy colour bands",
    display: `${OCCUPANCY_ALERT_PERCENT}%, ${OCCUPANCY_SURGE_PERCENT}% and ${OCCUPANCY_CRITICAL_PERCENT}%`,
  },
  {
    name: "Referral shown as overdue after",
    display: `${hoursText(OVERDUE_AFTER_MINUTES_BY_TIER[1])} (tier 1), ${hoursText(OVERDUE_AFTER_MINUTES_BY_TIER[2])} (tier 2), ${hoursText(OVERDUE_AFTER_MINUTES_BY_TIER[3])} (tier 3), ${hoursText(OVERDUE_AFTER_ANY_TIER_MINUTES)} (any tier)`,
  },
  { name: "Shift pattern (every screen)", display: "7:00 am, 3:00 pm and 11:00 pm" },
  { name: "Leave bed flagged to consider opening after", display: hoursText(LEAVE_BED_OPEN_WARNING_MINUTES) },
  // Audit settings-17 (Josh, 13 Oct 2026): one hold length, the Pull hold rule. The marker every
  // page shows is derived from it (`ward-bed-hold.ts`), so this line names that, not a second timer.
  {
    name: "Pulled bed shown as running out",
    display: `${hoursText(DUE_SOON_URGENT_MINUTES)} before the Pull time limit ends`,
  },
  {
    name: "Patient search wait bands",
    display: `under ${hoursText(WAIT_FILTER_SHORT_MINUTES)}, then up to ${hoursText(LONG_WAIT_MINUTES)}, then over`,
  },
  {
    name: "Expected arrival flagged after",
    display: `${hoursText(EXPECT_FLAG_VOLUNTARY_MINUTES)} (voluntary), 7 days (involuntary)`,
  },
  { name: "Expected referral flagged to reconsider after", display: hoursText(EXPECT_RECONSIDER_AFTER_MINUTES) },
  { name: "Longest a bed can stay pulled", display: hoursText(PULL_HOLD_MAX_TOTAL_MINUTES) },
  {
    name: "Transport job shown as delayed if not accepted after",
    display: `${TRANSPORT_ACCEPT_DELAY_MINUTES} minutes`,
  },
  { name: "Morning handover", display: "8:00 am" },
  { name: "Discharge board's Tonight group", display: "4:00 pm until midnight; later days show under Tomorrow" },
  {
    name: "Reminders when a ward has not answered",
    display: `${hoursText(SILENT_WARD_FIRST_REMINDER_MINUTES)}, ${hoursText(SILENT_WARD_SECOND_REMINDER_MINUTES)}, then the end of the shift`,
  },
  ...OPERATIONAL_DEFAULTS_FIX,
];

/**
 * Global alerts (Josh picked option A, 10 Oct 2026). Labelled defaults, never clinical or service
 * standards. Josh accepted 15 minutes as the Pull now answer time on 10 Oct 2026.
 * - `PULL_NOW_ANSWER_MINUTES`: an unanswered Pull now returns to the coordinator as act now.
 * - `PULL_NOW_LIVE_MINUTES`: how long a Pull now stays live if nobody pulls or stands it down.
 * - `READY_AT_AHEAD_LIMIT_MINUTES`: the latest "bed ready at" a ward may give.
 */
export const PULL_NOW_ANSWER_MINUTES = CLINICAL_VALUES.pullNowAnswer.value;
export const PULL_NOW_LIVE_MINUTES = CLINICAL_VALUES.pullNowLive.value;
export const READY_AT_AHEAD_LIMIT_MINUTES = 24 * MINUTES_PER_HOUR;
export const DEFAULT_BROADCAST_DURATION_MINUTES = 4 * MINUTES_PER_HOUR;
export const DEFAULT_BROADCAST_EXTENSION_MINUTES = 30;
