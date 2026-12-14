# Clinical values

Every threshold and timing that flags, colours or escalates a patient, referral or bed in Ward Flow,
with whether it is synthetic or signed for the prototype. Synthetic data only: no value here is a
clinical, legal or service standard. Every value, signed or not, still needs formal clinical
governance sign-off before real patient use (D-54).

- **Source of truth:** `src/components/ward-management/ward-clinical-values.ts`. The screens, the
  engine and this page all read from it. Settings shows the same list under Data and about,
  Reference, Clinical values.
- **Synthetic** means a prototype default nobody has clinically signed. It may be Josh's product
  default (the source names the decision) or a figure an earlier build typed in ("No decision
  recorded").
- **Signed** means a named person signed it for the prototype on a date. On 15 Oct 2026 Josh signed,
  as product owner, every value with a recorded source (D-56). On 16 Oct 2026 he signed the rest,
  changing two (D-63). On 20 Oct 2026 (07:02 AWST) he signed the missed bed request window (`missedRequestWindow`, 2 hours). On 9 Nov 2026 he signed the General observation interval and kept the medical trip bed review at 24 hours, signed, and four typed figures joined the list as synthetic (D-106). The same day he signed the medical clearance tracker's amber flag (`edClearanceNotRecorded`, 6 hours) (D-110). On 10 Nov 2026 he signed the referral list's Not opened yet tag (`referralNotOpened`, 30 minutes) (D-133), and chose and signed 24 hours for a ward's printed downtime pack to be listed as old (`downtimePackOld`, Batch 4 item 24, D-135). This is not clinical governance sign-off. To sign a value, change its status in the source file to `signed` with `signedBy` and
  `signedOn`. The type will not accept one without the other.
- **Other figures seen** lists a different figure another screen or document used for the same rule.
  Where screens disagreed, the figure the main app runs on was kept.
- **Where an ED wait starts (D-296, item 2):** every Emergency department wait below, the access
  target and the 24 hour mark included, is measured from the person's recorded ED arrival time,
  typed on the ED's "Ask for a bed" form. The values do not change. A request raised with no
  typed arrival still opens at the time it was raised.
- **Unknown legal status (D-69):** on 20 Oct 2026 (2:02 PM AWST) Josh ruled, in his own words:
  "Needs an involuntary-capable bed until status is set." A referral with no legal status recorded needs an involuntary-capable bed and
  never defaults to Voluntary. This is an allocation rule, not a threshold, so it is not in the table.
- **Observation levels (fix plan item 10):** on 21 Oct 2026 Josh approved five levels, replacing
  the yes/no specialling flag: General (hourly), Intermittent (every 15 or 30 minutes), Constant
  within sight (1:1), Constant within arm's length (1:1) and Two staff constant (2:1), each with a
  typed review time. A 1:1 level counts one staff against a ward's observation capacity, 2:1 counts
  two, and General and Intermittent none. Level names vary by health service, so they live once in
  `OBSERVATION_LEVEL_NAMES` in the same source file; change them there and every screen follows.
  The staff counts and intervals are in the table below. Nothing scores, suggests or places from a
  level (D-71).
- **Forecast alerts and the handover prompt (D-122):** on 10 Nov 2026 Josh ruled that this page lists
  every value that flags or escalates. The three forecast alert rules and the rail's "Handover Due"
  prompt joined the table at the figures they already ran on, synthetic until signed.
- **Software limits listed after the demo (D-176 item 6, pack F3; F-96; D-298):** limits the app already
  runs on, listed here as facts so the register is complete. None is a clinical threshold, none
  is in the table below, and none is signed by this listing.
  - **Undo window, 5 minutes.** How long a recorded decision or bed move can still be undone. Source:
    `export const UNDO_WINDOW_MINUTES = 5;` in `src/components/ward-management/ward-operational-defaults.ts`
    ("A software safety window, not a clinical or legal limit"). An Undo message that says "Undo within 5
    min" stays for the whole window (`UNDO_WINDOW_TOAST_MS`, D-187): a bed pull, Arrived at ward,
    archive and every step toast. A message that names no time stays for 8 seconds (`UNDO_TOAST_MS = 8000`).
  - **Wards asked at once, normally 3.** A coordinator normally asks up to three wards at once; a fourth
    needs a recorded reason (a warning, never a refusal). Source: `export const PARALLEL_REFERRAL_CAP = 3;`
    in `src/components/ward-management/ward-model.ts`, the default for the Settings value
    `parallelReferralCap` (`ward-configuration.ts`). The reasons offered are in `REFERRAL_CAP_REASONS`
    (`ward-change-reasons.ts`).
  - **Shared board Pause, 5 minutes (D-298, Fable S8).** On the shared board a page's Pause ends by
    itself after 5 minutes and the chip goes back to Live, so a paused desk never hides a new overdue
    or expired state for long (hazard H-28). The demo device's Pause is unchanged (D-229). Source:
    `const SHARED_PAUSE_LIMIT_MS = 5 * 60_000;` in `src/components/wf/live.tsx`. A software limit, not
    signed by this listing.
- **SMHMR (D-176 item 4, pack D1):** the form-number prefix of WA's statewide standardised mental health
  documents, as on the triage form (SMHMR900). The letters are not expanded. It names a form, not a
  value; the glossary carries the same line.
- **Transport paperwork rule (D-186 item 6, D-187 item 7, D-189 item 8(b)): not signed.** One table in
  `src/components/ward-management/ward-transport-paperwork.ts` says when a transport order is needed, by legal
  status and by same-site, different-site or unknown site. Until it is signed, an order is needed unless the
  person is voluntary, and a Form 4A or Form 4C, recorded or uploaded, clears the check. Every screen that
  uses it says "rule not signed". It is a rule, not a timing, so it has no row in the table below.
- **Dormant (D-122):** `bedHoldReview` (2 hours) is signed but nothing in the app reads it. It is kept
  and marked dormant in its source, not deleted.
- Mental Health Act periods are not here, and Ward Flow holds none (D-70, which replaced D-29). The
  only form due time is the one a person records. Legal form titles come from the Chief Psychiatrist
  register, not from this list.
- `tests/ward-clinical-values.test.ts` fails if a threshold is typed as a number elsewhere in the ward
  code, or if the table below drifts from the source file. Do not edit the table by hand. Run
  `UPDATE_CLINICAL_VALUES_DOC=1 node scripts/run-vitest.mjs run tests/ward-clinical-values.test.ts` to rewrite it.

<!-- prettier-ignore-start -->
<!-- clinical-values:start -->

| Group | Rule | Value | Status | Source | Other figures seen | Id |
| --- | --- | --- | --- | --- | --- | --- |
| Referral tiers | Tier 1 referral shown as overdue after | 1 hour | Signed for the prototype by Josh (product owner), 2026-10-15 | D-54 (10 Oct 2026); one rule since the L4 site review, 12 Oct 2026 | 8 hours (Home queue before 12 Oct 2026) | `tierOneOverdue` |
| Referral tiers | Tier 2 referral shown as overdue after | 4 hours | Signed for the prototype by Josh (product owner), 2026-10-15 | D-54 (10 Oct 2026); one rule since the L4 site review, 12 Oct 2026 | 24 hours (Home queue before 12 Oct 2026) | `tierTwoOverdue` |
| Referral tiers | Tier 3 referral shown as overdue after | 24 hours | Signed for the prototype by Josh (product owner), 2026-10-15 | D-54 (10 Oct 2026); one rule since the L4 site review, 12 Oct 2026 | 72 hours (Home queue before 12 Oct 2026) | `tierThreeOverdue` |
| Referral tiers | Any referral shown as overdue after | 72 hours | Signed for the prototype by Josh (product owner), 2026-10-15 | D-54 (10 Oct 2026) | None recorded | `anyTierOverdue` |
| Emergency department waits | ED pressure shown as elevated, and ED wait step 1 (Ask wards), from a wait of | 3 hours | Signed for the prototype by Josh (product owner), 2026-10-15 | D-22 (26 Sep 2026), labelled default | None recorded | `edElevatedPressure` |
| Emergency department waits | ED pressure shown as severe, and ED wait step 2 (Call bed manager), from a wait of | 8 hours | Signed for the prototype by Josh (product owner), 2026-10-15 | D-22 (26 Sep 2026), labelled default; the ACEM eight hour line came off screens under D-24 | None recorded | `edSeverePressure` |
| Emergency department waits | Wait in hospital shown as long, and ED wait step 3 (Consider out of area), from | 24 hours | Signed for the prototype by Josh (product owner), 2026-10-15 | D-24 (26 Sep 2026), Josh's default, shown neutral | None recorded | `longWait` |
| Emergency department waits | Wait in hospital shown in the second, danger waiting band on statistics, and ED wait step 4 (Tell executive), from | 48 hours | Signed for the prototype by Josh (product owner), 2026-10-16 | D-63 (16 Oct 2026), twice the long wait, a display band with no WA or national mark | None recorded | `veryLongWait` |
| Emergency department waits | ED access target, counted from arrival | 24 hours, default, changeable in Settings | Signed for the prototype by Josh (product owner), 2026-10-15 | Owner ruling 22 Aug 2026 (ward-model.ts provenance) | 4 hours (the original spec, superseded 22 Aug 2026) | `edAccessTarget` |
| Emergency department waits | Held psychiatric bed flagged for review after a medical trip expected to last | 24 hours | Signed for the prototype by Josh (product owner), 2026-11-09 | D-106 (Josh, 9 Nov 2026): figure kept and signed; the held bed is flagged for review, never freed by itself. The 14 Oct 2026 ruling that set this figure had no D entry | 48 hours (FD-19, 30 Aug 2026) | `edMedicalBedRelease` |
| Emergency department waits | ED patient with no medical clearance recorded flagged amber, from arrival, after | 6 hours | Signed for the prototype by Josh (product owner), 2026-11-09 | Josh sign-off 9 Nov 2026, medical clearance tracker defaults | None recorded | `edClearanceNotRecorded` |
| Emergency department waits | Return to ED after an alternative to admission prompts the team that took them to review, within | 7 days | Signed for the prototype by Josh (product owner), 2026-11-10 | Feature build plan batch 3, item 28: Josh signed 7 days on a decision card, 10 Nov 2026 (D-136) | None recorded | `diversionReturnReview` |
| Bed occupancy | Bed pressure colour on the rail, statistics and meters, amber from | 95% | Signed for the prototype by Josh (product owner), 2026-12-13 | D-438 (Josh, 13 Dec 2026, MIND-11): amber from ninety five percent full | 85% (the bed alert line from 7 Oct to 13 Dec 2026, now the marker tick only); 90% (the occupancy colour band, and All wards before 11 Oct 2026) | `bedAlertLine` |
| Bed occupancy | Thin marker tick on bed meters and charts | 85% | Signed for the prototype by Josh (product owner), 2026-12-13 | D-438 (Josh, 13 Dec 2026): the eighty five line stays as a thin marker tick only; first drawn on v6 shell boards 02 and 03b, 7 Oct 2026 | None recorded | `bedMarkerTick` |
| Bed occupancy | Service occupancy colour band, amber from | 90% | Signed for the prototype by Josh (product owner), 2026-10-15 | D-22 (26 Sep 2026), labelled default | 95% (the bed pressure amber line (D-438)) | `occupancyAmber` |
| Bed occupancy | Service occupancy colour band, surge from | 95% | Signed for the prototype by Josh (product owner), 2026-10-15 | D-22 (26 Sep 2026), labelled default | None recorded | `occupancySurge` |
| Bed occupancy | Service occupancy colour band, red from | 98% | Signed for the prototype by Josh (product owner), 2026-10-15 | D-22 (26 Sep 2026), labelled default | None recorded | `occupancyCritical` |
| Legal form warnings | Typed legal end time, urgent warning before it | 1 hour, default, changeable in Settings | Signed for the prototype by Josh (product owner), 2026-10-15 | D-24 (26 Sep 2026), Josh's default | None recorded | `dueSoonUrgent` |
| Legal form warnings | Typed legal end time, first warning before it | 3 hours, default, changeable in Settings | Signed for the prototype by Josh (product owner), 2026-10-15 | D-24 (26 Sep 2026), Josh's default | None recorded | `dueSoon` |
| Alerts and holds | Unanswered Pull now returns to the coordinator after | 15 minutes | Signed for the prototype by Josh (product owner), 2026-10-15 | Josh accepted, global alerts option A, 10 Oct 2026 | None recorded | `pullNowAnswer` |
| Alerts and holds | Pull now stays live, if nobody pulls or stands it down, for | 4 hours | Signed for the prototype by Josh (product owner), 2026-10-15 | Global alerts option A, 10 Oct 2026 | None recorded | `pullNowLive` |
| Alerts and holds | Pull time limit on an accepting bed | 4 hours, default, changeable in Settings | Signed for the prototype by Josh (product owner), 2026-10-15 | Owner answer 35, 17 Sep 2026 (ward-model.ts provenance) | None recorded | `pullHold` |
| Alerts and holds | Extra-travel pull time adds | 1 hour | Signed for the prototype by Josh (product owner), 2026-10-21 | Josh, 21 Oct 2026, D-75 item 5 (ward-model.ts provenance) | None recorded | `extraTravelHold` |
| Alerts and holds | Pulled bed without a confirmed dispatch flagged for review after | 2 hours | Signed for the prototype by Josh (product owner), 2026-10-15 | Josh, 26 Sep 2026, his default. Dormant (D-122, 10 Nov 2026): signed, but no operational code uses it (only this reference list shows it); kept, not deleted | None recorded | `bedHoldReview` |
| Alerts and holds | Ward bed count named as not checked after | 1 hour | Signed for the prototype by Josh (product owner), 2026-10-16 | D-63 (16 Oct 2026), local workflow choice, no external source | None recorded | `bedCountFresh` |
| Alerts and holds | Downtime pack shown as stale after | 1 hour | Signed for the prototype by Josh (product owner), 2026-10-16 | D-63 (16 Oct 2026), local workflow choice; each health service's business continuity plan sets downtime report refresh | None recorded | `downtimePackStale` |
| Alerts and holds | Ward's printed downtime pack listed as old after | 24 hours | Signed for the prototype by Josh (product owner), 2026-11-10 | Josh, 10 Nov 2026, decision card (Batch 4 item 24, D-135); each health service's business continuity plan sets how often paper is refreshed | None recorded | `downtimePackOld` |
| Alerts and holds | Bed left as preparing or cleaning flagged after | 61 minutes | Signed for the prototype by Josh (product owner), 2026-10-16 | D-63 (16 Oct 2026), more than an hour, local workflow choice | None recorded | `preparingBedStale` |
| Alerts and holds | Quoted transport ETA prompts a provider check after | 90 minutes | Synthetic value | 3 December 2026 audit execution plan, Batch 4 travel advisory; synthetic operational reminder | None recorded | `quotedEtaReview` |
| Alerts and holds | Transport booking estimate raised in Alerts once passed by | 10 minutes | Synthetic value | Josh, 27 Oct 2026, 10:02 PM AWST, chat approval of 10 minutes (P068); synthetic until signed | None recorded | `bookingEstimatePassed` |
| Alerts and holds | Longest a bed can stay pulled, extensions included | 12 hours | Signed for the prototype by Josh (product owner), 2026-11-09 | D-120 (Josh, 9 Nov 2026, decision card on the discharge and capacity review page): signed the proposed pull limit (feature 11) | None recorded | `pullHoldMaxTotal` |
| Alerts and holds | Transport job shown as delayed if not accepted after | 30 minutes | Signed for the prototype by Josh (product owner), 2026-11-09 | D-120 (Josh, 9 Nov 2026, decision card on the discharge and capacity review page): signed 30 minutes (feature 25) | None recorded | `transportAcceptDelay` |
| Alerts and holds | A red (act now) alert or task can be snoozed for at most | 1 hour | Synthetic value | Added to the register 9 Nov 2026 (D-106); no clinical decision yet | None recorded | `redRowSnoozeCap` |
| Alerts and holds | Carer, PSP and MHAS notification task stays listed, after an involuntary admission, transfer or discharge, for | 72 hours | Synthetic value | Added to the register 9 Nov 2026 (D-106); no clinical decision yet | None recorded | `supportNotificationLookback` |
| Alerts and holds | Alert raised when a bed type is expected to be this many beds short tomorrow | 3, default, changeable in Settings | Synthetic value | Forecasting build (Josh, 23 Oct 2026, per the forecast source comments; no decision entry), labelled default; added to the register 10 Nov 2026 (D-122) | None recorded | `forecastShortAlert` |
| Alerts and holds | Alert raised when someone in ED is expected to pass the access target within | 12 hours, default, changeable in Settings | Synthetic value | Forecasting build (Josh, 23 Oct 2026, per the forecast source comments; no decision entry), labelled default; added to the register 10 Nov 2026 (D-122) | None recorded | `forecastEdRiskLead` |
| Alerts and holds | Alert raised when tomorrow's expected free beds dropped since the last look by | 2, default, changeable in Settings | Synthetic value | Forecasting build (Josh, 23 Oct 2026, per the forecast source comments; no decision entry), labelled default; added to the register 10 Nov 2026 (D-122) | None recorded | `forecastWorseAlert` |
| Alerts and holds | Rail shows Handover Due once the shift has this long or less to run | 15 minutes | Synthetic value | Shift ring on the rail, in the 27 Sep 2026 source snapshot with no decision recorded; added to the register 10 Nov 2026 (D-122) | None recorded | `handoverDuePrompt` |
| Alerts and holds | TV tile shows when its figure changed, for | 15 minutes | Signed for the prototype by Josh (product owner), 2026-11-10 | D-137 (Josh, 10 Nov 2026), plan item 43: TV "Changed HH:MM" mark on the ward and bed meeting TVs | None recorded | `tvChangeMark` |
| Alerts and holds | Handover page lists your own open work to hand on once the shift has this long or less to run | 30 minutes | Signed for the prototype by Josh (product owner), 2026-11-10 | Feature build plan batch 3, item 21: Josh signed 30 minutes on a decision card, 10 Nov 2026 (D-136) | None recorded | `handoverOwnWorkLead` |
| Arrivals and answers | Arrival counted as late, past the estimate, after | 1 hour | Signed for the prototype by Josh (product owner), 2026-10-15 | D-22 (26 Sep 2026), labelled default | None recorded | `lateArrivalGrace` |
| Arrivals and answers | Ward that has not answered a referral, first reminder after | 2 hours | Signed for the prototype by Josh (product owner), 2026-10-15 | D-22 (26 Sep 2026), labelled default | None recorded | `silentWardFirstReminder` |
| Arrivals and answers | Ward that has not answered a referral, second reminder after | 4 hours | Signed for the prototype by Josh (product owner), 2026-10-15 | D-22 (26 Sep 2026), labelled default | None recorded | `silentWardSecondReminder` |
| Arrivals and answers | Bed request with no ward asked counted as missed after | 2 hours | Signed for the prototype by Josh (product owner), 2026-10-20 | Product brief success measure 2 (25 Sep 2026); signed off by owner Josh, 07:02 AWST 20 Oct 2026, prototype | None recorded | `missedRequestWindow` |
| Arrivals and answers | Sent referral tagged Not opened yet when no ward has opened it after | 30 minutes | Signed for the prototype by Josh (product owner), 2026-11-10 | D-133 (Josh, 10 Nov 2026): signed 30 minutes for the referral list's Not opened yet tag (item 16) | None recorded | `referralNotOpened` |
| Arrivals and answers | Decision target, ward answers a referral within | 2 hours, default, changeable in Settings | Signed for the prototype by Josh (product owner), 2026-10-15 | Stream A, 9 Oct 2026, labelled default | None recorded | `wardAnswerTarget` |
| Arrivals and answers | Decision target, transfer accepted within | 4 hours, default, changeable in Settings | Signed for the prototype by Josh (product owner), 2026-10-15 | Stream A, 9 Oct 2026, labelled default | None recorded | `transferAcceptanceTarget` |
| Arrivals and answers | Decision target, transport booked within | 1 hour, default, changeable in Settings | Signed for the prototype by Josh (product owner), 2026-10-15 | Stream A, 9 Oct 2026, labelled default | None recorded | `transportBookedTarget` |
| Arrivals and answers | Expected arrival flagged after waiting, voluntary | 48 hours | Signed for the prototype by Josh (product owner), 2026-10-15 | Josh, 7 Sep 2026 | None recorded | `expectFlagVoluntary` |
| Arrivals and answers | Expected arrival flagged after waiting, involuntary | 7 days | Signed for the prototype by Josh (product owner), 2026-10-15 | Josh, 7 Sep 2026 | None recorded | `expectFlagInvoluntary` |
| Arrivals and answers | Expected referral flagged to reconsider after | 72 hours | Signed for the prototype by Josh (product owner), 2026-10-15 | Josh, 7 Sep 2026 | None recorded | `expectReconsider` |
| Discharge, leave and absence | Discharge prep prompt opens before the expected discharge | 24 hours | Signed for the prototype by Josh (product owner), 2026-10-16 | D-63 (16 Oct 2026), local workflow choice; matches the pre-discharge medical review window in the WACHS Criteria Led Discharge Guideline | None recorded | `dischargePrepWindow` |
| Discharge, leave and absence | Criteria led discharge criteria need a fresh psychiatrist review after | 24 hours | Signed for the prototype by Josh (product owner), 2026-10-16 | D-63 (16 Oct 2026), WACHS Criteria Led Discharge Guideline (16 Apr 2026), s 2.5 and s 3: a medical review within this window before discharge. Shortened from the D-60 figure | None recorded | `dischargeCriteriaValidity` |
| Discharge, leave and absence | Leave paper warned as possibly not current once written more than | 3 days | Synthetic value | Added to the register 9 Nov 2026 (D-106); no clinical decision yet | None recorded | `oldLeavePaper` |
| Discharge, leave and absence | Leave bed flagged to consider opening after | 24 hours | Signed for the prototype by Josh (product owner), 2026-10-15 | D-23 (26 Sep 2026), Josh's default | None recorded | `leaveOpenWarning` |
| Discharge, leave and absence | Bed held for a person absent without leave flagged for review after | 4 hours | Signed for the prototype by Josh (product owner), 2026-10-16 | D-63 (16 Oct 2026), local workflow choice; MP 0012/16 leaves AWOL procedures to each health service. Review warning paused by D-65, then switched on again on 20 Oct 2026 when Josh turned on all features (flag awol-bed-hold-review) | None recorded | `awolBedHoldWarning` |
| Discharge, leave and absence | Community treatment order follow up booked within, after departure | 7 days | Signed for the prototype by Josh (product owner), 2026-10-15 | D-58 (15 Oct 2026), 7 days from the national KPI for community care within 7 days of discharge (AIHW). The KPI counts a completed contact after discharge from a public acute mental health unit. This check looks for a booking within the window on every discharge, with extra items for a CTO patient | None recorded | `ctoFollowUpWindow` |
| Discharge, leave and absence | Stay long enough to prompt a discharge plan, and escalation dossier, from | 7 days | Signed for the prototype by Josh (product owner), 2026-10-15 | Ward board long stay line; no decision recorded for the Top 25 dossier | None recorded | `longStayPrompt` |
| Discharge, leave and absence | Stay with no expected discharge date prompted to record one, from | 48 hours | Signed for the prototype by Josh (product owner), 2026-12-01 | D-339 item 4 (Josh, 1 Dec 2026): prompted after two days, never blocked | None recorded | `noExpectedDatePrompt` |
| Discharge, leave and absence | Passed expected discharge date counted as no plan, after | 24 hours | Signed for the prototype by Josh (product owner), 2026-12-04 | 17d, 1 Dec 2026 practice audit, approved by Josh 4 Dec 2026: a passed date is no plan once a day has passed | None recorded | `passedDateNotAPlan` |
| Discharge, leave and absence | Long-stay band, stay of at least | 21 days | Signed for the prototype by Josh (product owner), 2026-12-04 | 22a, 1 Dec 2026 practice audit, approved by Josh 4 Dec 2026: 21 days; WA's own definition not confirmed | None recorded | `longStayBand` |
| Discharge, leave and absence | Delayed discharge escalated, by recorded hours, after more than | 72 hours | Signed for the prototype by Josh (product owner), 2026-10-16 | D-63 (16 Oct 2026), local workflow choice, counted from the typed expected date | None recorded | `delayedDischargeEscalation` |
| Discharge, leave and absence | Readmission flag, discharged from a ward within | 28 days | Signed for the prototype by Josh (product owner), 2026-10-15 | D-58 (15 Oct 2026), national mental health KPI for readmission within 28 days (AIHW); a prompt to look | None recorded | `readmissionWindow` |
| Discharge, leave and absence | Discharge date flagged as slipping, later than first set by more than | 3 days | Signed for the prototype by Josh (product owner), 2026-11-09 | D-120 (Josh, 9 Nov 2026, decision card on the discharge and capacity review page): signed 3 days (feature 6) | None recorded | `eddSlipFlag` |
| Access and privacy | Patient record opened outside your care (break glass) stays open for | 1 hour | Signed for the prototype by Josh (product owner), 2026-10-16 | D-63 (16 Oct 2026), local privacy choice under MP 0015/16 need to know and audit | None recorded | `breakGlassWindow` |
| Access and privacy | Break glass openings in the counting window before the coordinator is told it is a pattern | 3 | Signed for the prototype by Josh (product owner), 2026-10-16 | D-63 (16 Oct 2026), local privacy choice; every opening is still reviewed | None recorded | `breakGlassPerShift` |
| Access and privacy | Counting window for a break glass pattern, the last | 12 hours | Signed for the prototype by Josh (product owner), 2026-10-16 | D-63 (16 Oct 2026), the longest common WA shift | None recorded | `breakGlassShift` |
| Access and privacy | Emergency department keeps sight of a patient after they reach the ward for | 24 hours | Signed for the prototype by Josh (product owner), 2026-10-16 | D-63 (16 Oct 2026), local privacy choice | None recorded | `edHandoffWindow` |
| Access and privacy | Ward keeps sight of a patient after they leave, for the follow up, for | 7 days | Signed for the prototype by Josh (product owner), 2026-10-16 | D-63 (16 Oct 2026), the same figure as the 7 day follow up | None recorded | `wardHandoffWindow` |
| Access and privacy | A shared computer locks after no use for | 15 minutes | Signed for the prototype by Josh (product owner), 2026-10-16 | D-63 (16 Oct 2026), Australian Government ISM-0428: lock after at most 15 minutes of inactivity. Checked against the September 2026 ISM on cyber.gov.au (D-65) | None recorded | `idleLock` |
| Access and privacy | Executive headline counts of people below this show as fewer than this | 5 | Signed for the prototype by Josh (product owner), 2026-10-16 | D-63 (16 Oct 2026), common Australian small cell practice (counts under 5) | None recorded | `smallNumberHidden` |
| Access and privacy | Cover for a second ward or ED lasts at most | 12 hours | Signed for the prototype by Josh (product owner), 2026-10-16 | D-63 (16 Oct 2026), the same figure as the break glass counting window; worded in hours, not one shift (D-194) | None recorded | `coverLength` |
| Access and privacy | The signed-in shared site asks for a fresh sign-in after | 12 hours | Signed for the prototype by Josh (product owner), 2026-10-17 | D-65 (17 Oct 2026), Australian Government ISM-0428: sessions end after at most twelve hours. Checked against the September 2026 ISM on cyber.gov.au | None recorded | `sessionLimit` |
| Access and privacy | The shared site warns that the sign-in limit is near, before it ends, by | 10 minutes | Signed for the prototype by Josh (product owner), 2026-10-21 | Audit 4 A4-05 (Josh, 21 Oct 2026): ten minutes to finish and save before the sign-in limit | None recorded | `sessionWarning` |
| Access and privacy | Granting access or opening a record outside your care needs a sign-in within the last | 10 minutes | Signed for the prototype by Josh (product owner), 2026-10-16 | D-63 (16 Oct 2026), local security choice, stricter than NIST SP 800-63B | None recorded | `stepUpWindow` |
| Access and privacy | Access review lists a role ending within | 14 days | Signed for the prototype by Josh (product owner), 2026-10-16 | D-63 (16 Oct 2026), local choice, two weeks to renew | None recorded | `accessExpiringSoon` |
| Access and privacy | A role not used for this long is switched off by itself | 45 days | Signed for the prototype by Josh (product owner), 2026-10-16 | D-63 (16 Oct 2026), Australian Government ISM-1404 and ISM-1648: access disabled after 45 days of inactivity. Was 90 days. Checked against the September 2026 ISM on cyber.gov.au (D-65) | None recorded | `accessUnused` |
| Access and privacy | A role is granted for at most | 365 days | Signed for the prototype by Josh (product owner), 2026-10-23 | D-80 (23 Oct 2026), a 12 month ceiling that fits the quarterly access review | None recorded | `accessMaxTerm` |
| Access and privacy | A request for access answered with Give grants the role for | 90 days | Synthetic value | Added to the register 9 Nov 2026 (D-106); no clinical decision yet | None recorded | `accessGrantDefault` |
| Observation levels | General observation interval | 1 hour | Signed for the prototype by Josh (product owner), 2026-11-09 | D-72 item 5 and D-106 (Josh, 9 Nov 2026): General observation interval: hourly (audit F3, Option A) | None recorded | `observationGeneral` |
| Observation levels | Intermittent observation, shorter interval | 15 minutes | Signed for the prototype by Josh (product owner), 2026-10-21 | Fix plan item 10 (21 Oct 2026) | None recorded | `observationIntermittentShort` |
| Observation levels | Intermittent observation, longer interval | 30 minutes | Signed for the prototype by Josh (product owner), 2026-10-21 | Fix plan item 10 (21 Oct 2026) | None recorded | `observationIntermittentLong` |
| Triage urgency | Triage urgency B: seen within | 2 hours | Signed for the prototype by Josh (product owner), 2026-11-14 | D-209 item 7 (Josh, 14 Nov 2026): matches WA Health's "Triage to Discharge" Mental Health Framework for Statewide Standardised Clinical Documentation, Version 11.0 (9 Aug 2021), Appendix 1, Crisis Triage Rating Scale, word for word; the triage form itself (SMHMR900) is not public | None recorded | `triageUrgencyB` |
| Triage urgency | Triage urgency C: seen within | 12 hours | Signed for the prototype by Josh (product owner), 2026-11-14 | D-209 item 7 (Josh, 14 Nov 2026): matches WA Health's "Triage to Discharge" Mental Health Framework for Statewide Standardised Clinical Documentation, Version 11.0 (9 Aug 2021), Appendix 1, Crisis Triage Rating Scale, word for word; the triage form itself (SMHMR900) is not public | None recorded | `triageUrgencyC` |
| Triage urgency | Triage urgency D: seen within | 48 hours | Signed for the prototype by Josh (product owner), 2026-11-14 | D-209 item 7 (Josh, 14 Nov 2026): matches WA Health's "Triage to Discharge" Mental Health Framework for Statewide Standardised Clinical Documentation, Version 11.0 (9 Aug 2021), Appendix 1, Crisis Triage Rating Scale, word for word; the triage form itself (SMHMR900) is not public | None recorded | `triageUrgencyD` |
| Triage urgency | Triage urgency E: seen within | 14 days | Signed for the prototype by Josh (product owner), 2026-11-14 | D-209 item 7 (Josh, 14 Nov 2026): matches WA Health's "Triage to Discharge" Mental Health Framework for Statewide Standardised Clinical Documentation, Version 11.0 (9 Aug 2021), Appendix 1, Crisis Triage Rating Scale, word for word; the triage form itself (SMHMR900) is not public | None recorded | `triageUrgencyE` |
| Triage urgency | Triage follow-up choice: contact within | 24 hours | Synthetic value | Typed in the triage files before 13 Nov 2026 ("JOSH SETS THESE before clinical use"); listed unchanged by D-186 item 16, awaiting Josh's sign-off | None recorded | `triageFollowUpSoon` |
| Triage urgency | Triage follow-up choice, and the window the hint suggests: contact within | 72 hours | Synthetic value | Typed in the triage files before 13 Nov 2026 ("JOSH SETS THESE before clinical use"); listed unchanged by D-186 item 16, awaiting Josh's sign-off | None recorded | `triageFollowUpHint` |
| Triage urgency | Triage follow-up choice: contact within (longest) | 7 days | Synthetic value | Typed in the triage files before 13 Nov 2026 ("JOSH SETS THESE before clinical use"); listed unchanged by D-186 item 16, awaiting Josh's sign-off | None recorded | `triageFollowUpWeek` |
| Triage urgency | Triage review risk by choice | 24 hours | Synthetic value | Typed in the triage files before 13 Nov 2026 ("JOSH SETS THESE before clinical use"); listed unchanged by D-186 item 16, awaiting Josh's sign-off | None recorded | `triageReviewRiskSoon` |
| Triage urgency | Triage review risk by choice (middle) | 72 hours | Synthetic value | Typed in the triage files before 13 Nov 2026 ("JOSH SETS THESE before clinical use"); listed unchanged by D-186 item 16, awaiting Josh's sign-off | None recorded | `triageReviewRiskMid` |
| Triage urgency | Triage review risk by choice (longest) | 7 days | Synthetic value | Typed in the triage files before 13 Nov 2026 ("JOSH SETS THESE before clinical use"); listed unchanged by D-186 item 16, awaiting Josh's sign-off | None recorded | `triageReviewRiskWeek` |
| Patient flags | Frequent presenter tag shown at ED presentations in 12 months | 4 | Synthetic value | Josh's product default, 9 Nov 2026 (D-104, care plans and safety flags); quoted from memory, check before clinical use | None recorded | `frequentPresenterEdPresentations` |
| Discharge, leave and absence | Ward TV lists a leave return due within | 12 hours | Signed for the prototype by Josh (product owner), 2026-11-10 | Typed inline before 10 Nov 2026; signed as it was by Josh (D-130, M16) | None recorded | `tvLeaveDueBack` |
| Emergency department waits | ED flags a referral not yet seen after | 1 hour | Signed for the prototype by Josh (product owner), 2026-11-10 | Typed inline before 10 Nov 2026; signed as it was by Josh (D-130, M16) | None recorded | `edReferredNotSeen` |
| Emergency department waits | ED statistics first wait band ends at | 4 hours | Signed for the prototype by Josh (product owner), 2026-11-10 | Typed inline before 10 Nov 2026; signed as it was by Josh (D-130, M16) | None recorded | `edStatisticsFirstBandEdge` |
| Emergency department waits | ED statistics third wait band starts at | 12 hours | Signed for the prototype by Josh (product owner), 2026-11-10 | Typed inline before 10 Nov 2026; signed as it was by Josh (D-130, M16) | None recorded | `edStatisticsThirdBandEdge` |
| Arrivals and answers | Ward bed board referral chip shown as a warning after | 4 hours | Signed for the prototype by Josh (product owner), 2026-11-10 | Typed inline before 10 Nov 2026; signed as it was by Josh (D-130, M16) | None recorded | `bedBoardReferralWaitWarning` |
| Age bands | Youth age band: under | 18 years | Signed for the prototype by Josh (product owner), 2026-11-10 | Finding 36 (Josh, 27 Oct 2026), signed as typed 10 Nov 2026 (D-130, M16) | None recorded | `youthAgeBandUnder` |
| Age bands | Older adult age band: from | 65 years | Signed for the prototype by Josh (product owner), 2026-11-10 | Finding 36 (Josh, 27 Oct 2026), signed as typed 10 Nov 2026 (D-130, M16) | None recorded | `olderAdultAgeBandFrom` |
| Age bands | Youth service may still accept an adult up to | 24 years | Signed for the prototype by Josh (product owner), 2026-11-10 | Finding 36 (Josh, 27 Oct 2026), signed as typed 10 Nov 2026 (D-130, M16) | None recorded | `youthServiceNoteUpTo` |

<!-- clinical-values:end -->
<!-- prettier-ignore-end -->
