import {
  CLINICAL_VALUES,
  clinicalValueStatusText,
  formatClinicalFigure,
  type ClinicalValueEntry,
  type ClinicalValueId,
} from "@/components/ward-management/ward-clinical-values";

/**
 * Where each clinical value came from, and any other figure seen for the same rule. Settings and
 * `docs/ward-flow/clinical-values.md` show these; nothing that flags, colours or escalates reads
 * them. They live apart from `ward-clinical-values.ts` so the engine every page loads carries the
 * figures only (21 Oct 2026, phone script budget). Every value must have a note here.
 */

const MINUTES_PER_HOUR = 60;

/** Another figure some screen used, or a document named, for the same rule. */
interface ClinicalValueAlternative {
  readonly value: number;
  readonly where: string;
}

export interface ClinicalValueNote {
  /** Where the figure came from: a decisions.md id, an owner answer, or "No decision recorded". */
  readonly source: string;
  readonly alternatives?: readonly ClinicalValueAlternative[];
}

const OBSERVATION_LEVEL_SOURCE = "Fix plan item 10 (21 Oct 2026)";
/** Values a screen typed in, moved into the register unsigned (D-106, Josh, 9 Nov 2026). */
/** M16 (master audit, 10 Nov 2026): a number a screen typed inline, signed by Josh as it was (D-130). */
const SIGNED_AS_TYPED_10_NOV_SOURCE = "Typed inline before 10 Nov 2026; signed as it was by Josh (D-130, M16)";
const ADDED_9_NOV_SOURCE =
  "Added to the register 9 Nov 2026 (D-106); signed as is by Josh at the clinical sitting, 26 Dec 2026 (Q29)";
/** RR-27: limits already in use, listed unsigned at the clinical sitting (26 Dec 2026, Q29j). */
const ADDED_26_DEC_SOURCE =
  "Already in use; added to the register at the clinical sitting, 26 Dec 2026 (Q29j), unsigned";
/** The forecast alert rules in Settings, moved into the register unsigned (D-122, Josh, 10 Nov 2026). */
const FORECAST_ALERT_SOURCE =
  "Forecasting build (Josh, 23 Oct 2026, per the forecast source comments; no decision entry), labelled default; added to the register 10 Nov 2026 (D-122); signed as is by Josh, 26 Dec 2026 (Q29h)";
/** The triage form's urgency windows (Josh, 7 Nov 2026: list them here, synthetic until signed). */
const TRIAGE_URGENCY_SOURCE =
  'D-209 item 7 (Josh, 14 Nov 2026): matches WA Health\'s "Triage to Discharge" Mental Health Framework for Statewide Standardised Clinical Documentation, Version 11.0 (9 Aug 2021), Appendix 1, Crisis Triage Rating Scale, word for word; the triage form itself (SMHMR900) is not public';

const TRIAGE_FOLLOW_UP_SOURCE =
  'Typed in the triage files before 13 Nov 2026 ("JOSH SETS THESE before clinical use"); listed unchanged by D-186 item 16; signed as is by Josh, 26 Dec 2026 (Q29a and Q29b), not checked against a guideline';

const CLINICAL_VALUE_NOTES = {
  tierOneOverdue: {
    source: "D-54 (10 Oct 2026); one rule since the L4 site review, 12 Oct 2026",
    alternatives: [{ value: 8 * MINUTES_PER_HOUR, where: "Home queue before 12 Oct 2026" }],
  },
  tierTwoOverdue: {
    source: "D-54 (10 Oct 2026); one rule since the L4 site review, 12 Oct 2026",
    alternatives: [{ value: 24 * MINUTES_PER_HOUR, where: "Home queue before 12 Oct 2026" }],
  },
  tierThreeOverdue: {
    source: "D-54 (10 Oct 2026); one rule since the L4 site review, 12 Oct 2026",
    alternatives: [{ value: 72 * MINUTES_PER_HOUR, where: "Home queue before 12 Oct 2026" }],
  },
  anyTierOverdue: {
    source: "D-54 (10 Oct 2026)",
  },
  edElevatedPressure: {
    source: "D-22 (26 Sep 2026), labelled default",
  },
  edSeverePressure: {
    source: "D-22 (26 Sep 2026), labelled default; the ACEM eight hour line came off screens under D-24",
  },
  longWait: {
    source: "D-24 (26 Sep 2026), Josh's default, shown neutral",
  },
  veryLongWait: {
    source: "D-63 (16 Oct 2026), twice the long wait, a display band with no WA or national mark",
  },
  edAccessTarget: {
    source: "Owner ruling 22 Aug 2026 (ward-model.ts provenance)",
    alternatives: [{ value: 4 * MINUTES_PER_HOUR, where: "the original spec, superseded 22 Aug 2026" }],
  },
  edMedicalBedRelease: {
    source:
      "D-106 (Josh, 9 Nov 2026): figure kept and signed; the held bed is flagged for review, never freed by itself. The 14 Oct 2026 ruling that set this figure had no D entry",
    alternatives: [{ value: 48, where: "FD-19, 30 Aug 2026" }],
  },
  edClearanceNotRecorded: {
    source: "Josh sign-off 9 Nov 2026, medical clearance tracker defaults",
  },
  bedAlertLine: {
    source: "D-438 (Josh, 13 Dec 2026, MIND-11): amber from ninety five percent full",
    alternatives: [
      { value: 85, where: "the bed alert line from 7 Oct to 13 Dec 2026, now the marker tick only" },
      { value: 90, where: "the occupancy colour band, and All wards before 11 Oct 2026" },
    ],
  },
  bedMarkerTick: {
    source:
      "D-438 (Josh, 13 Dec 2026): the eighty five line stays as a thin marker tick only; first drawn on v6 shell boards 02 and 03b, 7 Oct 2026",
  },
  occupancyAmber: {
    source: "D-22 (26 Sep 2026), labelled default",
    alternatives: [{ value: 95, where: "the bed pressure amber line (D-438)" }],
  },
  occupancySurge: {
    source: "D-22 (26 Sep 2026), labelled default",
  },
  occupancyCritical: {
    source: "D-22 (26 Sep 2026), labelled default",
  },
  dueSoonUrgent: {
    source: "D-24 (26 Sep 2026), Josh's default",
  },
  dueSoon: {
    source: "D-24 (26 Sep 2026), Josh's default",
  },
  pullNowAnswer: {
    source: "Josh accepted, global alerts option A, 10 Oct 2026",
  },
  pullNowLive: {
    source: "Global alerts option A, 10 Oct 2026",
  },
  pullHold: {
    source: "Owner answer 35, 17 Sep 2026 (ward-model.ts provenance)",
  },
  extraTravelHold: {
    source: "Josh, 21 Oct 2026, D-75 item 5 (ward-model.ts provenance)",
  },
  bedHoldReview: {
    source:
      "Josh, 26 Sep 2026, his default. Dormant (D-122, 10 Nov 2026): signed, but no operational code uses it (only this reference list shows it); kept, not deleted",
  },
  bedCountFresh: {
    source: "D-63 (16 Oct 2026), local workflow choice, no external source",
  },
  downtimePackStale: {
    source:
      "D-63 (16 Oct 2026), local workflow choice; each health service's business continuity plan sets downtime report refresh",
  },
  downtimePackOld: {
    source:
      "Josh, 10 Nov 2026, decision card (Batch 4 item 24, D-135); each health service's business continuity plan sets how often paper is refreshed",
  },
  preparingBedStale: {
    source: "D-63 (16 Oct 2026), more than an hour, local workflow choice",
  },
  quotedEtaReview: {
    source: "3 December 2026 audit execution plan, Batch 4 travel advisory; synthetic operational reminder",
  },
  bookingEstimatePassed: {
    source: "Josh, 27 Oct 2026, 10:02 PM AWST, chat approval of 10 minutes (P068); synthetic until signed",
  },
  pullHoldMaxTotal: {
    source:
      "D-120 (Josh, 9 Nov 2026, decision card on the discharge and capacity review page): signed the proposed pull limit (feature 11)",
  },
  transportAcceptDelay: {
    source:
      "D-120 (Josh, 9 Nov 2026, decision card on the discharge and capacity review page): signed 30 minutes (feature 25)",
  },
  redRowSnoozeCap: { source: ADDED_9_NOV_SOURCE },
  forecastShortAlert: { source: FORECAST_ALERT_SOURCE },
  forecastEdRiskLead: { source: FORECAST_ALERT_SOURCE },
  forecastWorseAlert: { source: FORECAST_ALERT_SOURCE },
  handoverDuePrompt: {
    source:
      "Shift ring on the rail, in the 27 Sep 2026 source snapshot with no decision recorded; added to the register 10 Nov 2026 (D-122); signed as is by Josh, 26 Dec 2026 (Q29i)",
  },
  tvChangeMark: {
    source: 'D-137 (Josh, 10 Nov 2026), plan item 43: TV "Changed HH:MM" mark on the ward and bed meeting TVs',
  },
  handoverOwnWorkLead: {
    source: "Feature build plan batch 3, item 21: Josh signed 30 minutes on a decision card, 10 Nov 2026 (D-136)",
  },
  diversionReturnReview: {
    source: "Feature build plan batch 3, item 28: Josh signed 7 days on a decision card, 10 Nov 2026 (D-136)",
  },
  lateArrivalGrace: {
    source: "D-22 (26 Sep 2026), labelled default",
  },
  silentWardFirstReminder: {
    source: "D-22 (26 Sep 2026), labelled default",
  },
  silentWardSecondReminder: {
    source: "D-22 (26 Sep 2026), labelled default",
  },
  missedRequestWindow: {
    source:
      "Product brief success measure 2 (25 Sep 2026); signed off by owner Josh, 07:02 AWST 20 Oct 2026, prototype",
  },
  referralNotOpened: {
    source: "D-133 (Josh, 10 Nov 2026): signed 30 minutes for the referral list's Not opened yet tag (item 16)",
  },
  wardAnswerTarget: {
    source: "Stream A, 9 Oct 2026, labelled default",
  },
  transferAcceptanceTarget: {
    source: "Stream A, 9 Oct 2026, labelled default",
  },
  transportBookedTarget: {
    source: "Stream A, 9 Oct 2026, labelled default",
  },
  expectFlagVoluntary: {
    source: "Josh, 7 Sep 2026",
  },
  expectFlagInvoluntary: {
    source: "Josh, 7 Sep 2026",
  },
  expectReconsider: {
    source: "Josh, 7 Sep 2026",
  },
  dischargePrepWindow: {
    source:
      "D-63 (16 Oct 2026), local workflow choice; matches the pre-discharge medical review window in the WACHS Criteria Led Discharge Guideline",
  },
  dischargeCriteriaValidity: {
    source:
      "D-63 (16 Oct 2026), WACHS Criteria Led Discharge Guideline (16 Apr 2026), s 2.5 and s 3: a medical review within this window before discharge. Shortened from the D-60 figure",
  },
  oldLeavePaper: { source: ADDED_9_NOV_SOURCE },
  leaveOpenWarning: {
    source: "D-23 (26 Sep 2026), Josh's default",
  },
  awolBedHoldWarning: {
    source:
      "D-63 (16 Oct 2026), local workflow choice; MP 0012/16 leaves AWOL procedures to each health service. Review warning paused by D-65, then switched on again on 20 Oct 2026 when Josh turned on all features (flag awol-bed-hold-review)",
  },
  ctoFollowUpWindow: {
    source:
      "D-58 (15 Oct 2026), 7 days from the national KPI for community care within 7 days of discharge (AIHW). The KPI counts a completed contact after discharge from a public acute mental health unit. This check looks for a booking within the window on every discharge, with extra items for a CTO patient",
  },
  longStayPrompt: {
    source: "Ward board long stay line; no decision recorded for the Top 25 dossier",
  },
  noExpectedDatePrompt: {
    source: "D-339 item 4 (Josh, 1 Dec 2026): prompted after two days, never blocked",
  },
  passedDateNotAPlan: {
    source:
      "17d, 1 Dec 2026 practice audit, approved by Josh 4 Dec 2026: a passed date is no plan once a day has passed",
  },
  longStayBand: {
    source: "22a, 1 Dec 2026 practice audit, approved by Josh 4 Dec 2026: 21 days; WA's own definition not confirmed",
  },
  delayedDischargeEscalation: {
    source: "D-63 (16 Oct 2026), local workflow choice, counted from the typed expected date",
  },
  readmissionWindow: {
    source: "D-58 (15 Oct 2026), national mental health KPI for readmission within 28 days (AIHW); a prompt to look",
  },
  eddSlipFlag: {
    source:
      "D-120 (Josh, 9 Nov 2026, decision card on the discharge and capacity review page): signed 3 days (feature 6)",
  },
  breakGlassWindow: {
    source: "D-63 (16 Oct 2026), local privacy choice under MP 0015/16 need to know and audit",
  },
  breakGlassPerShift: {
    source: "D-63 (16 Oct 2026), local privacy choice; every opening is still reviewed",
  },
  breakGlassShift: {
    source: "D-63 (16 Oct 2026), the longest common WA shift",
  },
  edHandoffWindow: {
    source: "D-63 (16 Oct 2026), local privacy choice",
  },
  wardHandoffWindow: {
    source: "D-63 (16 Oct 2026), the same figure as the 7 day follow up",
  },
  idleLock: {
    source:
      "D-63 (16 Oct 2026), Australian Government ISM-0428: lock after at most 15 minutes of inactivity. Checked against the September 2026 ISM on cyber.gov.au (D-65)",
  },
  smallNumberHidden: {
    source: "D-63 (16 Oct 2026), common Australian small cell practice (counts under 5)",
  },
  coverLength: {
    source:
      "D-63 (16 Oct 2026), the same figure as the break glass counting window; worded in hours, not one shift (D-194)",
  },
  sessionLimit: {
    source:
      "D-65 (17 Oct 2026), Australian Government ISM-0428: sessions end after at most twelve hours. Checked against the September 2026 ISM on cyber.gov.au",
  },
  sessionWarning: {
    source: "Audit 4 A4-05 (Josh, 21 Oct 2026): ten minutes to finish and save before the sign-in limit",
  },
  stepUpWindow: {
    source: "D-63 (16 Oct 2026), local security choice, stricter than NIST SP 800-63B",
  },
  accessExpiringSoon: {
    source: "D-63 (16 Oct 2026), local choice, two weeks to renew",
  },
  accessUnused: {
    source:
      "D-63 (16 Oct 2026), Australian Government ISM-1404 and ISM-1648: access disabled after 45 days of inactivity. Was 90 days. Checked against the September 2026 ISM on cyber.gov.au (D-65)",
  },
  accessMaxTerm: {
    source: "D-80 (23 Oct 2026), a 12 month ceiling that fits the quarterly access review",
  },
  accessGrantDefault: {
    source:
      "Added to the register 9 Nov 2026 (D-106); signed as is by Josh, 26 Dec 2026 (Q29i), for the prototype only: review before any real data",
  },
  observationGeneral: {
    source: "D-72 item 5 and D-106 (Josh, 9 Nov 2026): General observation interval: hourly (audit F3, Option A)",
  },
  observationIntermittentShort: {
    source: OBSERVATION_LEVEL_SOURCE,
  },
  observationIntermittentLong: {
    source: OBSERVATION_LEVEL_SOURCE,
  },
  triageUrgencyB: { source: TRIAGE_URGENCY_SOURCE },
  triageUrgencyC: { source: TRIAGE_URGENCY_SOURCE },
  triageUrgencyD: { source: TRIAGE_URGENCY_SOURCE },
  triageUrgencyE: { source: TRIAGE_URGENCY_SOURCE },
  triageFollowUpSoon: { source: TRIAGE_FOLLOW_UP_SOURCE },
  triageFollowUpHint: { source: TRIAGE_FOLLOW_UP_SOURCE },
  triageFollowUpWeek: { source: TRIAGE_FOLLOW_UP_SOURCE },
  triageReviewRiskSoon: { source: TRIAGE_FOLLOW_UP_SOURCE },
  triageReviewRiskMid: { source: TRIAGE_FOLLOW_UP_SOURCE },
  triageReviewRiskWeek: { source: TRIAGE_FOLLOW_UP_SOURCE },
  frequentPresenterEdPresentations: {
    source:
      "Josh's product default, 9 Nov 2026 (D-104, care plans and safety flags); quoted from memory, check before clinical use",
  },
  tvLeaveDueBack: { source: SIGNED_AS_TYPED_10_NOV_SOURCE },
  edReferredNotSeen: { source: SIGNED_AS_TYPED_10_NOV_SOURCE },
  edStatisticsFirstBandEdge: { source: SIGNED_AS_TYPED_10_NOV_SOURCE },
  edStatisticsThirdBandEdge: { source: SIGNED_AS_TYPED_10_NOV_SOURCE },
  bedBoardReferralWaitWarning: { source: SIGNED_AS_TYPED_10_NOV_SOURCE },
  youthAgeBandUnder: { source: "Finding 36 (Josh, 27 Oct 2026), signed as typed 10 Nov 2026 (D-130, M16)" },
  olderAdultAgeBandFrom: { source: "Finding 36 (Josh, 27 Oct 2026), signed as typed 10 Nov 2026 (D-130, M16)" },
  youthServiceNoteUpTo: { source: "Finding 36 (Josh, 27 Oct 2026), signed as typed 10 Nov 2026 (D-130, M16)" },
  tierDueSoonLead: { source: ADDED_26_DEC_SOURCE },
  communityFirstContactTierOne: { source: ADDED_26_DEC_SOURCE },
  communityFirstContactTierTwo: { source: ADDED_26_DEC_SOURCE },
  communityFirstContactTierThree: { source: ADDED_26_DEC_SOURCE },
  bedHoldAtRisk: { source: ADDED_26_DEC_SOURCE },
  dischargeDateMoves: { source: ADDED_26_DEC_SOURCE },
  stayBandFirst: { source: ADDED_26_DEC_SOURCE },
  stayBandSecond: { source: ADDED_26_DEC_SOURCE },
  stayBandThird: { source: ADDED_26_DEC_SOURCE },
  notSeenPrompt: { source: ADDED_26_DEC_SOURCE },
  recentDischargeRisk: { source: ADDED_26_DEC_SOURCE },
  pastAbsenceWindow: { source: ADDED_26_DEC_SOURCE },
} satisfies Record<ClinicalValueId, ClinicalValueNote>;

/** Every value as a list, with its id, in the order Settings and the doc show them. */
export const CLINICAL_VALUE_LIST: readonly (ClinicalValueEntry &
  ClinicalValueNote & { readonly id: ClinicalValueId })[] = (Object.keys(CLINICAL_VALUES) as ClinicalValueId[]).map(
  (id) => ({ id, ...(CLINICAL_VALUES[id] as ClinicalValueEntry), ...(CLINICAL_VALUE_NOTES[id] as ClinicalValueNote) }),
);

/** How many values still wait on a clinical signature. */
export function unsignedClinicalValueCount(): number {
  return CLINICAL_VALUE_LIST.filter((entry) => entry.status !== "signed").length;
}

/**
 * The table `docs/ward-flow/clinical-values.md` carries between its markers. The doc is never
 * edited by hand: `tests/ward-clinical-values.test.ts` fails when it drifts, and
 * `UPDATE_CLINICAL_VALUES_DOC=1` on that test rewrites it.
 */
export function clinicalValuesMarkdownTable(): string {
  const cell = (text: string) => text.replaceAll("\\", "\\\\").replaceAll("|", "\\|");
  // Plain concatenation, no nested templates: the travel-band guard's comment scanner reads this file.
  const rows = CLINICAL_VALUE_LIST.map((entry) => {
    const alternatives = (entry.alternatives ?? [])
      .map((alt) => formatClinicalFigure(alt.value, entry.unit) + " (" + alt.where + ")")
      .join("; ");
    const cells = [
      entry.group,
      entry.name,
      formatClinicalFigure(entry.value, entry.unit) + (entry.adjustable ? ", default, changeable in Settings" : ""),
      clinicalValueStatusText(entry),
      entry.source,
      alternatives || "None recorded",
      "`" + entry.id + "`",
    ];
    return "| " + cells.map(cell).join(" | ") + " |";
  });
  return [
    "| Group | Rule | Value | Status | Source | Other figures seen | Id |",
    "| --- | --- | --- | --- | --- | --- | --- |",
    ...rows,
  ].join("\n");
}
