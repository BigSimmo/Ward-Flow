import {
  ED_ACCESS_TARGET_MINUTES,
  ED_MEDICAL_BED_RELEASE_THRESHOLD_HOURS,
  EXTRA_TRAVEL_HOLD_MINUTES,
  PULL_HOLD_MINUTES,
} from "@/components/ward-management/ward-model";

/**
 * CLINICAL VALUES — the one list of every threshold and timing that flags, colours or escalates a
 * patient, a referral or a bed (Josh, 15 Oct 2026, item 6: "One file of signed clinical values, each
 * marked synthetic or signed, replacing the four conflicting sets of hours").
 *
 * Every value carries its status. **Synthetic** means a prototype default nobody has clinically
 * signed: it may be Josh's product default, or a figure an earlier build typed in with no decision
 * behind it (its `source` in `ward-clinical-value-notes.ts` says which). **Signed** means a named person signed it on a date, and the
 * type will not accept a signed value without both. On 15 Oct 2026 Josh signed every value with a
 * recorded source (D-56), and two more with a national source (D-58, confirmed by D-122). On 16 Oct 2026 he signed the rest,
 * changing two of them (D-63). Signing is for
 * the prototype: real patient use still needs formal clinical governance sign-off (D-54). No value
 * is a legal limit (D-22) and none comes from the Mental Health Act. Ward Flow holds no Act periods:
 * the only form due time is the one a person records (D-70, which replaced D-29).
 *
 * Where two screens used different figures for the same rule, the figure the main app runs on was
 * kept and the other is listed under `alternatives` in the notes file, so Josh can sign one. The constants the screens
 * import (`ward-operational-defaults.ts`, `shell/ward-service-bed-alerts.ts`, the Top 25 features
 * and two v10 screens) now read their numbers from here. `tests/ward-clinical-values.test.ts`
 * fails if a threshold constant is typed as a number anywhere else in the ward directory, and pins
 * `docs/ward-flow/clinical-values.md` to this list.
 *
 * Four values stay written in `ward-model.ts`, where the legal figure guard keeps their provenance
 * (`MODEL_CONSTANT_PROVENANCE` in `tests/ward-legal-figure-guard.test.ts`): the ED access target, the
 * pull hold, the extra travel hold (D-75) and the ED medical bed release. They are read in here so
 * this list is complete, and their status lives here like every other.
 *
 * This module is pure data. It imports nothing but those four numbers.
 */

const MINUTES_PER_HOUR = 60;
const HOURS_PER_DAY = 24;

export type ClinicalValueUnit = "minutes" | "hours" | "days" | "years" | "percent" | "count";

/** A value is synthetic until a named person signs it for the prototype on a date (D-56). */
export type ClinicalValueSignature =
  | { readonly status: "synthetic" }
  | { readonly status: "signed"; readonly signedBy: string; readonly signedOn: string };

type ClinicalValueGroup =
  | "Referral tiers"
  | "Emergency department waits"
  | "Bed occupancy"
  | "Legal form warnings"
  | "Alerts and holds"
  | "Arrivals and answers"
  | "Discharge, leave and absence"
  | "Access and privacy"
  | "Observation levels"
  | "Triage urgency"
  | "Patient flags"
  | "Age bands";

export type ClinicalValueEntry = ClinicalValueSignature & {
  /** What the rule does, in the words Settings lists it under. */
  readonly name: string;
  readonly group: ClinicalValueGroup;
  readonly value: number;
  readonly unit: ClinicalValueUnit;
  /** True when a coordinator can change it in Settings; the value here is then the default. */
  readonly adjustable?: boolean;
};

/** Josh signed every value with a recorded source on 15 Oct 2026 (D-56), and two with a national source (D-58, confirmed by D-122). */
const SIGNED_BY_JOSH = { status: "signed", signedBy: "Josh (product owner)", signedOn: "2026-10-15" } as const;
/** Josh signed the remaining synthetic values for the prototype on 16 Oct 2026, two of them changed (D-63). */
const SIGNED_BY_JOSH_16_OCT = { status: "signed", signedBy: "Josh (product owner)", signedOn: "2026-10-16" } as const;
/** Josh signed the shared site's session limit for the prototype on 17 Oct 2026 (D-65). */
const SIGNED_BY_JOSH_17_OCT = { status: "signed", signedBy: "Josh (product owner)", signedOn: "2026-10-17" } as const;
/** Josh signed the missed bed request window for the prototype at 07:02 AWST on 20 Oct 2026. */
const SIGNED_BY_JOSH_20_OCT = { status: "signed", signedBy: "Josh (product owner)", signedOn: "2026-10-20" } as const;
/**
 * Josh chose the extra-travel bed hold (D-75 item 5) and approved the observation levels and their
 * intervals for the prototype (fix plan item 10) on 21 Oct 2026.
 */
const SIGNED_BY_JOSH_21_OCT = { status: "signed", signedBy: "Josh (product owner)", signedOn: "2026-10-21" } as const;
/**
 * D-209 item 7 (Josh, 14 Nov 2026): he signed the triage see-by windows B to E for the prototype, as
 * printed in WA Health's "Triage to Discharge" framework, Version 11.0, Appendix 1.
 */
const SIGNED_BY_JOSH_14_NOV = { status: "signed", signedBy: "Josh (product owner)", signedOn: "2026-11-14" } as const;
/** Josh approved the role access plan version 2, with its 12 month role ceiling, on 23 Oct 2026 (D-80). */
const SIGNED_BY_JOSH_23_OCT = { status: "signed", signedBy: "Josh (product owner)", signedOn: "2026-10-23" } as const;
/**
 * D-106 (Josh, 9 Nov 2026): he kept the medical trip bed review at 24 hours and signed the General
 * observation interval (D-72 item 5). He also signed the medical clearance tracker's defaults that day (D-110),
 * and the longest pull, transport accept delay and discharge date slip values (decision card, discharge
 * and capacity review page).
 */
const SIGNED_BY_JOSH_9_NOV = { status: "signed", signedBy: "Josh (product owner)", signedOn: "2026-11-09" } as const;
/**
 * D-130 (Josh, 10 Nov 2026, "Go ahead with all recommendations"): he signed, as they were, the time
 * and age numbers screens used to type inline (M16): the TV leave window, the ED "not yet seen" flag,
 * the ED statistics band edges, the bed board referral chip and the age bands. He also signed the TV
 * change mark's length for the prototype (D-137).
 * D-133 (Josh, 10 Nov 2026): he also signed the referral "Not opened yet" tag at 30 minutes.
 * Josh chose 24 hours for an old downtime pack on 10 Nov 2026 (decision card, Batch 4 item 24, D-135).
 */
const SIGNED_BY_JOSH_10_NOV = { status: "signed", signedBy: "Josh (product owner)", signedOn: "2026-11-10" } as const;

/** Josh approved the clinical extras built from the 1 Dec practice audit on 4 Dec 2026, with the audit's figures. */
const SIGNED_BY_JOSH_4_DEC = { status: "signed", signedBy: "Josh (product owner)", signedOn: "2026-12-04" } as const;

/** Josh ruled bed pressure amber from 95% full on 13 Dec 2026 (D-438, MIND-11). */
const SIGNED_BY_JOSH_13_DEC = { status: "signed", signedBy: "Josh (product owner)", signedOn: "2026-12-13" } as const;

/** Josh signed the two transport timings "as is" at the clinical sitting on 26 Dec 2026 (Q29f). */
const SIGNED_BY_JOSH_26_DEC_TRANSPORT = {
  status: "signed",
  signedBy: "Josh (product owner)",
  signedOn: "2026-12-26",
} as const;

/**
 * Clinical sitting, 26 Dec 2026, Q29a, b, e, g, h and i ("Sign as is"): the last placeholders he signed
 * for the prototype. The 90 day access grant is prototype only and must be reviewed before real data.
 */
const SIGNED_BY_JOSH_26_DEC = { status: "signed", signedBy: "Josh (product owner)", signedOn: "2026-12-26" } as const;

/** Josh ruled the 48 hour no-expected-date prompt on 1 Dec 2026 (D-339 item 4). */
const SIGNED_BY_JOSH_1_DEC = { status: "signed", signedBy: "Josh (product owner)", signedOn: "2026-12-01" } as const;

/**
 * The name each observation level is shown under, everywhere Ward Flow shows one (fix plan item 10,
 * Josh, 21 Oct 2026). Names vary by health service, so this is the one place to change them: the
 * screens, the handover and the doc all read from here, and the stored record keeps the code, never
 * the name. Changing a name is a clinical value change and needs the same sign-off as a figure.
 */
export const OBSERVATION_LEVEL_NAMES = {
  general: "General",
  intermittent: "Intermittent",
  within_sight: "Constant within sight",
  arms_length: "Constant within arm's length",
  two_staff: "Two staff constant",
} as const satisfies Record<string, string>;

/**
 * Every clinical value, keyed for typed reads (`CLINICAL_VALUES.tierOneOverdue.value`). The order
 * is the order Settings and the doc list them in.
 */
export const CLINICAL_VALUES = {
  // ---- Referral tiers ----------------------------------------------------------------------
  tierOneOverdue: {
    ...SIGNED_BY_JOSH,
    name: "Tier 1 referral shown as overdue after",
    group: "Referral tiers",
    value: 1 * MINUTES_PER_HOUR,
    unit: "minutes",
  },
  tierTwoOverdue: {
    ...SIGNED_BY_JOSH,
    name: "Tier 2 referral shown as overdue after",
    group: "Referral tiers",
    value: 4 * MINUTES_PER_HOUR,
    unit: "minutes",
  },
  tierThreeOverdue: {
    ...SIGNED_BY_JOSH,
    name: "Tier 3 referral shown as overdue after",
    group: "Referral tiers",
    value: 24 * MINUTES_PER_HOUR,
    unit: "minutes",
  },
  anyTierOverdue: {
    ...SIGNED_BY_JOSH,
    name: "Any referral shown as overdue after",
    group: "Referral tiers",
    value: 72 * MINUTES_PER_HOUR,
    unit: "minutes",
  },

  // ---- Emergency department waits -----------------------------------------------------------
  // The four ED wait steps of D-108 item 2 stand (D-187 item 5); each name says which step it is.
  // D-296 (item 2): the ED waits below, the access target and the 24 hour mark included, are
  // measured from the recorded ED arrival (`Movement.openedAt`, typed on the ED form). The values
  // do not change.
  edElevatedPressure: {
    ...SIGNED_BY_JOSH,
    name: "ED pressure shown as elevated, and ED wait step 1 (Ask wards), from a wait of",
    group: "Emergency department waits",
    value: 3 * MINUTES_PER_HOUR,
    unit: "minutes",
  },
  edSeverePressure: {
    ...SIGNED_BY_JOSH,
    name: "ED pressure shown as severe, and ED wait step 2 (Call bed manager), from a wait of",
    group: "Emergency department waits",
    value: 8 * MINUTES_PER_HOUR,
    unit: "minutes",
  },
  longWait: {
    ...SIGNED_BY_JOSH,
    name: "Wait in hospital shown as long, and ED wait step 3 (Consider out of area), from",
    group: "Emergency department waits",
    value: 24 * MINUTES_PER_HOUR,
    unit: "minutes",
  },
  veryLongWait: {
    ...SIGNED_BY_JOSH_16_OCT,
    name: "Wait in hospital shown in the second, danger waiting band on statistics, and ED wait step 4 (Tell executive), from",
    group: "Emergency department waits",
    value: 48 * MINUTES_PER_HOUR,
    unit: "minutes",
  },
  edAccessTarget: {
    ...SIGNED_BY_JOSH,
    name: "ED access target, counted from arrival",
    group: "Emergency department waits",
    value: ED_ACCESS_TARGET_MINUTES,
    unit: "minutes",
    adjustable: true,
  },
  edMedicalBedRelease: {
    // D-106 (Josh, 9 Nov 2026): 24 hours, signed. The app flags the held bed for review; it never frees it.
    ...SIGNED_BY_JOSH_9_NOV,
    name: "Held psychiatric bed flagged for review after a medical trip expected to last",
    group: "Emergency department waits",
    value: ED_MEDICAL_BED_RELEASE_THRESHOLD_HOURS,
    unit: "hours",
  },
  edClearanceNotRecorded: {
    // Josh sign-off 9 Nov 2026: an amber flag, never red; the clinician records clearance, the app
    // never infers it.
    ...SIGNED_BY_JOSH_9_NOV,
    name: "ED patient with no medical clearance recorded flagged amber, from arrival, after",
    group: "Emergency department waits",
    value: 6,
    unit: "hours",
  },
  diversionReturnReview: {
    // Batch 3 item 28 (10 Nov 2026): a person offered an alternative to admission (D-110) who
    // returns to ED within this many days prompts the team that took them to review. A review
    // prompt only, never a judgement or score. Josh signed 7 days, 10 Nov 2026 (D-136).
    ...SIGNED_BY_JOSH_10_NOV,
    name: "Return to ED after an alternative to admission prompts the team that took them to review, within",
    group: "Emergency department waits",
    value: 7,
    unit: "days",
  },

  // ---- Bed occupancy -------------------------------------------------------------------------
  bedAlertLine: {
    // D-438 (Josh, 13 Dec 2026, MIND-11): bed pressure turns amber from 95% full. Wards run near
    // 100% full, so amber from 85% was always on and carried no signal.
    ...SIGNED_BY_JOSH_13_DEC,
    name: "Bed pressure colour on the rail, statistics and meters, amber from",
    group: "Bed occupancy",
    value: 95,
    unit: "percent",
  },
  bedMarkerTick: {
    // D-438: the 85% line stays as a thin marker tick only. It colours, counts and flags nothing.
    ...SIGNED_BY_JOSH_13_DEC,
    name: "Thin marker tick on bed meters and charts",
    group: "Bed occupancy",
    value: 85,
    unit: "percent",
  },
  occupancyAmber: {
    ...SIGNED_BY_JOSH,
    name: "Service occupancy colour band, amber from",
    group: "Bed occupancy",
    value: 90,
    unit: "percent",
  },
  occupancySurge: {
    ...SIGNED_BY_JOSH,
    name: "Service occupancy colour band, surge from",
    group: "Bed occupancy",
    value: 95,
    unit: "percent",
  },
  occupancyCritical: {
    ...SIGNED_BY_JOSH,
    name: "Service occupancy colour band, red from",
    group: "Bed occupancy",
    value: 98,
    unit: "percent",
  },

  // ---- Legal form warnings (before a typed due time; never a computed legal limit) -----------
  dueSoonUrgent: {
    ...SIGNED_BY_JOSH,
    name: "Typed legal end time, urgent warning before it",
    group: "Legal form warnings",
    value: 1 * MINUTES_PER_HOUR,
    unit: "minutes",
    adjustable: true,
  },
  dueSoon: {
    ...SIGNED_BY_JOSH,
    name: "Typed legal end time, first warning before it",
    group: "Legal form warnings",
    value: 3 * MINUTES_PER_HOUR,
    unit: "minutes",
    adjustable: true,
  },

  // ---- Alerts and holds ----------------------------------------------------------------------
  pullNowAnswer: {
    ...SIGNED_BY_JOSH,
    name: "Unanswered Pull now returns to the coordinator after",
    group: "Alerts and holds",
    value: 15,
    unit: "minutes",
  },
  pullNowLive: {
    ...SIGNED_BY_JOSH,
    name: "Pull now stays live, if nobody pulls or stands it down, for",
    group: "Alerts and holds",
    value: 4 * MINUTES_PER_HOUR,
    unit: "minutes",
  },
  pullHold: {
    ...SIGNED_BY_JOSH,
    name: "Pull time limit on an accepting bed",
    group: "Alerts and holds",
    value: PULL_HOLD_MINUTES,
    unit: "minutes",
    adjustable: true,
  },
  extraTravelHold: {
    ...SIGNED_BY_JOSH_21_OCT,
    name: "Extra-travel pull time adds",
    group: "Alerts and holds",
    value: EXTRA_TRAVEL_HOLD_MINUTES,
    unit: "minutes",
  },
  bedHoldReview: {
    ...SIGNED_BY_JOSH,
    name: "Pulled bed without a confirmed dispatch flagged for review after",
    group: "Alerts and holds",
    value: 2 * MINUTES_PER_HOUR,
    unit: "minutes",
  },
  bedCountFresh: {
    ...SIGNED_BY_JOSH_16_OCT,
    name: "Ward bed count named as not checked after",
    group: "Alerts and holds",
    value: 1 * MINUTES_PER_HOUR,
    unit: "minutes",
  },
  downtimePackStale: {
    ...SIGNED_BY_JOSH_16_OCT,
    name: "Downtime pack shown as stale after",
    group: "Alerts and holds",
    value: 1 * MINUTES_PER_HOUR,
    unit: "minutes",
  },
  // Batch 4 item 24 (Josh, 10 Nov 2026, decision card): a ward whose last printed or saved pack is
  // older than this is listed as having an old pack. A prompt only; nothing is printed for the ward.
  downtimePackOld: {
    ...SIGNED_BY_JOSH_10_NOV,
    name: "Ward's printed downtime pack listed as old after",
    group: "Alerts and holds",
    value: 24 * MINUTES_PER_HOUR,
    unit: "minutes",
  },
  preparingBedStale: {
    ...SIGNED_BY_JOSH_16_OCT,
    name: "Bed left as preparing or cleaning flagged after",
    group: "Alerts and holds",
    value: 1 * MINUTES_PER_HOUR + 1,
    unit: "minutes",
  },
  quotedEtaReview: {
    ...SIGNED_BY_JOSH_26_DEC_TRANSPORT,
    name: "Quoted transport ETA prompts a provider check after",
    group: "Alerts and holds",
    value: 90,
    unit: "minutes",
  },
  bookingEstimatePassed: {
    ...SIGNED_BY_JOSH_26_DEC_TRANSPORT,
    name: "Transport booking estimate raised in Alerts once passed by",
    group: "Alerts and holds",
    value: 10,
    unit: "minutes",
  },
  // Discharge and capacity features: Josh signed both on 9 Nov 2026 (decision card, review page).
  pullHoldMaxTotal: {
    ...SIGNED_BY_JOSH_9_NOV,
    name: "Longest a bed can stay pulled, extensions included",
    group: "Alerts and holds",
    value: 12 * MINUTES_PER_HOUR,
    unit: "minutes",
  },
  transportAcceptDelay: {
    ...SIGNED_BY_JOSH_9_NOV,
    name: "Transport job shown as delayed if not accepted after",
    group: "Alerts and holds",
    value: 30,
    unit: "minutes",
  },
  redRowSnoozeCap: {
    ...SIGNED_BY_JOSH_26_DEC,
    name: "A red (act now) alert or task can be snoozed for at most",
    group: "Alerts and holds",
    value: 1 * MINUTES_PER_HOUR,
    unit: "minutes",
  },
  // D-122 (Josh, 10 Nov 2026): the register lists every value that flags or escalates, so the three
  // forecast alert rules and the rail's handover prompt join it with the figures they already ran on.
  forecastShortAlert: {
    ...SIGNED_BY_JOSH_26_DEC,
    name: "Alert raised when a bed type is expected to be this many beds short tomorrow",
    group: "Alerts and holds",
    value: 3,
    unit: "count",
    adjustable: true,
  },
  forecastEdRiskLead: {
    ...SIGNED_BY_JOSH_26_DEC,
    name: "Alert raised when someone in ED is expected to pass the access target within",
    group: "Alerts and holds",
    value: 12 * MINUTES_PER_HOUR,
    unit: "minutes",
    adjustable: true,
  },
  forecastWorseAlert: {
    ...SIGNED_BY_JOSH_26_DEC,
    name: "Alert raised when tomorrow's expected free beds dropped since the last look by",
    group: "Alerts and holds",
    value: 2,
    unit: "count",
    adjustable: true,
  },
  handoverDuePrompt: {
    ...SIGNED_BY_JOSH_26_DEC,
    name: "Rail shows Handover Due once the shift has this long or less to run",
    group: "Alerts and holds",
    value: 15,
    unit: "minutes",
  },
  tvChangeMark: {
    ...SIGNED_BY_JOSH_10_NOV,
    name: "TV tile shows when its figure changed, for",
    group: "Alerts and holds",
    value: 15,
    unit: "minutes",
  },
  handoverOwnWorkLead: {
    // Batch 3 item 21 (10 Nov 2026): when the handover page starts listing your own open work with
    // "Hand to". A prompt only: sign-out is never blocked. Josh signed 30 minutes, 10 Nov 2026 (D-136).
    ...SIGNED_BY_JOSH_10_NOV,
    name: "Handover page lists your own open work to hand on once the shift has this long or less to run",
    group: "Alerts and holds",
    value: 30,
    unit: "minutes",
  },

  // ---- Arrivals and answers ------------------------------------------------------------------
  lateArrivalGrace: {
    ...SIGNED_BY_JOSH,
    name: "Arrival counted as late, past the estimate, after",
    group: "Arrivals and answers",
    value: 60,
    unit: "minutes",
  },
  silentWardFirstReminder: {
    ...SIGNED_BY_JOSH,
    name: "Ward that has not answered a referral, first reminder after",
    group: "Arrivals and answers",
    value: 2 * MINUTES_PER_HOUR,
    unit: "minutes",
  },
  silentWardSecondReminder: {
    ...SIGNED_BY_JOSH,
    name: "Ward that has not answered a referral, second reminder after",
    group: "Arrivals and answers",
    value: 4 * MINUTES_PER_HOUR,
    unit: "minutes",
  },
  missedRequestWindow: {
    ...SIGNED_BY_JOSH_20_OCT,
    name: "Bed request with no ward asked counted as missed after",
    group: "Arrivals and answers",
    value: 2 * MINUTES_PER_HOUR,
    unit: "minutes",
  },
  referralNotOpened: {
    // D-133 (Josh, 10 Nov 2026): a prompt only. It re-routes, re-sorts and escalates nothing.
    ...SIGNED_BY_JOSH_10_NOV,
    name: "Sent referral tagged Not opened yet when no ward has opened it after",
    group: "Arrivals and answers",
    value: 30,
    unit: "minutes",
  },
  wardAnswerTarget: {
    ...SIGNED_BY_JOSH,
    name: "Decision target, ward answers a referral within",
    group: "Arrivals and answers",
    value: 2 * MINUTES_PER_HOUR,
    unit: "minutes",
    adjustable: true,
  },
  transferAcceptanceTarget: {
    ...SIGNED_BY_JOSH,
    name: "Decision target, transfer accepted within",
    group: "Arrivals and answers",
    value: 4 * MINUTES_PER_HOUR,
    unit: "minutes",
    adjustable: true,
  },
  transportBookedTarget: {
    ...SIGNED_BY_JOSH,
    name: "Decision target, transport booked within",
    group: "Arrivals and answers",
    value: 1 * MINUTES_PER_HOUR,
    unit: "minutes",
    adjustable: true,
  },
  expectFlagVoluntary: {
    ...SIGNED_BY_JOSH,
    name: "Expected arrival flagged after waiting, voluntary",
    group: "Arrivals and answers",
    value: 48 * MINUTES_PER_HOUR,
    unit: "minutes",
  },
  expectFlagInvoluntary: {
    ...SIGNED_BY_JOSH,
    name: "Expected arrival flagged after waiting, involuntary",
    group: "Arrivals and answers",
    value: 7 * HOURS_PER_DAY * MINUTES_PER_HOUR,
    unit: "minutes",
  },
  expectReconsider: {
    ...SIGNED_BY_JOSH,
    name: "Expected referral flagged to reconsider after",
    group: "Arrivals and answers",
    value: 72 * MINUTES_PER_HOUR,
    unit: "minutes",
  },

  // ---- Discharge, leave and absence ----------------------------------------------------------
  dischargePrepWindow: {
    ...SIGNED_BY_JOSH_16_OCT,
    name: "Discharge prep prompt opens before the expected discharge",
    group: "Discharge, leave and absence",
    value: 24 * MINUTES_PER_HOUR,
    unit: "minutes",
  },
  dischargeCriteriaValidity: {
    ...SIGNED_BY_JOSH_16_OCT,
    name: "Criteria led discharge criteria need a fresh psychiatrist review after",
    group: "Discharge, leave and absence",
    value: 24 * MINUTES_PER_HOUR,
    unit: "minutes",
  },
  oldLeavePaper: {
    // Added to the register 9 Nov 2026 (D-106); no clinical decision yet. Warned, never refused.
    ...SIGNED_BY_JOSH_26_DEC,
    name: "Leave paper warned as possibly not current once written more than",
    group: "Discharge, leave and absence",
    value: 3,
    unit: "days",
  },
  leaveOpenWarning: {
    ...SIGNED_BY_JOSH,
    name: "Leave bed flagged to consider opening after",
    group: "Discharge, leave and absence",
    value: 24 * MINUTES_PER_HOUR,
    unit: "minutes",
  },
  awolBedHoldWarning: {
    ...SIGNED_BY_JOSH_16_OCT,
    name: "Bed held for a person absent without leave flagged for review after",
    group: "Discharge, leave and absence",
    value: 4 * MINUTES_PER_HOUR,
    unit: "minutes",
  },
  ctoFollowUpWindow: {
    ...SIGNED_BY_JOSH,
    name: "Community treatment order follow up booked within, after departure",
    group: "Discharge, leave and absence",
    value: 7,
    unit: "days",
  },
  longStayPrompt: {
    ...SIGNED_BY_JOSH,
    name: "Stay long enough to prompt a discharge plan, and escalation dossier, from",
    group: "Discharge, leave and absence",
    value: 7,
    unit: "days",
  },
  noExpectedDatePrompt: {
    // D-339 item 4 (Josh, 1 Dec 2026): a prompt only, never a hard stop, anywhere.
    ...SIGNED_BY_JOSH_1_DEC,
    name: "Stay with no expected discharge date prompted to record one, from",
    group: "Discharge, leave and absence",
    value: 48,
    unit: "hours",
  },
  passedDateNotAPlan: {
    // 17d (Josh, 4 Dec 2026): the audit's figure. A prompt only, never a block.
    ...SIGNED_BY_JOSH_4_DEC,
    name: "Passed expected discharge date counted as no plan, after",
    group: "Discharge, leave and absence",
    value: 24,
    unit: "hours",
  },
  longStayBand: {
    // 22a (Josh, 4 Dec 2026): the audit's 21-day line. WA's own definition is unconfirmed. Display only.
    ...SIGNED_BY_JOSH_4_DEC,
    name: "Long-stay band, stay of at least",
    group: "Discharge, leave and absence",
    value: 21,
    unit: "days",
  },
  delayedDischargeEscalation: {
    ...SIGNED_BY_JOSH_16_OCT,
    name: "Delayed discharge escalated, by recorded hours, after more than",
    group: "Discharge, leave and absence",
    value: 72,
    unit: "hours",
  },
  readmissionWindow: {
    ...SIGNED_BY_JOSH,
    name: "Readmission flag, discharged from a ward within",
    group: "Discharge, leave and absence",
    value: 28,
    unit: "days",
  },
  eddSlipFlag: {
    // Discharge and capacity features: Josh signed this on 9 Nov 2026 (decision card, review page).
    ...SIGNED_BY_JOSH_9_NOV,
    name: "Discharge date flagged as slipping, later than first set by more than",
    group: "Discharge, leave and absence",
    value: 3,
    unit: "days",
  },
  // ---- Access and privacy (role access plan, Josh's go, 15 Oct 2026) ------------------------
  breakGlassWindow: {
    ...SIGNED_BY_JOSH_16_OCT,
    name: "Patient record opened outside your care (break glass) stays open for",
    group: "Access and privacy",
    value: 60,
    unit: "minutes",
  },
  breakGlassPerShift: {
    ...SIGNED_BY_JOSH_16_OCT,
    name: "Break glass openings in the counting window before the coordinator is told it is a pattern",
    group: "Access and privacy",
    value: 3,
    unit: "count",
  },
  breakGlassShift: {
    ...SIGNED_BY_JOSH_16_OCT,
    name: "Counting window for a break glass pattern, the last",
    group: "Access and privacy",
    value: 12,
    unit: "hours",
  },
  edHandoffWindow: {
    ...SIGNED_BY_JOSH_16_OCT,
    name: "Emergency department keeps sight of a patient after they reach the ward for",
    group: "Access and privacy",
    value: 24,
    unit: "hours",
  },
  wardHandoffWindow: {
    ...SIGNED_BY_JOSH_16_OCT,
    name: "Ward keeps sight of a patient after they leave, for the follow up, for",
    group: "Access and privacy",
    value: 7,
    unit: "days",
  },
  idleLock: {
    ...SIGNED_BY_JOSH_16_OCT,
    name: "A shared computer locks after no use for",
    group: "Access and privacy",
    value: 15,
    unit: "minutes",
  },
  smallNumberHidden: {
    ...SIGNED_BY_JOSH_16_OCT,
    name: "Executive headline counts of people below this show as fewer than this",
    group: "Access and privacy",
    value: 5,
    unit: "count",
  },
  coverLength: {
    ...SIGNED_BY_JOSH_16_OCT,
    name: "Cover for a second ward or ED lasts at most",
    group: "Access and privacy",
    value: 12,
    unit: "hours",
  },
  sessionLimit: {
    ...SIGNED_BY_JOSH_17_OCT,
    name: "The signed-in shared site asks for a fresh sign-in after",
    group: "Access and privacy",
    value: 12,
    unit: "hours",
  },
  sessionWarning: {
    ...SIGNED_BY_JOSH_21_OCT,
    name: "The shared site warns that the sign-in limit is near, before it ends, by",
    group: "Access and privacy",
    value: 10,
    unit: "minutes",
  },
  stepUpWindow: {
    ...SIGNED_BY_JOSH_16_OCT,
    name: "Granting access or opening a record outside your care needs a sign-in within the last",
    group: "Access and privacy",
    value: 10,
    unit: "minutes",
  },
  accessExpiringSoon: {
    ...SIGNED_BY_JOSH_16_OCT,
    name: "Access review lists a role ending within",
    group: "Access and privacy",
    value: 14,
    unit: "days",
  },
  accessUnused: {
    ...SIGNED_BY_JOSH_16_OCT,
    name: "A role not used for this long is switched off by itself",
    group: "Access and privacy",
    value: 45,
    unit: "days",
  },
  accessMaxTerm: {
    ...SIGNED_BY_JOSH_23_OCT,
    name: "A role is granted for at most",
    group: "Access and privacy",
    value: 365,
    unit: "days",
  },
  accessGrantDefault: {
    ...SIGNED_BY_JOSH_26_DEC,
    name: "A request for access answered with Give grants the role for",
    group: "Access and privacy",
    value: 90,
    unit: "days",
  },
  // ---- Observation levels (fix plan item 10, Josh, 21 Oct 2026) -----------------------------------
  // The level names are in `OBSERVATION_LEVEL_NAMES` above. The staff counts (1:1 counts one, 2:1
  // counts two) are what the level names mean, so they are fixed in `ward-observation.ts` rather
  // than listed here as figures to edit. General's interval is listed (audit F3, Option A).
  observationGeneral: {
    // Signed: D-72 item 5 and D-106 (Josh, 9 Nov 2026), General observation interval: hourly.
    ...SIGNED_BY_JOSH_9_NOV,
    name: OBSERVATION_LEVEL_NAMES.general + " observation interval",
    group: "Observation levels",
    value: 1,
    unit: "hours",
  },
  observationIntermittentShort: {
    ...SIGNED_BY_JOSH_21_OCT,
    name: OBSERVATION_LEVEL_NAMES.intermittent + " observation, shorter interval",
    group: "Observation levels",
    value: 15,
    unit: "minutes",
  },
  observationIntermittentLong: {
    ...SIGNED_BY_JOSH_21_OCT,
    name: OBSERVATION_LEVEL_NAMES.intermittent + " observation, longer interval",
    group: "Observation levels",
    value: 30,
    unit: "minutes",
  },
  // ---- Triage urgency (triage and risk build, 7 Nov 2026) ------------------------------------------
  // The windows the triage form names beside urgencies B to E. Josh chose (7 Nov 2026) to list them
  // here, synthetic until he signs them. The form shows a "See by" time from the chosen urgency's
  // window (`triage/triage-see-by.ts`, confirmed by D-122); nothing flags or escalates from them. A is
  // seen straight away, and F and G carry no window.
  triageUrgencyB: {
    ...SIGNED_BY_JOSH_14_NOV,
    name: "Triage urgency B: seen within",
    group: "Triage urgency",
    value: 2,
    unit: "hours",
  },
  triageUrgencyC: {
    ...SIGNED_BY_JOSH_14_NOV,
    name: "Triage urgency C: seen within",
    group: "Triage urgency",
    value: 12,
    unit: "hours",
  },
  triageUrgencyD: {
    ...SIGNED_BY_JOSH_14_NOV,
    name: "Triage urgency D: seen within",
    group: "Triage urgency",
    value: 48,
    unit: "hours",
  },
  triageUrgencyE: {
    ...SIGNED_BY_JOSH_14_NOV,
    name: "Triage urgency E: seen within",
    group: "Triage urgency",
    value: 14,
    unit: "days",
  },
  // ---- Triage follow-up and risk review (listed by D-186 item 16, 13 Nov 2026) --------------------
  // The windows the triage form offers for a follow-up contact and for the next risk review.
  // They were typed in the triage files; D-186 lists them here
  // unchanged, synthetic until Josh signs them. Nothing flags or escalates from them.
  triageFollowUpSoon: {
    ...SIGNED_BY_JOSH_26_DEC,
    name: "Triage follow-up choice: contact within",
    group: "Triage urgency",
    value: 24,
    unit: "hours",
  },
  triageFollowUpHint: {
    ...SIGNED_BY_JOSH_26_DEC,
    name: "Triage follow-up choice, and the window the hint suggests: contact within",
    group: "Triage urgency",
    value: 72,
    unit: "hours",
  },
  triageFollowUpWeek: {
    ...SIGNED_BY_JOSH_26_DEC,
    name: "Triage follow-up choice: contact within (longest)",
    group: "Triage urgency",
    value: 7,
    unit: "days",
  },
  triageReviewRiskSoon: {
    ...SIGNED_BY_JOSH_26_DEC,
    name: "Triage review risk by choice",
    group: "Triage urgency",
    value: 24,
    unit: "hours",
  },
  triageReviewRiskMid: {
    ...SIGNED_BY_JOSH_26_DEC,
    name: "Triage review risk by choice (middle)",
    group: "Triage urgency",
    value: 72,
    unit: "hours",
  },
  triageReviewRiskWeek: {
    ...SIGNED_BY_JOSH_26_DEC,
    name: "Triage review risk by choice (longest)",
    group: "Triage urgency",
    value: 7,
    unit: "days",
  },
  // ---- Patient flags (care plans and safety flags, D-104, Josh, 9 Nov 2026) -----------------------
  // The Frequent presenter tag shows when a person's ED presentations in the last twelve months reach
  // this count. Josh approved the default from memory; synthetic until it is checked and signed.
  frequentPresenterEdPresentations: {
    status: "synthetic",
    name: "Frequent presenter tag shown at ED presentations in 12 months",
    group: "Patient flags",
    value: 4,
    unit: "count",
  },
  // ---- Signed as they were (M16, D-130, Josh, 10 Nov 2026) ----------------------------------------
  tvLeaveDueBack: {
    ...SIGNED_BY_JOSH_10_NOV,
    name: "Ward TV lists a leave return due within",
    group: "Discharge, leave and absence",
    value: 12 * MINUTES_PER_HOUR,
    unit: "minutes",
  },
  edReferredNotSeen: {
    ...SIGNED_BY_JOSH_10_NOV,
    name: "ED flags a referral not yet seen after",
    group: "Emergency department waits",
    value: 60,
    unit: "minutes",
  },
  edStatisticsFirstBandEdge: {
    ...SIGNED_BY_JOSH_10_NOV,
    name: "ED statistics first wait band ends at",
    group: "Emergency department waits",
    value: 4 * MINUTES_PER_HOUR,
    unit: "minutes",
  },
  edStatisticsThirdBandEdge: {
    ...SIGNED_BY_JOSH_10_NOV,
    name: "ED statistics third wait band starts at",
    group: "Emergency department waits",
    value: 12 * MINUTES_PER_HOUR,
    unit: "minutes",
  },
  bedBoardReferralWaitWarning: {
    ...SIGNED_BY_JOSH_10_NOV,
    name: "Ward bed board referral chip shown as a warning after",
    group: "Arrivals and answers",
    value: 4 * MINUTES_PER_HOUR,
    unit: "minutes",
  },
  youthAgeBandUnder: {
    ...SIGNED_BY_JOSH_10_NOV,
    name: "Youth age band: under",
    group: "Age bands",
    value: 18,
    unit: "years",
  },
  olderAdultAgeBandFrom: {
    ...SIGNED_BY_JOSH_10_NOV,
    name: "Older adult age band: from",
    group: "Age bands",
    value: 65,
    unit: "years",
  },
  youthServiceNoteUpTo: {
    ...SIGNED_BY_JOSH_10_NOV,
    name: "Youth service may still accept an adult up to",
    group: "Age bands",
    value: 24,
    unit: "years",
  },
  // RR-27 (clinical sitting, 26 Dec 2026, Q29j): limits screens already ran on, listed unsigned.
  tierDueSoonLead: {
    status: "synthetic",
    name: "Tier wait shown as due soon this long before it is overdue, or at halfway for a shorter window",
    group: "Referral tiers",
    value: 1 * MINUTES_PER_HOUR,
    unit: "minutes",
  },
  communityFirstContactTierOne: {
    status: "synthetic",
    name: "Community referral recorded as Tier 1 when first contact is wanted within",
    group: "Referral tiers",
    value: 24,
    unit: "hours",
  },
  communityFirstContactTierTwo: {
    status: "synthetic",
    name: "Community referral recorded as Tier 2 when first contact is wanted within",
    group: "Referral tiers",
    value: 72,
    unit: "hours",
  },
  communityFirstContactTierThree: {
    status: "synthetic",
    name: "Community referral recorded as Tier 3 when first contact is wanted within",
    group: "Referral tiers",
    value: 7,
    unit: "days",
  },
  bedHoldAtRisk: {
    status: "synthetic",
    name: "Bed pull marked amber this long before it ends, following the urgent warning in Settings",
    group: "Alerts and holds",
    value: 1 * MINUTES_PER_HOUR,
    unit: "minutes",
  },
  dischargeDateMoves: {
    status: "synthetic",
    name: "Discharge date marked for consultant review once moved this many times",
    group: "Discharge, leave and absence",
    value: 2,
    unit: "count",
  },
  stayBandFirst: {
    status: "synthetic",
    name: "Length of stay bands: the first band is under",
    group: "Discharge, leave and absence",
    value: 14,
    unit: "days",
  },
  stayBandSecond: {
    status: "synthetic",
    name: "Length of stay bands: the second band is up to",
    group: "Discharge, leave and absence",
    value: 30,
    unit: "days",
  },
  stayBandThird: {
    status: "synthetic",
    name: "Length of stay bands: the third band is up to",
    group: "Discharge, leave and absence",
    value: 90,
    unit: "days",
  },
  notSeenPrompt: {
    status: "synthetic",
    name: "Community client marked as not seen after",
    group: "Patient flags",
    value: 28,
    unit: "days",
  },
  recentDischargeRisk: {
    status: "synthetic",
    name: "Triage risk choice: a discharge counts as recent within",
    group: "Patient flags",
    value: 28,
    unit: "days",
  },
  pastAbsenceWindow: {
    status: "synthetic",
    name: "Past absences without leave are counted over the last",
    group: "Discharge, leave and absence",
    value: 30,
    unit: "days",
  },
} satisfies Record<string, ClinicalValueEntry>;

export type ClinicalValueId = keyof typeof CLINICAL_VALUES;

function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

/**
 * Owner ruling item 5 (Josh, 14 Nov 2026): a bed count goes stale at the one signed time
 * (`bedCountFresh`, D-63) on every screen, not at each ward's own stored `staleAfterMinutes`.
 * That ruling supersedes P025 (27 Oct 2026, option B). The stored field stays in the data model.
 */
export const BED_COUNT_FRESH_MINUTES: number = CLINICAL_VALUES.bedCountFresh.value;

/** True once a bed count confirmed at `confirmedAt` is older than the signed bed count time at `now`. */
export function isBedCountStale(confirmedAt: number, now: number): boolean {
  // Written as a negated <= so a count with no confirmation time (NaN) reads as stale, never fresh.
  return !(now - confirmedAt <= BED_COUNT_FRESH_MINUTES);
}

/** A figure in its own unit as people read it: "15 minutes", "4 hours", "7 days", "85%". */
export function formatClinicalFigure(value: number, unit: ClinicalValueUnit): string {
  if (unit === "percent") return `${value}%`;
  if (unit === "count") return String(value);
  if (unit === "days") return plural(value, "day");
  if (unit === "years") return plural(value, "year");
  if (unit === "hours") return plural(value, "hour");
  if (value % (HOURS_PER_DAY * MINUTES_PER_HOUR) === 0 && value >= 7 * HOURS_PER_DAY * MINUTES_PER_HOUR)
    return plural(value / (HOURS_PER_DAY * MINUTES_PER_HOUR), "day");
  if (value % MINUTES_PER_HOUR === 0) return plural(value / MINUTES_PER_HOUR, "hour");
  return plural(value, "minute");
}

/** The status as Settings shows it: "Synthetic value", or "Signed for the prototype by Dr A, 2026-11-01". */
export function clinicalValueStatusText(entry: ClinicalValueSignature): string {
  return entry.status === "signed"
    ? `Signed for the prototype by ${entry.signedBy}, ${entry.signedOn}`
    : "Synthetic value";
}

/** True only when every named value is signed. */
export function allClinicalValuesSigned(ids: readonly ClinicalValueId[]): boolean {
  return ids.every((id) => (CLINICAL_VALUES[id] as ClinicalValueEntry).status === "signed");
}
