# Ward Flow — decision log

A short record of project-level decisions: how the work is run, what is in and out of scope, and
where the product is going. Newest at the bottom. Detailed clinical and product rulings on how a
screen or the engine behaves stay in [`OWNER-RULINGS.md`](OWNER-RULINGS.md); this log points there
when a decision here depends on one.

**This log is the one home for new decisions (Josh, 7 November 2026).** Record every new decision or
ruling here. Do not start new `owner-*.md` files; the existing ones stay as dated records, indexed by
[`OWNER-RULINGS.md`](OWNER-RULINGS.md).

**How to add an entry.** Add a numbered entry at the bottom with the date, who decided, the
decision in one or two sentences, and why. Never rewrite an old entry's decision; a wording or citation correction is allowed when a later entry discloses it (D-107). If a decision is reversed,
add a new entry that says which one it replaces, and mark the old one "Replaced by D-n".

_Updated 2026-12-09 - added D-434; earlier: added D-433; earlier: added D-139, added D-121 and D-122 and corrected the D-58, D-74, D-94 and D-100 status rows; Documentation owns. Earlier changes are in Git history._

---

## Status of every entry

Checked 9 November 2026 (D-107 audit). "Partly replaced" means part of the entry still applies; the entry itself says which part. "Source unverified" means Josh's own words were not found; the entry stays until he keeps or strikes it.

| ID                                                                                                                                                                             | Short title                                                                                                                   | Status                                                                                      |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| [D-1](#d-1-ward-flow-is-local-only-with-no-linked-repository-replaced-by-d-27)                                                                                                 | Ward Flow is local only, with no linked repository                                                                            | Replaced by D-27                                                                            |
| [D-2](#d-2-railway-is-disconnected)                                                                                                                                            | Railway is disconnected                                                                                                       | Partly replaced (hosting record, 27 Sep 2026)                                               |
| [D-3](#d-3-the-psychsift-and-database-code-is-being-retired-from-ward-flow)                                                                                                    | The PsychSift and Database code is being retired from Ward Flow                                                               | Active                                                                                      |
| [D-4](#d-4-synthetic-patients-only)                                                                                                                                            | Synthetic patients only                                                                                                       | Active                                                                                      |
| [D-5](#d-5-parallel-threads-in-separate-worktrees-folded-one-at-a-time)                                                                                                        | Parallel threads in separate worktrees, folded one at a time                                                                  | Partly replaced by D-26                                                                     |
| [D-6](#d-6-aboriginal-cultural-safety-review-deferred)                                                                                                                         | Aboriginal cultural safety review deferred                                                                                    | Active                                                                                      |
| [D-7](#d-7-the-first-four-milestones-in-this-order)                                                                                                                            | The first four milestones, in this order                                                                                      | Active                                                                                      |
| [D-8](#d-8-joshs-standing-rulings-numbered-r1-to-r16-for-every-session-and-tool)                                                                                               | Standing rulings R1 to R16                                                                                                    | Partly replaced by D-27, D-28, D-107, D-218 (legal disclaimer wording)                      |
| [D-9](#d-9-joshs-rulings-of-25-september-1143-to-1200-r17-to-r21)                                                                                                              | Rulings R17 to R21                                                                                                            | Active                                                                                      |
| [D-10](#d-10-gate-build-type-check-r22)                                                                                                                                        | Gate build type check (R22)                                                                                                   | Active                                                                                      |
| [D-11](#d-11-rulings-of-25-september-1241-r23-to-r25)                                                                                                                          | Rulings R23 to R25                                                                                                            | Partly replaced by D-26                                                                     |
| [D-12](#d-12-rulings-of-25-september-1243-r26-to-r31)                                                                                                                          | Rulings R26 to R31                                                                                                            | Partly replaced by D-26                                                                     |
| [D-13](#d-13-tooling-tests-in-batch-gates-r32)                                                                                                                                 | Tooling tests in batch gates (R32)                                                                                            | Active                                                                                      |
| [D-14](#d-14-standing-defaults-decide-small-things-without-asking)                                                                                                             | Standing defaults: decide small things without asking                                                                         | Partly replaced by D-28                                                                     |
| [D-15](#d-15-rulings-of-25-september-1326-r33-to-r35)                                                                                                                          | Rulings R33 to R35                                                                                                            | Active                                                                                      |
| [D-16](#d-16-legal-overrides-and-form-receipts-25-september-1351-utc)                                                                                                          | Legal overrides and form receipts, 25 September 13:51 UTC                                                                     | Partly replaced by D-189, D-209 (ward authorisation is shown, never blocks)                 |
| [D-17](#d-17-morning-roll-up-time-is-joshs-own-default-25-september)                                                                                                           | Morning roll-up time is Josh's own default                                                                                    | Active                                                                                      |
| [D-18](#d-18-the-privacy-lock-stops-saving-only-for-typed-text-25-september)                                                                                                   | The privacy lock stops saving only for typed text                                                                             | Partly replaced by D-72 (saving goes on without the typed text); see also D-67              |
| [D-19](#d-19-rulings-of-25-september-evening-walkthrough-leave-beds-psychsift-gender-display)                                                                                  | Rulings of 25 September evening                                                                                               | Active                                                                                      |
| [D-20](#d-20-one-high-contrast-colour-check-retired-26-september)                                                                                                              | One high-contrast colour check retired                                                                                        | Active                                                                                      |
| [D-21](#d-21-coordinator-bed-board-all-nine-recommended-answers-26-september)                                                                                                  | Coordinator bed board answers                                                                                                 | Active                                                                                      |
| [D-22](#d-22-no-legal-limits-in-hour-rules-the-rest-are-labelled-defaults-26-september)                                                                                        | No legal limits in hour rules; the rest are labelled defaults                                                                 | Partly replaced by D-218 (label wording)                                                    |
| [D-23](#d-23-leave-bed-fields-kept-patient-search-stops-matching-by-ward-26-september)                                                                                         | Leave-bed fields kept; patient search stops matching by ward                                                                  | Partly replaced by D-551                                                                    |
| [D-24](#d-24-hour-rules-morning-list-all-a-26-september)                                                                                                                       | Hour-rules morning list: all A                                                                                                | Partly replaced by D-438 (85% tick kept), D-218 (label wording)                             |
| [D-25](#d-25-the-lone-patient-check-counts-free-beds-on-both-matching-paths-26-september)                                                                                      | The lone-patient check counts free beds on both matching paths                                                                | Active                                                                                      |
| [D-26](#d-26-select-fold-checks-by-changed-risk-27-september)                                                                                                                  | Select fold checks by changed risk                                                                                            | Active                                                                                      |
| [D-27](#d-27-ward-flow-uses-its-dedicated-repository-28-september)                                                                                                             | Ward Flow uses its dedicated repository                                                                                       | Active                                                                                      |
| [D-28](#d-28-design-modernization--anti-box-architecture-30-september-2026)                                                                                                    | Design modernisation and anti-box rules                                                                                       | Partly replaced by D-42, D-94; Source unverified                                            |
| [D-29](#d-29-act-time-limits-shown-as-a-labelled-synthetic-demo-4-october-2026)                                                                                                | Act time limits shown as a labelled synthetic demo                                                                            | Replaced by D-70                                                                            |
| [D-30](#d-30-central-coordinator-approval-for-inter-ward-bed-transfers-6-october-2026)                                                                                         | Coordinator approves inter-ward transfers                                                                                     | Kept by D-785; community deferral replaced by D-76                                          |
| [D-31](#d-31-gender-diverse-bed-placement-policy--clinical-override-safety-6-october-2026)                                                                                     | Gender-diverse bed placement needs clinician review                                                                           | Kept by D-785; source unverified                                                            |
| [D-32](#d-32-fifo-waiting-time-with-clinical-triage-badging-vs-algorithmic-urgency-sorting-6-october-2026)                                                                     | Wait order with triage badges                                                                                                 | Kept by D-785; source unverified                                                            |
| [D-33](#d-33-separation-of-local-ward-shift-notes-from-statewide-coordinator-telemetry-6-october-2026)                                                                         | Ward shift notes stay local                                                                                                   | Kept by D-785; source unverified                                                            |
| [D-34](#d-34-acute-medical-deterioration-bed-release-and-escalation-protocol-6-october-2026)                                                                                   | Medical deterioration releases the bed                                                                                        | Active, confirmed and reworded by D-555                                                     |
| [D-35](#d-35-deferral-of-regional-multi-leg-transport--rfds-repatriation-6-october-2026)                                                                                       | Regional multi-leg transport deferred                                                                                         | Kept by D-785; source unverified                                                            |
| [D-36](#d-36-affirmation-of-external-governance--clinical-safety-hard-gates-6-october-2026-replaced-by-d-87)                                                                   | External governance hard gates                                                                                                | Replaced by D-87                                                                            |
| [D-37](#d-37-external-governance-hard-gate-operational-postures--resolution-roadmap-6-october-2026-replaced-by-d-87)                                                           | Governance gate postures                                                                                                      | Replaced by D-87                                                                            |
| [D-38](#d-38-leave-absent-without-leave-and-cto-on-the-patient-page-9-october-2026)                                                                                            | Leave, absent without leave and CTO on the Patient page                                                                       | Partly replaced by D-105 (next of kin and carer may be recorded)                            |
| [D-39](#d-39-patients-are-identified-by-umrn-never-by-a-wf-number-9-october-2026)                                                                                              | Patients are identified by UMRN, never by a WF number                                                                         | Active                                                                                      |
| [D-40](#d-40-a-second-community-treatment-order-keeps-the-first-9-october-2026)                                                                                                | A second community treatment order keeps the first                                                                            | Active                                                                                      |
| [D-41](#d-41-delays-board-filters-narrow-the-table-and-state-the-hidden-count-9-october-2026)                                                                                  | Delays board filters narrow the table and state the hidden count                                                              | Active                                                                                      |
| [D-42](#d-42-12px-typography-floor-with-no-uppercase-exception-reaffirmed-in-design-system-v9-910-october-2026)                                                                | 12px type floor, no uppercase exception                                                                                       | Active                                                                                      |
| [D-43](#d-43-colour-lives-in-glyphs-and-the-hero-red-means-act-now-with-a-thin-1px-edge-never-a-fill-9-october-2026)                                                           | Colour in glyphs; thin act-now edge                                                                                           | Partly replaced by D-94                                                                     |
| [D-44](#d-44-compact-sizing-white-cards-and-smaller-text-retained-over-expression-test-card-tints-9-october-2026)                                                              | Compact sizing and white cards                                                                                                | Active                                                                                      |
| [D-45](#d-45-phone-is-its-own-390844-design-never-a-desktop-reflow-9-october-2026)                                                                                             | Phone is its own 390×844 design, never a desktop reflow                                                                       | Partly replaced by D-112, D-256 (glass bottom bar)                                          |
| [D-46](#d-46-every-page-has-a-focal-part-a-part-of-its-own-a-page-specific-hero-and-command-bar-action-rules-9-october-2026)                                                   | Every page has a focal part                                                                                                   | Active                                                                                      |
| [D-47](#d-47-glass-stays-about-80-opaque-with-the-top-sheen-kept-10-october-2026)                                                                                              | Glass stays about 80% opaque with the top sheen kept                                                                          | Active                                                                                      |
| [D-48](#d-48-figures-stay-in-geist-mono-with-tabular-digits-while-chart-axes-use-geist-sans-10-october-2026)                                                                   | Figures in Geist Mono                                                                                                         | Active                                                                                      |
| [D-49](#d-49-ward-flow-44px-default-row-target-dense-36px-touch-52px-vs-retired-48px-psychsift-tap-knob-10-october-2026)                                                       | 44px default row target                                                                                                       | Active                                                                                      |
| [D-50](#d-50-neutral-t1-urgency-pill-vs-form-1a-amber-statutory-warning-badge-10-october-2026)                                                                                 | Neutral T1 pill, amber Form 1A badge                                                                                          | Active                                                                                      |
| [D-51](#d-51-delays-filters-hide-rows-with-a-stated-hidden-count-while-other-queues-highlight-by-default-10-october-2026)                                                      | Delays filters state the hidden count                                                                                         | Active                                                                                      |
| [D-52](#d-52-10-october-page-review-rulings-time-axis-overdue-zone-15px20px-strip-figures-8px-people-pips-and-incremental-shared-parts-10-october-2026)                        | 10 October page review rulings                                                                                                | Active                                                                                      |
| [D-53](#d-53-elevate-design-language-and-glare-mode-adopted-for-design-system-v9-10-october-2026)                                                                              | Elevate design language and Glare mode                                                                                        | Active                                                                                      |
| [D-54](#d-54-tier-time-thresholds-remain-synthetic-demo-values-requiring-clinical-sign-off-10-october-2026)                                                                    | Tier time thresholds remain synthetic demo values requiring clinical sign-off                                                 | Active                                                                                      |
| [D-55](#d-55-supabase-is-ward-flows-database-and-sign-in-provider-and-azure-is-retired-15-october-2026)                                                                        | Supabase is Ward Flow's database and sign-in provider, and Azure is retired                                                   | Active                                                                                      |
| [D-56](#d-56-josh-signs-the-clinical-values-that-have-a-recorded-source-for-the-prototype-15-october-2026)                                                                     | Josh signs the clinical values that have a recorded source, for the prototype                                                 | Partly replaced by D-438 (bed alert now 95%)                                                |
| [D-57](#d-57-twenty-top-25-items-move-from-the-showcase-into-the-real-screens-each-behind-its-own-flag-15-october-2026)                                                        | Twenty Top 25 items into real screens                                                                                         | Partly replaced by D-71 (no suggested wards), D-93 (no legal time left)                     |
| [D-58](#d-58-josh-signs-three-more-clinical-values-that-have-a-national-source-for-the-prototype-15-october-2026)                                                              | Josh signs three more clinical values that have a national source, for the prototype                                          | Corrected by D-122 (two values)                                                             |
| [D-59](#d-59-each-role-sees-only-what-it-needs-from-one-access-table-15-october-2026)                                                                                          | Each role sees only what it needs, from one access table                                                                      | Active                                                                                      |
| [D-60](#d-60-criteria-led-discharge-for-voluntary-patients-only-15-october-2026)                                                                                               | Criteria led discharge, for voluntary patients only                                                                           | Active                                                                                      |
| [D-61](#d-61-tasks-and-alerts-are-one-queue-called-alerts-16-october-2026)                                                                                                     | Tasks and Alerts are one queue called Alerts                                                                                  | Active                                                                                      |
| [D-62](#d-62-the-one-alerts-queue-is-signed-off-and-its-flag-removed-16-october-2026)                                                                                          | The one Alerts queue is signed off and its flag removed                                                                       | Partly replaced by D-94 (the drawer is headed Alerts)                                       |
| [D-63](#d-63-josh-signs-the-remaining-clinical-values-and-the-criteria-list-for-the-prototype-16-october-2026)                                                                 | Josh signs the remaining clinical values and the criteria list, for the prototype                                             | Active                                                                                      |
| [D-64](#d-64-criteria-led-discharge-shows-on-the-boards-and-warns-at-departure-16-october-2026)                                                                                | Criteria led discharge shows on the boards and warns at departure                                                             | Active                                                                                      |
| [D-65](#d-65-criteria-led-discharge-on-in-production-typed-patient-specific-criteria-and-the-awol-bed-hold-review-paused-17-october-2026)                                      | Criteria led discharge in production                                                                                          | Active                                                                                      |
| [D-66](#d-66-granted-roles-work-without-a-second-approval-17-october-2026)                                                                                                     | Granted roles work without a second approval                                                                                  | Active                                                                                      |
| [D-67](#d-67-recover-synthetic-form-drafts-within-the-browser-session-17-october-2026)                                                                                         | Recover synthetic form drafts within the browser session                                                                      | Active                                                                                      |
| [D-68](#d-68-bed-meeting-tv-content-and-access-19-october-2026)                                                                                                                | Bed meeting TV content and access                                                                                             | Partly replaced by D-79, D-83                                                               |
| [D-69](#d-69-a-referral-with-no-legal-status-needs-an-involuntary-capable-bed-until-status-is-set-20-october-2026)                                                             | No legal status needs an involuntary-capable bed                                                                              | Active                                                                                      |
| [D-70](#d-70-no-computed-mental-health-act-periods-show-only-the-recorded-due-time-20-october-2026)                                                                            | No computed Mental Health Act periods: show only the recorded due time                                                        | Active                                                                                      |
| [D-71](#d-71-audit-1-clinical-safety-fixes-no-suggested-wards-wait-order-queues-recorded-facts-only-20-october-2026)                                                           | Audit 1 clinical safety fixes                                                                                                 | Partly replaced by D-93                                                                     |
| [D-72](#d-72-seven-product-decisions-for-the-21-october-fix-plan-21-october-2026)                                                                                              | Seven product decisions for the 21 October fix plan                                                                           | Partly replaced by D-74 and D-607                                                           |
| [D-73](#d-73-batch-merge-safeguards-21-october-2026)                                                                                                                           | Batch merge safeguards                                                                                                        | Partly replaced by D-107, D-175 (a missing level is never shown as General)                 |
| [D-74](#d-74-owner-answers-to-the-21-october-open-questions-21-october-2026)                                                                                                   | Owner answers to the 21 October open questions                                                                                | Partly replaced by D-83 and D-657                                                           |
| [D-75](#d-75-ux-audit-follow-up-page-caching-community-gaps-and-the-extra-travel-bed-hold-21-october-2026)                                                                     | UX audit follow-up, page caching, community gaps and the extra-travel bed hold                                                | Active                                                                                      |
| [D-76](#d-76-community-referral-gaps-the-full-move-journey-and-asking-more-wards-21-october-2026)                                                                              | Community referral gaps: the full move journey and asking more wards                                                          | Active                                                                                      |
| [D-77](#d-77-the-ten-bigger-ux-changes-approved-for-build-22-october-2026)                                                                                                     | The ten bigger UX changes approved for build                                                                                  | Partly replaced by D-98 and D-657                                                           |
| [D-78](#d-78-one-decline-list-for-wards-and-coordinators-22-october-2026)                                                                                                      | One decline list for wards and coordinators                                                                                   | Active                                                                                      |
| [D-79](#d-79-wards-see-the-full-referral-with-name-and-umrn-before-they-answer-23-october-2026)                                                                                | Wards see the full referral before answering                                                                                  | Active                                                                                      |
| [D-80](#d-80-role-access-plan-version-2-all-17-recommendations-23-october-2026)                                                                                                | Role access plan version 2: all 17 recommendations                                                                            | Partly replaced by D-86, D-142 and D-709                                                    |
| [D-81](#d-81-pulled-with-a-pull-time-limit-for-a-bed-kept-for-an-incoming-patient-24-october-2026)                                                                             | Pulled, with a pull time limit, for a bed kept for an incoming patient                                                        | Active                                                                                      |
| [D-82](#d-82-a-pr-may-raise-a-phone-size-limit-by-up-to-5-kb-per-screen-without-asking-26-october-2026)                                                                        | A PR may raise a phone size limit by up to 5 KB per screen without asking                                                     | Active                                                                                      |
| [D-83](#d-83-patient-names-stay-in-full-on-every-screen-copy-and-tv-privacy-work-must-not-make-the-app-less-useful-26-october-2026)                                            | Patient names in full                                                                                                         | Partly replaced by D-102 (exports), D-130 (call sheet and meeting prints)                   |
| [D-84](#d-84-the-live-app-stays-on-railway-singapore-for-now-and-there-is-no-server-side-tv-account-yet-26-october-2026)                                                       | Live app stays on Railway Singapore                                                                                           | Partly replaced by D-772                                                                    |
| [D-85](#d-85-held-only-for-a-bed-kept-for-its-own-patient-pulled-for-an-incoming-bed-held-up-for-a-delay-26-october-2026)                                                      | Held, pulled and held up                                                                                                      | Active                                                                                      |
| [D-86](#d-86-no-second-approver-for-role-grants-at-pilot-or-otherwise-27-october-2026)                                                                                         | No second approver for role grants, at pilot or otherwise                                                                     | Active                                                                                      |
| [D-87](#d-87-d-36-and-d-37-are-replaced-by-the-real-data-gate-27-october-2026)                                                                                                 | D-36 and D-37 replaced by the real-data gate                                                                                  | Active                                                                                      |
| [D-88](#d-88-the-public-demo-opens-with-a-demo-code-once-the-front-door-is-on-27-october-2026)                                                                                 | The public demo opens with a demo code once the front door is on                                                              | Active                                                                                      |
| [D-89](#d-89-redesign-mock-up-copies-of-large-screens-may-pass-the-1500-line-cap-30-october-2026)                                                                              | Mock-up copies may pass the line cap                                                                                          | Active                                                                                      |
| [D-90](#d-90-help-gets-how-do-i-show-me-runs-everywhere-and-help-is-built-without-a-separate-mock-up-step-30-october-2026)                                                     | Help: How do I and Show me                                                                                                    | Partly replaced by D-91, D-244 (? opens How do I)                                           |
| [D-91](#d-91-one-design-home-for-the-redesign-and-joshs-answers-on-help-settings-search-and-notifications-31-october-2026)                                                     | One design home; Help, Settings, search, notices                                                                              | Partly replaced by D-107 and D-652                                                          |
| [D-92](#d-92-help-goes-live-before-its-mock-up-review-one-search-box-on-capacity-and-referral-rows-on-home-open-the-panel-31-october-2026)                                     | Help live before mock-up review                                                                                               | Partly replaced: Show me is on in the demo (2 November, see D-90)                           |
| [D-93](#d-93-legal-form-times-show-only-as-typed-never-as-a-countdown-31-october-2026)                                                                                         | Legal form times show only as typed, never as a countdown                                                                     | Wording replaced by D-218                                                                   |
| [D-94](#d-94-design-rulings-of-31-october-2026)                                                                                                                                | Design rulings of 31 October 2026                                                                                             | Partly replaced (tab size, Q225; small button 40px, Q295)                                   |
| [D-95](#d-95-one-page-scroll-and-a-click-outside-closes-a-drawer-3-november-2026)                                                                                              | One page scroll; outside click closes                                                                                         | Partly replaced by D-480, D-481 (not while a sheet holds typed input)                       |
| [D-96](#d-96-a-named-bed-is-pulled-and-its-patient-is-not-also-waiting-8-november-2026)                                                                                        | A named bed is pulled, not also waiting                                                                                       | Active                                                                                      |
| [D-97](#d-97-owner-answers-on-seven-open-items-n21-n25-n26-n29-n40-n41-and-wf-b008-8-november-2026)                                                                            | Seven open items answered                                                                                                     | Active                                                                                      |
| [D-98](#d-98-friction-pass-quick-bar-patient-peek-and-ward-peek-8-november-2026)                                                                                               | Quick bar, Patient peek, Ward peek                                                                                            | Partly replaced by D-159 (sideways chip row on a phone), D-280                              |
| [D-99](#d-99-real-details-in-the-referral-drawers-sample-patients-25-september-2026)                                                                                           | "Real details" in the referral drawer's sample patients                                                                       | Active                                                                                      |
| [D-100](#d-100-under-a-form-means-one-rule-everywhere-9-november-2026)                                                                                                         | "Under a form" means one rule everywhere                                                                                      | Active                                                                                      |
| [D-101](#d-101-clinically-ready-for-discharge-with-one-delay-reason-9-november-2026)                                                                                           | Clinically ready for discharge, with one delay reason                                                                         | Active                                                                                      |
| [D-102](#d-102-report-a-problem-screenshots-are-blurred-and-patient-table-exports-carry-no-names-9-november-2026)                                                              | Blurred screenshots; exports carry no names                                                                                   | Active                                                                                      |
| [D-103](#d-103-any-coordinator-on-shift-may-mark-a-bed-override-reviewed-9-november-2026)                                                                                      | Any coordinator on shift may mark a bed override reviewed                                                                     | Active                                                                                      |
| [D-104](#d-104-care-plans-and-safety-flags-five-defaults-9-november-2026)                                                                                                      | Care plans and safety flags                                                                                                   | Active                                                                                      |
| [D-105](#d-105-optional-clerk-details-on-the-patient-record-8-november-2026)                                                                                                   | Optional clerk details on the patient record                                                                                  | Active                                                                                      |
| [D-106](#d-106-clinical-values-from-the-9-november-2026-documentation-audit-9-november-2026)                                                                                   | Clinical values from the 9 Nov audit                                                                                          | Active                                                                                      |
| [D-107](#d-107-working-rules-and-documentation-from-the-9-november-2026-audit-9-november-2026)                                                                                 | Working rules from the 9 Nov audit                                                                                            | Active                                                                                      |
| [D-108](#d-108-six-bed-flow-features-keep-d-93-and-d-72-ed-long-wait-next-steps-9-november-2026)                                                                               | Six features: keep D-93 and D-72, ED next steps                                                                               | Partly replaced by D-492 (step 3 wording)                                                   |
| [D-109](#d-109-homes-bed-alert-line-tests-the-whole-number-shown-9-november-2026)                                                                                              | Home bed alert line tests the shown whole %                                                                                   | Partly replaced by D-191 (words), D-438 (95%)                                               |
| [D-110](#d-110-ed-and-referral-flow-neutral-fit-line-clearance-timing-and-alternatives-to-admission-9-november-2026)                                                           | ED and referral fit line, clearance timing, alternatives                                                                      | Active                                                                                      |
| [D-111](#d-111-review-and-audit-plan-first-guards-and-four-open-answers-9-november-2026)                                                                                       | Review and audit plan: first guards and answers                                                                               | Active                                                                                      |
| [D-112](#d-112-phone-bottom-bar-the-floating-bar-9-november-2026)                                                                                                              | Phone bottom bar: the floating bar                                                                                            | Partly replaced by D-256 (64px glass bar)                                                   |
| [D-113](#d-113-second-patient-identifier-on-accept-and-mark-done-no-initials-search-9-november-2026)                                                                           | Second identifier on accept and Mark done; no initials search                                                                 | Active                                                                                      |
| [D-114](#d-114-allow-pull_request_target-for-three-workflows-only-9-november-2026)                                                                                             | Allow pull_request_target for three workflows only                                                                            | Done (policy set 13 Nov 2026)                                                               |
| [D-115](#d-115-one-count-on-every-screen-and-a-missing-patient-shown-everywhere-9-november-2026)                                                                               | One count on every screen; missing patient shown everywhere                                                                   | Active                                                                                      |
| [D-116](#d-116-page-tops-the-pr-1581-recommendations-stand-9-november-2026)                                                                                                    | Page tops: PR #1581 recommendations stand                                                                                     | Active                                                                                      |
| [D-117](#d-117-care-plans-follow-up-frequent-presenter-count-tribunal-date-and-ward-flags-10-november-2026)                                                                    | Care plans follow-up: frequent presenter count, tribunal date, ward flags                                                     | Active                                                                                      |
| [D-118](#d-118-page-tops-referrals-and-ward-phone-limits-up-to-8-kb-above-main-10-november-2026)                                                                               | Page tops: Referrals and Ward phone limits up to 8 KB above main                                                              | Active                                                                                      |
| [D-119](#d-119-page-tops-phone-limits-raised-to-measured-sizes-trim-after-merge-10-november-2026)                                                                              | Page tops: phone limits at measured sizes, trim after merge                                                                   | Active                                                                                      |
| [D-120](#d-120-discharge-and-capacity-values-pull-limit-transport-delay-and-discharge-date-slip-9-november-2026)                                                               | Discharge and capacity values: pull limit, transport delay, date slip                                                         | Active                                                                                      |
| [D-121](#d-121-working-rules-guards-and-your-pc-from-the-10-november-2026-audit-10-november-2026)                                                                              | Working rules, guards and PC tidy from the 10 Nov audit                                                                       | Active; item 1 done in part (13 Nov 2026)                                                   |
| [D-122](#d-122-clinical-and-privacy-answers-from-the-10-november-2026-audit-10-november-2026)                                                                                  | Clinical and privacy answers from the 10 Nov audit                                                                            | Active                                                                                      |
| [D-123](#d-123-master-audit-list-answers-two-clinical-fixes-and-five-working-rules-10-november-2026)                                                                           | Master audit list answers: two clinical fixes and five working rules                                                          | Partly replaced by D-170 (prompt names no form)                                             |
| [D-124](#d-124-offline-saves-whose-record-changed-are-refused-and-shown-10-november-2026)                                                                                      | Offline saves whose record changed: refuse and show                                                                           | Active                                                                                      |
| [D-125](#d-125-top-10-audit-follow-ups-approved-10-november-2026)                                                                                                              | Top 10 audit follow-ups: refusal toast, sign-out waits, executive report, ranked lists                                        | Active                                                                                      |
| [D-126](#d-126-ranked-lists-neutral-orders-approved-10-november-2026)                                                                                                          | Ranked lists: neutral orders on 11 lists, lists 9 and 12 kept                                                                 | Active                                                                                      |
| [D-127](#d-127-neutral-wording-for-a-community-treatment-order-at-arrival-10-november-2026)                                                                                    | Neutral wording for a community treatment order at arrival                                                                    | Partly replaced by D-170, D-176 (no form named; ended only when recorded)                   |
| [D-128](#d-128-final-master-audit-nine-answers-10-november-2026)                                                                                                               | Final master audit: nine answers                                                                                              | Partly replaced by D-299 (identity check needed before collection)                          |
| [D-129](#d-129-master-audit-findings-every-recommendation-approved-10-november-2026)                                                                                           | Master audit findings: every recommendation approved                                                                          | Active                                                                                      |
| [D-130](#d-130-audit-follow-ups-every-remaining-recommendation-approved-10-november-2026)                                                                                      | Audit follow-ups: every remaining recommendation approved                                                                     | Active                                                                                      |
| [D-131](#d-131-hard-case-demo-data-allowed-and-the-movement-diagram-follows-the-engine-10-november-2026)                                                                       | Hard-case demo data allowed, and the movement diagram follows the engine                                                      | Active                                                                                      |
| [D-132](#d-132-audit-fixes-group-1-docs-and-ci-guards-10-november-2026)                                                                                                        | Audit fixes group 1: docs and CI guards; Claude-authored sensitive changes warn                                               | Active                                                                                      |
| [D-133](#d-133-batch-1-ed-and-referral-flow-three-answers-10-november-2026)                                                                                                    | Batch 1: escalation record, 30 min not opened, home team heads-up                                                             | Partly replaced by D-141 (heads-up also shows the UMRN)                                     |
| [D-134](#d-134-ward-arrival-and-beds-batch-how-to-hold-advocate-line-night-list-and-the-feature-freeze-10-november-2026)                                                       | Ward arrival and beds batch: held split, advocate line, night list, feature freeze                                            | Active                                                                                      |
| [D-135](#d-135-batch-4-outages-and-pilot-control-pack-age-and-plan-answers-10-november-2026)                                                                                   | Batch 4, outages and pilot control: pack age and plan answers                                                                 | Partly replaced by D-601                                                                    |
| [D-136](#d-136-feature-batch-3-shift-change-and-follow-up-two-signed-values-10-november-2026)                                                                                  | Feature batch 3: two signed values (7-day diversion return, 30-minute handover list)                                          | Active                                                                                      |
| [D-137](#d-137-feature-build-batch-5-count-leak-first-tv-change-mark-and-qr-library-10-november-2026)                                                                          | Feature build batch 5: count leak first, TV change mark 15 minutes, QR library                                                | Partly replaced by D-375 (Night view removed)                                               |
| [D-138](#d-138-phone-alert-urgency-by-kind-10-november-2026)                                                                                                                   | Phone alert urgency by kind                                                                                                   | Active                                                                                      |
| [D-139](#d-139-phone-statistics-ward-list-a-to-z-and-leave-return-times-as-typed-10-november-2026)                                                                             | Phone Statistics ward list A to Z, and leave return times as typed                                                            | Wording replaced by D-218                                                                   |
| [D-140](#d-140-feature-list-adopted-and-wave-1-begins-10-november-2026)                                                                                                        | Feature list adopted, and Wave 1 begins                                                                                       | Active; item 3 wording given in D-134                                                       |
| [D-141](#d-141-batch-1-ed-and-referral-flow-design-approved-with-eleven-answers-11-november-2026)                                                                              | Batch 1 design approved, with eleven answers                                                                                  | Active                                                                                      |
| [D-142](#d-142-batch-4-design-review-and-all-twelve-answers-approved-d-80-amended-for-site-features-11-november-2026)                                                          | Batch 4: design review and all twelve answers approved, D-80 amended for site features                                        | Partly replaced by D-601                                                                    |
| [D-143](#d-143-mhert-is-mherl-in-the-glossary-smhmr-deferred-11-november-2026)                                                                                                 | MHERT is MHERL in the glossary; SMHMR deferred                                                                                | Active; SMHMR settled by D-176                                                              |
| [D-144](#d-144-chip-rows-move-only-sideways-on-a-phone-11-november-2026)                                                                                                       | Chip rows move only sideways on a phone                                                                                       | Partly replaced by D-159 (a swipe on a chip row scrolls the page)                           |
| [D-145](#d-145-repository-review-fixes-features-and-code-health-approved-11-november-2026)                                                                                     | Repository review: fixes, features and code health approved                                                                   | Active                                                                                      |
| [D-146](#d-146-performance-audit-fixes-and-the-phone-speed-target-11-november-2026)                                                                                            | Performance audit fixes and the phone speed target                                                                            | Active                                                                                      |
| [D-147](#d-147-demo-code-tries-keep-per-address-keying-until-a-trusted-proxy-is-set-11-november-2026)                                                                          | Demo-code tries keep per-address keying until a trusted proxy is set                                                          | Active                                                                                      |
| [D-148](#d-148-closing-a-bed-stays-one-tap-and-its-toast-offers-a-reason-11-november-2026)                                                                                     | Closing a bed stays one tap, and its toast offers a reason                                                                    | Partly replaced by D-263                                                                    |
| [D-149](#d-149-a-record-whose-only-links-are-withdrawn-referrals-can-be-archived-11-november-2026)                                                                             | A record whose only links are withdrawn referrals can be archived                                                             | Active                                                                                      |
| [D-150](#d-150-the-signed-in-site-runs-on-real-perth-time-11-november-2026)                                                                                                    | The signed-in site runs on real Perth time                                                                                    | Active                                                                                      |
| [D-151](#d-151-a-bed-tile-says-when-a-change-is-waiting-to-save-11-november-2026)                                                                                              | A bed tile says when a change is waiting to save                                                                              | Active                                                                                      |
| [D-152](#d-152-returned-to-ed-prompt-sees-every-return-in-shared-mode-11-november-2026)                                                                                        | Returned to ED prompt sees every return in shared mode                                                                        | Active                                                                                      |
| [D-153](#d-153-keep-the-drawn-time-settle-check-and-defer-a-separate-agent-github-identity-11-november-2026)                                                                   | Keep the drawn-time settle check, and defer a separate agent GitHub identity                                                  | Active                                                                                      |
| [D-154](#d-154-the-community-desks-ed-heads-up-reads-a-narrow-scoped-list-11-november-2026)                                                                                    | The community desk's ED heads-up reads a narrow scoped list                                                                   | Active                                                                                      |
| [D-155](#d-155-check-the-live-clock-offset-before-clearing-it-11-november-2026)                                                                                                | Check the live clock offset before clearing it                                                                                | Active                                                                                      |
| [D-156](#d-156-reset-the-synthetic-live-world-after-the-clock-fix-11-november-2026)                                                                                            | Post-release reset of the live synthetic world withdrawn                                                                      | Withdrawn 12 November 2026                                                                  |
| [D-157](#d-157-legal-forms-print-and-export-include-people-admitted-on-a-form-12-november-2026)                                                                                | Legal forms Print and Export include people admitted on a form                                                                | Active                                                                                      |
| [D-158](#d-158-a-this-shift-staff-request-is-refused-once-that-shift-has-ended-12-november-2026)                                                                               | A This-shift staff request is refused once that shift has ended                                                               | Active                                                                                      |
| [D-159](#d-159-fixes-from-the-10-to-12-november-pr-review-12-november-2026)                                                                                                    | Fixes from the 10 to 12 November PR review                                                                                    | Active                                                                                      |
| [D-160](#d-160-a-trusted-proxy-list-of-plain-addresses-falls-back-to-per-address-keying-12-november-2026)                                                                      | A trusted proxy list of plain addresses falls back to per-address keying                                                      | Active                                                                                      |
| [D-161](#d-161-homes-changes-since-strip-is-one-line-12-november-2026)                                                                                                         | Home's changes-since strip is one line                                                                                        | Active                                                                                      |
| [D-162](#d-162-fixes-from-the-12-november-whole-site-component-review-12-november-2026)                                                                                        | Fixes from the 12 November whole-site component review                                                                        | Partly replaced by D-605                                                                    |
| [D-163](#d-163-pre-demo-audits-use-the-public-demo-after-d-162-is-live-12-november-2026)                                                                                       | Pre-demo audits use the public demo after D-162 is live                                                                       | Active                                                                                      |
| [D-164](#d-164-homes-changes-since-strip-names-escalations-first-and-leaves-movements-off-12-november-2026)                                                                    | Home's changes-since strip names escalations first and leaves movements off                                                   | Active                                                                                      |
| [D-165](#d-165-the-patient-screen-is-a-dashboard-grid-on-every-tab-13-november-2026)                                                                                           | The patient screen is a dashboard grid on every tab                                                                           | Active                                                                                      |
| [D-166](#d-166-ci-runs-faster-without-dropping-a-check-12-november-2026)                                                                                                       | CI runs faster without dropping a check                                                                                       | Active                                                                                      |
| [D-167](#d-167-the-triage-page-has-a-left-sign-off-nav-and-joined-section-steps-13-november-2026)                                                                              | The Triage page has a left sign-off nav and joined section steps                                                              | Active                                                                                      |
| [D-168](#d-168-the-demo-script-follows-the-13-november-pre-demo-audit-13-november-2026)                                                                                        | The demo script follows the 13 November pre-demo audit                                                                        | Active                                                                                      |
| [D-169](#d-169-demo-script-wording-follows-the-hard-questions-audit-13-november-2026)                                                                                          | Demo script wording follows the hard questions audit                                                                          | Active                                                                                      |
| [D-170](#d-170-clinical-wording-rulings-from-the-13-november-audit-13-november-2026)                                                                                           | Clinical wording rulings from the 13 November audit                                                                           | Partly replaced by D-181 (frequent presenter unsigned), D-556; see-by times signed in D-209 |
| [D-171](#d-171-hosted-database-brought-to-schema-18-migrations-017-and-018-13-november-2026)                                                                                   | Hosted database brought to schema 18 (migrations 017 and 018)                                                                 | Active                                                                                      |
| [D-172](#d-172-the-community-desks-ed-heads-up-stays-as-built-in-d-154-13-november-2026)                                                                                       | The community desk's ED heads-up stays as built in D-154                                                                      | Active                                                                                      |
| [D-173](#d-173-turning-off-supabase-open-sign-up-is-deferred-13-november-2026)                                                                                                 | Turning off Supabase open sign-up is deferred                                                                                 | Done 14 November 2026                                                                       |
| [D-174](#d-174-audit-findings-name-the-system-cause-and-the-fix-round-ships-in-two-pull-requests-13-november-2026)                                                             | Audit findings name the system cause, and the fix round ships in two pull requests                                            | Active                                                                                      |
| [D-175](#d-175-audit-16-and-the-demo-data-root-cause-review-approved-fixes-13-november-2026)                                                                                   | Audit 16 and the demo-data root-cause review: approved fixes                                                                  | Active                                                                                      |
| [D-176](#d-176-clinical-check-pack-answers-13-november-2026)                                                                                                                   | Clinical check pack answers                                                                                                   | Active; see-by times since signed in D-209                                                  |
| [D-177](#d-177-audit-15-answers-on-the-public-footprint-13-november-2026)                                                                                                      | Audit 15 answers on the public footprint                                                                                      | Active                                                                                      |
| [D-178](#d-178-audits-4-and-5-answers-13-november-2026)                                                                                                                        | Audits 4 and 5 answers                                                                                                        | Active                                                                                      |
| [D-179](#d-179-audit-9-answers-from-a-real-shift-13-november-2026)                                                                                                             | Audit 9 answers from a real shift                                                                                             | Partly replaced by D-204 (signed triage shows the desk name)                                |
| [D-180](#d-180-audits-12-and-14-answers-13-november-2026)                                                                                                                      | Audits 12 and 14 answers                                                                                                      | Partly replaced by D-263 (Mark absent asks first)                                           |
| [D-181](#d-181-fix-round-answers-13-november-2026)                                                                                                                             | Fix round answers                                                                                                             | Partly replaced by D-197 (worked examples start off); item 4 settled by D-187, D-211        |
| [D-182](#d-182-audit-chat-and-end-report-answers-13-november-2026)                                                                                                             | Audit chat and end-report answers                                                                                             | Active                                                                                      |
| [D-183](#d-183-end-report-addendum-answers-13-november-2026)                                                                                                                   | End report addendum answers                                                                                                   | Partly replaced by D-192 (new words approved)                                               |
| [D-184](#d-184-the-system-fixes-merge-before-the-demo-13-november-2026)                                                                                                        | The system fixes merge before the demo                                                                                        | Partly replaced by D-274 (freeze)                                                           |
| [D-185](#d-185-design-critique-v2-answers-and-the-brand-mark-for-the-demo-13-november-2026)                                                                                    | Design critique v2 answers and the brand mark for the demo                                                                    | Partly replaced by D-261 (Folded B logo)                                                    |
| [D-186](#d-186-clinical-sign-off-sitting-part-1-timing-and-the-audit-backed-recommendations-13-november-2026)                                                                  | Clinical sign-off sitting, part 1: timing and the audit-backed recommendations                                                | Partly replaced by D-189, D-209, D-210, D-218, D-226, D-332, D-351, D-353, D-541, D-553     |
| [D-187](#d-187-clinical-sign-off-sitting-part-2-the-recommendations-for-q17-to-q44-13-november-2026)                                                                           | Clinical sign-off sitting, part 2: the recommendations for Q17 to Q44                                                         | Partly replaced by D-188, D-211, D-263 (Mark absent asks first)                             |
| [D-188](#d-188-the-home-pull-form-is-filled-from-the-record-and-can-be-changed-13-november-2026)                                                                               | The Home pull form is filled from the record and can be changed                                                               | Active; widened by D-289, D-303                                                             |
| [D-189](#d-189-handling-the-open-sitting-questions-and-how-the-remaining-items-are-built-13-november-2026)                                                                     | Handling the open sitting questions, and how the remaining items are built                                                    | Partly replaced by D-209, D-555                                                             |
| [D-190](#d-190-the-six-pr-fix-plan-13-november-2026)                                                                                                                           | The six-PR fix plan                                                                                                           | Active                                                                                      |
| [D-191](#d-191-home-ward-and-capacity-mock-ups-approved-13-november-2026)                                                                                                      | Home, Ward and Capacity mock-ups approved                                                                                     | Partly replaced by D-436 (Find a bed is the Capacity button), D-438 (amber from 95%)        |
| [D-192](#d-192-shared-design-parts-approved-for-building-wave-3-pr-e-13-november-2026)                                                                                         | Shared design parts approved for building (wave 3, PR E)                                                                      | Partly replaced by D-218, D-223 (no who-does-this line), D-258 (service dots)               |
| [D-193](#d-193-checked-travel-times-wait-until-after-the-demo-13-november-2026)                                                                                                | Checked travel times wait until after the demo                                                                                | Active                                                                                      |
| [D-194](#d-194-time-audit-answers-13-november-2026)                                                                                                                            | Time audit answers                                                                                                            | Active                                                                                      |
| [D-195](#d-195-merge-each-pull-request-when-its-checks-pass-13-november-2026)                                                                                                  | Merge each pull request when its checks pass                                                                                  | Active                                                                                      |
| [D-196](#d-196-threads-decide-on-their-own-to-keep-work-moving-13-november-2026)                                                                                               | Threads decide on their own to keep work moving                                                                               | Active                                                                                      |
| [D-197](#d-197-system-fixes-calls-taken-under-d-196-13-november-2026)                                                                                                          | System-fixes calls taken under D-196                                                                                          | Partly replaced by D-481 (community Decline works)                                          |
| [D-198](#d-198-one-owner-per-screen-for-forecast-words-and-reserved-bed-retired-13-november-2026)                                                                              | One owner per screen for forecast words; "reserved bed" retired                                                               | Active                                                                                      |
| [D-199](#d-199-ed-and-ward-phone-limits-raised-past-the-allowance-13-november-2026)                                                                                            | ED and Ward phone limits raised past the allowance                                                                            | Active                                                                                      |
| [D-200](#d-200-shared-design-parts-and-the-home-ward-and-capacity-redesign-go-live-together-13-november-2026)                                                                  | E and F go live together after the 14 November release                                                                        | Active                                                                                      |
| [D-201](#d-201-overnight-merging-without-josh-13-november-2026)                                                                                                                | Overnight merging without Josh                                                                                                | Active                                                                                      |
| [D-202](#d-202-joint-go-summary-recommendations-14-november-2026)                                                                                                              | Joint go summary recommendations                                                                                              | Active                                                                                      |
| [D-203](#d-203-scoped-takeover-of-pr-e-and-pr-f-by-the-e-thread-14-november-2026)                                                                                              | Scoped takeover of PR E and PR F by the E thread (undone the same day)                                                        | Undone                                                                                      |
| [D-204](#d-204-a-signed-triage-shows-the-desks-name-14-november-2026)                                                                                                          | A signed triage shows the desk's name                                                                                         | Active                                                                                      |
| [D-205](#d-205-release-now-once-each-pr-merges-14-november-2026)                                                                                                               | Release now, once each PR merges and its main CI passes                                                                       | Active                                                                                      |
| [D-206](#d-206-codeql-storage-alerts-are-false-positives-for-the-demo-14-november-2026)                                                                                        | CodeQL storage alerts are false positives for the demo                                                                        | Active                                                                                      |
| [D-207](#d-207-fit-to-travel-recorded-as-not-cleared-and-the-clinical-go-14-november-2026)                                                                                     | Fit to travel: not cleared, and the clinical go                                                                               | Partly replaced by D-211                                                                    |
| [D-208](#d-208-appraised-findings-fix-three-real-display-bugs-14-november-2026)                                                                                                | Appraised findings: fix three real display bugs                                                                               | Active                                                                                      |
| [D-209](#d-209-nine-open-clinical-items-signed-avoiding-restriction-and-friction-14-november-2026)                                                                             | Nine open clinical items signed, avoiding restriction and friction                                                            | Partly replaced by D-555                                                                    |
| [D-210](#d-210-mechanics-and-clock-audit-fixes-14-november-2026)                                                                                                               | Mechanics and clock audit fixes, one PR                                                                                       | Active                                                                                      |
| [D-211](#d-211-not-medically-cleared-pauses-onward-transfer-14-november-2026)                                                                                                  | Not medically cleared pauses onward transfer                                                                                  | Active                                                                                      |
| [D-212](#d-212-the-master-stress-test-replaces-audits-6-11-and-18-14-november-2026)                                                                                            | The master stress test replaces Audits 6, 11 and 18                                                                           | Active                                                                                      |
| [D-213](#d-213-the-clock-follows-perth-time-from-one-setting-and-the-stored-signed-in-world-is-moved-onto-it-14-november-2026)                                                 | Clock follows Perth time from one setting                                                                                     | Active                                                                                      |
| [D-214](#d-214-stress-test-answers-severity-legal-wording-stale-counts-the-site-bed-manager-and-one-beds-ready-figure-14-november-2026)                                        | Stress test answers: legal, stale counts, Beds ready                                                                          | Active                                                                                      |
| [D-215](#d-215-stress-test-answers-for-after-the-demo-14-november-2026)                                                                                                        | Stress test answers for after the demo                                                                                        | Partly replaced by D-226 (Form 3E), D-254 (am/pm on screen)                                 |
| [D-216](#d-216-the-36-sign-off-recommendations-from-the-stress-test-pack-14-november-2026)                                                                                     | The 36 sign-off recommendations                                                                                               | Active                                                                                      |
| [D-217](#d-217-hand-check-answers-medical-trips-and-undo-after-referring-14-november-2026)                                                                                     | Hand check answers: medical trips and Undo                                                                                    | Active                                                                                      |
| [D-218](#d-218-no-legal-disclaimer-wording-on-screens-14-november-2026)                                                                                                        | No legal disclaimer wording on screens                                                                                        | Active                                                                                      |
| [D-219](#d-219-figures-history-late-arrivals-and-permissions-are-built-before-the-freeze-14-november-2026)                                                                     | Figures, History, late and permissions before the freeze                                                                      | Active                                                                                      |
| [D-220](#d-220-which-figure-is-which-14-november-2026)                                                                                                                         | Which figure is which                                                                                                         | Active                                                                                      |
| [D-221](#d-221-late-arrivals-14-november-2026)                                                                                                                                 | Late arrivals                                                                                                                 | Active                                                                                      |
| [D-222](#d-222-history-14-november-2026)                                                                                                                                       | History                                                                                                                       | Active                                                                                      |
| [D-223](#d-223-permissions-and-the-clock-format-14-november-2026)                                                                                                              | Permissions and the clock format                                                                                              | Active                                                                                      |
| [D-224](#d-224-explanatory-tips-open-on-tap-14-november-2026)                                                                                                                  | Explanatory tips open on tap                                                                                                  | Active                                                                                      |
| [D-225](#d-225-design-fix-phasing-14-november-2026)                                                                                                                            | Design fix phasing                                                                                                            | Active                                                                                      |
| [D-226](#d-226-forms-after-a-form-3e-continuation-forms-refused-coordinator-reason-14-november-2026)                                                                           | Forms after a Form 3E: continuations refused, coordinator reason                                                              | Active                                                                                      |
| [D-227](#d-227-a-single-sex-ward-of-the-other-sex-reads-not-suitable-14-november-2026)                                                                                         | Single-sex ward of the other sex reads Not suitable                                                                           | Active                                                                                      |
| [D-228](#d-228-a-fully-locked-ward-reads-locked-for-a-patient-who-needs-an-open-bed-14-november-2026)                                                                          | Fully locked ward reads Locked for an open-bed patient                                                                        | Active                                                                                      |
| [D-229](#d-229-demo-pause-holds-board-time-and-seeded-wait-lists-match-the-engine-14-november-2026)                                                                            | Demo Pause holds Board time; seeded wait lists match the engine                                                               | Active                                                                                      |
| [D-234](#d-234-record-gender-on-the-ed-board-14-november-2026)                                                                                                                 | Record gender on the ED board                                                                                                 | Active                                                                                      |
| [D-237](#d-237-a-desks-own-save-is-never-another-desks-change-14-november-2026)                                                                                                | A desk's own save is never another desk's change                                                                              | Active                                                                                      |
| [D-240](#d-240-the-server-refuses-a-return-order-step-on-a-voluntary-stay-15-november-2026)                                                                                    | The server refuses a return order step on a voluntary stay                                                                    | Active                                                                                      |
| [D-241](#d-241-the-22-november-merge-freeze-is-confirmed-15-november-2026)                                                                                                     | The 22 November merge freeze is confirmed                                                                                     | Replaced by D-274                                                                           |
| [D-242](#d-242-raise-the-phone-size-limits-for-the-permission-check-and-history-15-november-2026)                                                                              | Raise the phone size limits for the permission check and History                                                              | Active                                                                                      |
| [D-243](#d-243-four-follow-ups-from-the-figures-history-and-timing-work-15-november-2026)                                                                                      | Four follow-ups from the figures, history and timing work                                                                     | Active                                                                                      |
| [D-244](#d-244-help-sits-beside-the-header-search-on-every-screen-15-november-2026)                                                                                            | Help sits beside the header search on every screen                                                                            | Partly replaced by D-248 (left of search), D-360 (side menu Help row goes)                  |
| [D-245](#d-245-raise-eight-phone-size-limits-after-main-went-over-15-november-2026)                                                                                            | Raise eight phone size limits after main went over                                                                            | Active                                                                                      |
| [D-246](#d-246-the-server-raises-late-arrival-notices-on-its-own-15-november-2026)                                                                                             | The server raises late-arrival notices on its own                                                                             | Active                                                                                      |
| [D-247](#d-247-triage-is-one-tap-on-the-coordinators-phone-and-the--sheet-can-be-edited-15-november-2026)                                                                      | Triage is one tap on the coordinator's phone, and the + sheet can be edited                                                   | Partly replaced by D-359 (the + sheet is no longer edited)                                  |
| [D-248](#d-248-phone-search-boxes-are-40px-helps-phone-top-is-trimmed-and-help-sits-left-of-search-15-november-2026)                                                           | Phone search boxes are 40px, Help's phone top is trimmed, and Help sits left of search                                        | Active                                                                                      |
| [D-249](#d-249-keep-todays-logo-until-after-the-demo-15-november-2026)                                                                                                         | Keep today's logo until after the demo                                                                                        | Replaced by D-261                                                                           |
| [D-250](#d-250-the-app-is-renamed-bedchart-at-bedchartcom-and-bedchart-addresses-16-november-2026)                                                                             | The app is renamed BedChart, at bedchart.com and /bedchart addresses                                                          | Active                                                                                      |
| [D-251](#d-251-ui-sweep-follow-ups-tags-wrap-the-ed-strip-scrolls-enough-one-wording-show-more-16-november-2026)                                                               | UI sweep follow-ups and per-family control sizes                                                                              | Active                                                                                      |
| [D-252](#d-252-capacity-chips-say-wards-the-discharges-heading-says-statewide-and-the-master-design-is-refreshed-from-main-16-november-2026)                                   | Capacity chips say "wards"; Discharges heading says "statewide"                                                               | Active                                                                                      |
| [D-253](#d-253-this-project-is-now-the-main-ward-flow-project-a15-01-settled-by-rewording-and-the-page-scoring-finished-from-the-demo-16-november-2026)                        | Main project moved; A15-01 reworded; scoring finished from the demo                                                           | Active                                                                                      |
| [D-254](#d-254-legal-form-times-read-ampm-on-screen-prints-and-exports-keep-the-24-hour-clock-16-november-2026)                                                                | Legal form times am/pm on screen; prints stay 24-hour                                                                         | Active                                                                                      |
| [D-256](#d-256-the-phones--sheet-and-bottom-bar-can-be-customised-and-the-bar-becomes-a-refined-glass-capsule-16-november-2026)                                                | The phone's + sheet and bottom bar can be customised, and the bar becomes a refined glass capsule                             | Partly replaced by D-359 (the + sheet is fixed; bar edited in Settings)                     |
| [D-257](#d-257-settings-is-your-own-settings-first-with-admin-work-in-staff-access-16-november-2026)                                                                           | Settings is your own settings first, with admin work in Staff access                                                          | Partly replaced by D-605                                                                    |
| [D-258](#d-258-no-clock-in-the-header-a-wider-search-and-service-colour-dots-16-november-2026)                                                                                 | No clock in the header, a wider search and service colour dots                                                                | Active                                                                                      |
| [D-259](#d-259-the-demo-script-matches-the-screen-words-after-the-16-november-walk-16-november-2026)                                                                           | The demo script matches the screen words after the 16 November walk                                                           | Active                                                                                      |
| [D-260](#d-260-a-privacy-and-data-page-tracks-the-australian-and-wa-health-data-rules-16-november-2026)                                                                        | A Privacy and data page tracks the Australian and WA health data rules                                                        | Partly replaced by D-360 (opens from Settings, About)                                       |
| [D-261](#d-261-build-the-bedchart-folded-b-logo-into-the-site-now-16-november-2026)                                                                                            | Build the BedChart Folded B logo into the site now                                                                            | Active                                                                                      |
| [D-262](#d-262-the-16-november-walk-polish-is-built-and-undo-of-a-one-tap-pull-ends-the-journey-it-started-16-november-2026)                                                   | 16 Nov walk polish built; Undo of a one-tap pull ends its journey                                                             | Active                                                                                      |
| [D-263](#d-263-mark-absent-asks-first-close-this-bed-asks-a-reason-and-figures-say-expected-not-forecast-18-november-2026)                                                     | Mark absent asks first, Close this bed asks a reason, and figures say expected, not forecast                                  | Active                                                                                      |
| [D-264](#d-264-a-same-site-move-keeps-its-order-check-the-triage-see-by-times-stay-and-the-old-closure-toast-helpers-go-18-november-2026)                                      | A same-site move keeps its order check, the triage see-by times stay, and the old closure toast helpers go                    | Partly replaced by D-354 (same-site moves skip the order check)                             |
| [D-265](#d-265-movements-keeps-its-timeline-in-place-behind-a-graph-or-table-switch-with-compact-stage-cards-statistics-phone-takes-option-a-18-november-2026)                 | Movements timeline stays behind a Graph or Table switch; compact stages; Statistics phone A                                   | Partly replaced by D-270 (Movements opens on Table)                                         |
| [D-266](#d-266-the-printed-patients-list-numbers-its-pages-and-carries-group-names-and-the-capacity-hero-fits-narrow-phones-18-november-2026)                                  | The printed Patients list numbers its pages and carries group names, and the Capacity hero fits narrow phones                 | Active                                                                                      |
| [D-267](#d-267-patients-print-opens-a-menu-with-a-short-ed-and-placement-sheet-18-november-2026)                                                                               | Patients Print opens a menu with a short ED and placement sheet                                                               | Partly replaced by D-269 (phone prints the short sheet only)                                |
| [D-268](#d-268-ed-journeys-open-is-renamed-open-ed-movements-18-november-2026)                                                                                                 | "ED journeys open" is renamed "Open ED movements"                                                                             | Active                                                                                      |
| [D-269](#d-269-the-19-november-pre-demo-audit-fixes-go-ahead-as-recommended-19-november-2026)                                                                                  | The 19 November pre-demo audit fixes go ahead as recommended                                                                  | Active                                                                                      |
| [D-270](#d-270-the-20-november-ux-review-fixes-go-ahead-as-recommended-20-november-2026)                                                                                       | The 20 November UX review fixes go ahead as recommended                                                                       | Partly replaced by D-443 (No bed yet), D-451 (one next-step line)                           |
| [D-271](#d-271-the-20-november-demo-re-walk-fixes-go-ahead-before-the-freeze-20-november-2026)                                                                                 | The 20 November demo re-walk fixes go ahead before the freeze                                                                 | Active                                                                                      |
| [D-272](#d-272-the-sign-out-and-rulings-index-commit-checks-warn-by-default-21-november-2026)                                                                                  | The sign-out and rulings-index commit checks warn by default                                                                  | Active                                                                                      |
| [D-273](#d-273-weeklys-where-the-time-goes-gets-finished-steps-by-replaying-real-steps-after-the-freeze-21-november-2026)                                                      | Weekly's "Where the time goes" gets finished steps by replaying real steps after the freeze                                   | Active                                                                                      |
| [D-274](#d-274-the-22-november-merge-freeze-is-cancelled-21-november-2026)                                                                                                     | The 22 November merge freeze is cancelled                                                                                     | Active                                                                                      |
| [D-275](#d-275-the-48-hour-and-7-day-plan-review-flags-show-by-themselves-22-november-2026)                                                                                    | The 48 hour and 7 day plan review flags show by themselves                                                                    | Active                                                                                      |
| [D-276](#d-276-build-every-fix-from-the-21-november-review-of-main-big-visible-changes-are-mocked-up-first-22-november-2026)                                                   | Build every fix from the 21 November review of main; big visible changes are mocked up first                                  | Active                                                                                      |
| [D-277](#d-277-the-transport-desk-cancellation-notice-stays-a-card-27-november-2026)                                                                                           | The transport desk cancellation notice stays a card                                                                           | Active                                                                                      |
| [D-278](#d-278-audit-four-is-locked-and-built-116-simplification-items-plus-the-five-r10-recommendations-28-november-2026)                                                     | Audit four is locked and built: 116 simplification items, plus the five r10 recommendations                                   | Active                                                                                      |
| [D-279](#d-279-a-referral-raised-from-an-inpatient-bed-shows-its-source-as-a-read-only-from-line-28-november-2026)                                                             | A referral raised from an inpatient bed shows its source as a read-only "From" line                                           | Active                                                                                      |
| [D-280](#d-280-waitings-coordinator-pop-up-becomes-a-more-menu-28-november-2026)                                                                                               | Waiting's Coordinator pop-up becomes a "More" menu                                                                            | Active                                                                                      |
| [D-281](#d-281-names-that-read-alike-are-called-similar-names-28-november-2026)                                                                                                | Names that read alike are called "Similar names"                                                                              | Active                                                                                      |
| [D-282](#d-282-leaving-a-ward-is-record-discharge-28-november-2026)                                                                                                            | Leaving a ward is "Record discharge"                                                                                          | Active                                                                                      |
| [D-283](#d-283-code-the-audit-four-cuts-left-unused-is-deleted-28-november-2026)                                                                                               | Code the audit four cuts left unused is deleted                                                                               | Active                                                                                      |
| [D-284](#d-284-three-kit-leaf-imports-join-the-ward-flow-seams-approved-list-28-november-2026)                                                                                 | Three kit leaf imports join the Ward Flow seam's approved list                                                                | Active                                                                                      |
| [D-285](#d-285-every-role-login-calls-the-patient-finder-find-and-matches-the-full-access-demo-29-november-2026)                                                               | Every role login calls the patient finder "Find" and matches the full-access demo                                             | Partly replaced by D-686                                                                    |
| [D-286](#d-286-the-referrals-parts-the-role-login-fix-left-unused-are-deleted-29-november-2026)                                                                                | The Referrals parts the role-login fix left unused are deleted                                                                | Active                                                                                      |
| [D-287](#d-287-the-role-login-look-in-the-before-after-and-demo-shots-is-approved-29-november-2026)                                                                            | The role-login look in the before, after and demo shots is approved                                                           | Active                                                                                      |
| [D-288](#d-288-the-30-november-friction-review-faults-are-fixed-now-look-changes-go-on-a-mock-up-page-first-30-november-2026)                                                  | 30 November friction review: faults now, look changes mocked up first                                                         | Active                                                                                      |
| [D-289](#d-289-pull-the-bed-asks-for-a-missing-legal-status-and-form-from-the-waiting-drawer-too-30-november-2026)                                                             | Pull the bed asks a missing legal status and form from the Waiting drawer too                                                 | Active; widens D-188; widened by D-303                                                      |
| [D-290](#d-290-transport-bookings-legal-status-prefill-is-held-for-joshs-confirmation-triage-is-untouched-30-november-2026)                                                    | Transport legal status prefill held for Josh; triage untouched                                                                | Settled by D-309, then replaced by D-436 (transport prefill)                                |
| [D-291](#d-291-one-name-each-waiting-on-you-for-my-work-act-now-for-the-urgent-group-to-decide-on-the-coordinators-referrals-tab-30-november-2026)                             | "Waiting on you", "Act now", "To decide"                                                                                      | Active                                                                                      |
| [D-292](#d-292-the-ward-rail-says-movements-the-right-now-hero-titles-stay-30-november-2026)                                                                                   | Ward rail says "Movements"; "right now" hero titles stay                                                                      | Partly replaced by D-355 (the ward card is Movements)                                       |
| [D-293](#d-293-the-site-bed-managers-desktop-gets-the-phones-short-new-menu-for-delay-and-capacity-entries-only-30-november-2026)                                              | Site bed manager's desktop New menu, delay and capacity only                                                                  | Active                                                                                      |
| [D-294](#d-294-workflows-are-simplified-and-low-value-questions-removed-inside-the-clinical-and-legal-guards-30-november-2026)                                                 | Workflows simplified inside the clinical and legal guards                                                                     | Active                                                                                      |
| [D-295](#d-295-questions-7-and-8-of-the-30-november-friction-review-are-deferred-30-november-2026)                                                                             | Friction review questions 7 and 8 deferred                                                                                    | Deferred                                                                                    |
| [D-296](#d-296-the-ed-24-hour-clock-starts-at-ed-arrival-and-a-row-with-no-arrival-time-never-shows-as-over-24-hours-30-november-2026)                                         | ED 24 h clock starts at ED arrival; no arrival time never shows as over 24 h                                                  | Active                                                                                      |
| [D-297](#d-297-a-missed-leave-return-time-raises-act-now-for-a-person-on-an-order-30-november-2026)                                                                            | Missed leave return time raises Act now for a person on an order                                                              | Active                                                                                      |
| [D-298](#d-298-the-shared-boards-pause-ends-by-itself-after-5-minutes-30-november-2026)                                                                                        | Shared board Pause ends after 5 minutes                                                                                       | Active                                                                                      |
| [D-299](#d-299-engine-refusals-and-counts-transport-collection-needs-the-identity-check-one-arrival-recorder-one-open-bed-request-one-decline-per-ward-30-november-2026)       | Engine refusals and counts for transport, arrivals, bed requests and declines                                                 | Active                                                                                      |
| [D-300](#d-300-plain-faults-built-now-with-no-look-change-menu-figures-shared-pc-clearing-outage-pack-warning-background-alerts-undo-midnight-wording-30-november-2026)        | Faults built now: menu figures, shared PC, outage pack, background alerts, Undo, midnight                                     | Active                                                                                      |
| [D-301](#d-301-the-6-am-release-checks-itself-without-a-stored-key-the-one-read-only-look-at-hosted-services-is-approved-30-november-2026)                                     | Release checks itself keyless; one read-only hosted look approved                                                             | Active                                                                                      |
| [D-302](#d-302-psychology-audit-group-a-is-built-now-groups-b-c-and-d-go-on-the-mock-up-group-e-goes-to-josh-30-november-2026)                                                 | Psychology audit: A now, B to D mocked up, E to Josh                                                                          | Active                                                                                      |
| [D-303](#d-303-the-ward-pages-pull-the-bed-asks-for-a-missing-legal-form-too-the-check-is-unchanged-and-the-form-list-is-ordered-30-november-2026)                             | Ward page Pull the bed asks for a missing legal form; widens D-289                                                            | Active; widens D-289 and D-188                                                              |
| [D-304](#d-304-mock-up-look-changes-find-a-bed-before-a-legal-status-sex-and-gender-broadcast-ticks-and-critical-limits-30-november-2026)                                      | Mock-up: Find a bed hint, Sex and Gender, broadcasts                                                                          | Partly replaced by D-359 (Gender is an open row beside Sex)                                 |
| [D-305](#d-305-mock-up-flow-changes-skip-the-second-confirm-send-to-the-coordinator-when-no-ward-matches-one-tap-with-undo-30-november-2026)                                   | Mock-up flows: skip second confirm, send to coordinator, one tap with Undo                                                    | Active                                                                                      |
| [D-306](#d-306-waits-over-24-hours-are-drawn-neutral-everywhere-with-the-count-in-bold-30-november-2026)                                                                       | Waits over 24 h neutral everywhere                                                                                            | Active                                                                                      |
| [D-307](#d-307-the-four-held-fixes-are-built-in-corrected-form-the-ward-tab-and-rail-count-referrals-the-same-way-30-november-2026)                                            | Held fixes U1, U3, U14, U36 built corrected; ward tab and rail count alike                                                    | Active; settles part of D-288 and D-291                                                     |
| [D-308](#d-308-form-defaults-and-today-or-tomorrow-the-incident-time-gets-a-now-button-transport-works-out-the-day-from-the-time-30-november-2026)                             | Form defaults: Now button, transport works out the day; amends 31 Oct rule                                                    | Active; amends the 31 October 2026 rule                                                     |
| [D-309](#d-309-transport-bookings-legal-status-is-not-prefilled-legal-now-sits-beside-the-two-choices-30-november-2026)                                                        | Transport legal status: no prefill; keeps 31 Oct rule                                                                         | Replaced by D-436 (transport prefill, with Change); see also D-554                          |
| [D-310](#d-310-a-form-chosen-on-pull-the-bed-stays-on-the-pull-and-is-not-saved-to-the-journey-30-november-2026)                                                               | Pull the bed form choice not saved to the journey                                                                             | Active                                                                                      |
| [D-311](#d-311-privacy-logging-is-built-now-and-what-leaves-the-app-is-logged-names-on-copies-and-the-bed-meeting-tv-stay-held-30-november-2026)                               | Privacy logs built now; names in copies and on the TV held                                                                    | Partly replaced by D-755; parts held for privacy                                            |
| [D-312](#d-312-small-mock-up-items-community-referrals-strip-line-one-time-format-access-target-help-on-call-tabs-30-november-2026)                                            | Small mock-up items: strip line, time format, access target help, On-call tabs                                                | Active                                                                                      |
| [D-313](#d-313-recorded-but-not-built-before-pilot-items-no-change-items-and-owner-actions-30-november-2026)                                                                   | Recorded, not built: before-pilot, no-change and owner items                                                                  | Recorded; item 23 replaced by D-438 (amber from 95%)                                        |
| [D-314](#d-314-ticked-mock-up-items-are-built-u52-is-not-30-november-2026)                                                                                                     | Ticked mock-up items built; U52 not built                                                                                     | Partly replaced by D-325 (U52 wording built)                                                |
| [D-315](#d-315-the-raise-stands-in-for-ed-arrival-for-now-an-ed-arrival-time-field-is-mocked-up-next-30-november-2026)                                                         | The raise stands in for ED arrival; arrival time field mocked up next                                                         | Ended by D-322 (ED arrival time is recorded)                                                |
| [D-316](#d-316-item-5s-collection-dialog-is-accepted-the-identity-tick-comes-before-collection-30-november-2026)                                                               | Item 5 collection dialog accepted: identity tick first                                                                        | Active                                                                                      |
| [D-317](#d-317-item-12s-release-check-opens-as-a-small-pr-josh-merges-himself-the-first-6-am-run-is-watched-30-november-2026)                                                  | Item 12 release check: small PR Josh merges; first 6 am run watched                                                           | Active                                                                                      |
| [D-318](#d-318-migration-019-is-applied-a-day-after-this-work-is-live-and-steady-30-november-2026)                                                                             | Migration 019 applied a day after this work is live and steady                                                                | Active                                                                                      |
| [D-319](#d-319-fable-designs-item-28s-engine-shape-first-it-is-built-next-round-30-november-2026)                                                                              | Item 28: Fable designs the engine shape first, built next round                                                               | Active                                                                                      |
| [D-320](#d-320-the-real-build-refuses-a-critical-broadcast-with-no-reason-30-november-2026)                                                                                    | Critical broadcast with no reason refused                                                                                     | Active                                                                                      |
| [D-321](#d-321-item-28-routing-and-the-ed-arrival-time-six-design-rulings-mock-ups-first-30-november-2026)                                                                     | Item 28 routing and ED arrival time: six design rulings                                                                       | Partly replaced by D-322 (fills from a recorded arrival)                                    |
| [D-322](#d-322-sheet-three-ticked-item-28-and-the-ed-arrival-time-are-built-as-mocked-up-1-december-2026)                                                                      | Sheet three ticked: item 28 and ED arrival time built                                                                         | Active                                                                                      |
| [D-323](#d-323-lower-the-inline-figure-guard-counts-that-item-2c-reduced-1-december-2026)                                                                                      | Inline-figure guard counts lowered after 2c                                                                                   | Active                                                                                      |
| [D-324](#d-324-apply-migration-019-to-the-hosted-ward-flow-database-1-december-2026)                                                                                           | Migration 019 applied to the hosted database                                                                                  | Active                                                                                      |
| [D-325](#d-325-referrals-wording-more-than-one-ask-wards-that-fit-no-bed-needed-1-december-2026)                                                                               | Referrals chip and Fit column wording (U52)                                                                                   | Active                                                                                      |
| [D-326](#d-326-undo-for-a-wards-decline-and-the-reasons-that-waitlist-say-so-1-december-2026)                                                                                  | Undo for ward Decline; waitlisting reasons marked                                                                             | Partly replaced by D-650                                                                    |
| [D-327](#d-327-access-time-and-release-audit-rulings-1-december-2026)                                                                                                          | Access, time and release audit rulings                                                                                        | Active                                                                                      |
| [D-328](#d-328-a-full-ward-can-be-asked-and-can-accept-before-a-bed-is-ready-1-december-2026)                                                                                  | A full ward can be asked and can accept before a bed is ready                                                                 | Partly replaced by D-651                                                                    |
| [D-329](#d-329-six-wording-and-alert-rulings-from-the-1-december-audits-1-december-2026)                                                                                       | Six wording and alert rulings from the audits                                                                                 | Partly replaced by D-604                                                                    |
| [D-330](#d-330-mechanism-review-five-answers-and-the-top-ten-build-1-december-2026)                                                                                            | Mechanism review: five answers and top-ten build                                                                              | Partly replaced by D-375 (Night view removed)                                               |
| [D-331](#d-331-admin-and-features-audit-fixes-support-link-training-prints-ed-band-whats-new-weekly-audit-list-2-december-2026)                                                | Admin and features audit fixes                                                                                                | Active                                                                                      |
| [D-332](#d-332-mental-health-safety-audit-ten-fixes-and-five-rulings-2-december-2026)                                                                                          | Mental health safety audit: ten fixes and five rulings                                                                        | Active                                                                                      |
| [D-333](#d-333-clinical-practice-audit-rulings-one-all-wards-full-line-delay-owners-three-checklist-lines-2-december-2026)                                                     | Clinical practice audit rulings                                                                                               | Partly replaced by D-549, D-553                                                             |
| [D-334](#d-334-the-coordinator-can-withdraw-an-accepted-transfer-that-has-no-bed-journey-1-december-2026)                                                                      | Withdraw an accepted transfer with no journey                                                                                 | Active                                                                                      |
| [D-335](#d-335-a-transfer-closes-when-the-sending-ward-discharges-the-patient-1-december-2026)                                                                                 | Transfer closes when the sending ward discharges                                                                              | Active                                                                                      |
| [D-336](#d-336-a-pulled-bed-whose-time-has-run-out-stays-pulled-until-a-person-releases-it-1-december-2026)                                                                    | Lapsed pull stays manual                                                                                                      | Active                                                                                      |
| [D-337](#d-337-statistics-drops-the-open-for-placement-figure-1-december-2026)                                                                                                 | Statistics drops "Open for placement"                                                                                         | Active                                                                                      |
| [D-338](#d-338-reliability-audit-rulings-overnight-alerts-board-clean-up-night-shift-day-stale-referrals-idle-lock-2-december-2026)                                            | Reliability audit rulings: overnight alerts, board clean-up, night-shift day, stale referrals, idle lock                      | Active                                                                                      |
| [D-339](#d-339-outage-phone-alert-privacy-label-discharge-date-and-bed-meeting-rulings-1-december-2026)                                                                        | Outage, phone alert, privacy label, discharge date and bed meeting rulings                                                    | Partly replaced by D-498                                                                    |
| [D-340](#d-340-the-wa-mental-health-act-time-limit-table-is-signed-off-3-december-2026)                                                                                        | The WA Mental Health Act time-limit table is signed off                                                                       | Active                                                                                      |
| [D-341](#d-341-keep-sex-and-bed-matching-gender-independent-3-december-2026)                                                                                                   | Keep sex and bed-matching gender independent                                                                                  | Active                                                                                      |
| [D-342](#d-342-keep-global-search-on-find-and-one-help-entry-in-the-header-3-december-2026)                                                                                    | Keep global search on Find and one Help entry in the header                                                                   | Active, design approval pending                                                             |
| [D-343](#d-343-count-people-in-transit-separately-from-people-waiting-in-ed-3-december-2026)                                                                                   | Count people in transit separately from people waiting in ED                                                                  | Active                                                                                      |
| [D-344](#d-344-move-the-privacy-navigation-entry-to-about-or-settings-3-december-2026)                                                                                         | Move the Privacy navigation entry to About or Settings                                                                        | Active, design approval pending                                                             |
| [D-345](#d-345-require-a-reason-for-late-post-downtime-seclusion-and-restraint-entries-3-december-2026)                                                                        | Require a reason for late post-downtime seclusion and restraint entries                                                       | Active                                                                                      |
| [D-346](#d-346-approve-the-phone-downtime-pack-and-raise-the-test-discovery-minimum-4-december-2026)                                                                           | Approve the phone downtime pack and raise the test discovery minimum                                                          | Active                                                                                      |
| [D-347](#d-347-build-the-approved-audit-findings-and-joshs-4-december-card-answers-on-the-rest-4-december-2026)                                                                | Build the approved audit findings, and Josh's 4 December card answers on the rest                                             | Active                                                                                      |
| [D-348](#d-348-mental-health-delay-reasons-the-mental-health-act-rows-and-the-release-guards-held-for-a-summary-4-december-2026)                                               | Mental-health delay reasons, the Mental Health Act rows, and the release guards held for a summary                            | Active                                                                                      |
| [D-349](#d-349-release-guard-and-shared-device-help-decisions-4-december-2026)                                                                                                 | Release guard and shared-device Help decisions                                                                                | Active                                                                                      |
| [D-350](#d-350-wording-fixes-approved-and-the-rollback-check-fix-4-december-2026)                                                                                              | Wording fixes approved, and the rollback check fix                                                                            | Active                                                                                      |
| [D-351](#d-351-triage-form-suggestions-removed-for-the-tga-exclusions-5-december-2026)                                                                                         | Triage form suggestions removed for the TGA exclusions                                                                        | Active                                                                                      |
| [D-352](#d-352-twelve-screen-changes-approved-and-handover-ready-renamed-ready-to-move-4-december-2026)                                                                        | Twelve screen changes approved, and "Handover ready" renamed "Ready to move"                                                  | Active                                                                                      |
| [D-353](#d-353-escort-type-everywhere-start-leave-link-opens-once-28-day-triage-value-retired-5-december-2026)                                                                 | Escort type everywhere, Start leave link opens once, 28-day triage value retired                                              | Active                                                                                      |
| [D-354](#d-354-legal-form-bug-fixes-from-the-13-november-trace-4-december-2026)                                                                                                | Legal-form bug fixes from the 13 November trace                                                                               | Partly replaced by D-447                                                                    |
| [D-355](#d-355-rulings-from-the-audit-of-recent-changes-4-and-5-december-2026)                                                                                                 | Rulings from the audit of recent changes                                                                                      | Active                                                                                      |
| [D-356](#d-356-approved-build-queue-items-built-5-december-2026)                                                                                                               | Approved build queue items built                                                                                              | Active                                                                                      |
| [D-357](#d-357-duration-columns-right-align-and-the-archive-plan-grows-5-december-2026)                                                                                        | Duration columns right-align, and the archive plan grows                                                                      | Active                                                                                      |
| [D-358](#d-358-unit-tests-run-in-eight-shards-5-december-2026)                                                                                                                 | Unit tests run in eight shards                                                                                                | Active                                                                                      |
| [D-359](#d-359-design-rounds-approved-navigation-tidy-gender-beside-sex-capacity-filters-busy-screens-a-5-december-2026)                                                       | Design rounds approved: Navigation tidy, Gender, Capacity filters, Busy screens A                                             | Active                                                                                      |
| [D-360](#d-360-design-rounds-approved-privacy-to-about-help-in-the-header-only-busy-screens-b-and-two-page-size-limits-5-december-2026)                                        | Design rounds approved: Privacy to About, Help header, Busy screens B, two budgets                                            | Active                                                                                      |
| [D-361](#d-361-twelve-look-losses-from-the-5-december-merges-are-fixed-5-december-2026)                                                                                        | Twelve look losses from the 5 December merges are fixed                                                                       | Active                                                                                      |
| [D-363](#d-363-weekly-report-reminder-is-in-app-only-5-december-2026)                                                                                                          | Weekly report reminder is in-app only                                                                                         | Active                                                                                      |
| [D-364](#d-364-report-only-phone-size-rows-for-four-busy-screens-5-december-2026)                                                                                              | Report-only phone size rows for four busy screens                                                                             | Active                                                                                      |
| [D-365](#d-365-clinical-card-answers-escort-warning-forensic-note-leave-5-december-2026)                                                                                       | Clinical card answers: escort warning, forensic note, leave                                                                   | Active                                                                                      |
| [D-366](#d-366-dayovernight-leave-built-as-mocked-up-later-ideas-held-5-december-2026)                                                                                         | Day/Overnight leave built as mocked up; later ideas held                                                                      | Active                                                                                      |
| [D-371](#d-371-upgrade-next-sentry-and-playwright-and-set-the-2023-browser-floor-5-december-2026)                                                                              | Upgrade Next, Sentry and Playwright and set the 2023 browser floor                                                            | Active                                                                                      |
| [D-372](#d-372-add-a-nightly-older-safari-check-5-december-2026)                                                                                                               | Add a nightly older-Safari check                                                                                              | Active                                                                                      |
| [D-373](#d-373-build-every-never-ruled-audit-row-5-december-2026)                                                                                                              | Build every never-ruled audit row                                                                                             | Active                                                                                      |
| [D-374](#d-374-the-database-backup-stays-a-weekly-unencrypted-copy-on-joshs-pc-5-december-2026)                                                                                | Backup stays a weekly unencrypted copy on Josh's PC                                                                           | Active                                                                                      |
| [D-375](#d-375-never-ruled-audit-mock-ups-approved-hazards-bed-manager-home-one-step-cancel-page-merges-and-tidy-ups-5-december-2026)                                          | Never-ruled audit mock-ups approved: hazards, bed manager home, cancel, merges                                                | Active                                                                                      |
| [D-386](#d-386-settings-keeps-todays-header-with-a-section-list-beside-the-content-5-december-2026)                                                                            | Settings: today's header, a section list, full content                                                                        | Active                                                                                      |
| [D-391](#d-391-final-cross-check-rulings-sighted-by-one-why-not-leaving-list-act-now-first-job-monitor-5-december-2026)                                                        | Final cross-check: Sighted by, one list, Act now, monitor                                                                     | Active                                                                                      |
| [D-392](#d-392-last-audit-mock-ups-approved-sighted-by-one-why-not-leaving-list-home-and-alerts-tidy-ups-6-december-2026)                                                      | Last audit mock-ups: Sighted by, one list, tidy-ups                                                                           | Active                                                                                      |
| [D-393](#d-393-homes-phone-size-limit-may-rise-51-kb-for-the-last-audit-mock-ups-6-december-2026)                                                                              | Home phone limit +5.1 KB for the last mock-ups                                                                                | Active                                                                                      |
| [D-394](#d-394-last-open-audit-items-ruled-one-ready-figure-keep-the-grace-park-two-security-items-build-k2k5s10-two-mock-ups-drop-two-leftovers-6-december-2026)              | Last open audit items ruled                                                                                                   | Active                                                                                      |
| [D-395](#d-395-final-audit-check-ruled-build-the-sighted-and-delay-reason-mock-ups-delete-unused-files-mock-up-the-last-friction-items-park-four-bigger-items-6-december-2026) | Final audit check ruled                                                                                                       | Active                                                                                      |
| [D-396](#d-396-the-last-ten-friction-items-built-as-mocked-up-6-december-2026)                                                                                                 | Last ten friction items built                                                                                                 | Active                                                                                      |
| [D-397](#d-397-help-audit-fixes-built-without-a-mock-up-landing-redesign-mocked-up-first-6-december-2026)                                                                      | Help audit fixes built; landing mocked up first                                                                               | Active                                                                                      |
| [D-398](#d-398-help-landing-built-as-mocked-up-reference-chips-slide-mental-health-act-help-wording-approved-6-december-2026)                                                  | Help landing built as mocked up; MHA Help wording approved                                                                    | Active                                                                                      |
| [D-399](#d-399-help-how-to-lists-each-job-once-and-tiles-show-a-chevron-7-december-2026)                                                                                       | Help How to lists each job once; tiles show a chevron                                                                         | Active                                                                                      |
| [D-400](#d-400-the-seam-guard-parses-each-file-once-and-may-take-120-seconds-7-december-2026)                                                                                  | The seam guard parses each file once and may take 120 seconds                                                                 | Active                                                                                      |
| [D-401](#d-401-phone-button-rows-slide-as-one-line-with-edge-fades-7-december-2026)                                                                                            | Phone button rows slide as one line with edge fades                                                                           | Active                                                                                      |
| [D-410](#d-410-the-journey-record-is-refreshed-so-two-held-bug-hunt-fixes-ship-7-december-2026)                                                                                | The journey record is refreshed so two held bug-hunt fixes ship                                                               | Active                                                                                      |
| [D-411](#d-411-inpatient-form-recording-and-six-small-fixes-are-mocked-up-first-7-december-2026)                                                                               | Inpatient form recording and six small fixes are mocked up first                                                              | Active                                                                                      |
| [D-420](#d-420-accepted-patients-with-no-bed-pulled-count-as-waiting-everywhere-7-december-2026)                                                                               | Accepted patients with no bed pulled count as waiting everywhere                                                              | Active                                                                                      |
| [D-421](#d-421-undo-after-hold-up-date-leave-seclusion-form-and-escalate-steps-7-december-2026)                                                                                | Undo after hold-up, date, leave, seclusion, form and Escalate steps                                                           | Active                                                                                      |
| [D-425](#d-425-back-closes-an-open-sheet-before-it-leaves-the-page-7-december-2026)                                                                                            | Back closes an open sheet before it leaves the page                                                                           | Active                                                                                      |
| [D-430](#d-430-record-a-form-works-for-patients-already-on-a-ward-7-december-2026)                                                                                             | Record a form works for patients already on a ward                                                                            | Active                                                                                      |
| [D-431](#d-431-six-bug-hunt-fixes-built-as-mocked-up-7-december-2026)                                                                                                          | Six bug-hunt fixes built as mocked up                                                                                         | Active                                                                                      |
| [D-432](#d-432-a-seclusion-or-restraint-start-later-than-now-warns-that-it-records-as-yesterday-7-december-2026)                                                               | A seclusion or restraint start later than now warns that it records as yesterday                                              | Active                                                                                      |
| [D-433](#d-433-agents-use-ward-flow-providers-and-merge-their-own-prs-without-asking-at-each-step-9-december-2026)                                                             | Agents use Ward Flow providers and merge their own PRs without asking at each step                                            | Active                                                                                      |
| [D-434](#d-434-rule-9-no-per-step-spending-check-for-included-ward-flow-work-money-approval-kept-9-december-2026)                                                              | Rule 9: no per-step spending check for included Ward Flow work; money approval kept                                           | Active                                                                                      |
| [D-435](#d-435-keep-global-search-visible-on-find-10-december-2026)                                                                                                            | Keep global search visible on Find                                                                                            | Active                                                                                      |
| [D-436](#d-436-build-the-13-december-full-audit-fixes-mock-ups-first-for-layouts-13-december-2026)                                                                             | Build the 13 December full audit fixes, mock-ups first for layouts                                                            | Active                                                                                      |
| [D-437](#d-437-red-only-near-the-pull-limit-for-accepted-rows-13-december-2026)                                                                                                | Red only near the pull limit for accepted rows                                                                                | Active                                                                                      |
| [D-438](#d-438-bed-pressure-turns-amber-at-95-percent-full-13-december-2026)                                                                                                   | Bed pressure turns amber at 95 percent full                                                                                   | Active                                                                                      |
| [D-439](#d-439-sample-data-shows-a-realistic-voluntary-and-involuntary-mix-13-december-2026)                                                                                   | Sample data shows a realistic voluntary and involuntary mix                                                                   | Active                                                                                      |
| [D-440](#d-440-demo-bundle-stays-loadable-before-sign-in-with-a-real-data-build-guard-13-december-2026)                                                                        | Demo bundle stays loadable before sign-in, with a real-data build guard                                                       | Active                                                                                      |
| [D-441](#d-441-audit-layout-mock-ups-approved-arrival-confirm-dropped-cadeta-edit-and-umrn-later-to-mock-up-14-december-2026)                                                  | Audit layout mock-ups approved; arrival confirm dropped; CAD/ETA edit and UMRN later to mock up                               | Active                                                                                      |
| [D-442](#d-442-design-skills-for-bedchart-13-december-2026)                                                                                                                    | Design skills for BedChart                                                                                                    | Active                                                                                      |
| [D-443](#d-443-eight-held-audit-items-owner-says-yes-to-every-recommendation-14-december-2026)                                                                                 | Eight held audit items: owner says yes to every recommendation                                                                | Partly replaced by D-686                                                                    |
| [D-444](#d-444-high-yield-review-staff-test-this-week-waiting-on-grouping-open-next-run-and-condensing-header-to-mock-up-shared-parts-14-december-2026)                        | High-yield review: staff test this week; waiting-on grouping, Open next run and condensing header to mock up; shared parts    | Active                                                                                      |
| [D-445](#d-445-mock-up-answers-for-the-waiting-on-lists-open-next-and-header-14-december-2026)                                                                                 | Mock-up answers for the waiting-on lists, Open next and header                                                                | Active                                                                                      |
| [D-446](#d-446-four-held-behaviours-fixed-and-the-per-role-audits-code-fixes-built-14-december-2026)                                                                           | Four held behaviours fixed; per-role audit code fixes built                                                                   | Active                                                                                      |
| [D-447](#d-447-ward-flow-pr-audit-fixes-merged-demo-code-limit-tightened-and-gate-limits-set-16-december-2026)                                                                 | Ward Flow PR audit fixes merged; demo code limit tightened; gate limits set                                                   | Active                                                                                      |
| [D-448](#d-448-one-admin-can-still-grant-roles-after-the-pr-audit-16-december-2026)                                                                                            | One admin can still grant roles after the PR audit                                                                            | Active                                                                                      |
| [D-450](#d-450-ticked-items-1-to-69-of-the-202-item-list-built-in-their-changed-form-18-december-2026)                                                                         | Ticked items 1 to 69 of the 202-item list built in their changed form                                                         | Partly replaced by D-547                                                                    |
| [D-451](#d-451-joshs-answers-on-items-9-68-and-the-mock-ups-19-december-2026)                                                                                                  | Josh's answers on items 9, 68 and the mock-ups                                                                                | Active                                                                                      |
| [D-452](#d-452-item-48-one-page-weekly-summary-built-after-its-redesign-19-december-2026)                                                                                      | Item 48 one-page weekly summary built after its redesign                                                                      | Active                                                                                      |
| [D-470](#d-470-say-once-and-look-fixes-built-observation-level-shown-beside-the-name-18-december-2026)                                                                         | Say-once and look fixes built; observation level beside the name                                                              | Active                                                                                      |
| [D-471](#d-471-ruling-touching-ticks-go-ahead-in-the-cautious-form-only-19-december-2026)                                                                                      | Ruling-touching ticks built in the cautious form only                                                                         | Active                                                                                      |
| [D-472](#d-472-say-once-mock-ups-five-built-page-start-move-kept-as-it-was-ed-outcome-undo-signed-off-19-december-2026)                                                        | Say-once mock-ups built; page-start move kept; ED outcome Undo signed off                                                     | Active                                                                                      |
| [D-480](#d-480-friction-fixes-141-to-200-joshs-ticks-built-in-their-checked-forms-18-december-2026)                                                                            | Friction fixes 141 to 200 built in their checked forms; eight held for a card                                                 | Active                                                                                      |
| [D-481](#d-481-cautious-forms-released-for-the-friction-items-that-touch-earlier-rulings-19-december-2026)                                                                     | Cautious forms released for friction items that touch earlier rulings                                                         | Active                                                                                      |
| [D-482](#d-482-one-word-per-step-check-in-and-record-collected-19-december-2026)                                                                                               | One word per step: Check in and Record collected                                                                              | Active                                                                                      |
| [D-483](#d-483-friction-mock-ups-built-and-the-held-up-form-reworded-19-december-2026)                                                                                         | Friction mock-ups built; held-up form reworded                                                                                | Active                                                                                      |
| [D-490](#d-490-unsure-new-record-items-answered-and-journey-stamps-refreshed-19-december-2026)                                                                                 | Unsure new-record items answered and journey stamps refreshed                                                                 | Partly replaced by D-491 (items 111 to 126 approved)                                        |
| [D-491](#d-491-yes-to-all-recommendations-on-the-unsure-items-19-december-2026)                                                                                                | "Yes to all recommendations" on the unsure items                                                                              | Active                                                                                      |
| [D-492](#d-492-yes-keep-out-of-area-words-on-the-24-hour-interim-plan-19-december-2026)                                                                                        | "Yes, keep out-of-area words" on the 24-hour interim plan                                                                     | Active                                                                                      |
| [D-493](#d-493-leave-return-warnings-and-form-times-labels-signed-off-22-december-2026)                                                                                        | Leave-return warnings and Form times labels signed off                                                                        | Active                                                                                      |
| [D-494](#d-494-ward-screen-size-ceiling-raised-to-687-kb-22-december-2026)                                                                                                     | Ward screen size ceiling raised to 687 KB                                                                                     | Active                                                                                      |
| [D-495](#d-495-late-scheduled-releases-stop-and-failed-sweeps-alert-23-december-2026)                                                                                          | Late scheduled releases stop, and failed sweeps alert                                                                         | Active                                                                                      |
| [D-496](#d-496-first-set-of-audit-fixes-and-what-a-wards-ready-number-means-26-december-2026)                                                                                  | First set of audit fixes, and what a ward's Ready number means                                                                | Active                                                                                      |
| [D-497](#d-497-answers-from-the-26-december-audit-cards-26-december-2026)                                                                                                      | Answers from the 26 December audit cards                                                                                      | Partly replaced by D-600                                                                    |
| [D-498](#d-498-ten-visual-rulings-on-the-combined-issue-list-26-december-2026)                                                                                                 | Ten visual rulings on the combined issue list                                                                                 | Active                                                                                      |
| [D-499](#d-499-fix-every-issue-that-needs-no-mock-up-and-the-choices-made-in-doing-it-26-december-2026)                                                                        | Fix every issue that needs no mock-up, and the choices made in doing it                                                       | Partly replaced by D-657                                                                    |
| [D-520](#d-520-build-the-approved-pictures-and-the-earlier-rulings-they-change-26-december-2026)                                                                               | Build the approved pictures, and the earlier rulings they change                                                              | Active                                                                                      |
| [D-521](#d-521-fourteen-answers-to-the-questions-the-pictures-raised-26-december-2026)                                                                                         | Fourteen answers to the questions the pictures raised                                                                         | Active                                                                                      |
| [D-522](#d-522-phone-page-size-limits-may-rise-by-up-to-16-kb-a-page-for-tonights-updates-26-december-2026)                                                                    | Phone page size limits: up to 16 KB a page for tonight's updates                                                              | Active                                                                                      |
| [D-540](#d-540-clinical-sitting-answered-and-the-clinical-pictures-approved-as-one-held-update-26-december-2026)                                                               | Clinical sitting and clinical pictures: one held update                                                                       | Active                                                                                      |
| [D-541](#d-541-say-exactly-what-is-known-with-its-source-and-date-26-december-2026)                                                                                            | Say exactly what is known, with source and date                                                                               | Active                                                                                      |
| [D-542](#d-542-what-staff-see-before-they-send-or-accept-and-after-26-december-2026)                                                                                           | Facts shown before sending or accepting, and changes after                                                                    | Active                                                                                      |
| [D-543](#d-543-handover-names-everyone-who-needs-watching-and-seclusion-in-use-is-visible-26-december-2026)                                                                    | Handover names who needs watching; seclusion in use is visible                                                                | Active                                                                                      |
| [D-544](#d-544-form-end-times-warn-everywhere-and-one-sentence-once-passed-26-december-2026)                                                                                   | Form end times: warn everywhere, one sentence once passed                                                                     | Active                                                                                      |
| [D-545](#d-545-correct-a-legal-or-seclusion-entry-and-enter-a-real-time-late-26-december-2026)                                                                                 | Correct an entry, or enter its real time late                                                                                 | Active                                                                                      |
| [D-546](#d-546-who-stays-listed-until-a-person-closes-them-26-december-2026)                                                                                                   | People stay listed until a person closes them                                                                                 | Active                                                                                      |
| [D-547](#d-547-waits-are-never-red-26-december-2026)                                                                                                                           | Waits are never red, on any screen                                                                                            | Active                                                                                      |
| [D-548](#d-548-one-owner-for-each-alert-and-the-bell-counts-what-that-desk-owns-26-december-2026)                                                                              | Alert owner table, reason lists and the bell                                                                                  | Active                                                                                      |
| [D-549](#d-549-amber-rows-for-three-kinds-of-stuck-person-26-december-2026)                                                                                                    | Amber rows for three kinds of stuck person                                                                                    | Active                                                                                      |
| [D-550](#d-550-discharges-today-counts-people-due-today-only-26-december-2026)                                                                                                 | "Discharges today" counts due today only                                                                                      | Active                                                                                      |
| [D-551](#d-551-leave-no-bed-advice-for-a-missing-person-a-check-by-time-and-authority-on-the-record-26-december-2026)                                                          | Leave: no bed advice, a check-by time, authority shown                                                                        | Active                                                                                      |
| [D-552](#d-552-discharge-reminder-phone-follow-up-and-community-opening-hours-26-december-2026)                                                                                | Discharge reminder, phone follow-up, community hours                                                                          | Active                                                                                      |
| [D-553](#d-553-where-the-app-stops-warns-or-reminds-26-december-2026)                                                                                                          | Where the app stops, warns or reminds                                                                                         | Active                                                                                      |
| [D-554](#d-554-quick-answers-from-the-sitting-including-the-two-first-left-to-discuss-26-december-2026)                                                                        | Sitting quick answers, with 28f and 28n                                                                                       | Active                                                                                      |
| [D-555](#d-555-values-signed-changed-or-left-unsigned-at-the-sitting-26-december-2026)                                                                                         | Values signed, changed or left unsigned                                                                                       | Active                                                                                      |
| [D-556](#d-556-no-treatment-order-made-and-the-fuller-under-18-notice-26-december-2026)                                                                                        | "No treatment order made"; fuller under-18 notice                                                                             | Active                                                                                      |
| [D-557](#d-557-clinical-answers-1-to-7-from-the-questions-page-26-december-2026)                                                                                               | Questions page, clinical answers 1 to 7                                                                                       | Active                                                                                      |
| [D-558](#d-558-answers-94-to-98-from-the-questions-page-26-december-2026)                                                                                                      | Questions page, answers 94 to 98                                                                                              | Active                                                                                      |
| [D-559](#d-559-clinical-removals-and-repeats-sa-01-sa-16-and-sa-21-to-sa-27-26-december-2026)                                                                                  | Clinical removals and repeats                                                                                                 | Active                                                                                      |
| [D-560](#d-560-other-clinical-faults-fixed-in-the-same-update-26-december-2026)                                                                                                | Other clinical faults fixed in the same update                                                                                | Active                                                                                      |
| [D-561](#d-561-not-back-from-leave-for-a-voluntary-patient-on-every-screen-26-december-2026)                                                                                   | Not back from leave for a voluntary patient, on every screen                                                                  | Active                                                                                      |
| [D-562](#d-562-answers-to-the-15-clinical-questions-and-transport-knows-who-it-collects-31-december-2026)                                                                      | Answers to the 15 clinical questions, and transport knows who it collects                                                     | Active                                                                                      |
| [D-563](#d-563-clinical-sign-off-of-the-held-clinical-update-as-recommended-31-december-2026)                                                                                  | Clinical sign-off of the held clinical update, as recommended                                                                 | Active                                                                                      |
| [D-564](#d-564-late-entries-keep-the-24-hour-limit-phone-limits-rise-slightly-ed-header-follows-31-december-2026)                                                              | Late entries keep the 24-hour limit, phone limits rise slightly, ED header follows                                            | Active                                                                                      |
| [D-565](#d-565-the-clinical-update-goes-live-with-two-follow-ups-31-december-2026)                                                                                             | The clinical update goes live with two follow-ups                                                                             | Active                                                                                      |
| [D-566](#d-566-remaining-clinical-time-limits-signed-and-community-referrals-late-by-the-reply-limit-1-january-2027)                                                           | Remaining clinical time limits signed, community referrals late by the reply limit                                            | Active                                                                                      |
| [D-567](#d-567-sending-wards-see-when-a-community-answer-is-due-and-never-overdue-once-answered-2-january-2027)                                                                | Sending wards see when a community answer is due, and never overdue once answered                                             | Active                                                                                      |
| [D-568](#d-568-clinical-fixes-from-the-2-january-audit-2-january-2027)                                                                                                         | Clinical fixes from the 2 January audit                                                                                       | Active                                                                                      |
| [D-569](#d-569-clinical-leftovers-from-the-2-january-audit-3-january-2027)                                                                                                     | Triage risks on the ED TV and outage pack, differing legal statuses marked on the bed list, no seclusion start while at an ED | Held for Josh's clinical sign-off                                                           |
| [D-600](#d-600-ed-site-and-community-desks-see-and-act-on-all-their-own-patients-26-december-2026)                                                                             | ED, site and community desks see and act on all their own patients                                                            | Active                                                                                      |
| [D-601](#d-601-corrections-after-undo-late-times-outage-catch-up-and-two-desks-saving-at-once-26-december-2026)                                                                | Corrections after Undo, late times, outage catch-up and two desks saving at once                                              | Active                                                                                      |
| [D-602](#d-602-patient-search-either-way-round-and-lists-in-date-order-that-say-how-many-show-26-december-2026)                                                                | Patient search either way round, and lists in date order that say how many show                                               | Active                                                                                      |
| [D-603](#d-603-a-coordinator-gives-a-reason-for-each-record-and-history-shows-the-reasons-26-december-2026)                                                                    | A coordinator gives a reason for each record, and History shows the reasons                                                   | Active                                                                                      |
| [D-604](#d-604-one-person-covering-several-desks-and-forms-that-ask-before-typing-is-lost-26-december-2026)                                                                    | One person covering several desks, and forms that ask before typing is lost                                                   | Active                                                                                      |
| [D-605](#d-605-one-set-of-ward-labels-sounds-and-dead-controls-removed-and-the-rule-book-corrected-26-december-2026)                                                           | One set of ward labels, sounds and dead controls removed, and the rule book corrected                                         | Active                                                                                      |
| [D-606](#d-606-one-clean-up-of-code-no-screen-can-reach-26-december-2026)                                                                                                      | One clean-up of code no screen can reach                                                                                      | Active                                                                                      |
| [D-607](#d-607-the-phone-call-button-stays-record-a-call-26-december-2026)                                                                                                     | The phone call button stays "Record a call"                                                                                   | Active                                                                                      |
| [D-640](#d-640-quick-unlock-after-the-idle-lock-passkey-chosen-then-left-as-it-is-26-december-2026)                                                                            | Quick unlock: passkey chosen, then left as it is                                                                              | Active                                                                                      |
| [D-641](#d-641-the-november-clinical-changes-are-reviewed-ten-stay-two-change-26-december-2026)                                                                                | The November clinical changes are reviewed: ten stay, two change                                                              | Active; items 3 and 5 wait for the held clinical update                                     |
| [D-650](#d-650-asking-wards-undo-in-place-of-a-second-question-and-a-no-bed-answer-from-any-ward-26-december-2026)                                                             | Asking wards: Undo, and a no-bed answer from any ward                                                                         | Active                                                                                      |
| [D-651](#d-651-ward-answers-by-phone-call-backs-and-what-escalate-says-26-december-2026)                                                                                       | Ward answers by phone, call-backs, and what Escalate says                                                                     | Active                                                                                      |
| [D-652](#d-652-facts-filled-in-on-new-referral-one-ward-order-and-step-down-for-a-desk-with-several-wards-26-december-2026)                                                    | Facts filled in, one ward order, step-down for several wards                                                                  | Active                                                                                      |
| [D-653](#d-653-a-referral-can-be-sent-before-a-record-number-exists-26-december-2026)                                                                                          | A referral can be sent before a record number exists                                                                          | Active                                                                                      |
| [D-657](#d-657-community-teams-can-cancel-their-own-referral-and-see-its-result-by-date-only-26-december-2026)                                                                 | Community teams cancel their own referral and see its result by date                                                          | Active                                                                                      |
| [D-670](#d-670-homes-pull-the-bed-opens-the-final-step-26-december-2026)                                                                                                       | Home's Pull the bed opens the final step                                                                                      | Active                                                                                      |
| [D-671](#d-671-the-wards-ready-count-shows-beside-pull-the-bed-26-december-2026)                                                                                               | The ward's ready count shows beside Pull the bed                                                                              | Active                                                                                      |
| [D-672](#d-672-statewide-bed-counts-are-labelled-on-a-service-desk-26-december-2026)                                                                                           | Statewide bed counts are labelled on a service desk                                                                           | Active                                                                                      |
| [D-673](#d-673-eds-a-service-desk-cannot-see-say-so-26-december-2026)                                                                                                          | EDs a service desk cannot see say so                                                                                          | Active                                                                                      |
| [D-674](#d-674-figures-follow-the-chosen-health-service-or-say-network-wide-26-december-2026)                                                                                  | Figures follow the chosen health service, or say network-wide                                                                 | Active                                                                                      |
| [D-675](#d-675-one-rule-for-whose-job-is-next-26-december-2026)                                                                                                                | One rule for whose job is next                                                                                                | Active                                                                                      |
| [D-676](#d-676-who-to-call-lists-the-wards-that-owe-an-answer-26-december-2026)                                                                                                | Who to call lists the wards that owe an answer                                                                                | Active                                                                                      |
| [D-677](#d-677-wait-listed-by-every-ward-is-its-own-state-26-december-2026)                                                                                                    | Wait-listed by every ward is its own state                                                                                    | Active                                                                                      |
| [D-678](#d-678-reopening-the-search-takes-back-the-wards-yes-26-december-2026)                                                                                                 | Reopening the search takes back the ward's yes                                                                                | Active                                                                                      |
| [D-679](#d-679-the-sending-desk-hears-when-someone-else-changes-the-plan-26-december-2026)                                                                                     | The sending desk hears when someone else changes the plan                                                                     | Active                                                                                      |
| [D-680](#d-680-the-since-11-pm-line-says-what-it-counts-26-december-2026)                                                                                                      | The Since 11 pm line says what it counts                                                                                      | Active                                                                                      |
| [D-681](#d-681-the-ed-strip-is-not-merged-into-homes-stage-card-26-december-2026)                                                                                              | The ED strip is not merged into Home's stage card                                                                             | Active                                                                                      |
| [D-682](#d-682-find-searches-bed-numbers-26-december-2026)                                                                                                                     | Find searches bed numbers                                                                                                     | Active                                                                                      |
| [D-683](#d-683-search-results-do-not-show-waits-26-december-2026)                                                                                                              | Search results do not show waits                                                                                              | Active                                                                                      |
| [D-684](#d-684-equal-waits-are-ordered-by-record-26-december-2026)                                                                                                             | Equal waits are ordered by record                                                                                             | Active                                                                                      |
| [D-685](#d-685-a-community-teams-phone-alert-opens-referrals-26-december-2026)                                                                                                 | A community team's phone alert opens Referrals                                                                                | Active                                                                                      |
| [D-686](#d-686-midlands-pages-use-live-records-26-december-2026)                                                                                                               | Midland's pages use live records                                                                                              | Active                                                                                      |
| [D-687](#d-687-since-you-looked-counts-from-the-real-last-look-26-december-2026)                                                                                               | Since you looked counts from the real last look                                                                               | Active                                                                                      |
| [D-688](#d-688-someone-whose-role-has-ended-is-told-so-26-december-2026)                                                                                                       | Someone whose role has ended is told so                                                                                       | Active                                                                                      |
| [D-689](#d-689-the-chief-psychiatrists-register-wins-26-december-2026)                                                                                                         | The Chief Psychiatrist's register wins                                                                                        | Active                                                                                      |
| [D-690](#d-690-a-tested-way-to-update-ward-details-in-a-saved-workspace-26-december-2026)                                                                                      | A tested way to update ward details in a saved workspace                                                                      | Active                                                                                      |
| [D-691](#d-691-the-ward-closure-form-may-keep-a-draft-26-december-2026)                                                                                                        | The ward closure form may keep a draft                                                                                        | Active                                                                                      |
| [D-692](#d-692-a-community-referral-still-needs-a-location-26-december-2026)                                                                                                   | A community referral still needs a location                                                                                   | Active                                                                                      |
| [D-693](#d-693-reset-demo-sits-beside-leave-the-demo-26-december-2026)                                                                                                         | Reset demo sits beside Leave the demo                                                                                         | Active                                                                                      |
| [D-694](#d-694-the-downtime-checklist-points-to-the-catch-up-card-26-december-2026)                                                                                            | The downtime checklist points to the catch-up card                                                                            | Active                                                                                      |
| [D-700](#d-700-pull-time-ran-out-as-a-release-reason-26-december-2026)                                                                                                         | "Pull time ran out" as a release reason                                                                                       | Active                                                                                      |
| [D-701](#d-701-planned-admissions-open-blank-26-december-2026)                                                                                                                 | Planned admissions open blank                                                                                                 | Active                                                                                      |
| [D-702](#d-702-each-shift-sees-its-own-decisions-26-december-2026)                                                                                                             | Each shift sees its own decisions                                                                                             | Active                                                                                      |
| [D-703](#d-703-date-moved-on-the-bed-tile-and-dates-that-keep-moving-26-december-2026)                                                                                         | "Date moved" on the bed tile, and "Dates that keep moving"                                                                    | Active                                                                                      |
| [D-704](#d-704-people-waiting-for-a-bed-with-no-start-time-26-december-2026)                                                                                                   | People waiting for a bed with no start time                                                                                   | Active                                                                                      |
| [D-705](#d-705-bed-placement-board-26-december-2026)                                                                                                                           | "Bed placement board"                                                                                                         | Active                                                                                      |
| [D-706](#d-706-a-ward-sees-what-covering-staff-did-there-26-december-2026)                                                                                                     | A ward sees what covering staff did there                                                                                     | Active                                                                                      |
| [D-707](#d-707-undo-for-hold-cleared-and-the-old-reason-goes-too-26-december-2026)                                                                                             | Undo for "Hold cleared", and the old reason goes too                                                                          | Active                                                                                      |
| [D-708](#d-708-a-hold-up-can-have-an-owner-and-a-next-chase-date-26-december-2026)                                                                                             | A hold-up can have an owner and a next chase date                                                                             | Active                                                                                      |
| [D-709](#d-709-the-site-bed-manager-can-ask-a-ward-for-a-bed-update-26-december-2026)                                                                                          | The site bed manager can ask a ward for a bed update                                                                          | Active                                                                                      |
| [D-710](#d-710-the-forecast-leads-with-its-range-26-december-2026)                                                                                                             | The forecast leads with its range                                                                                             | Active                                                                                      |
| [D-711](#d-711-bed-counts-say-who-confirmed-them-26-december-2026)                                                                                                             | Bed counts say who confirmed them                                                                                             | Active                                                                                      |
| [D-712](#d-712-bed-meetings-have-a-running-order-26-december-2026)                                                                                                             | Bed meetings have a running order                                                                                             | Active                                                                                      |
| [D-713](#d-713-overnight-closing-times-wait-26-december-2026)                                                                                                                  | Overnight closing times wait                                                                                                  | Active, not built                                                                           |
| [D-714](#d-714-the-bed-meeting-menu-is-a-button-26-december-2026)                                                                                                              | The bed meeting menu is a button                                                                                              | Active                                                                                      |
| [D-715](#d-715-a-ward-that-did-not-load-is-unknown-26-december-2026)                                                                                                           | A ward that did not load is "unknown"                                                                                         | Active                                                                                      |
| [D-716](#d-716-unreviewed-overrides-carry-past-7-am-26-december-2026)                                                                                                          | Unreviewed overrides carry past 7 am                                                                                          | Active                                                                                      |
| [D-717](#d-717-no-note-box-for-the-next-shift-26-december-2026)                                                                                                                | No note box for the next shift                                                                                                | Active                                                                                      |
| [D-718](#d-718-overdue-call-backs-open-by-themselves-on-handover-26-december-2026)                                                                                             | Overdue call backs open by themselves on Handover                                                                             | Active                                                                                      |
| [D-719](#d-719-two-overdue-figures-stay-on-discharges-26-december-2026)                                                                                                        | Two overdue figures stay on Discharges                                                                                        | Active                                                                                      |
| [D-720](#d-720-one-word-for-each-state-26-december-2026)                                                                                                                       | One word for each state                                                                                                       | Active                                                                                      |
| [D-721](#d-721-the-age-of-a-bed-count-wherever-it-appears-26-december-2026)                                                                                                    | The age of a bed count, wherever it appears                                                                                   | Active                                                                                      |
| [D-722](#d-722-places-other-than-beds-stay-off-capacity-for-now-26-december-2026)                                                                                              | Places other than beds stay off Capacity for now                                                                              | Active, not built                                                                           |
| [D-730](#d-730-transport-desk-answers-wording-diversions-escorts-double-booked-crews-26-december-2026)                                                                         | Transport desk answers: wording, diversions, escorts, double-booked crews                                                     | Active                                                                                      |
| [D-731](#d-731-planned-returns-home-start-from-the-ward-that-has-the-patient-26-december-2026)                                                                                 | Planned returns home start from the ward that has the patient                                                                 | Active                                                                                      |
| [D-732](#d-732-ward-to-ward-transfers-get-the-normal-steps-26-december-2026)                                                                                                   | Ward to ward transfers get the normal steps                                                                                   | Active                                                                                      |
| [D-733](#d-733-a-late-check-in-shows-the-crews-time-and-the-wards-time-26-december-2026)                                                                                       | A late check-in shows the crew's time and the ward's time                                                                     | Active                                                                                      |
| [D-734](#d-734-weekly-and-forecast-figures-compare-fairly-and-say-what-is-missing-26-december-2026)                                                                            | Weekly and forecast figures: compare fairly and say what is missing                                                           | Active                                                                                      |
| [D-735](#d-735-repeated-declines-are-counted-with-their-reasons-without-blame-26-december-2026)                                                                                | Repeated declines are counted with their reasons, without blame                                                               | Active                                                                                      |
| [D-736](#d-736-practice-surge-days-include-ward-and-transport-work-26-december-2026)                                                                                           | Practice surge days include ward and transport work                                                                           | Active                                                                                      |
| [D-755](#d-755-the-sign-in-page-says-opening-a-record-is-logged-26-december-2026)                                                                                              | The sign-in page says opening a record is logged                                                                              | Active                                                                                      |
| [D-756](#d-756-recorded-by-on-discharges-is-by-role-only-26-december-2026)                                                                                                     | "Recorded by" on Discharges is by role only                                                                                   | Active                                                                                      |
| [D-757](#d-757-a-ward-is-told-when-a-request-was-withdrawn-26-december-2026)                                                                                                   | A ward is told when a request was withdrawn                                                                                   | Active                                                                                      |
| [D-758](#d-758-lower-great-southern-and-albany-stay-two-teams-26-december-2026)                                                                                                | "Lower Great Southern" and "Albany" stay two teams                                                                            | Active                                                                                      |
| [D-759](#d-759-teams-with-no-contact-say-so-26-december-2026)                                                                                                                  | Teams with no contact say so                                                                                                  | Active                                                                                      |
| [D-760](#d-760-four-country-emergency-departments-join-the-lists-26-december-2026)                                                                                             | Four country emergency departments join the lists                                                                             | Active                                                                                      |
| [D-761](#d-761-the-desk-picker-is-sorted-by-name-26-december-2026)                                                                                                             | The desk picker is sorted by name                                                                                             | Active                                                                                      |
| [D-762](#d-762-weekend-and-holiday-hours-read-not-confirmed-26-december-2026)                                                                                                  | Weekend and holiday hours read "not confirmed"                                                                                | Active                                                                                      |
| [D-763](#d-763-the-bed-panel-shows-the-recorded-reason-for-a-held-up-discharge-26-december-2026)                                                                               | The bed panel shows the recorded reason for a held-up discharge                                                               | Active                                                                                      |
| [D-764](#d-764-discharges-shows-every-kind-of-hold-up-reason-26-december-2026)                                                                                                 | Discharges shows every kind of hold-up reason                                                                                 | Active                                                                                      |
| [D-765](#d-765-overdue-discharges-on-the-shift-brief-carry-the-bed-number-26-december-2026)                                                                                    | Overdue discharges on the shift brief carry the bed number                                                                    | Active                                                                                      |
| [D-766](#d-766-every-notice-says-which-patient-it-is-about-26-december-2026)                                                                                                   | Every notice says which patient it is about                                                                                   | Active                                                                                      |
| [D-767](#d-767-community-teams-can-set-a-reminder-on-a-referral-26-december-2026)                                                                                              | Community teams can set a reminder on a referral                                                                              | Active                                                                                      |
| [D-768](#d-768-the-statewide-bed-coordinator-is-the-night-contact-for-access-26-december-2026)                                                                                 | The statewide bed coordinator is the night contact for access                                                                 | Active                                                                                      |
| [D-769](#d-769-a-session-that-ends-says-how-many-saves-were-lost-26-december-2026)                                                                                             | A session that ends says how many saves were lost                                                                             | Active                                                                                      |
| [D-770](#d-770-the-signed-in-site-drops-its-demo-labels-26-december-2026)                                                                                                      | The signed-in site drops its "Demo" labels                                                                                    | Active                                                                                      |
| [D-771](#d-771-tbc-and-unknown-are-not-record-numbers-26-december-2026)                                                                                                        | "TBC" and "unknown" are not record numbers                                                                                    | Active                                                                                      |
| [D-772](#d-772-a-read-only-sign-in-for-a-wards-tv-switched-off-26-december-2026)                                                                                               | A read-only sign-in for a ward's TV, switched off                                                                             | Active                                                                                      |
| [D-780](#d-780-the-live-branch-gets-its-last-protection-after-the-27-december-release-26-december-2026)                                                                        | Live branch: last protection waits for a safe route                                                                           | Deferred by D-787                                                                           |
| [D-781](#d-781-the-invented-test-patients-are-already-off-the-live-site-26-december-2026)                                                                                      | Test patients already off the live site                                                                                       | Done; nothing to archive                                                                    |
| [D-782](#d-782-supabase-ai-and-data-sharing-options-are-turned-off-by-josh-26-december-2026)                                                                                   | Supabase AI and data sharing off, by Josh                                                                                     | Deferred by D-787                                                                           |
| [D-783](#d-783-restore-shift-long-sign-in-and-two-person-tests-run-once-the-builds-are-live-26-december-2026)                                                                  | Three live tests run after the builds                                                                                         | Deferred by D-787                                                                           |
| [D-784](#d-784-server-error-reports-wait-for-a-pilot-26-december-2026)                                                                                                         | Server error reports wait for a pilot                                                                                         | Active                                                                                      |
| [D-785](#d-785-older-decisions-with-no-source-are-kept-26-december-2026)                                                                                                       | Older decisions with no source are kept                                                                                       | Active                                                                                      |
| [D-786](#d-786-the-lost-list-of-seven-settings-is-dropped-26-december-2026)                                                                                                    | Lost list of seven settings dropped                                                                                           | Active                                                                                      |
| [D-787](#d-787-the-live-site-safety-checks-wait-until-before-a-pilot-26-december-2026)                                                                                         | Live-site safety checks wait until before a pilot                                                                             | Active; defers D-780, D-782, D-783                                                          |
| [D-790](#d-790-a-wards-bed-pull-tells-the-coordinator-and-the-patients-ed-26-december-2026)                                                                                    | Ward pull tells the coordinator and the ED                                                                                    | Active                                                                                      |
| [D-791](#d-791-eds-see-the-transport-crews-time-on-their-main-list-26-december-2026)                                                                                           | Crew time on the ED's main list                                                                                               | Active                                                                                      |
| [D-792](#d-792-a-ward-does-not-see-long-waits-it-was-not-asked-about-26-december-2026)                                                                                         | Wards do not see long waits they were not asked about                                                                         | Active; no change                                                                           |
| [D-793](#d-793-a-wards-count-leaves-out-answers-on-patients-hidden-from-it-26-december-2026)                                                                                   | Ward counts leave out hidden patients                                                                                         | Active; no change                                                                           |
| [D-794](#d-794-help-lines-follow-what-the-app-does-now-26-december-2026)                                                                                                       | Help follows the app                                                                                                          | Active                                                                                      |
| [D-795](#d-795-four-reworded-count-labels-are-kept-26-december-2026)                                                                                                           | Four reworded count labels kept                                                                                               | Active                                                                                      |
| [D-800](#d-800-tiny-tidy-ups-are-built-first-and-shown-afterwards-31-december-2026)                                                                                            | Tiny tidy-ups built first, shown afterwards                                                                                   | Active                                                                                      |
| [D-801](#d-801-copying-an-approved-pattern-to-another-screen-needs-no-mock-up-31-december-2026)                                                                                | Copying an approved pattern needs no mock-up                                                                                  | Active                                                                                      |
| [D-802](#d-802-the-approved-second-batch-pictures-are-built-31-december-2026)                                                                                                  | Approved second-batch pictures are built                                                                                      | Active                                                                                      |
| [D-803](#d-803-leftover-fixes-built-on-the-recommended-answer-31-december-2026)                                                                                                | Leftover fixes built on the recommended answer                                                                                | Active                                                                                      |
| [D-804](#d-804-a-community-team-sending-its-own-referral-is-not-asked-for-a-location-31-december-2026)                                                                         | Community team sender not asked for a location                                                                                | Active                                                                                      |
| [D-805](#d-805-transport-may-type-the-actual-set-off-time-31-december-2026)                                                                                                    | Transport may type the actual set-off time                                                                                    | Active                                                                                      |
| [D-806](#d-806-automatic-checks-run-at-once-rule-tests-first-sweep-in-16-parts-31-december-2026)                                                                               | Automatic checks run at once, rule tests first, sweep in 16 parts                                                             | Active                                                                                      |
| [D-807](#d-807-chase-record-fewer-repeated-numbers-and-own-ward-forms-kept-31-december-2026)                                                                                   | Chase record, fewer repeated numbers and own-ward forms kept                                                                  | Active                                                                                      |
| [D-808](#d-808-no-bed-recorded-when-none-is-ready-phone-limits-for-own-ward-forms-and-a-safety-test-exemption-1-january-2027)                                                  | No bed recorded when none is ready, phone limits for own-ward forms, and a safety test exemption                              | Active                                                                                      |
| [D-809](#d-809-a-full-wards-yes-makes-no-pull-the-bed-job-and-the-bed-meeting-says-when-a-bed-type-could-be-short-1-january-2027)                                              | No Pull the bed job from a ward with no bed ready; bed meeting says when a bed type could be short                            | Active                                                                                      |
| [D-810](#d-810-nine-phone-page-limits-rise-for-the-accepted-waiting-list-and-community-referral-times-2-january-2027)                                                          | Nine phone page limits rise by 0.3 to 2.3 KB                                                                                  | Active                                                                                      |
| [D-811](#d-811-everyday-fixes-from-the-2-january-audit-2-january-2027)                                                                                                         | Everyday fixes from the 2 January audit: ask more wards after every decline, and more record openings logged                  | Active                                                                                      |
| [D-812](#d-812-everyday-leftovers-from-the-2-january-audit-3-january-2027)                                                                                                     | Referral form marks wards that already declined; diverted people read as diverted                                             | Active                                                                                      |

---

## D-1. Ward Flow is local only, with no linked repository (Replaced by D-27)

Replaced by [D-27](#d-27-ward-flow-uses-its-dedicated-repository-28-september). [Read the original decision](../history/decisions/replaced-ward-flow-decisions.md#d-1-ward-flow-is-local-only-with-no-linked-repository-replaced-by-d-27).

## D-2. Railway is disconnected

- **Date:** 25 September 2026. **Decided by:** Josh.
- **Decision:** Railway (the hosting service used by the old app) must not be connected to Ward
  Flow. Any Railway or other deployment tool is ask-first, whatever name it appears under.
- **Why:** Ward Flow holds only invented data and is not ready to be hosted. Where it is eventually
  hosted is a separate decision (roadmap milestone 5).
- **Subsequent approval:** The Railway disconnection/no-hosting position was superseded by the
  [owner-approved hosting setup record of 27 September 2026](../hosting.md). Its Ward Flow-only
  resource boundaries apply; provider and deployment actions remain ask-first under `AGENTS.md`.

## D-3. The PsychSift and Database code is being retired from Ward Flow

- **Date:** 25 September 2026. **Decided by:** Josh.
- **Decision:** The PsychSift guideline search app and its Database deployment tooling that sit on
  the ward line are leftovers. Ward Flow work ignores them, and they will be removed from the ward
  line (roadmap milestone 1).
- **Why:** Ward Flow does not use them, and they slow every check and confuse every new chat.

## D-4. Synthetic patients only

- **Date:** 25 September 2026 (restating a standing rule). **Decided by:** Josh.
- **Decision:** Every patient, ward and figure in Ward Flow is made up. No real patient data is
  entered or loaded, and no invented clinical fact or figure is shown as if it were real data.
- **Why:** There is no privacy approval, clinical safety sign-off or legal advice yet (roadmap
  milestone 6). Invented figures presented as records would mislead anyone testing it.

## D-5. Parallel threads in separate worktrees, folded one at a time

- **Date:** 25 September 2026. **Decided by:** Josh.
- **Decision:** Many threads may work at once. Each thread that edits code works in its own git
  worktree and local branch, made from the latest ward line, and says which files it expects to
  change. The coordinator keeps two threads off the same files. Before folding, a thread merges the
  latest ward line into its branch, rebuilds and retests, then folds; only one thread folds at a
  time.
- **Why:** Two chats writing in one folder have deadlocked commits and lost work before. Folding one
  at a time keeps each merge small and checkable.

## D-6. Aboriginal cultural safety review deferred

- **Date:** 17 September 2026, restated 25 September 2026. **Decided by:** Josh.
- **Decision:** The Aboriginal cultural safety review is deferred. Threads do not raise it again
  unless Josh brings it back.
- **Why:** Josh's call. It needs outside reviewers this team cannot provide, and it is not needed
  while the app holds only invented data.

## D-7. The first four milestones, in this order

- **Date:** 25 September 2026. **Decided by:** Josh.
- **Decision:** The [roadmap](roadmap.md) runs in this order: (1) clean up the leftover PsychSift
  code, (2) get the ward tests passing, (3) remove invented data from the screens, (4) make the
  Coordinator bed board's full journey reliable, from referral in through bed held, transport,
  arrival and discharge. Milestones 5 and 6 are not yet approved.
- **Why:** Cleanup makes every later change smaller and safer. Until the tests pass, nobody can tell
  whether a new change broke something. Invented data shown as real (such as the wrong name on
  Handover) is the main clinical safety risk. The Coordinator view is the one Josh asked to be built
  first.

## D-8. Josh's standing rulings, numbered R1 to R16, for every session and tool

- **Later status (9 November 2026):** partly replaced. R1 by D-27; R4 by D-28 item 6. New rulings are numbered D entries in this log, not R17 onward (D-107).
- **Later changed (26 December 2026 check):** partly replaced by D-27, D-28, D-107, D-218 (legal disclaimer wording).
- **Date:** 25 September 2026. **Decided by:** Josh (collected by the coordinator).
- **Decision:** Every session and tool reads this list before starting. New rulings are added here as
  R17 onward by the thread the coordinator routes them to, with the date and time.
  - **R1** No GitHub, remotes, cloud threads, Railway or Supabase. Nothing is pushed.
  - **R2** Fold everything to the local line before a thread is resolved; never resolve a thread
    without Josh's yes for that thread.
  - **R3** Back up before replacing anything; no early removal; archive, don't delete.
  - **R4** Keep the design exactly as on the line.
  - **R5** Legal (D5): no Act section numbers, no computed legal limits, typed times only, marked
    "Not legally checked".
  - **R6** Made-up patients only.
  - **R7** Gender and sex (10:56): gender is Female, Male, Non-binary, Different term or Not recorded;
    sex is Female, Male, Another term or Not recorded. If either is not female or male, the
    coordinator reviews and notes a reason before allocation, on every ward. Female and male allocate
    by gender identity. A binary mismatch on a single-sex ward refuses.
  - **R8** Demo data (10:08): an "EMHS demo" scenario and an "EMHS surge" state, plain ward labels,
    other health services too; only patients and linked records, never standalone figures.
  - **R9** Retire Care Plan, Caring Contacts and Developer Hub with PsychSift batch 3.
  - **R10** Shared board: PC only; keep "stop saving"; keep "reset all".
  - **R11** History: the Person screen and the Activity drawer; one event log shared with the shared
    board.
  - **R12** Bed board on the capacity screen, held until roadmap steps 1 to 3 fold.
  - **R13** Pilot: EMHS with site switching; the Coordinator view is primary.
  - **R14** Transport release: keep; "no bed" goes to the waitlist.
  - **R15** Run slots and batch folds: heavy checks only where needed, one wide run at a time, one
    fold steward; desktop-only screenshots (full rules in the AGENTS.md Ward Flow rulebook).
  - **R16** The Aboriginal cultural safety review is deferred; don't re-ask (see D-6).
- **Why:** One numbered list every tool reads means fewer relays and fewer mix-ups.

## D-9. Josh's rulings of 25 September, 11:43 to 12:00 (R17 to R21)

- **Date:** 25 September 2026. **Decided by:** Josh (relayed by the coordinator).
- **Decision:**
  - **R17** Gate priority: while a batch fold gate is queued or running, other threads run nothing
    heavy. The coordinator sends "go" after the fold.
  - **R18** Leave beds are linked to the patient's stay. An empty but blocked bed counts as held. A
    bed release is a named discharge.
  - **R19** Made-up trend charts show "Not recorded"; target lines stay, labelled; a ward's confirmed
    ready count is a record.
  - **R20** Legal: the dead clock arithmetic is removed, and 5B continues 5A.
  - **R21** Gender is shown to ward staff.
- **Why:** Recorded so every session and tool reads the same rulings without a relay.

## D-10. Gate build type check (R22)

- **Date:** 25 September 2026, 12:21 UTC. **Decided by:** Josh (decision card).
- **Decision:** **R22** In the fold gate, the app build skips its own type check (`WARD_GATE_BUILD=1`)
  only when the batch changes no page, layout or route file. Otherwise the build keeps it.
  `scripts/ward-flow/gate-build-flag.mjs` decides.
- **Why:** The gate's full type check already covers the code; only the build checks Next's
  generated route types, so route-shaped changes keep that check.

## D-11. Rulings of 25 September, 12:41 (R23 to R25)

- **Later status (9 November 2026):** partly replaced. R24 and R25 by D-26.
- **Date:** 25 September 2026, 12:41 UTC. **Decided by:** Josh ("yes to all").
- **Decision:**
  - **R23** Look-identical checks use about 8 representative screens, one per layout type, not
    every screen.
  - **R24** A READY branch may join a batch if it lands within about 15 minutes of the batch's
    planned start.
  - **R25** READY-FAST-ENGINE: an engine change with no screen, wording or demo-data change, whose
    own tests and full tsc pass on its tip, folds in fast-lane gaps without a gate. The next gate
    re-checks it, and a red is reverted first.
  - Also on 25 September (card): batch 2's journeys run in three shards straight away, without
    trial runs; a failing spec is rerun alone, unsharded, before any branch is blamed.
- **Why:** Fewer missed rounds and shorter gates, at a small, stated quality cost.

## D-12. Rulings of 25 September, 12:43 (R26 to R31)

- **Later status (9 November 2026):** partly replaced. R28 and R31 by D-26. R29 (stacked work) no longer applies: AGENTS.md says never stack PRs.
- **Date:** 25 September 2026, 12:43 UTC. **Decided by:** Josh ("yes 1-4", "also yes to 6-7").
- **Decision:**
  - **R26** Build memory: gate builds keep and reuse Next's working cache between runs, never the
    finished build output.
  - **R27** Ward-only test build: gate builds compile only the Ward Flow routes the journeys and
    screenshots visit, falling back automatically to a full build if a route is missing or the
    build fails.
  - **R28** Rolling batches: no fixed cut-off; the next gate starts when the last one ends, with
    whatever is READY, plus a 15-minute grace.
  - **R29** Stacked work: a branch may be built on an unfolded READY branch and fold in the same
    batch; if the base drops, the stacked branch drops too.
  - **R30** Owners' type check is incremental (`gate-tsc.mjs`); the gate keeps a full, clean tsc.
  - **R31** Owners run only the tests that use their changed files (`related-tests.mjs`), never a
    full suite of their own; the batch gate covers the rest.
- **Why:** Remove waits and duplicate runs at a small, stated cost.

## D-13. Tooling tests in batch gates (R32)

- **Date:** 25 September 2026, 13:07 UTC. **Decided by:** Josh ("apply more speed ups").
- **Decision:** **R32** In batch gates, tooling tests (tests of scripts, hooks and the gate itself,
  listed in `TOOLING_TESTS` in `scripts/check-ward-expected-reds.mjs`) run only when the batch
  changes scripts, hooks, package files, the test setup or tool config. Otherwise the gate prints
  "tooling tests skipped: no tooling change" with the list, and the night shift runs them on the
  line tip. Product guards that merely run a script are never on the list.
- **Why:** They are slow (real git fixtures) and cannot be affected by a product-only batch.

## D-14. Standing defaults: decide small things without asking

- **Later status (9 November 2026):** the "keep the design exactly (R4)" default was amended by D-28 item 6.
- **Date:** 25 September 2026. **Decided by:** Josh (approved the coordinator's speed audit).
- **Decision:** Where one of these covers a small choice, apply it and move on; ask only if none fits.
  - A blank or missing value shows "Not recorded", never a guess.
  - Fixtures record gender (and sex) for every made-up person.
  - Never guess a link between records; link only what the data holds.
  - Keep the current layout and design exactly (R4).
  - Made-up patients only (R6); no computed legal limits (R5).
- **Why:** Fewer round trips through the coordinator for choices Josh has already made in general.

## D-15. Rulings of 25 September, 13:26 (R33 to R35)

- **Date:** 25 September 2026, 13:26 UTC. **Decided by:** Josh ("implement all recommendations").
- **Decision:**
  - **R33** Journeys start from a prepared browser state (demo state injected before the page loads)
    in specs that are not testing setup; one dedicated spec per setup flow keeps setup covered.
  - **R34** The gate's type check covers Ward Flow code and tests plus everything they import
    (`tsconfig.ward-gate.json`, about 1,400 of 3,600 files). The full-app check runs nightly; a
    nightly error blocks the next fold until fixed.
  - **R35** Vitest `isolate: false` for a pure-logic subset only, after 3 identical runs prove the
    same pass list as isolated.
- **Why:** Shorter gates; the parts left out are covered nightly or proved equal first.

## D-16. Legal overrides and form receipts, 25 September 13:51 UTC

- **Later changed (26 December 2026 check):** partly replaced by D-189, D-209 (ward authorisation is shown, never blocks).
- **Date:** 25 September 2026, 13:51 UTC. **Decided by:** Josh ("all yes").
- **Decision:**
  - Ward authorisation for an involuntary patient is never overridable. `OVERRIDE_LEGAL_MISMATCH`
    (added 22 Sept, no screen used it) is removed; recording a mismatch (`FLAG_LEGAL_MISMATCH`)
    stays. Removed code kept on `backup/2026-09-25-legal-mismatch-override`.
  - A legal-form receipt may be recorded against any of the nine receivable legal forms, not only
    Form 1A (the 23 Sept widening, 6eec76bd85, is accepted).
- **Why:** The override contradicted the authorisation gate the engine already treats as fixed; the
  receipt widening matches the rule that every legal time is typed from the form and not legally
  checked.

## D-17. Morning roll-up time is Josh's own default (25 September)

- **Date:** 25 September 2026, 15:15 UTC. **Decided by:** Josh (answer A, "yes to all recommendations").
- **Decision:** The morning roll-up time of 09:30, adjustable from 08:00 to 11:00 in 15-minute steps,
  is Josh's own ward-practice default. It is not a Mental Health Act figure or any other legal time
  limit. The constants are renamed `MORNING_ROLLUP_TIME_MINUTES` and
  `MORNING_ROLLUP_TIME_RANGE_MINUTES` (from `_DEADLINE_`), and the legal-figure guard records this
  answer as their provenance. The guard itself is not widened.
- **Why:** The guard refuses any figure in the model with no named human source, and bans
  `_DEADLINE_` names there so an operational time is never read as statutory.

## D-18. The privacy lock stops saving only for typed text (25 September)

- **Later changed (26 December 2026 check):** partly replaced by D-72 (saving goes on without the typed text); see also D-67.
- **Date:** 25 September 2026, evening (Perth). **Decided by:** Josh ("Only for typed text").
- **Decision:** Saving to the browser stops only when someone types free text. A refused action no
  longer stops saving: refusals keep saving, but the saved copy carries no refusals, so a refusal's
  quoted id never reaches the device, and loading still rejects any stored refusal. Typed text stays
  off the device as before.
- **Why:** A refusal locked the whole session's saving though it held no typed text. A read-only
  privacy recheck against the 17 September finding found no new risk.
- **Subsequent exception (17 October 2026):** D-67 permits session draft recovery for the explicitly opted-in synthetic referral and legal forms. The general typed-event state saving lock remains unchanged.

## D-19. Rulings of 25 September, evening (walkthrough, leave beds, PsychSift, gender display)

- **Date:** 25 September 2026, evening (Perth). **Decided by:** Josh ("yes to all recommendations",
  15:15 UTC, and his answers to the coordinator's cards that evening).
- **Decision:**
  - Armadale leave beds WL-RD07 and WL-RD08 are kept, each linked to a named patient.
  - "Move the date" is left off.
  - The Command referral panel keeps its summary.
  - Sample history is labelled "Example history".
  - Where screens disagree about a discharge, the discharge record is the truth.
  - The involuntary discharge guard's mismatched label is fixed.
  - The side rail's bed counts match the board.
  - The delays badge and tab read "at a time limit or with nowhere to go".
  - The transport officer sees patient names.
  - Sample patient WF-003 is fixed.
  - The SCGH and FSH mixed wards with no locked beds go on the list to confirm before the pilot.
  - Removing the legal-mismatch override and recording receipts on the nine legal forms: see D-16.
  - PsychSift: keep only what Ward Flow requires, uses or finds useful; remove the rest.
  - R7 display: gender identity is shown beside sex on the ward screens, the referral board, the bed
    board and the referral details a ward opens (Q2 and the 13:11 UTC card, "Show").
- **Why:** Josh's answers to the live walkthrough and the coordinator's cards; recorded here so no
  session asks again.

**8 October implementation scope note:** The owner subsequently requested and approved
implementation of the audit remediation backlog, including CAP-001's expected-discharge
editor. Local implementation now uses the existing guarded date event. This records the
new task scope without changing the historical ruling or treating the earlier deliberate
omission as a confirmed accidental defect. No wider intervention or forecasting policy
is inferred.

## D-20. One high-contrast colour check retired (26 September)

- **Decision:** Josh chose "Retire" (decision card, 25 Sept 16:39 UTC): the search page's check
  "does repointing --ward-border under forced colours change what is painted?" is archived with a
  written reason, nothing deleted, nothing else changes.
- **Why:** a shared token layer (since 5 Sept) sets both border tokens to the same value on every
  Ward Flow screen, measured on 26 Sept, so the check could only ever read "identical" and measured
  nothing. Archive and measurement:
  `docs/history/archive/retired-tests/2026-09-26-forced-colours-ward-border-probe.md`.
- **Left open:** whether the screen-local forced-colours repoint blocks are now dead code.
- **Subsequent note (25 October 2026):** The archive file named above was removed with the old
  history documents in #296. It remains in git history only.

## D-21. Coordinator bed board: all nine recommended answers (26 September)

- **Date:** 26 September 2026, 00:53 Perth. **Decided by:** Josh ("go ahead with all recommendations").
- **Decision:** 1A the bed board lives in the existing Capacity screen; 2A urgency shows as recorded,
  with no time targets; 3A out of service, discharges held up and locked stay separately named; 4A HDU
  is left off until Josh defines it; 5A an out-of-service bed says its reason is not recorded; 6A no bay
  or room needs on queue cards; 7A queue cards keep today's words; 8A Capacity shows discharges due
  today and transfers today per ward, with "Not recorded" where unknown; 9A "Coordinator to review"
  shows as a flag on the queue card.
- **Why:** Show only what is recorded, keep the approved layout, and add no invented targets or words.
  The question list and options are in `ward-flow-logs/drafts/bed-board-decisions-2026-09-26.md`.

## D-22. No legal limits in hour rules; the rest are labelled defaults (26 September)

- **Later changed (26 December 2026 check):** partly replaced by D-218 (label wording).
- **Date:** 26 September 2026. **Decided by:** Josh ("1A … go ahead with this please"; "yes to both";
  "yes to all recommendations" for 2A).
- **Decision:**
  - Any hour rule that claims a legal limit comes out. Where it is unclear whether a rule is a legal
    limit or an operational default, it comes out too and is listed for Josh's review (2A).
  - Every other hour or percentage rule becomes a labelled default, "your default, not a legal
    limit", like the 9:30 morning roll-up. They live in one module,
    `src/components/ward-management/ward-operational-defaults.ts`, with the values the screens used
    before, and the settings screen lists them read-only. Making them adjustable is later work.
  - The word "breach" is removed from everything a user sees or hears. Internal names are unchanged.
  - A guard test stops "breach", made-up figures and typed hour limits creeping back.
- **Why:** The screens stated legal limits the software never checked, and called operational
  thresholds breaches.

## D-23. Leave-bed fields kept; patient search stops matching by ward (26 September)

- **Later status (26 December 2026):** narrowed by D-551. No bed advice shows for someone absent or late back.
- **Date:** 26 September 2026, about 04:59 Perth. **Decided by:** Josh ("Yes both", to the
  coordinator's two questions).
- **Decision:**
  - Leave beds keep their kind (off-ward or medical trip) and the warning when leave has been open
    24 hours. The 24 hours is labelled as Josh's own default, not a legal limit, in the same style as
    the morning roll-up (D-17).
  - Patient search no longer matches a person through the referrals and movements linked to them.
    Typing a ward's name had listed everyone accepted there, which disclosed where a person was
    referred (it came in with 5d7f438126). Search matches the person's own record only.
- **Why:** The leave-bed fields name no patient and are useful; the search behaviour was a privacy
  leak nobody had ruled on.

## D-24. Hour-rules morning list: all A (26 September)

- **Later changed (26 December 2026 check):** partly replaced by D-438 (85% tick kept), D-218 (label wording).
- **Date:** 26 September 2026, 01:42 UTC. **Decided by:** Josh ("Yes to all recommendation", answering
  "Hour rules: all A?").
- **Decision:** the six items taken out under D-22's 2A rule, settled:
  1. The 24-hour hospital wait comes back as Josh's default (`LONG_WAIT_MINUTES`), worded "Waiting over
     24 hours", in a neutral colour, labelled "your default, not a legal limit", with no "breach" and no
     "standard".
  2. The 12-hour handover flag stays out.
  3. The capacity tracker's "statutory deadline" alarm stays out.
  4. The morning census keeps "your morning roll-up, your default, not a legal limit".
  5. The Delays "Over 24 hours" group is plain grey. Josh overrode 5A on a card (01:47 UTC): "Neutral:
     plain grey like the other groups; no hint of a limit." The same neutral colour applies to
     "Waiting over 24 hours" everywhere (item 1).
  6. Superseded by the neutral card: no 24-hour line is drawn on the Delays chart ("no hint of a
     limit").
- **Also (question 14, "Yes to both"):** the 85% occupancy target, the 90% WEAT target and the ACEM
  8-hour target lines come off the screens until they have a source.
- **Also (card, 02:35 UTC):** the 1-hour and 3-hour warnings before a recorded legal due time stay as
  Josh's defaults (`DUE_SOON_URGENT_MINUTES`, `DUE_SOON_MINUTES`), labelled "your default, not a legal
  limit" and listed in Settings. Making them changeable in Settings is the same later work as the other
  defaults.
- **Why:** a long wait is worth seeing, but only as Josh's own threshold, never as a law.

## D-25. The lone-patient check counts free beds on both matching paths (26 September)

- **Date:** 26 September 2026, 02:26 UTC. **Decided by:** the coordinator's brief (Fix 2), applying the
  rule the referral path already followed (fix round C, F3); no new rule.
- **Decision:** the movement path's `sex_mix` check now reads free beds, `min(allocatable, empty)`,
  exactly as the referral path does, so a ward with 3 allocatable beds but 1 empty no longer passes it.
  Nothing else changes: the movement path's `allocatable_bed` check still reads `allocatable`.

## D-26. Select fold checks by changed risk (27 September)

- **Date:** 27 September 2026. **Decided by:** Josh ("overhaul this now and make it significantly more
  efficient" and avoid excessive heavy testing).
- **Decision:** `select-fold-gate.mjs` assigns STATIC, FOCUSED or FULL from the changed paths. Local
  tooling uses its focused contracts, Ward screens use focused unit and selected browser checks,
  and shared behaviour, test infrastructure, executable/test deletions and unknown scope use FULL.
  The complete offline suite runs once daily on the ward line as well. Reuse passing checks on an
  identical merged tree. Start batches with branches already READY; do not wait 15 minutes for a
  promised branch. This replaces D-5's blanket retest, R24's grace, R25's engine fast lane, R28's
  grace, R31's assumption that every branch waits for a full batch suite, and R38/R39/R48's former
  blanket check wording. The fold lock, backup, diff inspection and local-only boundary remain.
- **Why:** On 27 September, a three-file queue-tool change passed its four related merged-tree tests
  but then waited over 14 minutes in a roughly 9,600-test fold suite. The full suite did not target
  a plausible additional failure path for that change and blocked the shared wide slot.
- **Subsequent note (25 October 2026):** `select-fold-gate.mjs` was retired with other unused
  scripts (commit 97fa3e25), so the fold selection named here no longer runs.

## D-27. Ward Flow uses its dedicated repository (28 September)

- **Date:** 28 September 2026. **Decided by:** Josh.
- **Decision:** `BigSimmo/Ward-Flow` is the sole GitHub repository for current Ward Flow work. Use
  an isolated worktree based on its `main` and verify `git remote get-url origin` before any Git
  write or publication. `D:\Worktrees\Database\ward-lead` and `BigSimmo/Database` are legacy
  sources, not destinations for this project. Pushes, pull requests, merges and deployments remain
  separate actions requiring their applicable authorisation and checks. This supersedes D-1's
  local-only and no-linked-repository directions and R1's no-GitHub direction; their historical
  record remains above.
- **Why:** The old shared checkout pointed at PsychSift. Its instructions caused Ward Flow work to
  be aimed at the wrong repository. A verified dedicated repository prevents that mix-up.

## D-28. Design Modernization & Anti-Box Architecture (30 September 2026)

- **Later status (9 November 2026):** partly replaced. Item 4 by D-42; item 5's 2px left hairlines by D-94 item 2. Source unverified: the approval quoted above has no thread, time or message recorded; kept by D-785 (26 December 2026).
- **Date:** 30 September 2026. **Decided by:** Josh ("I approve these 7 recommendations").
- **Decision:** The 7 rigid design rules that caused repetitive boxy styling, clumsy accordion layout shifts, and artificial UI bloat are modernized:
  1. **Floating Dynamic Island HUD (0 Clicks, 0 Layout Shift):** The Standing Figures rule is modernized. Alarms remain 0-clicks away in a persistent header HUD that dynamically expands and pulses on active alerts, replacing the bulky accordion dropdown panel that shoved page content down.
  2. **Visual Priority Triage, No Runtime Crash:** The fatal runtime throw in `WardFigureStrip` (`flagged > 2`) is eliminated. Multiple alerts are handled gracefully with visual triage (highlighting primary breach + aggregate counter); the application never crashes on clinical alert surges.
  3. **Accessible Smart Badges:** Compact icon + number pills are authorized, paired with full screen-reader accessibility labels (`aria-label`) and progressive disclosure tooltips rather than forcing verbose sentences onto button faces.
  4. **Micro-Typography Exemption (10px–11px):** **Replaced by [D-42](#d-42-12px-typography-floor-with-no-uppercase-exception-reaffirmed-in-design-system-v9-910-october-2026); original decision retained below.** A scoped exemption to D-3's 12px floor is granted for uppercase, letter-spaced, high-contrast auxiliary metadata and telemetry tags (e.g. `HDU`, `OVERRIDES`, `CH 1`), keeping patient data and numbers >= 12px.
  5. **Subtle 2px Left Hairlines & Status Pips:** Fine left-border accent lines and status pips are authorized for clinical urgency indicators, removing the need to wrap metrics in heavy, full-bordered card boxes.
  6. **Anti-Box Modernization Authorized:** Rule R4 is amended with an official owner authorization: design modernization to replace outdated rectangular card boxes with dynamic HUDs, natural language statements, and clean Swiss layouts is approved across Ward Flow.
  7. **Fluid Inline Strips & Narrative Stacks:** Rigid 2/3/5-column metric grids (`.figureStrip`) may be replaced with flexible horizontal strips, natural language executive sentences, and adaptive inline pills.
- **Why:** The previous rules created a rigid design straitjacket where developers were forced into boxy cards, verbose buttons, and layout shifts to avoid breaking dogmatic rules.

## D-29. Act time limits shown as a labelled synthetic demo (4 October 2026)

Replaced by [D-70](#d-70-no-computed-mental-health-act-periods-show-only-the-recorded-due-time-20-october-2026). [Read the original decision](../history/decisions/replaced-ward-flow-decisions.md#d-29-act-time-limits-shown-as-a-labelled-synthetic-demo-4-october-2026).

## D-30. Central Coordinator Approval for Inter-Ward Bed Transfers (6 October 2026)

- **Later changed (26 December 2026 check):** source unverified; community deferral replaced by D-76.
- **Source unverified:** no words of Josh's recorded; kept by D-785 (26 December 2026).
- **Date:** 6 October 2026. **Decided by:** Josh (product owner & psychiatrist).
- **Decision:** Inter-ward patient transfers between hospitals/facilities must receive central bed coordinator approval and visibility; direct uncoordinated ward-to-ward transfers are not permitted in the matching engine. Direct community clinic referrals (e.g. Alma Street, Stirling Clinic) are deferred to Phase 2 (resolving DECISION-03).
- **Why:** Uncoordinated transfers between hospital wards bypass the statewide acute bed allocation queue, creating blind spots for ED patients awaiting urgent admission. Central coordinator oversight ensures equitable allocation based on statewide clinical acuity.

## D-31. Gender-Diverse Bed Placement Policy & Clinical Override Safety (6 October 2026)

- **Source unverified:** no words of Josh's recorded; kept by D-785 (26 December 2026).
- **Date:** 6 October 2026. **Decided by:** Josh.
- **Decision:** Automatic algorithmic room placement for gender-diverse or non-binary patients is deferred. The bed-matching engine retains gender eligibility rules in `ward-eligibility.ts` (Female, Male, Non-binary, Different term, Not recorded) and alerts the coordinator when a patient's gender identity requires individual room accommodation (e.g. single room with ensuite vs shared bay). Placement requires explicit clinician review, multi-disciplinary agreement, and documented clinical rationale (resolving DECISION-05).
- **Why:** Algorithmic assignment of shared multi-bed bays carries clinical, cultural, and psychological safety risks. Human clinical judgment must govern individual bed assignments while honoring patient identity and ward physical layout.

## D-32. FIFO Waiting Time with Clinical Triage Badging vs Algorithmic Urgency Sorting (6 October 2026)

- **Source unverified:** no words of Josh's recorded; kept by D-785 (26 December 2026).
- **Date:** 6 October 2026. **Decided by:** Josh.
- **Decision:** The emergency referral queue defaults to sorting by waiting time (FIFO) with prominent, standardized ATS Triage Category badges (1–5) and clinical urgency flags displayed on each row. Pure automated algorithmic re-ordering by urgency or predictive wait times is deferred (resolving DECISION-07).
- **Why:** Pure algorithmic re-sorting creates clinical bias, gaming, and "black box" queue jumping that obscures how long lower-acuity patients have been waiting in emergency departments. Clinicians and bed managers require transparent, chronological visibility with clear acuity visual aids to make defensible allocation decisions.

## D-33. Separation of Local Ward Shift Notes from Statewide Coordinator Telemetry (6 October 2026)

- **Source unverified:** no words of Josh's recorded; kept by D-785 (26 December 2026).
- **Date:** 6 October 2026. **Decided by:** Josh.
- **Decision:** Local nursing and medical shift notes recorded on the Handover screen remain strictly local to that ward's operational view. Only standardized operational telemetry—patient transfer status, departure/arrival timestamps, clinical alert flags (e.g., falls risk, 1:1 nursing requirement), and statutory MHA form statuses—are published to the central statewide coordinator (resolving DECISION-06).
- **Why:** Granular nursing observations and shift handovers contain sensitive, point-in-time clinical observations intended for direct bedside care. Publishing raw nursing notes statewide creates privacy exposure and information overload for central coordinators, who need concise operational facts.

## D-34. Acute Medical Deterioration Bed Release and Escalation Protocol (6 October 2026)

- **Later status (26 December 2026):** confirmed by Josh at the clinical sitting, question 29l (D-555). The rule stays, a person confirms it, and the words are "Cancel the bed allocation". This replaces the note below.
- **Source unverified:** no words of Josh's recorded; awaiting his keep/strike pass (9 Nov 2026 audit).
- **Date:** 6 October 2026. **Decided by:** Josh.
- **Decision:** When an emergency department patient accepted for psychiatric admission acutely deteriorates medically prior to transport, the bed allocation must be formally cancelled. The reserved inpatient bed is immediately released back to the statewide pool, tagged with the audit record "Medical Deterioration - ED Resuscitation Required", and the psychiatric referral is paused until medical stabilization and clinical re-clearance.
- **Why:** An acute medical emergency (e.g. overdose complications, sepsis, respiratory distress) takes absolute precedence over psychiatric transfer. Holding an inpatient psychiatric bed while a patient undergoes medical resuscitation blocks another waiting psychiatric patient from accessing care.

## D-35. Deferral of Regional Multi-Leg Transport & RFDS Repatriation (6 October 2026)

- **Source unverified:** no words of Josh's recorded; kept by D-785 (26 December 2026).
- **Date:** 6 October 2026. **Decided by:** Josh.
- **Decision:** Regional multi-leg patient journeys (e.g., Kimberley, Pilbara, or Goldfields transport involving Royal Flying Doctor Service flights and secondary road ambulances) are formally deferred to the post-pilot regional expansion phase. The current prototype models metropolitan road transport via St John WA Patient Transfer.
- **Why:** Regional aeromedical transfers involve complex flight logistics, weather delays, and multi-agency coordination that would add excessive complexity to the core metropolitan prototype demonstration.

## D-36. Affirmation of External Governance & Clinical Safety Hard Gates (6 October 2026) (Replaced by D-87)

Replaced by [D-87](#d-87-d-36-and-d-37-are-replaced-by-the-real-data-gate-27-october-2026). [Read the original decision](../history/decisions/replaced-ward-flow-decisions.md#d-36-affirmation-of-external-governance--clinical-safety-hard-gates-6-october-2026-replaced-by-d-87).

## D-37. External Governance Hard Gate Operational Postures & Resolution Roadmap (6 October 2026) (Replaced by D-87)

Replaced by [D-87](#d-87-d-36-and-d-37-are-replaced-by-the-real-data-gate-27-october-2026). [Read the original decision](../history/decisions/replaced-ward-flow-decisions.md#d-37-external-governance-hard-gate-operational-postures--resolution-roadmap-6-october-2026-replaced-by-d-87).

## D-38. Leave, absent without leave and CTO on the Patient page (9 October 2026)

- **Later changed (26 December 2026 check):** partly replaced by D-105 (next of kin and carer may be recorded).
- **Date:** 9 October 2026. **Decided by:** Josh, in the Patient page gate board session ("go
  ahead and do now", approving the engine change the build handed back).
- **Decision:** The Patient page shows On leave, Absent without leave and On a CTO as their own
  modes. On leave reads the existing leave bed on the stay (no new field). Absent without leave is
  recorded on that same held bed (`absentWithoutLeave`: when it was recorded and the time each of
  five fixed missing person steps was done), so no bed figure moves. A community treatment order is
  a new optional patient field, `communityTreatmentOrder` (Form 5A, when recorded and by which
  role). Four events carry them: `RECORD_ABSENT_WITHOUT_LEAVE` and `RECORD_ABSENCE_STEP` (ward),
  `RECORD_COMMUNITY_TREATMENT_ORDER` and `END_COMMUNITY_TREATMENT_ORDER` (community). Return from
  an absence uses the existing `END_LEAVE_BED`.
- **Limits:** Ids, fixed choices and times only, never typed text. No lapse or review time is held
  or computed for a CTO (D5). Next of kin, carer and guardian are still not on the record and stay
  labelled Preview.
- **Why:** The ward already has leave beds, but a missing person and a CTO could not be shown
  honestly without a field to read.

## D-39. Patients are identified by UMRN, never by a WF number (9 October 2026)

- **Date:** 9 October 2026. **Decided by:** Josh ("remove the old patient numbers you have
  everywhere, i.e. WF-005 ... replace them with UMRN ... and update docs to know this").
- **Decision:**
  - Every screen, drawer, feed, refusal and notice names a patient by **UMRN**. A `WF-...` number is
    never shown as the patient's number.
  - `WF-...` stays the internal id of one **journey** (a `Movement`): routes such as
    `/mockups/ward-flow/movements/WF-005`, React keys, `data-testid`s, engine events and fixtures.
    Renaming it would touch about 5,000 lines and every open pull request for no visible gain. It
    must not appear in visible text.
  - Read the UMRN through the D-14 resolver only: `movementUmrn` and `resolveSubjectPatient` in
    `ward-patient-resolver.ts`, or the `usePatientOf` and `useUmrnText` hooks in
    `ward-patient-name.ts` (ward screens use the provider's `resolvePatientIdentity`). Engine prose
    that quotes a journey id passes through `withUmrnInPlaceOfMovementIds` before it is shown;
    refusals are converted when they are raised. An unlinked, ambiguous or unknown journey shows
    "UMRN not recorded"; a refusal keeps the id in its `movementId` field for diagnosis. Pass the
    full records (referrals included, or a journey linked through a referral reads as unknown) and
    build that lookup once per render, because the resolver caches its index on the object.
  - **Synthetic UMRN format:** two letters `UM` then six digits, for example `UM100047`. A real WA
    UMRN is one letter then seven digits, so these can never be mistaken for a real patient, and
    the synthetic-data guard (`src/lib/synthetic-data-guard.ts`) does not flag them. Ranges: hand
    authored patients `UM1nnnnn`, generated patients `UM5nnnnn`, the rulings demo `UM60nnnn`, the
    demo network `UM7nnnnn`, the community demo cohort its own six digits.
  - **Update, 15 October 2026.** Decided by Josh ("you should have purged all these numberings
    from the site"). Referral (`RF-...`), patient (`PT-...`), admission (`AD-...`) and bed release
    (`WR-...`) numbers are now also kept off screens, toasts and accessible names. A screen names
    the person by name and UMRN, or says the record kind, such as "this referral". The ids stay in
    routes, keys, test ids, engine events and fixtures. Statistics screens keep admission ids
    because they deliberately show no patient identity.
  - **Addresses, 15 October 2026.** Decided by Josh ("Screens and addresses"). A link to a
    journey, person, referral or stay carries an address code that carries no record number. The
    same goes for query values that name a record. The code is made from the id itself, so a record
    added while the app runs gets a working link at once. Old links that still hold a raw id keep
    working: the movement and person pages send them on to the coded address with the query kept,
    and query readers accept either form. Refusals and notices say "this referral" or "this stay"
    in place of a record number, and the ids stay in their data fields. The code only keeps the
    number out of the address bar. It is not a privacy control.
  - Names and UMRNs come only from the resolver. When it has none, a screen shows "Name not
    recorded" and "UMRN not recorded". `patientIdentityLine` writes the shared "Family, Given ·
    UMRN" line.
- **Why:** Staff on shift search and hand over by UMRN. A journey number nobody else uses reads as
  a second patient number and invites mistakes.

## D-40. A second community treatment order keeps the first (9 October 2026)

- **Date:** 9 October 2026. **Decided by:** Josh ("take over and fix the CTO finding", PR #147).
- **Decision:** Recording a CTO after an earlier one has ended keeps the ended order. It moves into
  `earlier`, a list inside the same D-38 `communityTreatmentOrder` field, and Documents lists every
  earlier order as Closed. No new patient field is added. Each earlier order holds the same four
  facts as D-38 (Form 5A, when recorded, by which role, when ended) and nothing else.
- **Why:** Review found that a second CTO overwrote the first, so its Closed Form 5A vanished from
  Documents. Refusing a second order would have blocked a real re-order; a separate history field
  would have widened what the record holds.

## D-41. Delays board filters narrow the table and state the hidden count (9 October 2026)

- **Date:** 9 October 2026. **Decided by:** Josh.
- **Decision:** On the October 2026 Delays board, hero counts, whose-move tiles, chips and graph
  choices keep filtering the Waiting table, as the approved Delays page mockup draws it. Whenever a
  filter hides anyone, the table must say how many people are hidden and offer "Show everyone".
  For this board, this supersedes the 2026-09-07 "a chip highlights, it never hides" ruling. The
  old Delays table and graph components (`delays-data-views.tsx`, `delays-coordination.tsx` and
  their stylesheets) are deleted.
- **Why:** The mockup's narrowing is the approved behaviour. The hazard behind the September ruling
  (a filtered-out patient looking like a placed one) is closed by the stated hidden count, which
  `tests/ward-delays-screen.dom.test.tsx` guards.

## D-42. 12px typography floor with no uppercase exception reaffirmed in Design System v9 (9–10 October 2026)

- **Date:** 9–10 October 2026 (`2026-10-10`). **Decided by:** Josh (`design/v9/design-system-v9.md` §4 & §14, reaffirming O-15.1).
- **Decision:** The 12px minimum font-size floor holds across all Ward Flow surfaces with no uppercase exception. Five page type steps are used (`20px`, `15px`, `14px`, `13px`, `12px`, plus `28px` for sign-in and print only); `11px` and `16px` steps are retired (`--wf-fs-11` aliases `12px` and `--wf-fs-16` aliases `15px`). This supersedes D-28 item 4's temporary 10px–11px uppercase micro-typography exemption.
- **Why:** Sub-12px uppercase eyebrows, counts, tier pills and chart ticks failed readability on ward monitors and contradicted ruling O-15.1.

## D-43. Colour lives in glyphs and the hero; red means act now with a thin 1px edge, never a fill (9 October 2026)

- **Later status (9 November 2026):** partly replaced by D-94 item 2. The thin act-now edge is gone; tone goes in the status glyph or a small tinted tag.
- **Date:** 9 October 2026 (`2026-10-09`). **Decided by:** Josh (`design/v9/design-system-v9.md` §1, §3 & §14).
- **Decision:** Semantic tone lives in status glyphs, the hero band, and a thin `1px` edge (`--wf-act-edge` via `.edge-act`) on act-now items. Red (`--wf-danger`) means "act now" and nothing else. Cards, rows and tiles take no tinted fill (except a free or fit bed, which keeps its soft fit tint), and standalone status words use their `-ink` token partner.
- **Why:** Full-card tinted washes and competing red badges diluted urgency cues and made normal operational rows look like clinical alarms.

## D-44. Compact sizing, white cards and smaller text retained over expression-test card tints (9 October 2026)

- **Date:** 9 October 2026 (`2026-10-09`). **Decided by:** Josh (`design/v8/design-system-v8.md` v8.2 & `design/v9/design-system-v9.md` §14).
- **Decision:** After comparing the v8.1 expression test against the earlier Ward page, Ward Flow retains the compact scale, white/surface cards, smaller text (`13px` body, `14px` card titles, `15px` mono figures) and compact hero chips, while retiring v8.1 card tints and 40px hero figures.
- **Why:** Compact white cards keep high-density clinical lists calm and scannable while preserving the shift timeline and dedicated phone design.

## D-45. Phone is its own 390×844 design, never a desktop reflow (9 October 2026)

- **Later changed (26 December 2026 check):** partly replaced by D-112, D-256 (glass bottom bar).
- **Date:** 9 October 2026 (`2026-10-09`). **Decided by:** Josh (`design/v9/design-system-v9.md` §7 & §14).
- **Decision:** Phone (`390×844`, below `--wf-bp-narrow` `48rem`) is a dedicated mobile design—priority list, cards with one action, bottom sheets, a sticky `44px` bottom bar and a segmented control—never a squashed desktop multi-column reflow. Names render at `14px`, meta at `12px`, rows tap as a whole, row actions are at least `36px`, and phone bars use solid surfaces rather than glass blur.
- **Why:** Clinicians walking the ward on a phone need immediate priority triage and thumb-reachable bottom sheets rather than stacked desktop tables.
- **Subsequent note (25 October 2026):** The `--wf-bp-narrow` token no longer exists. The phone breakpoint is the same `48rem`, read from `WF_PHONE_QUERY` in [`use-is-phone.ts`](../../src/components/wf/use-is-phone.ts).

## D-46. Every page has a focal part, a part of its own, a page-specific hero and command-bar action rules (9 October 2026)

- **Date:** 9 October 2026 (`2026-10-09`). **Decided by:** Josh (`design/v9/design-system-v9.md` §1, §7, §9 & §14).
- **Decision:** Every page answers one question in 5 seconds: its focal part sits in the first screen with the most space, its hero title states the answer in five words or fewer (e.g. "Short 26 beds"), and each page carries a signature part of its own (such as the shift timeline on Ward Hub). The page owns its top command-bar action, the hero holds facts and at most one primary action on the left with page-specific actions on the right, and each area has at most one primary button.
- **Why:** Uniform template pages without a focal component or clear action hierarchy made every screen look identical and hid the primary shift task.

## D-47. Glass stays about 80% opaque with the top sheen kept (10 October 2026)

- **Date:** 10 October 2026 (`2026-10-10`). **Decided by:** Josh ("keep the Apple shine at 80% opacity", `design/v9/design-system-v9.md` §3 & §14).
- **Decision:** Chrome and overlay glass stays largely opaque at about 80% (`80%` day / `78%` night for `.glass.bar`, `84%` / `82%` for `.glass` popovers and palette, `88%` / `86%` for `.glass.sheet`), keeping the cool day tint (`rgba(244,247,250)`), `1px` bright top edge, top sheen gradient and `saturate(1.4)`. Never use glass on data tables or cards; reduced transparency and unsupported browsers fall back to solid `--wf-raised`.
- **Why:** Overly transparent glass lost legibility over busy clinical tables by day, whereas 80% opacity with the top sheen preserves depth and 4.6:1+ contrast.

## D-48. Figures stay in Geist Mono with tabular digits while chart axes use Geist Sans (10 October 2026)

- **Date:** 10 October 2026 (`2026-10-10`). **Decided by:** Josh ("keeps the control room feel", `design/v9/design-system-v9.md` §4 & §14).
- **Decision:** All operational figures—counts, percentages, durations (`.num`), hero chips, stat values, clock times, UMRNs and record IDs—render in `Geist Mono` with `tabular-nums`. Chart axes and tick labels use `Geist Sans` so charts read quietly, while chart data values stay in mono.
- **Why:** Tabular monospace digits give the bed-coordination board its control-room alignment and scannability without cluttering chart axis labels.

## D-49. Ward Flow 44px default row target (dense 36px, touch 52px) vs retired 48px PsychSift tap knob (10 October 2026)

- **Date:** 10 October 2026 (`2026-10-10`). **Decided by:** Josh (`design/v9/design-system-v9.md` §5 & §14).
- **Decision:** Ward Flow rows, beds, controls and card heads bind to `data-density` on the shell (`--wf-row`): `44px` default, `36px` `dense` (long lists on large desktop screens), and `52px` `touch` (ward touchscreens and coarse pointers). Desktop pointer targets are at least `28px` (`--wf-target`) and reach `44px` on touch/phone via hit area. The `48px` `--spacing-tap` knob in `docs/design-system/DECISIONS.md` (C2) belongs exclusively to the retired PsychSift design system and does not govern Ward Flow.
- **Why:** Reconciles the Ward Flow density scale (`36px` / `44px` / `52px`) against legacy PsychSift documentation so agents do not apply PsychSift's 48px tap rule to Ward Flow rows.

## D-50. Neutral T1 urgency pill vs Form 1A amber statutory warning badge (10 October 2026)

- **Date:** 10 October 2026 (`2026-10-10`). **Decided by:** Josh (`design/v9/design-system-v9.md` §10 & §14).
- **Decision:** The `T1` clinical urgency tier pill (`.tier`, `TierTile`) renders in neutral monospace styling rather than a red or coloured fill, because red is reserved strictly for "act now" glyphs and thin edges. By contrast, Mental Health Act statutory form expiry/assessment badges (such as a `Form 1A` approaching its recorded assessment window) carry the amber warning tone/glyph when due soon, never a red fill on a static tier label.
- **Why:** Keeps triage tier classification (`T1`–`T3`) visually distinct from time-critical statutory form warnings (`Form 1A`) and "act now" clinical alerts.

## D-51. Delays filters hide rows with a stated hidden count while other queues highlight by default (10 October 2026)

- **Date:** 10 October 2026 (`2026-10-10`). **Decided by:** Josh (`design/v9/design-system-v9.md` §9 & §14, harmonising D-41).
- **Decision:** Across queues of 100 rows or fewer, filter chips (`HighlightPills`) highlight matching rows by default and dim non-matching rows with `--wf-dim` (`data-dim`, stating `"N of M highlighted, all rows stay"` with `Clear`). By explicit owner exception (D-41), the Delays board filters continue to hide non-matching rows and state the hidden count with `"Show everyone"`.
- **Why:** Preserves context on standard queues so waiting patients never vanish silently, while honouring the approved Delays board narrowing contract.
- **Subsequent note (25 October 2026):** The `HighlightPills` component no longer exists, and the Delays board is now the Waiting screen (`/ward-flow/waiting`). The names above are kept as they were decided.

## D-52. 10 October page review rulings: time-axis overdue zone, 15px/20px strip figures, 8px people pips and incremental shared parts (10 October 2026)

- **Date:** 10 October 2026 (`2026-10-10`). **Decided by:** Josh (`design/v9/design-system-v9.md` §3, §4, §5, §10 & §14).
- **Decision:** From the 10 October page review: (1) `--wf-overdue-zone` (danger tone at 6% day / 8% night) tints the overdue region on time axes only, never cards, rows or tiles; (2) queues highlight by default (see D-51); (3) figures in strips and tiles use `15px` mono, with `20px` reserved for titles and at most one focal strip per page; (4) people pips use `8px` glyphs only when accompanied by their numeric figure; and (5) remaining shared parts (`ViewSwitch`, `WardCapacityRow`, `GroupHead`, `NeedsYou`, `KeyHints`, `RecordCard`, `RailSummary`) are built incrementally when each page is next touched.
- **Why:** Settles the pending page-review questions from the v8/v9 transition so screen migrations have one unambiguous specification.

## D-53. Elevate design language and Glare mode adopted for Design System v9 (10 October 2026)

- **Date:** 10 October 2026 (`2026-10-10`). **Decided by:** Josh ("Go ahead with all your recommendations", `design/v9/design-system-v9.md` §§9–14).
- **Decision:** The Elevate recommendations are adopted into Design System v9 and implemented in `src/app/ward-flow-v9-tokens.css` and `src/components/wf/v10-parts.tsx`: one action blue (`--wf-accent` `light-dark(#245a8c, #8cbcf0)`), a fixed top-right radial light on the hero, visible day glass, quiet slate (`--wf-data-closed`) with a dashed edge for closed beds (never gold), the Section 12 Elevate parts (`QuietUnits`, `MixedAnswer`, `FadeHairline`, `PressureArc`, `FigureRoll`, `AllClear`, `BedPlan`, `RowSpark`, `DeltaTwins`, `JourneyRibbon`, `SinceYouLooked`, `CommandPalette`, `UndoHairline`), and Glare mode (`data-mode="glare"` via `clinical-kb-glare` for ward PCs near windows).
- **Why:** Unifies the v9 token layer, Elevate shared components, and bright-ward readability mode into one standard.
- **Subsequent note (15 October 2026):** The Top 25 `CommandPalette` item was dropped in the 15 October Top 25 review, and its implementation and exports were removed. The original decision remains as historical context; the design-system inventory now treats the command palette as outline-only.

## D-54. Tier time thresholds remain synthetic demo values requiring clinical sign-off (10 October 2026)

- **Date:** 10 October 2026 (`2026-10-10`). **Decided by:** Josh (`design/v9/design-system-v9.md` §14).
- **Decision:** Urgency tier (`T1`–`T3`) time thresholds and target lines in the demonstration prototype remain synthetic placeholder values and require formal clinical governance sign-off before any real-patient or live operational use (consistent with D-4, D-22 and D-36).
- **Why:** Prevents synthetic demonstration wait thresholds from being mistaken for ratified WA Health clinical policy.
- **Subsequent note (15 October 2026):** Josh signed the tier targets for the prototype (D-56). This decision still stands: real-patient or live use needs formal clinical governance sign-off.
- **Subsequent note (16 October 2026):** Josh signed the remaining values for the prototype (D-63). This decision still stands, and only the health service's clinical governance process can close it.

## D-55. Supabase is Ward Flow's database and sign-in provider, and Azure is retired (15 October 2026)

- **Date:** 15 October 2026 (`2026-10-15`). **Decided by:** Josh (project thread "Big picture repo review").
- **Decision:** The dedicated Ward Flow Supabase project (`zakzoemeedfepxcstsou`) is the current database and sign-in provider for the shared synthetic workspace. The Azure Functions host, Azure Blob session vault, Azure PostgreSQL and Entra sign-in code are removed. Plain PostgreSQL stays behind the same provider seam as a fallback. [`DATABASE.md`](DATABASE.md) is the single source of truth for the provider and how to change it.
- **Why:** Supabase was already the default (PR #289), and keeping three providers left stale code and docs. One seam keeps a future switch to one adapter and one setting. Real patient data still needs separate hosting approval, a privacy impact assessment and clinical sign-off.

## D-56. Josh signs the clinical values that have a recorded source, for the prototype (15 October 2026)

- **Later changed (26 December 2026 check):** partly replaced by D-438 (bed alert now 95%).
- **Date:** 15 October 2026 (`2026-10-15`). **Decided by:** Josh (project thread "Clinical values file", decision card "Sign the 31 sourced"; the card miscounted, and 30 values have a recorded source).
- **Decision:** In [`ward-clinical-values.ts`](../../src/components/ward-management/ward-clinical-values.ts), every value with a recorded source (a decision id or an owner answer), 30 of the 44, is marked signed by Josh on 15 October 2026, at the figure the app ran on that day. The 14 values with "No decision recorded" as their source stay synthetic until a decision is made. Where two figures conflicted (for example the 85% bed alert against the 90% amber occupancy band), the figure the app runs on is the one signed. The other figure stays listed under "Other figures seen".
- **Why:** One file now holds every clinical threshold, so a sign-off can be recorded against each value instead of being implied. Signing is for the prototype. Real-patient or live use still needs formal clinical governance sign-off (D-54), and no value is a legal limit (D-22).

## D-57. Twenty Top 25 items move from the showcase into the real screens, each behind its own flag (15 October 2026)

- **Later changed (26 December 2026 check):** partly replaced by D-71 (no suggested wards), D-93 (no legal time left).
- **Date:** 15 October 2026 (`2026-10-15`). **Decided by:** Josh (project thread on the Top 25 review: "Go ahead with all remaining recommendations outstanding", "Single PR").
- **Decision:** Each item below is built into a real screen from shared state, behind its own `top25-*` flag in [`ward-feature-flags.ts`](../../src/components/ward-management/ward-feature-flags.ts) (on in development and demo, off in production). Timings come from [`ward-clinical-values.ts`](../../src/components/ward-management/ward-clinical-values.ts). The Sovereign showcase and its local fixtures are removed. Items 9 and 16 are not built yet. For item 23 Josh picked option D of the phone mockups.
  - **1, discharge support notices:** after the ward confirms a discharge, the ward screen lists pharmacy, transport and cleaning with a send button that says "Not wired in this prototype." No event records them yet.
  - **2, referral cap:** asking more wards than the cap of 3 warns and asks for a reason, kept in the audit trail. Without a reason the engine still refuses. Acceptance already withdraws the other requests.
  - **3, next ward after a refusal:** the coordinator shortlist suggests the next eligible wards (main eligibility rules) and adds them through the existing Refer path. The ED declined flag names them.
  - **4, bed being made ready:** a bed still being made ready past `preparingBedStale` asks the ward to tap Ready. Nothing opens a bed or changes a count.
  - **5, discharge prep:** stays due out within `dischargePrepWindow` (24 hours) show on the ward's This shift list with their barrier. The bed drawer sets the barrier from the 7 item barrier list, from day `longStayPrompt`.
  - **6, Needs you by role:** one owner to role filter on the shared task list. The ED Needs you adds the ED owned task rows. The coordinator is never limited.
  - **7, silent ward:** the existing reminders at `silentWardFirstReminder` and `silentWardSecondReminder` suggest asking another ward at the second reminder. Nothing is moved automatically.
  - **8, step down board:** step down candidates on Capacity are matched by the main eligibility rules (single sex D-31, legal, forensic) through a stay adapter.
  - **11, seven day follow up:** every discharge shows whether follow up within `ctoFollowUpWindow` (7 days) is booked, with extra items on an active community treatment order. It warns and never blocks.
  - **12, stuck handover:** the existing Transport awaiting departure row is named "Handover waiting too long" past the transport booked target.
  - **13, ED wait steps:** one ladder from `edElevatedPressure`, `edSeverePressure`, `longWait` and `veryLongWait`, shown neutrally on ED board rows (D-24).
  - **14, arrival checklist:** a read only checklist on the ED person card from recorded medical clearance, legal form and transport. Contraband search and medication chart say "Not wired in this prototype."
  - **15, bed being made ready on a match:** the shortlist notes a bed being made ready and a medical pause read from the movement (D-34).
  - **17, undo:** the one undo pattern is `useUndoableStep`. Remaining hand made undo toasts are listed for conversion.
  - **19, paper legal form time left:** the patient forms register uses the one time left rule and the due soon settings (D-29). The radar's 4 hour amber is dropped.
  - **20, long stay summary:** the handover Beds tab lists stranded stays with barrier, hold and an escalation point at the typed expected date plus `delayedDischargeEscalation`. Not a legal limit.
  - **21, discharge date moved:** the bed tile and drawer show "Date moved N times" from the recorded count.
  - **23, phone walk round (option D):** on a phone, a bed strip in bed order sits above the grouped bed list. Tapping a bed walks the ward one bed at a time, with Reviewed, next bed and Back to list. Updates go through the bed's existing panel. Reviewed and changed this round marks are held on screen only, never saved.
  - **24, absent without leave:** the patient status card shows time away, steps done from the existing list and a bed hold review warning past `awolBedHoldWarning`.
  - **25, broadcast alerts:** the real banner can extend an alert by 2 hours (new `EXTEND_BROADCAST_ALERT`, same roles as stand down) or stand it down.
- **Why:** The showcase skipped the shared reducer and used its own unsigned rules. Building each item into the screen that already owns the job, from shared state and signed values, keeps one rule per job. Flags let unfinished items ship without changing production.
- **Open for Josh:** wording of the referral cap reasons and community treatment order items, WA Health names for the ED wait steps, whether a stuck handover turns red, the start point for the 72 hour escalation, the day 7 limit on recording a barrier, the edited date count of 3, and the unsigned values `awolBedHoldWarning` and `delayedDischargeEscalation`.

## D-58. Josh signs three more clinical values that have a national source, for the prototype (15 October 2026)

- **Date:** 15 October 2026 (`2026-10-15`). **Decided by:** Josh (project thread "Clinical values file", decision card "Sign the 3").
- **Decision:** Three of the 14 synthetic values in [`ward-clinical-values.ts`](../../src/components/ward-management/ward-clinical-values.ts) are marked signed by Josh on 15 October 2026, at the figure the app ran on that day. The ED wait escalated to a state coordinator broadcast from 12 hours takes its 12 hours from the ACEM 12 hour emergency department length of stay measure. ACEM sets the length of stay mark, not the broadcast, which stays a local workflow choice. Follow up booked within 7 days of departure takes its 7 days from the national mental health KPI for community care within 7 days of discharge (AIHW). The KPI counts a completed community contact after discharge from a public acute admitted mental health unit. The app's check is different: it looks for a booked appointment rather than a completed contact. It runs on every discharge and adds extra items for community treatment order patients, so it is a local workflow that borrows the KPI's window, not the KPI itself. The readmission flag within 28 days rests on the national mental health KPI for readmission within 28 days (AIHW). The other 11 stayed synthetic because they are local workflow choices with no external source. Later the same day the Top 25 follow-up (#339) retired the 12 hour broadcast value as unused, along with other unused synthetic values, so two D-58 values remain in the file.
- **Why:** Josh asked for a recommendation per value rather than a blanket sign-off, and only these three have a published national source. Signing is for the prototype. Real-patient or live use still needs formal clinical governance sign-off (D-54), and no value is a legal limit (D-22).

## D-59. Each role sees only what it needs, from one access table (15 October 2026)

- **Date:** 15 October 2026 (`2026-10-15`). **Decided by:** Josh (project thread "Role based access plan", plan v2 approved at 17:43 with the bed manager allowed patient pages, then "go ahead and build the plan" at 17:47).
- **Decision:** Ward Flow uses strict default deny. One table in [`ward-role-access.ts`](../../src/components/ward-management/ward-role-access.ts) says which screens each role may open and at which places, and it drives the routes, the rail, the phone menu and dock, and the desk switcher. [`ward-access-scope.ts`](../../src/components/ward-management/ward-access-scope.ts) trims the workspace to the desk's role and place before any screen reads it. The executive sees counts with no names, the access admin sees no patients, and the transport officer sees open jobs only and no longer raises referrals. Ward, ED, community and bed manager desks may break glass on one record, read only, with a reason, for a set time, and the coordinator reviews every opening. The app part ships behind the `role-access` flag. The server part (scoped replies, memberships, audit role) follows through the Backend thread and needs Josh's confirm before any live Supabase change.
- **Why:** Every desk saw the whole statewide workspace. Least privilege matches WA Health privacy expectations and keeps the demo honest about who can see what. The ward raising referrals in its own name stays on the existing borrowed-role pair until the reducer checks the referral source, so a ward cannot file a referral under another source.

## D-60. Criteria led discharge, for voluntary patients only (15 October 2026)

- **Date:** 15 October 2026 (`2026-10-15`). **Decided by:** Josh (project thread for the Top 25 follow-up, "Yes go ahead with all recommendations" at 23:21 UTC, on the review's item 9 verdict "Rework, needs your sign off").
- **Decision:** The bed panel's Plan to leave tab, on desktop and phone, records discharge criteria set by the treating psychiatrist, chosen from a fixed list of seven ([`ward-discharge-criteria.ts`](../../src/components/ward-management/ward-discharge-criteria.ts)). The ward ticks each criterion as it is met. When every one is met, the panel says the ward can confirm the discharge without waiting for the next review. It confirms nothing itself, and the existing discharge guards still apply. Only a patient recorded as voluntary is eligible. An involuntary patient is excluded because only a psychiatrist can revoke the order, and a patient with no recorded legal status or on a community treatment order is excluded until the status is recorded as voluntary. Criteria a patient already has pause if they stop being voluntary. Setting, changing or reviewing the list needs the ward to record that the treating psychiatrist set it. Criteria lapse after `dischargeCriteriaValidity` (72 hours, synthetic) and then need a review before more can be ticked. One event, `SET_DISCHARGE_CRITERIA`, sets, ticks and clears them. It ships behind the `top25-criteria-led-discharge` flag.
- **Why:** The review found criteria led discharge uncommon in inpatient mental health and safe only with criteria set per patient by the treating psychiatrist and with involuntary patients excluded. Requiring a recorded voluntary status rather than the absence of an involuntary one makes exclusion the failure mode. The criteria list and the 72 hours are prototype choices. Real patient use still needs clinical governance sign-off of both (D-54). Item 16, the inter ward swap matcher, stays parked as Later.
- **Subsequent note (16 October 2026):** D-63 cut the lapse to 24 hours and added two criteria, nine in all.
- **Subsequent note (16 October 2026):** D-64 put the criteria state on the bed tiles and beside "Record that they have left", and added the "patient told" confirmation.
- **Subsequent note (17 October 2026):** D-65 switched criteria led discharge on in production for the prototype and added up to three typed patient specific criteria.

## D-61. Tasks and Alerts are one queue called Alerts (16 October 2026)

- **Date:** 16 October 2026 (`2026-10-16`). **Decided by:** Josh (project thread "Merge Tasks and Alerts", chose design B of three mockups at 05:19 UTC, after "Go ahead with all follow-up tasks" at 05:01).
- **Decision:** The Tasks drawer and the Alerts screen showed the same list under two names, with different words for the same groups. They become one queue called Alerts. The bar button and the phone dock tab say Alerts with the same count. The desktop drawer stays as a quick look from pages other than the Alerts screen, uses the Alerts words (Act now, Waiting and Running, the same groups as the Alerts queue), and leads with Open the Alerts screen. A phone opens the Alerts screen instead of a drawer, from the dock, the Needs you row and anywhere else that opened Tasks. On the Alerts screen the button moves focus to the queue rather than opening a second copy. Only the bed coordinator's desk sees the one queue, because the task list is theirs. Other desks, and any desk whose role may not open the Alerts screen, keep the Tasks name and drawer. It ships behind the `alerts-one-queue` flag (on in development and demo, off in production).
- **Why:** Two names for one list made people wonder whether they were different work. Keeping the quick look on desktop saves leaving the current page, and the phone already had the full Alerts screen. When Josh signs it off, the flag, the Tasks words and the phone drawer path are removed.

## D-62. The one Alerts queue is signed off and its flag removed (16 October 2026)

- **Later changed (26 December 2026 check):** partly replaced by D-94 (the drawer is headed Alerts).
- **Date:** 16 October 2026 (`2026-10-16`). **Decided by:** Josh (project thread "Merge Tasks and Alerts", "Permission to go ahead with your recommendations" at 06:55 UTC, answering the recommendation to remove the flag once signed off).
- **Decision:** D-61's one Alerts queue is signed off, so the `alerts-one-queue` flag is removed. The bed coordinator's desk always gets the Alerts quick look on desktop and the Alerts tab on a phone. Other desks keep the Tasks name and drawer, so the Tasks words and the phone Tasks drawer stay rather than being removed as D-61 expected.
- **Why:** Every flag stays off in production until it is removed, so removing the flag is how a signed-off change becomes permanent. Other desks still need the Tasks drawer.

## D-63. Josh signs the remaining clinical values and the criteria list, for the prototype (16 October 2026)

- **Date:** 16 October 2026 (`2026-10-16`). **Decided by:** Josh (project thread for the clinical sign-off sheet, "Yes to all" at 10:02 UTC on the clinical sign-off sheet of 16 October 2026, kept in the project's shared review files rather than this repository). The sheet's sources are listed in this entry.
- **Decision:** The 19 values still synthetic in [`ward-clinical-values.ts`](../../src/components/ward-management/ward-clinical-values.ts) are signed by Josh for the prototype. Seventeen keep their figure. Two change. The criteria led discharge lapse, `dischargeCriteriaValidity`, goes from 72 to 24 hours, because the WACHS Criteria Led Discharge Guideline (16 April 2026) needs a medical review within 24 hours before discharge. The unused role switch off, `accessUnused`, goes from 90 to 45 days, from Australian Government ISM-1404 and ISM-1648. The criteria led discharge list in [`ward-discharge-criteria.ts`](../../src/components/ward-management/ward-discharge-criteria.ts) gains "Safety plan reviewed with the patient" (MP 0181/24 Safety Planning for Mental Health Consumers Policy) and "Observations done and reviewed in the last 24 hours" (the WACHS guideline's observations on the day of discharge, worded to match the 24 hour validity), nine in all, and the list is signed for the prototype. Criteria led discharge stays behind its flag and off in production, because the WACHS guideline lists mental health patients as generally not recommended. A health service would first need to agree a mental health cohort.
- **Open before real use:** the absent without leave bed hold (MP 0012/16 leaves this to each health service's procedure), the downtime pack refresh (each health service's business continuity plan), patient specific criteria (the fixed list cannot hold typed text), and the ISM wording, which was checked on a third party copy.
- **Why:** Josh asked for a recommendation on each value rather than a blanket sign-off. The sheet gave a WA or Australian source where one exists and named local workflow choices as such. Signing is for the prototype. Real-patient or live use still needs formal clinical governance sign-off (D-54), and no value is a legal limit (D-22).
- **Subsequent note (17 October 2026):** D-65 closed or paused the items left open here, except clinical governance sign-off (D-54) and the downtime pack refresh, which need a health service.

## D-64. Criteria led discharge shows on the boards and warns at departure (16 October 2026)

- **Date:** 16 October 2026 (`2026-10-16`). **Decided by:** Josh (project thread for the criteria led discharge walk through, "Go ahead and review for any improvements ... then plan and build it" at 12:16 UTC, on the walk through's ranked findings).
- **Decision:** Building on D-60 and D-63, behind the same `top25-criteria-led-discharge` flag. The bed tiles show a short chip (CLD ready, CLD 2 of 5 as "CLD 2/5", CLD review, CLD paused), and the bed panel's Legal tile reads the same records as the criteria card so the two agree. Beside "Record that they have left" the panel says where the criteria stand and, when any is unmet or lapsed, asks for a medical review before the patient leaves. It warns and never blocks. Saving criteria now also needs the ward to confirm the patient was told they are on criteria led discharge. Nothing new is recorded by that confirmation. Each tick shows when it was made, ticks from before a lapse read "Met before it lapsed", and the bed timeline gains "Discharge criteria set or reviewed" and "All discharge criteria met". Two Dabakarn demo patients start with criteria, one part way and one with every criterion met.
- **Why:** The WACHS Criteria Led Discharge Guideline (16 April 2026) asks for a patient's criteria led discharge status on handover, journey boards and whiteboards (s 2.4, 2.5), for patients to be told (s 2.2), and for the clinician facilitating the discharge to instigate a medical review when any criterion is unmet (s 3). The walk through found the ready state visible only inside the bed panel and the Legal tile disagreeing with the card. The "patient told" confirmation is new wording for the prototype and needs the same clinical governance sign-off as the list (D-54).
- **Subsequent note (17 October 2026):** Josh signed off the "patient told" wording for the prototype (D-65). Real patient use still needs D-54.

## D-65. Criteria led discharge on in production, typed patient specific criteria, and the AWOL bed hold review paused (17 October 2026)

- **Date:** 17 October 2026 (`2026-10-17`). **Decided by:** Josh (project thread for the clinical sign-off sheet, "Please complete these issues and switch on criteria led discharge, also turn on typed text, also AWOL bed hold pause for now and review later" at 02:52 UTC, on the list of items still open after D-63).
- **Decision:** Four changes for the prototype.
  - The `top25-criteria-led-discharge` flag is on in production as well as development and demo. The flag stays, so the feature can still be switched off. It is the one flag on in production, a deliberate exception to D-62's rule that a signed-off flag is removed instead.
  - The treating psychiatrist can add up to three patient specific criteria as typed text, each up to 120 characters, after the fixed list ([`ward-discharge-criteria.ts`](../../src/components/ward-management/ward-discharge-criteria.ts)). They are ticked, counted and lapse like the fixed ones, and the card marks them "Patient specific". This matches Part B of the WACHS criteria led discharge form MR28. A save or tick that names a typed criterion is typed text, so it stops browser saving for the session like every other typed-text event (`eventCarriesTypedTextPayload`). A save of fixed criteria only stays safe.
  - The absent without leave bed hold review warning is paused behind a new flag, `awol-bed-hold-review`, off everywhere. The tracker still shows the time away and the steps. `awolBedHoldWarning` keeps its signed figure for when Josh reviews it.
  - The ISM wording behind `idleLock` and `accessUnused` was checked against the September 2026 ISM on cyber.gov.au. ISM-1404 (revision 5) and ISM-1648 (revision 2) both disable access after 45 days of inactivity. ISM-0428 (revision 11) locks a session after at most 15 minutes of inactivity. It also caps a session at 12 hours overall and needs every sign-in factor to unlock. Ward Flow does not do those two yet.
- **Still open:** clinical governance sign-off before real patient use (D-54) and the downtime pack refresh (each health service's business continuity plan). Both need a health service. The WACHS guideline still lists mental health patients as generally not recommended for criteria led discharge, so a health service would need to agree a mental health cohort before real use.
- **Why:** Josh is the product owner and wanted the remaining sign-off items finished for the prototype. Typed criteria were the only way to record patient specific criteria. Typed text already has one rule across the app, so the criteria follow it rather than a new one.
- **Subsequent note (17 October 2026):** Josh chose to keep the self-ticked "Set by the treating psychiatrist" box for typed criteria in the prototype. His answer, verbatim, on the decision card in the clinical sign-off sheet thread at 05:14 UTC: "Keep tick box", to the question "Keep the psychiatrist tick box for typed discharge criteria in the prototype?" The app cannot check who ticked it. The fixed D-60 criteria use the same tick box. Before any real use, setting, changing or reviewing any criteria, fixed or typed, needs a real psychiatrist sign in, not the tick box.
- **Subsequent note (17 October 2026):** Josh, verbatim, in the clinical sign-off sheet thread at 05:29 UTC: "Go ahead with all recommendations and I give full permission for sign off". For the prototype this signs off the D-64 "patient told" wording, the typed criteria rules above, and community teams seeing numbered placeholders instead of the typed wording (task ledger 7.82 item 1). It does not close D-54. Real patient use still needs clinical governance sign-off by a health service.
- **Subsequent note (17 October 2026):** Josh, verbatim, in the clinical sign-off sheet thread at 06:55 UTC: "Go ahead with your recommendations", to the recommendation to build the ISM-0428 12 hour session limit only. The signed-in shared site now refuses any request from a sign-in more than 12 hours old (`sessionLimit` in the clinical values module), reads included, and the app signs the person out with the reason. It counts from the first sign-in factor, which a token refresh or a later factor never moves, so only a fresh password sign-in resets it. A sign-in with no recorded time is refused. Asking for every sign-in factor to unlock the screen lock is not built. The screen lock stays a local privacy screen.
- **Subsequent note (21 October 2026):** Correction from a source check. The line above and the ISM item in the decision understate what is built. In the signed-in shared workspace the idle lock (`WardIdleLock` in [`shell/ward-access.tsx`](../../src/components/ward-management/shell/ward-access.tsx)) signs the person out, here and on the server, so carrying on needs a full fresh sign-in. The ISM-0428 unlock requirement is therefore met in signed-in mode. Only the local demo, which has no sign-in, keeps the lock as a privacy screen.
- **Subsequent note (20 October 2026):** Josh switched every finished feature on for the prototype on 20 October 2026 (overall review project thread; relayed to this change by the coordinating session, not quoted here). That includes `awol-bed-hold-review`, so the absent without leave bed hold review warning described above as paused and "off everywhere" is no longer paused; it uses the signed `awolBedHoldWarning` figure. The flag change itself is in PR #487. The same day Josh chose to keep demo reset off on the live site.

## D-66. Granted roles work without a second approval (17 October 2026)

- **Date:** 17 October 2026 (`2026-10-17`). **Decided by:** Josh in the shared backend setup thread: "Please remove the second approver requirement".
- **Decision:** Remove the second approval requirement for coordinator and access-admin role grants in the synthetic Ward Flow prototype. An authorised grant works immediately. Existing unexpired, unrevoked and recently used grants with null approval fields also work; their history is preserved rather than recording an approval that did not happen. The compatibility `/approve` endpoint refuses an unnecessary approval without changing the record.
- **Still required:** Sign-in, an authorised granter, no self grants, a valid place within the granter's scope, a future end date, automatic switch off when unused, revocation, recent sign-in for access changes, and the existing audit trail. This decision does not authorise real patient data.
- **Why:** The only bootstrap coordinator could grant the synthetic test admin a role but could not also provide its second approval. Josh chose to remove that prototype requirement. This replaces the second approval part of the role access plan; it is a policy change, not evidence of independent approval.
- **Before real data:** D-86 (27 October 2026) overrides D-80 item 17: there is no second approver, at pilot or otherwise. This decision stands.

## D-67. Recover synthetic form drafts within the browser session (17 October 2026)

- **Date:** 17 October 2026 (`2026-10-17`). **Decided by:** Josh in the five-task Ward Flow handover thread. The request specifies 500ms sessionStorage draft recovery for referral and legal forms, then authorises implementation: "Go ahead and update and perfect the plan and launch it now and work autonomously for me and fix all the issues you have confirmed".
- **Decision:** Permit typed drafts only for the explicitly opted-in synthetic referral drawer and legal form editor, scoped to the current account/session, scenario and form subject. Restore into the form for human review; never submit or change a clinical record automatically. Show a restored-draft notice with Clear. Successful submission, sign-out, session termination and reset clear the relevant drafts and invalidate pending writes. Rejected submissions retain the draft for correction.
- **Boundary:** This is a narrow exception to D-18 for the synthetic prototype. The general typed-event state saving lock remains in force. No real patient information is authorised. Do not put draft text in localStorage, URLs, logs, screenshots, commit messages or memory services. Browser session restoration may preserve sessionStorage across a restart, so browser-close deletion is not a guaranteed property.
- **Why:** The existing memory-only referral draft survives closing and reopening its drawer but is lost on refresh. The requested exception supports refresh recovery while preserving explicit session cleanup and human submission.

## D-68. Bed meeting TV content and access (19 October 2026)

- **Later status (9 November 2026):** partly replaced. Item 1 by D-83 (full names on every TV); item 3 by D-79 (name and UMRN before the ward answers).
- **Date:** 19 October 2026 (`2026-10-19`). **Decided by:** Josh in the project chat, answering the design audit questions: "yes to all recommendations".
- **Decision:** (1) For synthetic demonstrations the bed meeting TV may keep showing initials, sex and day of stay. (2) Ward desks may open the bed meeting TV view, because they attend the meeting; ED desks may not. (3) The audit also recommended showing the referral number on the ward's accept card. That is not built: it conflicts with D-39 (no record numbers printed on screens, Josh, 15 October 2026), which the recommendation missed. The card stays as it is, with no name, UMRN or record number until the ward accepts (D-14, FD-23), until Josh decides between the two. **Replaced by D-79** for the name and UMRN: the ward sees both before it answers. No record number shows, as before.
- **Boundary:** Before any real patient data, the TV content needs a privacy review: a wall screen in a shared room shows initials, sex and day of stay to anyone who walks past. This decision does not authorise real data.
- **Why:** The design audit found that ward staff at the bed meeting could not open its view (decision questions), and that the accept card gives the ward nothing to quote when phoning the coordinator (DA-34).

## D-69. A referral with no legal status: "Needs an involuntary-capable bed until status is set." (20 October 2026)

- **Date:** 20 October 2026 (`2026-10-20`). **Decided by:** Josh, in his own words, at 2:02 PM AWST: "Needs an involuntary-capable bed until status is set."
- **Decision:** A referral with no legal status recorded is allocated as needing a bed that can hold someone involuntarily until a status is set. It never defaults to Voluntary. Only a recorded Voluntary status clears the need; Involuntary, any form, a blank or "Not recorded" keeps it. The rule lives in `involuntaryBedNeededForLegalStatus` (`src/components/ward-management/referrals/ward-referral-drawer-model.ts`) and is tested in `tests/ward-referral-unknown-legal-status-bed.test.ts`.
- **Boundary:** This is a prototype allocation rule for synthetic data, not a legal determination about the person, and not clinical governance sign-off (D-54).
- **Why:** PR #465 made every legal status start blank. Unknown status is the safe direction: it widens nothing and routes to a bed that can hold the person whatever their status turns out to be.

## D-70. No computed Mental Health Act periods: show only the recorded due time (20 October 2026)

- **Date:** 20 October 2026 (`2026-10-20`). **Decided by:** Josh, on the overall review of 20 October 2026 (section 1, item 1): "Fix all of these issues ... Go ahead with all recommendations." The recommendation was "Remove the computed countdown. Show only the due time a person recorded."
- **Decision:** This replaces D-29. The Legal forms screen no longer works out when an Act period ends, never picks an under-18 period from age, and no longer counts down to a computed end or orders a list by one. It shows only the due time a person recorded from the form (`legalForm.dueAt`), and says no deadline is recorded when there is none. `legal-forms/act-periods-demo.ts` and its test are deleted, and the section-citation guard exempts no file. D5 applies everywhere again.
- **Why:** The standing rule rules out computed Act times and expiry, including the under-18 periods. The legal question pack is unanswered, and the screen itself said the periods were not legally checked.

## D-71. Audit 1 clinical safety fixes: no suggested wards, wait-order queues, recorded facts only (20 October 2026)

- **Date:** 20 October 2026 (`2026-10-20`). **Decided by:** Josh, on Audit 1 (clinical safety and the never-build rule, `main` `3ff8503`), at 10:03 PM AWST: "Please go ahead with all recommendations and fix all issues identified."
- **Decision:** All seven Audit 1 recommendations apply:
  1. The ward answer view shows no invented clinical summary and no "Admit to" line, only recorded facts or "Not recorded".
  2. No suggested, ranked, capped or pre-selected ward anywhere: "Suggested destination" goes, wards not yet asked are listed in full in a fixed order, the ED board gives a count only, and the phone accept starts with no ward chosen.
  3. Waiting lists default to wait order. Flags, act-now and form due times are highlights that do not move rows. This restores D-32 (first in, first out), which the Home queue, Waiting, Movements and step-down lists had drifted from.
  4. No points score: "Why this wait" gives plain reasons only.
  5. ~~"Time left" counted down to an expiry a person typed from the form stays: it computes nothing about the Act (D-70 is unchanged).~~ **Replaced by D-93** (31 October 2026): a legal form's time shows only as typed, never as a countdown.
  6. Road time "nearest ready beds" stays, captioned "Distance only, not suitability". Make-room chains stay switched off outside local builds. Candidate wards use a fixed order within each fit group, not catchment or free-bed tiers.
  7. Every copy to the clipboard starts with the synthetic line. Whether real names may appear in copied text is decided before any real data.
- **Why:** The standing never-build rule (19 October 2026) excludes best-match ward suggestions, automatic placement, re-sorting the ED queue and risk scores, and the audit found these built before the rule. Findings and evidence: `/mnt/project-files/audits/2026-10-20-clinical-safety-audit/`.

## D-72. Seven product decisions for the 21 October fix plan (21 October 2026)

- **Later status (9 November 2026):** partly replaced. Items 3 (live updates) and 4 (six core screens) by D-74.
- **Date:** 21 October 2026 (`2026-10-21`). **Decided by:** Josh, in the "App backlog and recommendations" project thread at 6:59 PM AWST: "Yes to all", to the session's seven recommendations on the fix plan for the 14 big product issues.
- **Decision:**
  1. **Work lost on refresh.** After a typed-text event the browser keeps saving every change that holds no typed text, and typed fields are saved as "Typed text not kept on this device". The live site moves to shared mode by default later, once shared boards are reliable. D-18's rule that typed text never reaches the device is unchanged.
  2. **Outage copy.** The downtime pack regenerates hourly and at each shift change as a print or a saved file only. No board data is kept in the browser cache.
  3. **Supabase Realtime and a history table.** Approved in principle for shared live updates and occupancy and wait history, expected to sit inside the plan's included allowances. Enabling either on the Ward Flow project is still a provider change that needs Josh's confirmation at the time, after the live plan and price are checked, and any charge needs his spending approval.
  4. **Six core coordinator screens.** Home ("Needs you now", with Alerts as its drawer), Referrals (Queue, Waiting and Delays merged), Beds (Board, Capacity, Wards and Network merged), Movements (Transport and Out of area merged), Discharges, and Handover (with the bed meeting and TV view). Statistics, the directories, Search, Legal forms and Settings stay as secondary screens. Command, Hub, Constellation, Exceptions and Escalation fold into the six. The layout is tried as a mockup first (`design/third-edition-mockups/coordinator-six-screens-mockup.html`) before any app change.
  5. **Observation levels.** General (hourly), Intermittent (interval typed, 15 or 30 minutes), Constant within sight (1:1), Constant within arm's length (1:1) and Two staff constant (2:1). Each 1:1 counts as one staff member against a ward's observation capacity and 2:1 as two; General and Intermittent count as none. The labels stay editable in the clinical values, because names vary by health service. Nothing is scored or suggested from a level (D-71).
  6. **Seclusion and restraint.** An operational view only: what is in use now and seclusion room availability, typed times, no computed limits (D-70). The legal register stays in the health service's own system.
  7. **Unfinished controls hidden by Audit 7.** Build the answer view's bed hold field (wired to the existing hold event) and its nurse unit manager field (wired to the existing high-acuity override tick). Delete the referral Call button and replace it with "Log a call" from the new call log. Delete the Add patient "After adding" card and go straight to the patient's page. Delete the cockpit's "Confirm a destination" section, which leans toward suggesting a ward (D-71). Build Assign referral with the call log.
- **Boundary:** synthetic data only. This decides product direction, not clinical governance sign-off (D-54), and authorises no provider, deployment or spending step.
- **Why:** A source review of 21 October 2026 found 14 product issues; these were the decisions the fix plan needed from the owner before building. Plan: `/mnt/project-files/plan/ward-flow-fix-plan-2026-10-21.md` (project files, outside the repository).
- **Subsequent note (25 October 2026):** The fix plan named above is no longer kept in the project files, so that path no longer opens.

## D-73. Batch merge safeguards (21 October 2026)

- **Later status (9 November 2026):** item 5 is closed by D-107: no merge queue is in use.
- **Later changed (26 December 2026 check):** partly replaced by D-107, D-175 (a missing level is never shown as General).
- **Date:** 21 October 2026 (`2026-10-21`). **Decided by:** Josh, in the project's health check thread at 7:46 PM AWST: "yes to all", to that session's seven recommendations.
- **Decision:**
  1. The Work loss, Observation levels and Phase 0 threads may push their branches and open PRs.
  2. The Referral owner and Observation levels threads share engine files by section: each edits only its own lines, and the second PR to merge resolves any conflict.
  3. An old record with `specialling: true` is read as Within sight 1:1, and `false` as General.
  4. The Node 24 install lives in the cloud environment's setup script. The repository ships no `.claude` folder.
  5. The merge queue is used for this batch. Josh switches it on himself.
  6. A read-only check of the Supabase plan and Realtime quota is allowed before fix plan items 1 (shared boards) or 6 (history) start.
  7. Issues #430 (CAD number validation) and #431 (seeded surname check) join Phase 2 of the fix plan. Issues #314, #315 and #374 to #376 are closed once each is verified as fixed in the source.
- **Boundary:** synthetic data only. A push or PR is not a merge, deployment or provider change; each still needs its own authority (AGENTS.md hard rule 10).
- **Why:** Several threads were building fix plan items in parallel, and the batch needed agreed rules for publishing, shared files and merge order.
- **Subsequent note (21 October 2026):** Item 5 cannot be applied as approved: GitHub's merge queue is unavailable for a personally owned repository. Josh accepted a lighter substitute in the health check thread at 7:51 PM AWST, in his words "yes but this slows things down", then "yes ok", to that session's proposal as relayed by the coordinating session: "Require branches to be up to date before merging" stays off; only the three riskier PRs (Work loss, Referral owner and Observation levels) merge `main` in and re-run CI just before they are marked ready; the smaller PRs merge as they are.

## D-74. Owner answers to the 21 October open questions (21 October 2026)

- **Later status (9 November 2026):** D-79 later let wards see the name and UMRN before they answer. D-79 keeps item 5: no referral number shows on the card. D-83 replaces item 6: copies keep full names.
- **Date:** 21 October 2026 (`2026-10-21`). **Decided by:** Josh, in the project chat at 8:02 PM AWST: "please go ahead with all recommendations... EXCEPT... ANYTHING YOU ARE BUILDING A MOCKUP FOR", to the coordinating session's 17 recommendations.
- **Decision:**
  1. **Shared boards Realtime** is closed. The 3-second refresh is accepted for the prototype. This supersedes D-72 item 3 for live updates; the history table stays as D-72 left it.
  2. **Community workflow gaps** join Phase 2 of the fix plan: an accepted community referral can be moved, transported and arrived; the coordinator can ask more wards; a community team sees the referrals it sent and whether a ward accepted.
  3. **Community referral purpose (Q9).** A new community team referral needs a purpose, "Community follow-up" or "Assess for admission". Older records read as "Community follow-up".
  4. **Six-screen mockup rejected and build cancelled.** Josh, in the project chat at 8:04 PM AWST: "CAN THAT 6 CORE SCREENS BUILD!!!! THE MOCKUP LOOKS TERRIBLE!!!". The mockup was removed before merge, and D-72 item 4 is withdrawn: the current coordinator screens stay as they are.
  5. **D-39** is kept: no referral number shows on the accept card until the ward accepts.
  6. **Copied text** carries no real names.
  7. **OA-58** (internal patient codes) stays parked until the privacy review.
  8. **Pilot** runs beside the ward whiteboard first.
  9. **D-57 wording** items left over are closed as covered by D-63 and D-65.
  10. **Assign referral** records the community desk only, with no clinician names.
  11. **R19** (costed ward questions) stays parked until a pilot ward is chosen.
  12. **Hosted checks.** The hosted save and conflict test and the hosted fresh browser check are approved, with synthetic data only.
- **Standing rule:** Josh, in the project chat at 8:02 PM AWST: "DO NOT EVER GO AHEAD UNTIL I APPROVE THE MOCKUP". Nothing is built from any mockup until Josh explicitly approves that mockup.
- **Boundary:** synthetic data only. This authorises no deployment, provider configuration change or spending. The Supabase connector, open sign-up, restore drill, iPhone walkthrough and pilot roles are for Josh to do himself.
- **Why:** The parallel threads had raised open questions that needed owner answers before Phase 2 and the hosted checks could go ahead.

## D-75. UX audit follow-up, page caching, community gaps and the extra-travel bed hold (21 October 2026)

- **Date:** 21 October 2026 (`2026-10-21`). **Decided by:** Josh, in the project chat at 9:58 PM AWST, answering five recommendations: "yes to these."
- **Decision:**
  1. **UX simplification audit.** The small fixes the audit found go to the fix threads now: the top 10 to the audit thread and the rest to the area threads. The 10 bigger changes go to a mock-up first, under the D-74 standing rule.
  2. **PERF-03.** Pages keep the per-request security (CSP) nonce, and HTML is not cached at the edge. Every page stays dynamic: that is the accepted cost, because a cached page would replay one nonce to every visitor. The `src/proxy.ts` header comment (PR #541) carries the same ruling, and it closes TASK-L4-11.
  3. **Community workflow gaps** (fix plan items 15 to 17, D-74 item 2) start in their own thread after the current merges. The Q9 purpose is already in the trends work.
  4. **Seclusion view** may claim the two screen-map files their previous owner released.
  5. **Extra-travel bed hold.** A bed hold for a person with extra travel adds 60 minutes to the hold set in Settings.
- **Mock-up evidence rule:** Josh, in the project chat at 8:40 PM AWST: "Disregard any mockups that did not utilise up to date live or local site and visual assessment". A mock-up counts only when it was made from screenshots of the running app at current `main` or the hosted site, and it says which commit.
- **Boundary:** synthetic data only. This authorises no deployment, provider configuration change or spending, and no build from a mock-up before Josh approves it.
- **Why:** The audit and the fix threads needed owner answers before the quick wins, caching work, community gaps and bed hold timing could go ahead.

## D-76. Community referral gaps: the full move journey and asking more wards (21 October 2026)

- **Date:** 21 October 2026 (`2026-10-21`). **Decided by:** Josh, in the Community referral gaps thread at 10:05 PM AWST: "Go ahead with all recommendations", on the scope in `community-gaps-scope-2026-10-21.md`.
- **Decision:**
  1. **Fix plan item 15.** An accepted community referral is built as the full journey: it can be moved, transported and arrived, and it shows on the Movements and Transport boards. The journey records a community origin by team name, with no address. This updates owner ruling 8 of 1 September 2026, which said a journey never starts at a community team, for an accepted community referral. The smaller option, where the ward records "arrived from community" against the held bed with no movement, is not taken.
  2. **Fix plan item 16.** The coordinator can ask more wards about an open community referral. Each ward added is recorded with who added it and when. No more than 3 wards may be waiting at once (`PARALLEL_REFERRAL_CAP`), and wards that declined do not count. Wards are listed alphabetically and are never ranked or suggested (D-71).
- **Boundary:** synthetic data only. The engine work waits until the trends work has merged, because both touch the same event, model and drawer files. This authorises no deployment, provider configuration change or spending.
- **Why:** D-74 item 2 put the community gaps into Phase 2, and the scope showed that only the full journey puts community transport on the boards that coordinators and transport officers already use.

## D-77. The ten bigger UX changes approved for build (22 October 2026)

- **Date:** 22 October 2026 (`2026-10-22`), 12:52 AM AWST. **Decided by:** Josh, on the decision card in the Bigger UX changes mock-ups thread, choosing "Build all ten, as recommended", after "Ok go ahead and build this for me now". The mock-ups were made from the running app at `main` 1459fb5, as D-75 requires, and the D-74 approval rule is met.
- **Decision:** build these ten changes and the desktop top bar fix:
  1. **Short community referral form.** Purpose is asked only on referrals to a community team, and purpose and first contact are required. There is no Documents step. The form has team search and a Sent tab.
  2. **ED board** shows where its referral stands, using the words "Bed held". **Replaced by D-81** for the words: the ED board says "Bed pulled".
  3. **Desktop decision pane** uses the phone list, with Clinical override behind one button.
  4. **Ask wards** is a checkbox list of up to 3 wards (D-76 item 2).
  5. **Legal forms** loses the strip and side panels. Board now and Check a form time are dropped, and Form times stays in Tools.
  6. **Add a patient** asks for identity only. Aboriginal status stays an optional field.
  7. **Alerts drawer** gives one action per alert.
  8. **Demo menu** sits under the Synthetic pill, and all 7 scenarios are kept.
  9. **Statistics.** Summary and Overview become one Network page with no duplicate figures.
  10. **Phone Bed board** shows every bed, above the day figures, with no legend on the phone.
  11. **Top bar** at 1280 px is fixed.
- **Not decided:** the "Not legally checked" notice stays on the live Legal forms screen, and D-70 is unchanged, until Josh answers that question. The card's recommendation to remove it is not acted on.
- **Process:** one pull request per group, each from current `main`, with a visual check. Nothing merges without Josh.
- **Boundary:** synthetic data only. This authorises no deployment, provider configuration change or spending.
- **Why:** Josh reviewed the ten mock-ups, made from the current app, and approved them with the recommended answers to their open questions.

## D-78. One decline list for wards and coordinators (22 October 2026)

- **Date:** 22 October 2026 (`2026-10-22`). **Decided by:** Josh, on two decision cards. At 12:04 AM AWST on 22 October (16:04 UTC on 21 October) he chose to merge the ward and coordinator decline lists. At 4:39 PM AWST on 22 October, in the Decline reasons merge thread, he chose "Keep it as a ward-only reason" for Capability mismatch.
- **Decision:**
  1. **One list.** A ward declining a movement and a coordinator declining a referral pick from one decline list, in the coordinator's wording.
  2. **Ward-only reasons stay.** Four clinically distinct reasons are kept for ward declines only: Specialling unavailable, Acuity mix, Bed pulled for earlier referral and Capability mismatch. Capability mismatch is kept because neither Age band not provided here nor Secure bed unavailable fully covers it, for example a ward with no ECT or eating disorder capability.
  3. **Retired ward values map across.** No bed becomes No suitable bed, Sex mix becomes Sex designation unavailable and Out of catchment becomes Belongs to another service. Old saves are converted when they load, so no recorded decline is lost.
  4. **Limits kept.** A ward refusing a movement is still not offered Sex designation unavailable (T10), and an ED decline gets none of the ward-only reasons.
- **Boundary:** synthetic data only. Built in PR #579, which cites D-78 in its code comments. This authorises no deployment, provider configuration change or spending.
- **Why:** two lists with different words for the same reason made decline records hard to compare across the network. Keeping the ward-only reasons and converting old values keeps what earlier records meant.

## D-79. Wards see the full referral, with name and UMRN, before they answer (23 October 2026)

- **Date:** 23 October 2026 (`2026-10-23`), 1:52 AM AWST (17:52 UTC on 22 October). **Decided by:** Josh, on the decision card in the Ward referral detail view thread, choosing "Approve and build" over "Approve, but no identity yet". This followed his messages in that thread at 7:04 PM AWST on 22 October: "they need to see all the details and documents attached", "There should be a way to click on the patient and the full referral details are visible" and "the wards should not see where the patient is referred. But they need to see all the other information." The mock-up was made from the running app at `main` a9c7763, as D-75 requires, and the D-74 approval rule is met.
- **Decision:**
  1. **Full referral before answering.** A ward reviewing a referral sees the whole submitted referral, including the patient's name and UMRN, before it accepts or declines. Tapping the patient's name on the incoming card opens it, and attached documents open in an in-app viewer.
  2. **Never other destinations.** The ward never sees which other wards or teams the patient was referred to (FD-23, and D-17 in `archive/dated-notes/owner-decisions-2026-09-1x.md`, not the D-17 in this log).
  3. **Fit lines split.** The card shows the patient's checks on one line and the ward's own state, such as a stale bed count or no free bed, on another, so a ward problem no longer reads as the patient failing.
- **What it replaces:** Josh's 26 September 2026 rule that a ward sees no identity before it accepts, and the part of D-68 item 3 that kept the name and UMRN off the accept card until acceptance. D-39 and D-74 item 5 stand: no `WF-...` journey number or referral number shows on the card.
- **Boundary:** Synthetic data only, with synthetic referral forms and documents for the seeded journeys. Showing identity before acceptance needs the privacy review before any real patient data. Being built in PR #588, still a draft when this was recorded. This authorises no deployment, provider configuration change or spending.
- **Why:** A ward cannot make a safe decision on a referral it cannot read. The engine already held about half the fields, and community teams already saw them.

## D-80. Role access plan version 2: all 17 recommendations (23 October 2026)

- **Date:** 23 October 2026 (`2026-10-23`), 9:02 PM AWST (13:02 UTC). **Decided by:** Josh, on the decision card in the Role access plan thread, choosing "Approve all recommendations" over "Leak and bug fixes only" and "I'll answer item by item". The plan is the version 2 role access review, read from `main` a41ddee.
- **Decision:** build in this order.
  1. **PR 1, the FD-23 journey leak (#600).** A ward's and a bed manager's copy of a journey no longer carries other wards that declined, withdrawn or overridden requests, the number of wards tried or the accepting ward, in the browser or on the server. This enforces FD-23 and needs no new rule.
  2. **PR 2, bugs that change no rules.** Bed manager discharge records, the phone Add patient check, the access admin label, the executive taken out of broadcast entries, demo controls per desk, and the same break glass reply for any id.
  3. **PR 3, items 1 to 4 (bed manager).** Site bed-flow actions: confirm beds, bed releases, discharge blockers, close or reopen a ward, handover sign-off, bed meeting actions, replying to a bed call, marking notices read and its own tasks. A read-only Referrals list for its site. Seclusion and restraint view and room status only, with recording back to the ward. Capacity shows its own site in detail and other sites as counts. Acceptance, placement and discharge stay with the ward.
  4. **PR 4, items 5, 6, 8 and 16.** Ward and community referrers get the sender tools for their own referrals only: correct, mark information supplied, change urgency and legal status. The sending ward or team may mark a legal form received for its own journey. Cover goes only to accounts that already hold a ward or ED role. Role grants have a 12 month ceiling.
  5. **PR 5, items 7, 9 to 13 and 15.** Transport officers see their own service's jobs only, with the referral's risk categories as flags. Wards, EDs and community teams get own-place Statistics as counts. Community teams get a Movements screen for their own journeys. Phone alerts go to officers for new or changed jobs, and to community teams when a referral is answered or a catchment client is admitted or discharged. The ward sees the readmission flag once it has accepted, which changes Josh's 9 October 2026 ruling. The ED sees the wards asked, their state and the accepting ward, but not other wards' decline reasons. Opening the full referral detail is logged as a record view.
- **Mock-ups first (item 14):** a review screen for break glass openings and record views, read from the server, for statewide and service coordinators, and an Access log in Settings for the access admin. Both are made from the running app at current `main` and built only after Josh approves them (D-74).
- **Pre-pilot only (item 17):** before any real data, a second approver comes back for role grants, and a coordinator opening a clinical ward record gives an "on behalf of the ward" reason. This is recorded now and built at pilot. Until then D-66 stands. _Subsequent note (27 October 2026): D-86 drops the second approver part of this item; the "on behalf of the ward" reason is unchanged._
- **Boundary:** synthetic data only. No Supabase change beyond reading tables that already exist. No new roles, and nothing a coordinator, ward or ED needs is taken away. This authorises no deployment, provider configuration change or spending.
- **Why:** the review found the FD-23 leak, a broken bed manager Discharges screen, cover that could go to any account, break glass review with no screen, and gaps in daily work for sending wards, community teams and transport officers.
- **Later change (2 November 2026):** the site bed manager no longer marks a bed meeting action done, which narrows item 3 above and the 31 October Q61 ruling. The bed meeting agenda is read only for that desk (Decision 46). Ward, ED and community desks still mark their own agreed actions done. Built in PR #1214 (Q97, 1 November 2026); Josh approved recording it here on 2 November 2026 ("Yes to all recommendations").

## D-81. Pulled, with a pull time limit, for a bed kept for an incoming patient (24 October 2026)

- **Date:** 24 October 2026 (`2026-10-24`), 10:42 PM AWST (14:42 UTC). **Decided by:** Josh, on the decision card in the usability review project thread.
- **Decision:** a bed kept for an incoming patient is called "Pulled", and how long it is kept is the "Pull time limit". "Held" and "hold" are used only for a bed kept for its own patient while they are on leave or away, as Josh ruled on 1 September 2026 ([pull and hold ruling](../history/archive/dated-notes/owner-rulings-2026-09-01-pull-and-hold.md)). This replaces the "Bed held" words in D-77 item 2 on the ED board, and the "bed hold" words in D-72 and D-75 where they mean a bed kept for an incoming patient. The rules in those entries are unchanged.
- **Boundary:** visible words only. Code names, event names, flags and stored values keep their names, and recorded notice and audit text is not rewritten. Nothing is re-sorted or ranked.
- **Why:** one screen said "Bed held" and another "Pulled" about the same incoming bed, and "held" already meant a bed kept for a patient on leave. One word for each meaning stops the two being confused.

## D-82. A PR may raise a phone size limit by up to 5 KB per screen without asking (26 October 2026)

- **Date:** 26 October 2026 (`2026-10-26`). **Decided by:** Josh, in the Ward Flow review thread. His words: "add a rule for automatic increase in size without asking"; he then approved the design with "Yes go ahead".
- **Decision:** a pull request may raise a phone size limit in `script-budget.json` by up to 5 KB per screen in total, added up across the PR, without asking Josh. Above 5 KB on any screen Josh's explicit yes is needed first, as before. There is no once-per-PR restriction. Before raising, the PR tries an easy safe trim, raises only by what it needs plus a small margin, and states each route's old limit, new limit, measured size and why it grew in the PR body. A limit is never raised to hide a jump that has not been diagnosed.
- **Replaces:** the working practice of asking Josh for each raise, and the 21 October 2026 "no raises" instruction, which asked for trims instead. Trimming first is still required.
- **Where it lives:** the rule text is in [HOW-WE-WORK section 6](HOW-WE-WORK.md#6-owner-rules-that-fail-builds-or-reviews); this entry is the record.
- **Why:** each owner approval for a 1 to 4 KB raise held up otherwise finished PRs, and the cap keeps the total growth small and visible.

## D-83. Patient names stay in full on every screen, copy and TV; privacy work must not make the app less useful (26 October 2026)

- **Later status (9 November 2026):** partly replaced by D-102 for downloads only. Patient-table exports carry no names. Names stay in full on screens, prints and TV views.
- **Later changed (26 December 2026 check):** partly replaced by D-102 (exports), D-130 (call sheet and meeting prints).
- **Date:** 26 October 2026 (`2026-10-26`), 4:03 PM AWST (08:03 UTC). **Decided by:** Josh, in the Ward Flow project chat, answering the 26 October list of open decisions. His words: "Go ahead with all your recommendations above please. However... hide names is not required. I prefer names to be shown as it is more useful and clear. Keep names on TV view also. For privacy... dont let it impact anything that makes the app less useful or intuitive."
- **Decision:** patient names are shown in full wherever the app shows them today, including copies, prints, downloads and every TV view. There is no "Hide names" default and no initials-only mode. Every TV view, and any alert banner shown over a TV view, shows full names; this goes further than D-68 point (1), which allowed initials on the bed meeting TV. Privacy and security work goes ahead only where it does not make the app less useful or less intuitive for the people using it.
- **Closed as won't fix by this decision:** initials plus UMRN by default and copies following "Hide names" (handover question A10; NB-26-14, GV-11, PR-17, CS-12, PS-11); alert type only on TV broadcast banners (A12, TV-02); no initials on the ED tea-room TV (A13, TV-D4); and counts only on the bed-meeting TV (A14).
- **Not closed: the read-only TV login that locks (A11, TV-01) goes ahead.** At 4:11 PM AWST (08:11 UTC) Josh answered the follow-up list with "go ahead with all recommendations here also", which confirmed A11. It is a read-only TV login that locks when someone leaves the TV view ("Lock as TV": the browser stays on TV views until someone unlocks it with the account's password; browser-only, with no server role change), and it still shows full names. That work belongs to the bed meeting and TV screens stream.
- **Still going ahead, because it does not reduce usefulness:** clearing half-typed text when the app signs someone out (A30, SM2-12, PS-10), deleting dead security-shaped code (A39, CQ-14, BCC-06), and groundwork for the health service's own sign-in with a second step (Part B item 49, GV-05, SRC-3). The other answers in the same message are recorded in the 26 October handover list and in each work thread.
- **Boundary:** synthetic data only. This is not approval to use real patient data. Whether full names may be shown with real data is still for the privacy officer and the privacy impact assessment before any real-data pilot (Part B), and D-68's Boundary (a privacy review of the TV content before any real data) still stands. This authorises no deployment, provider change or spending.
- **Why:** names make the boards clearer and faster to use, and masking them would make the app harder to use for no benefit while the data is synthetic.

## D-84. The live app stays on Railway Singapore for now, and there is no server-side TV account yet (26 October 2026)

- **Date:** 26 October 2026 (`2026-10-26`), 4:51 PM AWST (08:51 UTC). **Decided by:** Josh, in the Ward Flow project chat, answering the two hosting and TV questions. His words: "1 = stay 2 = your recommendations".
- **Decision:** (1) the live app's three services stay on Railway in Singapore. Nothing is moved now. Railway has no Australian region (its regions are California, Virginia, Amsterdam and Singapore, checked 26 October 2026), so Australian hosting would mean leaving Railway. The database is already in Sydney. (2) No server-side TV account or TV role is built yet. The locking read-only TV login in D-83 ("Lock as TV") stays browser-only.
- **Revisit:** both before any real patient data, together with the health service's IT (which Australian host they will approve, so the app moves once) and the privacy officer. Steps and options are in the B5 and B7 handover note for the sign-in and privacy stream.
- **Boundary:** synthetic data only. This authorises no deployment, provider change or spending. A later move needs Josh's yes at the time, with a spending approval and hard cap for any new host.
- **Why:** with synthetic data, moving hosts now is one to two days of work and a new monthly cost for no present benefit, and moving before IT names their host risks moving twice. A server-side TV account adds a role to the access model before anyone needs it.

## D-85. "Held" only for a bed kept for its own patient; "pulled" for an incoming bed; "held up" for a delay (26 October 2026)

- **Date:** 26 October 2026 (`2026-10-26`), 6:35 PM AWST (10:35 UTC). **Decided by:** Josh, in the Ward Flow project chat, answering the coordinator's blocker list. His words: "go ahead with al recommendations".
- **Decision:** confirms D-81 for the wording question WL-Q4. A bed kept for a patient who is not yet on the ward is "pulled", in notices as well as on screens: the revoked examination, diversion, cancelled transport and withdrawn acceptance notices now say the bed stays pulled, no bed is pulled, or the bed pulled for them. "Held" on its own is used only for a bed kept for its own patient while they are on leave or away (for example at an emergency department). A delayed discharge is "held up".
- **Boundary:** visible words only, as D-81. Code names, event names and stored values keep their names, and saved notice and audit text is not rewritten. Nothing is re-sorted or ranked.
- **Why:** the 26 October wording audit (WL-08) found notices still calling an incoming bed "held", the word kept for leave beds.

## D-86. No second approver for role grants, at pilot or otherwise (27 October 2026)

- **Date:** 27 October 2026 (`2026-10-27`), 1:21 AM AWST (17:21 UTC on 26 October). **Decided by:** Josh, in the Ward Flow project chat, answering the security stream's question about a deputy access admin. His words: "No I don't want two approver switch".
- **Decision:** overrides the second approver part of D-80 item 17. An authorised role grant works at once, as D-66 decided, and no second approver is built, including behind a switch. The security stream's branch removed its switched-off second approver build before any PR.
- **Unchanged:** every D-66 safeguard (sign-in, an authorised granter, no self grants, a place within the granter's scope, a future end date, automatic switch off when unused, revocation, recent sign-in for access changes and the audit trail), and the rest of D-80 item 17.
- **Why:** Josh does not want a two-person approval step for access grants.

## D-87. D-36 and D-37 are replaced by the real-data gate (27 October 2026)

- **Date:** 27 October 2026 (`2026-10-27`). **Decided by:** Josh, in the Ward Flow project chat, approving the governance recommendation (H-0736). His words: "Go ahead with all recommendations please".
- **Decision:** D-36 and D-37 are replaced. Their wording overstated governance readiness (for example "complete pre-pilot governance readiness", "approved for submission", "tamper-evident" and Azure Entra ID isolation). None of that has been approved by any institution. Azure is retired (D-55).
- **What applies instead:**
  - The intended purpose statement in `governance/02-intended-purpose-statement.md` (shared project folder), once signed.
  - The real-data gate: a sponsor, clinical safety owner and privacy officer named; the privacy impact assessment signed; a privacy review of names shown everywhere (D-83); HSP ICT approval; a hosting review (D-84 covers the prototype only); a private repository; and Supabase Pro with a proven restore. No real data until all are signed.
  - The Clinical Safety Case and Cultural Safety Charter remain reference material for the prototype, not gates (Prototype Operating Mode).
- **Also:** the PRODUCTION-READINESS GOV-001 wording on "timer functions" and "countdown alerts" is replaced by the intended purpose statement.
- **Boundary:** this records no institutional, legal or regulatory approval and authorises no real data, deployment, provider change or spending. D-36 and D-37 text is kept as history.
- **Why:** untrue readiness claims make reviewers distrust the honest drafts (governance audit 26 October 2026, GV-18).

## D-88. The public demo opens with a demo code once the front door is on (27 October 2026)

- **Date:** 27 October 2026 (`2026-10-27`), 6:37 PM AWST (10:37 UTC). **Decided by:** Josh, in the Ward Flow project, answering the outstanding desk decisions list, where item 4 was "Add a demo code to the public demo". His words: "yes to all."
- **Decision:** reverses the open public demo of 28 September 2026, when the developer key was removed. Once the front door is switched on for the public demo (`WARD_FRONT_DOOR=required`), `/sign-in` asks for the code in `WARD_DEMO_CODE` before any page opens. A code opens the demo in that browser for 8 hours. Ten wrong tries from one address pause it for 10 minutes. The signed-in site never opens with a code, only with an account.
- **Not yet decided:** switching the front door on, on either hosted site. The switch stays off until Josh has seen the built screens and says yes. Setting `WARD_PASS_SECRET` and `WARD_DEMO_CODE` in Railway also needs his yes (AGENTS.md rule 3).
- **Why:** the demo shows the whole synthetic network and should be shared on purpose, not found by chance.

## D-89. Redesign mock-up copies of large screens may pass the 1,500-line cap (30 October 2026)

- **Date:** 30 October 2026 (`2026-10-30`). **Decided by:** Josh, in the redesign mock-up work (draft PR #1118), when told some mock-up copies of today's screens would pass the cap: raising the limit is fine.
- **Decision:** a mock-up page under `src/components/ward-redesign/` that copies a real screen may pass the 1,500-line cap when splitting it would break the line-by-line match with the real file. It gets its own entry in `eslint-rules/max-lines-baseline.mjs`, with the reason in the change, as any other file over the cap. Never make room by changing on-screen words (Josh, 26 October 2026).
- **First use:** `src/components/ward-redesign/ward-answer/ward-answer-view.tsx` (1,717 lines), the copy of the Ward answer view, whose real file already has its own entry.
- **Boundary:** mock-up copies only. It does not raise the default cap, change any real screen (D-74) or approve any page for building.
- **Why:** each mock-up is a copy of today's screen, so the difference between the two files is exactly the design change to build. Splitting a large copy makes that difference much harder to read and apply.

## D-90. Help gets How do I…, Show me runs everywhere, and Help is built without a separate mock-up step (30 October 2026)

- **Later changed (26 December 2026 check):** partly replaced by D-91, D-244 (? opens How do I).
- **Date:** 30 October 2026 (`2026-10-30`). **Decided by:** Josh, in the Ward Flow project, asking for the Help menu to be reviewed against the PR #1118 mock-up and the Core Pages artifact, then perfected, with "common tasks or questions specifically for the app and when clicked on there is launched the interactive help part that highlights where it is with steps". He then answered three questions: build the real Help now; switch Show me on everywhere; and put the tasks in a new "How do I…" tab.
- **Decision:**
  1. Help is built in the real app straight from the PR #1118 Help, tour and shortcuts mock-ups and the artifact, as one draft pull request for Josh to review. This is an exception to the D-74 standing rule (mock-up first, then approval) for Help only. Merging still needs Josh.
  2. The `help-ask` switch (Ask a question and Show me) is on in development, demo and production.
  3. Help opens on a new first tab, **How do I…**, from the side menu and the phone Menu: the desk's own tasks, those on the current screen first, then in fixed groups, each with Show me. The header's ? still opens This screen (Josh, 24 October 2026).
- **Why:** staff should be able to browse the common jobs and be walked through each one on the real screen, not only find them by typing a question.
- **Safeguards kept:** Show me only lights controls; it never presses anything. Tasks are grouped, never ranked. Nothing typed in Help is stored or sent. Mental Health Act times stay as typed (D-70), so that how-to has no Show me.
- **Later change:** D-91 (31 October 2026, recorded with the redesign mock-ups) overrides item 2: Show me stays off on the demo and live sites until Josh has seen it in the mock-ups, so `help-ask` is on in development only. Items 1 and 3 stand. On 2 November 2026, after seeing the Help showcase, Josh switched Show me on for the demo site (which the live site also runs as); a production build keeps it off.

## D-91. One design home for the redesign, and Josh's answers on Help, Settings, search and notifications (31 October 2026)

- **Later status (9 November 2026):** partly replaced by D-107. Design work follows the design review prompt, not the single redesign mock-up viewer.
- **Date:** 31 October 2026 (`2026-10-31`). **Decided by:** Josh, in the redesign mock-up work (draft PR #1118), answering the 26 questions from the alignment review of #1119, #1122, #1123 and #1124. His words: "Yes to all your recommendations." (D-90 is reserved by draft PR #1119.)
- **Decision, how the work fits together:**
  - All visual design lives in the redesign mock-up viewer (`/mockups/ward-flow-redesign`, PR #1118). Until Josh approves a page, the real-app pull requests carry only behaviour and accessibility fixes.
  - Merge order into `main`, each fixed first and each with Josh's yes: #1120, #1119, the behaviour part of #1124, then #1123.
  - Clear-cut real-app bugs go in small separate pull requests: restore says nine rules where there are twelve; Settings Export and Import do not match; Community save failures vanish (CT-09).
  - #1118 stays a draft until Josh approves the design direction. It then merges with the mock-ups still blocked in production, and each page build deletes its own mock-up copy (`docs/history/mockup-retirement-policy.md`).
  - Build order after Josh's page-by-page review: the shared frame, control sizes and notice position first, then Home, then one page per pull request.
- **Help (#1119):** the live switch for Show me stays off until Josh has seen it in the mock-ups. The first tab is "How do I…", and the sidebar's Help opens on it with this screen's tasks first. Phone tabs sit on one sliding row at the kit size.
- **Settings (#1122):** round 3 merges into the mock-ups after its four conflicts and small fixes. In the new frame, Settings drops its own "Go to a desk", which the sidebar already offers.
- **Search and forms (#1123):**
  - Phone search opens full height, like Help. Computers keep today's popover, with matched words highlighted.
  - Every page search box has one look.
  - Forms get time buttons (Now, +15m, +30m, +1h) form by form, starting with ED expected arrival and the discharge care dates. Any legal-form time offers Now only (D5, D-70).
  - The duplicate finders become one each: the two Statistics "Open a unit", the two "Find a ward" lists and the three suburb lookups.
  - Help answers show in the header search for queries of three letters or more, after people unless the query is a question.
  - The search box reads "Search Ward Flow".
  - The search boxes #1123 removed are ratified here: the community team patient search, the record History and Documents filters, the executive phone "Filter pages", the Referrals "Filter queue", the All EDs keyword box, and the Statistics ward and ED table filters. Josh approved them on 30 October without a mock-up.
- **Notifications (#1124):**
  - Missed notices go into Activity's "Recent activity" tab, not a separate Recent chip, and clear on idle lock and desk switch.
  - Notices sit clear of the phone's bottom bar.
  - The folded stack and the corner-card moves are mocked up before they are built.
  - Confirmed: each notice is read aloud once; undo windows keep running in a hidden tab; On-call keeps its notice inside its sheet.
- **The mock-ups:**
  - The new sidebar and header (`shell-next`) is the default frame, with a switch back to today's.
  - On computers the bell shows its icon and count. The word "Alerts" is in the phone dock and the button's spoken label.
  - Waiting's and Patients' phone chips put the count first.
  - The TV view and printouts keep a small synthetic-data mark.
  - Pinned pages last for one browser tab; remembering them per person needs a privacy decision before the real build.
  - Handover stays off the phone dock for the nurse in charge and the bed manager.
- **Boundary:** this approves mock-up work and the order of work. It approves no page for building, no merge, release or deployment, and no real data.
- **Why:** four pull requests changed the same screens in different directions. One design home and one order stop them breaking each other and leaving the mock-ups out of date.

## D-92. Help goes live before its mock-up review, one search box on Capacity, and referral rows on Home open the panel (31 October 2026)

- **Later changed (26 December 2026 check):** partly replaced: Show me is on in the demo (2 November, see D-90).
- **Date:** 31 October 2026 (`2026-10-31`). **Decided by:** Josh, in the Ward Flow project chat, answering three questions from the build with "Yes to all recommendations" (08:37 UTC).
- **Decision:**
  1. The Help redesign (PR #1119: the Help sheet, the tour and the shortcuts) goes live with the first daily release after it merges, before Josh has reviewed those screens in the mock-ups. Show me stays off on the demo and live sites (D-91).
  2. The search update (PR #1123) also removes the Capacity matrix's own filter box, alongside the Statistics table filters D-91 already approved, so each page keeps one search box.
  3. On Home, clicking a "Referrals to decide" row opens that referral in the right-hand panel, as the other rows do. Only its Decide button goes to the Referrals page. This goes into the Home mock-up and the Home build.
- **Why:** D-90 and D-91 already approved building Help directly; one search box per page; every Home row behaves the same way, with the decision still one tap away.
- **Safeguards kept:** merging each PR still needs Josh's yes. Show me only lights controls and stays off live. Legal-form times stay as typed (D-70).

## D-93. Legal form times show only as typed, never as a countdown (31 October 2026)

- **Date:** 31 October 2026 (`2026-10-31`), 4:05 PM AWST (08:05 UTC). **Decided by:** Josh, in the Ward Flow project, approving the parallel build plan, whose legal-fix lane set out this change. His words: "Yes to all except 3…" (question 3 was the live site, not this).
- **Decision:** replaces D-71 item 5 and extends D-70 to every page. A legal form's time is shown only as the clock time a person typed from the form: "Ends 15:42 as typed", or "Ended 15:42 as typed" once that time has gone by, or with the form's full name, "Form 4C (Transfer order) · ends 15:42 as typed". Nothing is worked out from it: no "3h 20m left", "due in 2h", "passed 1h 05m ago" or "1h 15m overdue", no age since the typed time on an alert, and no bar filling towards it.
- **Unchanged:** the warning colours from each user's own settings stay, always with their words ("within 1h", "within 3h", "passed"), and lists still order by the typed time without moving rows (D-71 item 3). D5 and D-70 hold: nothing computes a Mental Health Act period. Bed pull limits, transport waits and decision targets are not legal times and keep their own wording.
- **Where:** Legal forms, the Patient page, Home (queue and placement panel), Movements and the movement drawer, Waiting, the ED board, Patients search, My ward, Alerts (queue, detail and copied text), the Tasks drawer and Home's alert cards. The shared wording lives in `legal-forms/legal-time-as-typed.ts`, and `tests/ward-legal-as-typed-guard.test.ts` fails if a duration formatter is applied to a legal time again.
- **Why:** staff read the typed time against the paper form. A running figure beside it is a second, unchecked number that can disagree with the form, which the as-typed rule exists to prevent. The mock-ups already show legal times this way (D-91 design master).

## D-94. Design rulings of 31 October 2026

- **Later changed (26 December 2026 check):** partly replaced (tab size, Q225; small button 40px, Q295).
- **Date:** 31 October 2026 (`2026-10-31`). **Decided by:** Josh, in the redesign work (the 48px exception at 10:34 UTC).
- **Decision:**
  1. No 48px controls. On a phone a kit button is drawn at 40px (32px small) and keeps the 48px tap area with an invisible cover. Phone tabs are 32px in a 40px track. Desktop segmented and pill tabs are 30px at 13px. Placement decisions (Accept, Pull, Decline) stay a full 48px on phones, the one exception (Josh, 10:34). The 12px text floor stays.
  2. No coloured side edges, stripes or tone-coloured borders on rows, cards, tiles or stat boxes ("it feels tacky"). Tone goes in the StatusGlyph or a small tinted tag. This replaces the 9 October thin act-now edge.
  3. The kit's styled "Leave this page?" confirm replaces the browser's own box.
  4. Dates are typed in the kit's DD/MM/YYYY date box.
  5. Fewer warnings, kept only where a rule or real risk needs them. Safeguard wording stays word for word.
  6. The drawer is headed "Alerts". Sidebar pins last for the open tab only.
- **Boundary:** approves no page build, merge or release.
- **Written rules:** `design/v9/design-system-v9.md` section 14 and HOW-WE-WORK section 6.

## D-95. One page scroll, and a click outside closes a drawer (3 November 2026)

- **Later changed (26 December 2026 check):** partly replaced by D-480, D-481 (not while a sheet holds typed input).
- **Date:** 3 November 2026 (`2026-11-03`), 10:09 AM AWST (02:09 UTC). **Decided by:** Josh, in the Ward Flow project, asking for the most intuitive scrolling and for a click outside a drawer to close it, then answering "Yes to both" to publishing and to dropping the set-height Handover table.
- **Decision:**
  1. A page has one scrollbar. Tables and lists grow with the page and only their head row pins, just under the top bar (design system v9 section 7). A shorter side column pins in view as the shared side rail does. A box that scrolls inside the page is kept only for a chart with its own axes, such as the Movements timeline, and for a view held to the window, such as Enlarge.
  2. This replaces the 9 October ruling that the Handover table "stops at a set height and scrolls inside its card". On-call, Referrals and Movements follow the same rule.
  3. A click or tap outside a drawer, sheet or pop-up closes it. Inline panels beside a list (Waiting, Delays, Referrals) stay open until closed or switched, and a confirmation that needs a choice ("Close without sending?") and the idle lock stay until answered.
- **How:** a hand-built drawer whose backdrop sits beside its panel marks it `data-sheet-scrim` (`src/components/wf/sheet-focus.ts`), so the shared focus trap leaves that backdrop live.
- **Boundary:** approves no merge or release.

## D-96. A named bed is pulled, and its patient is not also waiting (8 November 2026)

- **Date:** 8 November 2026 (`2026-11-08`), 10:53 AM AWST (02:53 UTC). **Decided by:** Josh, in the Ward Flow project, answering "Go ahead with all recommendations" after being asked to confirm this rule.
- **Decision:**
  1. A bed named for a referral or journey (WF-FIG-017, 7 November 2026) counts as pulled, not free, on every screen that counts beds: Find a bed, the forecast, Mismatch cards, the bed map, the network table, the ward drawer, the TVs, the bed meeting sheet and the shortlist.
  2. A journey that has pulled a named bed is not also counted as waiting for a bed, so one patient is never counted twice.
- **How:** `numberedReservationBeds` (`src/components/ward-management/ward-movement-bed-hold.ts`), built in PR #1506.
- **Boundary:** a prototype rule on synthetic data; approves no merge or release.
- **Wording:** reworded 9 November 2026 (D-107 audit), meaning unchanged. It said "held"; a bed kept for an incoming patient is "pulled" (D-81, D-85).

## D-97. Owner answers on seven open items: N21, N25, N26, N29, N40, N41 and WF-B008 (8 November 2026)

- **Date:** 8 November 2026 (`2026-11-08`), 10:56 AM AWST (02:56 UTC). **Decided by:** Josh, in the Ward Flow project, answering "Go ahead with all recommendations" to one recommendation per item.
- **Decision:**
  1. **N21, eight account password resets:** Josh does these himself on his own accounts. No agent touches them.
  2. **N25, heavy-test lock:** a lock whose owner process has stopped may be reclaimed, and only then. This is what `scripts/test-run-lock.mjs` already does (`ownerDirectoryIsStale` reclaims only when the owner PID is gone; an old heartbeat alone never frees a live owner). Never delete coordinator state by hand (development-speed-playbook section 8).
  3. **N26, cloud environment settings (read only, 8 November 2026):** two Claude cloud environments, "Default" and "Cloud". Both are personal, have unrestricted network access, no setup script, no network secrets and no listed environment variables. Josh's PC bridge environments for Ward-Flow, Database and ai-rules are separate. Cloud sessions start shallow with Node 22, so Ward Flow work there needs Node 24 from `/opt/node24/bin`. Nothing was changed.
  4. **N29, external domain review:** deferred until a real need. It needs spending authority and nothing depends on it.
  5. **N41, monitoring, licence and downtime owners:** Josh owns all three while Ward Flow is a prototype.
  6. **WF-B008 / October WF-021, sign-in limits:** keep the per-client limits already in `src/lib/front-door-admission.ts`. Review them before any real users sign in. No denial-of-service failure has been shown on the deployed site.
  7. **N40, Tier 4 items 19–23 and 25:** on hold until Josh names them for building.
- **Boundary:** approves no spending, provider change, merge or release.

## D-98. Friction pass: Quick bar, Patient peek and Ward peek (8 November 2026)

- **Later changed (26 December 2026 check):** partly replaced by D-159 (sideways chip row on a phone), D-280.
- **Date:** 9 November 2026 (`2026-11-09`), 4:21 AM AWST (20:21 UTC on 8 November). **Decided by:** Josh, in the Ward Flow project, answering "Go ahead with all recommendations" on the friction-pass mock-ups (Notes 7 and 8). Placement refined by Josh on 9 November 2026: under the hero's act now row, and on a phone one Quick actions button.
- **Decision:**
  1. **Quick bar:** each desk's home shows its most used controls under the hero's act now row: a chip row on desktop and tablet, and one Quick actions button that opens a bottom sheet on a phone. Tool controls open Tools at that tool; New referral opens the referral drawer on the same page. None opens a new page. A desk only gets controls its role can open.
  2. **Patient peek:** panel buttons that went to the Patient page (Waiting's Movement, Home's Patient record, Referrals' Patient, Handover's Open patient) open the person's placement deck in a side panel (a bottom sheet on a phone), with "Open full Patient page" one link away. **This changes where Ask wards (D-77 item 4) opens from Movements:** it used to go to the Patient page and now opens in the Patient peek. The 3-ward limit (D-76) is unchanged. A new-tab click still opens the full page.
  3. **Ward peek and pop-ups:** ward buttons in Capacity and Discharges panels show the ward's ready and in-use beds with a link to the ward's board or ward page. Waiting's Coordinator and ED board buttons open pop-ups that do the common job (Wards tab, Find a bed, the ED's waiting and longest wait).
- **Boundary:** no change to who may see what; each peek is offered only where the desk could open the page it replaces. Synthetic data only.

## D-99. "Real details" in the referral drawer's sample patients (25 September 2026)

- **Date:** 25 September 2026, recorded here on 9 November 2026. **Decided by:** Josh, who chose "Real details" after the 25 September 2026 audit (A6). His own words were not found. This entry is recorded from the code comment on `SAMPLE_PATIENTS` in `src/components/ward-management/referrals/ward-referral-drawer-model.ts` and confirmed by Josh on 9 November 2026 ("Yes to all recommendations", project thread).
- **Decision:** the referral drawer's sample patients show the record's own name, record number, origin, legal status and urgency. Where the record holds none, they show "Not recorded". The free-text fields start empty. No made-up profile is laid over a real record.
- **Why:** the old typed-in profiles named a different person from the record (WF-009 read "Tobias Wren" where the record says Bao Davenport), and the medical clearance switch wrote to that real movement.

## D-100. "Under a form" means one rule everywhere (9 November 2026)

- **Date:** 9 November 2026. **Decided by:** Josh, choosing option A in the "Fix ED forms count mismatch" thread.
- **Decision:** a person counts as under a form when a legal form is recorded, or when their legal status is "Detained awaiting examination" or "Involuntary inpatient". "Voluntary" and "Referred for psychiatric examination" count only with a recorded form. A held person with no form shows "Form not recorded". One helper, `isUnderAForm` in `src/components/ward-management/ed/ed-home-derivations.ts`, answers this for every screen.
- **Status:** being built in PR #1553, open when this was recorded.
- **Why:** Home said Armadale had 15 people on forms while the ED desk said 13. Two rules gave two counts.

## D-101. Clinically ready for discharge, with one delay reason (9 November 2026)

- **Date:** 9 November 2026. **Decided by:** Josh, on the decision card in the "Build discharge and capacity features" thread.
- **Decision:**
  1. A ward records "Clinically ready for discharge since [date]" and one delay reason. The reasons come from `DISCHARGE_BARRIERS` (`src/components/ward-management/ward-admissions.ts`) without "Clinical / Treatment": Accommodation / Housing, NDIS, SAT / Public Guardian, RACF / Aged Care, Social / Family and Several.
  2. Delayed bed-days count from that date, by reason, in Statistics > Weekly, with a heatmap.
  3. `BED_RELEASE_BLOCKERS` (`ward-change-reasons.ts`) is a separate list and does not change.
- **Why:** once a person is clinically ready, the delay is not clinical. Counting bed-days by reason shows where the beds are lost.

## D-102. Report-a-problem screenshots are blurred, and patient-table exports carry no names (9 November 2026)

- **Date:** 9 November 2026. **Decided by:** Josh, on the decision card in the "Build search, export and training tools" thread.
- **Decision:**
  1. A Report-a-problem screenshot blurs all page content. Navigation stays readable. It is off by default, shown as a preview before it is copied or saved, and nothing is sent anywhere.
  2. A patient-table CSV export carries the record id or UMRN, ward, bed, times and status labels. It never carries names, initials or typed notes. This matches the Out of area export.
- **What it replaces:** the "downloads" part of D-83 only. Names stay in full on screens, prints and TV views. The rest of D-83 stands.
- **Why:** a file or screenshot leaves the app and can travel anywhere. A screen does not.

## D-103. Any coordinator on shift may mark a bed override reviewed (9 November 2026)

- **Date:** 9 November 2026. **Decided by:** Josh, on the decision card in the Home notes 4 thread.
- **Decision:** in Home's Today's review, any coordinator on shift may mark a bed override reviewed. The reviewer's name and the time are recorded. The person who made the override is not excluded.
- **Boundary:** saving the review to the shared database still needs a separate Supabase yes (AGENTS.md rule 3).
- **Why:** a review that waits for a second coordinator often never happens on a busy shift. The name and time keep it accountable.

## D-104. Care plans and safety flags: five defaults (9 November 2026)

- **Date:** 9 November 2026. **Decided by:** Josh, approving "all five" in the "Build care plans and patient safety flags" thread.
- **Decision:**
  1. **Referral risk flags** show as worded tags on ED and bed request cards, with the referral date. Nothing is stored on the patient record, so R-2026-09-04-A still holds for flags. A new flag, "Needs security escort", is added.
  2. **Care plans** use structured fields. Attachments keep metadata only (name, type and size). No file is stored until hosting and a privacy assessment allow it. A replaced plan is marked Superseded and never deleted. Anyone who can see the patient can see the plan.
  3. **Frequent presenter** means 4 or more ED presentations in 12 months, tagged "Care plan on file" or "No care plan". The threshold is synthetic and must be checked before any clinical use.
  4. **Tribunal hearing date** shows as typed. Once it passes with no outcome recorded, it shows "Hearing date passed, outcome not recorded". There is no countdown (D-93). **Carer told** is recorded as Told or Not yet for each admission, transfer and discharge, with who was told and when.
  5. **Cultural support requested** is recorded only when the person or their family asks. It is never worked out from Aboriginal status.
- **Boundary:** synthetic data only. No clinical value here is signed.
- **Why:** the safety information people need already exists in referrals and ward practice. These defaults show it without inventing a risk score or storing more than needed.

## D-105. Optional clerk details on the patient record (8 November 2026)

- **Date:** 8 November 2026. **Decided by:** Josh, on the decision card in the Note 3 thread. Its id in the tests is `NOTE3-2026-11-08` (`tests/ward-patient-model.test.ts`).
- **Decision:** next of kin and a nominated person or carer may be recorded as optional, record-only fields. So may the other optional administrative details a clerk records. There are 22 in all, listed in `ADMIN_DETAIL_FIELDS` (`src/components/ward-management/ward-patients.ts`). None is required. All are withheld from boards, lists and transport views through `RECORD_DETAIL_FIELDS` (`src/components/ward-management/ward-shared-record-detail.ts`).
- **What it replaces:** part of R-2026-09-04-A. That ruling added only two fields beyond its approved seven and left next of kin and carer contact out. D-105 replaces that limit for these 22 optional, record-only administrative fields. The rest of Ruling A stands: risk flags or alerts, diagnosis and medication are still not on the patient record, and each new field still needs its own entry in the field guard.
- **Why:** clerks record these details for every admission. Keeping them on the record, and off the boards, makes the record useful without showing more on shared screens.

## D-106. Clinical values from the 9 November 2026 documentation audit (9 November 2026)

- **Date:** 9 November 2026. **Decided by:** Josh, in the project thread at 11:07 UTC: "Yes to all recommendations".
- **Decision:**
  1. **Medical trip bed rule.** `edMedicalBedRelease` stays at 24 hours, and this entry records it as a decision. The register changes in items 1 to 3 and 5 are built in the separate held clinical PR (#1556) and apply once it merges; until then the register shows the earlier labels and status. The 14 October "clinical owner ruling" had no D entry, and FD-19 said 48 hours. The value is renamed "Review the held bed after 24 hours", because the app flags the bed for review and never frees it.
  2. **General observations (hourly)** are signed, as D-72 item 5 already approved.
  3. **Four timings** join the clinical values register as synthetic and unsigned: an old Form 5A or 5B leave paper warns after 3 days; an act-now alert can be hidden for at most 60 minutes; the carer, PSP and MHAS notification list looks back 72 hours; and a staff access grant defaults to 90 days.
  4. **R-2026-09-04-G** ("It suggests nothing" withdrawn) is replaced by D-71: no suggested or ranked wards.
  5. **Patient history labels** read the readmission window from the register (`readmissionWindow`) instead of typing "28 days".
- **Boundary:** synthetic data only. Signing a value here is for the prototype, as D-56 and D-63, not clinical governance sign-off (D-54).
- **Why:** the audit found clinical values quoted in code and documents with no decision behind them, and one value recorded two ways.

## D-107. Working rules and documentation from the 9 November 2026 audit (9 November 2026)

- **Date:** 9 November 2026. **Decided by:** Josh, in the project thread at 11:07 UTC: "Yes to all recommendations".
- **Decision:**
  1. **History download before a push** (`git fetch --unshallow` or `--deepen`) is pre-approved. It is read-only; any other network Git still needs a yes.
  2. **Fewest PRs.** One PR per thread. A held clinical change is the only reason to split one off.
  3. **Design work** follows [`docs/design/design-review-artifact-prompt.md`](../design/design-review-artifact-prompt.md), a copy of the standing project prompt. This replaces D-91's rule that all visual design lives in the redesign mock-up viewer.
  4. **No merge queue is in use.** PRs merge directly once required checks pass. This changes only the merge mechanism: who may merge, and when Josh's yes is needed, stays as AGENTS.md hard rule 6, D-91 and D-92 set it. Workflows keep their dormant `merge_group` triggers. This closes D-73 item 5.
  5. **Documents are reorganised:** older material moves to history, and the backlog lives on one page, `docs/ward-flow/backlog.md`.
  6. **Every new ruling gets a D-number** in this log, in the same PR that builds it. D-8's "R17 onward" numbering is no longer used.
  7. **A bare D-number in `src/` or `tests/` means this log.** A comment that cites the delegated rulings in [`owner-decisions-2026-09-1x.md`](../history/archive/dated-notes/owner-decisions-2026-09-1x.md) writes "archived D-n".
- **Also from the audit:** D-96 was reworded so a bed named for a referral is "pulled", matching D-81 and D-85. D-28 and D-30 to D-35 are marked "Source unverified", awaiting Josh's keep or strike pass. Old entries that later ones replace now say so in place.
- **Why:** fewer PRs and one decision home mean fewer conflicts and fewer rulings lost between threads.

## D-108. Six bed-flow features: keep D-93 and D-72, ED long-wait next steps (9 November 2026)

- **Later changed (26 December 2026 check):** partly replaced by D-492 (step 3 wording).
- **Date:** 9 November 2026, 8:00 PM AWST (12:00 UTC). **Decided by:** Josh, in the Ward Flow project, answering "Go ahead with all your recommendations" on the six features review.
- **Decision:**
  1. **Keep D-93 and D-72.** No countdown to legal deadlines (legal times stay as typed), and no offline copy of the board on the device (downtime stays print or PDF only).
  2. **ED long-wait next steps.** Each ED wait step shows a suggested next step for a person to take: Step 1, ask wards with a free bed; Step 2, call the site bed manager; Step 3, consider an out-of-area bed and add to the bed meeting; Step 4, tell the executive on call. This is prototype wording, not WA Health escalation policy. It suggests no ward and does not change the queue order (D-71).
  3. **Build only the gaps.** Home shows tomorrow's expected discharges and planned admissions from recorded dates, labelled "Not a prediction". The bed meeting agenda gains a Run meeting mode that steps through each health service and ends on a printable summary. The weekly report, bed meeting print and TV views, ED step badges, expected discharge dates and downtime pack already existed and are not rebuilt.
- **Boundary:** synthetic data only; approves no merge, release or provider change.

## D-109. Home's bed alert line tests the whole number shown (9 November 2026)

- **Later changed (26 December 2026 check):** partly replaced by D-191 (words), D-438 (95%).
- **Date:** 9 November 2026 (`2026-11-09`). **Decided by:** Josh, in the Ward Flow project, choosing "Test the shown whole number" on a decision card.
- **Decision:** the statewide figure at the top of Home, and every bed alert dot and count, reads "at risk" when the whole percentage it shows is at or above the bed alert line, and "beds in use" below it. So 84.5% to 84.9% shows "85% at risk", never "85% beds in use".
- **How:** `coordinator-screen.tsx` compares `Math.round(statewideOccupancy)` with the bed alert line, and `isBedAlert` (`ward-service-bed-alerts.ts`) rounds the same way, so the rail, phone menu and executive bed alert dots and counts match. Built in PR #1561.
- **Boundary:** a prototype display rule on synthetic data; approves no merge or release.

## D-110. ED and referral flow: neutral fit line, clearance timing and alternatives to admission (9 November 2026)

- **Date:** 9 November 2026 (`2026-11-09`). **Decided by:** Josh, in the Ward Flow project: "Show fit, keep neutral order" on a decision card, then "Yes to all recommendations" for medical clearance and alternatives to admission, then "Yes, one PR".
- **Decision:**
  - Smart bed match is a plain fit line on every shortlist ward card (sex, security, age, special care: met, not met, to check). The order stays neutral; there is no ranking or best match, so the never-build rule against best-match suggestions stands.
  - Medical clearance is still recorded yes or no by a clinician. Ward Flow shows time since arrival or time to clearance, marks it amber after 6 hours with nothing recorded (`edClearanceNotRecorded` in `docs/ward-flow/clinical-values.md`), and adds a median time to clearance in ED Statistics.
  - Alternatives to admission are an unranked, optional list on ward-bed referrals from ED or community: crisis team home visit, MH Hospital in the Home, step-up/step-down unit, short-stay unit and next-day community follow-up. Each can be marked not suitable, tried or declined by patient. It never blocks Send. Service names are placeholders until checked against local services.
- **Why:** these cut the work of placing a patient without letting the app rank patients or wards, or make a clinical call.
- **Boundary:** prototype rules on synthetic data; approves no merge or release.

## D-111. Review and audit plan: first guards and four open answers (9 November 2026)

- **Date:** 9 November 2026 (`2026-11-09`), 11:37 PM AWST (15:37 UTC). **Decided by:** Josh, in the Ward Flow project thread "Plan reviews and audits for Ward Flow", answering "go ahead with all recommendations" and "go ahead with the response you recommend for all the questions".
- **Decision:**
  1. **Audit plan:** the 84-item ranked review and audit plan (Claude Doc, 9 Nov 2026) is the working plan. Issues #1564 to #1577 cover its top five and the two items next in line. The other items get issues when Josh names them.
  2. **First build, ruling guards (#1572):** each of D-93, D-71, D-72 item 2 and R-2026-09-04-A keeps a named guard test, listed in `tests/ward-ruling-guardrails.test.ts`. D-72 item 2 gains its own guard, `tests/ward-downtime-pack-device-storage.dom.test.tsx`. The guards protect the rulings and change none of them.
  3. **Signed values drift (#1573):** covered for its stated scope by `tests/ward-clinical-values.test.ts`. It checks the named constants and selected inline patterns against the table in `ward-clinical-values.ts`; it does not catch every threshold typed elsewhere, and it allows the separately typed `ED_MEDICAL_BED_RELEASE_THRESHOLD_HOURS`. The 24 h versus FD-19 48 h question for `edMedicalBedRelease` is a clinical question and stays with the held clinical PR.
  4. **Phone size limits:** D-82 stands (up to 5 KB per screen per PR without asking). The trend is tracked as audit item 80.
  5. **"rph-adult-secure":** this is the secure adult ward's board, not a separate page. No separate secure page is planned.
  6. **Shift-change load test (audit item 52):** run at the 7:00 am, 3:00 pm and 9:30 pm Perth handovers with 100 concurrent synthetic users. These are defaults, to be confirmed with the pilot site before the test.
  7. **Overnight alerts (audit item 55):** while Ward Flow holds synthetic data only, the uptime job's backend-down GitHub issue to Josh is enough and nobody is paged at night (Josh owns monitoring, D-97 item 5). Before real data, a named person gets phone alerts.
  8. **Real patient data:** no date is set. Real data waits until audit items 16 (hazard log), 33 (database rules), 34 (privacy impact assessment), 35 (residency map), 42 (TGA classification), 43 (breach plan) and 44 (penetration test) are done, in addition to the real-data gate (D-87).
- **Boundary:** synthetic data only. Approves no provider change, spending, merge or release, and changes no signed clinical value or clinical rule.

## D-112. Phone bottom bar: the floating bar (9 November 2026)

- **Later changed (26 December 2026 check):** partly replaced by D-256 (64px glass bar).
- **Date:** 9 November 2026 (`2026-11-09`). **Decided by:** Josh, in the Ward Flow project. He rejected a light polish of the flat bar ("You are not polishing it at all"), chose option A, "Floating bar", of three built options on a decision card, and asked for it "compact ... and beautifully sized", following what large companies do for floating bars.
- **Decision:** the phone bottom bar (dock) is a compact frosted capsule floating above the foot: 59 px tall, 14 px from each side and 10 px (or the home indicator) above the foot, with a hairline edge, a faint top highlight and a tight plus a wide low-opacity shadow (iOS and Material 3 style); the page fades into the canvas behind it. The page you are on is a soft accent pill holding its icon and label; the + is a 44 px round navy button in the middle. Badges sit on the icon corner and mean work waiting only, so Capacity's free-bed figure is not a badge (screen readers still hear it). A tab answers a press at once, and tapping the tab for the page you are on scrolls back to the top. A desk with a two-line label ("Coming and going", 31 October ruling) gets a 67 px capsule.
- **Why:** the flat bar's + was heavy and pressed against its edge, badges hid their icons and mixed good news with work waiting, taps gave no feedback, and a second tap on the current tab did nothing. Josh wanted a significant, premium redesign.
- **How:** `shell/ward-phone-menu.module.css` (floating bar block), `shell/ward-phone-page-dock.module.css` and `shell-next/next-phone-dock.module.css` (insets and the `--wf-dock-clear` / `--wf-dock-top` values that pinned bars and notices follow), `shell-next/next-phone-menu.tsx` (badge rule, tap again for top). Which tabs each desk has is unchanged. Replaces the 9 November flat-bar dock styling from the sticky header redesign.
- **Numbering:** recorded as D-112 because D-111 is claimed by the audit-answers entry in PR #1579.
- **Boundary:** a prototype display change on synthetic data; no clinical logic changes; approves no merge or release.

## D-113. Second patient identifier on accept and Mark done; no initials search (9 November 2026)

- **Date:** 9 November 2026 (`2026-11-09`), 12:20 AM AWST on 10 November (16:20 UTC). **Decided by:** Josh, answering "Go ahead with all recommendations I approve" to the three choices raised by audits 1 and 3 (#1564, #1566). D-112 is claimed by PR #1580.
- **Decision:**
  1. **Accept in principle:** the Ward home "accept in principle" dialog shows the patient's UMRN beside the name, so a second identifier is visible at the moment of accepting.
  2. **Bed meeting "Mark done":** the action names the patient it belongs to. No extra confirm step is added, so the action stays one tap.
  3. **Initials search:** typed initials without full stops (such as "AM") do not match a patient by initials. Loose initials matches would raise the chance of picking the wrong person.
- **Also in the same PR:** an exact typed name or UMRN now ranks first in the global search People group, so longer look-alike names can no longer push the exact match out of the six shown (audit 3 bug fix; search relevance, not a suggestion, so D-71 holds).
- **Boundary:** synthetic data only. Display and search wording only; changes no signed clinical value or clinical rule, and approves no merge or release.

## D-114. Allow pull_request_target for three workflows only (9 November 2026)

- **Date:** 9 November 2026 (`2026-11-09`). **Decided by:** Josh, in the Ward Flow project, choosing "Allow just these 3 workflows" on a decision card.
- **Decision:** from 2 December 2026 GitHub blocks `pull_request_target` in public repositories unless an Actions event policy allows it ([GitHub changelog, 2 Nov 2026](https://github.blog/changelog/2026-11-02-pull_request_target-blocked-by-default-december-2)). Ward Flow keeps the trigger and adds a repository Actions event policy that allows it only for `pr-hold.yml`, `bot-author-policy.yml` and `ward-flow-ci-tidy.yml`. Everything else keeps GitHub's default block.
- **How:** Josh adds the policy in the repository's Actions settings before the second brownout (16 November 2026, 16:00 to 18:00 UTC). The policy must also allow the other events those three files use (`merge_group`, `schedule`, `workflow_dispatch`). `ward-flow-budget-recheck.yml` is left out while its job stays switched off (`if: false`); turning it back on needs it added. No workflow file changes.
- **Why:** the hold and bot-author checks must read their rules from `main`, so a pull request cannot edit its own check to pass. All three never check out or run pull-request code, which is the safe use GitHub describes. Switching them to `pull_request` would lose that protection.
- **Boundary:** a repository setting Josh makes himself; agents do not change it.
- **Status (13 November 2026):** done. The repository Actions policy now allows `pull_request_target` only for `pr-hold.yml`, `bot-author-policy.yml` and `ward-flow-ci-tidy.yml`, set on Josh's PC with his approval before the 16 November brownout.

## D-115. One count on every screen, and a missing patient shown everywhere (9 November 2026)

- **Date:** 9 November 2026 (`2026-11-09`), 1:20 AM AWST on 10 November (17:20 UTC). **Decided by:** Josh, answering "All of your recommendations" to six choices raised by audits 4 and 6 (#1567, #1569). D-114 is claimed by PR #1582.
- **Decision:**
  1. **"Coming in":** the ward board and the ward TV count the same thing: beds pulled or waitlisted for an admission.
  2. **"Going out today and tomorrow":** every screen counts confirmed discharges only. An unconfirmed discharge is not counted.
  3. **Beds ready after a referral is accepted into a named bed:** that bed is no longer ready on any screen (Home, ward board, Statistics, TV and print), because it is spoken for.
  4. **Ward board tiles:** a patient absent without leave shows "Absent without leave" in red on their bed tile, as the ward screen already does.
  5. **Downtime pack:** adds a line naming anyone absent without leave on each ward. The pack stays print or saved file only (D-72).
  6. **Executive statistics:** counts an absence without leave separately from approved leave (D-38).
- **Also in the same PR:** the Statistics ward rosters show "Absent without leave", not "On leave" (D-38, no new ruling needed).
- **Built:** items 1, 2 and 5 in PR #1579; items 3, 4 and 6 in the follow-up PR from the same thread (Josh, 10 November 2026: "Complete this"). Item 3 passes the named holds (open journeys and accepted referrals; the ward board uses its ward-scoped referral inbox) to the "beds ready now" figures on Home, the rail, the ward board, Statistics (hero, Overview cards, map, compare, journey), Handover, Referrals and the executive figures. A named bed moves from Ready to Pulled in the four bed boxes; occupancy and the 85% line still count only beds taken by a stay. Item 6 follows the signed small-number line: an absence count below it is hidden, and so is the approved leave count beside it, because the held-bed total is already printed.
- **Boundary:** synthetic data only. Changes display counts and labels; changes no signed clinical value or clinical rule, and approves no merge or release.

## D-116. Page tops: the PR #1581 recommendations stand (9 November 2026)

- **Date:** 9 November 2026 (`2026-11-09`). **Decided by:** Josh, in the Ward Flow project: "Please work autonomously and complete everything over night including PRs. I give permission" (18:24 UTC), taken as accepting each recommendation listed for him in PR #1581. Earlier the same day he approved the v6 page tops and their per-page rulings, and allowed the Statistics (+8 KB, 16:10 UTC) and bed meeting (+6.6 KB, 17:20 UTC) phone limit raises on decision cards.
- **Decision:** the built page tops keep these choices:
  - All wards shows service tabs on a phone, replacing shell-15's "no region chips on a phone".
  - The New referral chip stays phone-only and never shows on the ED desk.
  - Capacity's top drops the locked/open ready, pulled and freeing-today figures; the bed map and ward cards still show them.
  - Transport's act row reads "Most urgent", because its first row is the most urgent job, not always the longest wait.
  - On the officer's phone, Copy handover sits in the top chip row, reversing the 31 October placement.
  - The On-call phone keeps "Prototype data, invented numbers", and the TV keeps "Updates in this browser only" on wide screens.
  - Legal forms phone route lines are one line with an ellipsis, reversing F-05.
  - The Patient page keeps its mode pill and Placement steps toggle; Settings keeps its Rules / Last save strip; Pin on the patient page is a chip.
  - An ED desk no longer sees a greyed Broadcast chip on Alerts.
  - A community team's phone shows three section tabs; Referrals sits under "More team sections", as the approved mock-up shows.
- **Left as follow-ups, not decided here:** removing now-unused symbols (needs the owner-approved dead-code override), the other community teams' and the Referrals desks' tops, and phone bar title truncation.
- **Boundary:** layout and wording only on synthetic data; no clinical logic changes. Approves no release.

## D-117. Care plans follow-up: frequent presenter count, tribunal date and ward flags (10 November 2026)

- **Date:** 10 November 2026, about 10:01 AM AWST (02:01 UTC). **Decided by:** Josh, answering "Go ahead with all recommendations" to the three questions left after PR #1578 (D-104) merged. D-116 is claimed by PR #1581.
- **Decision:**
  1. **Frequent presenter tag:** counts earlier ED presentations in the last 12 months only. The current presentation is not counted, so the tag reflects history rather than today. The threshold stays 4 (D-104 item 3, synthetic).
  2. **Tribunal hearing date:** stays typed text that the browser's own device copy does not keep (D-18). On a local board, after a refresh, "Hearing date passed, outcome not recorded" cannot show until the date is entered again. A shared synthetic workspace reloads from the server copy, so the date and the line can survive a refresh there. This stands while the app uses synthetic data; changing it needs a privacy rule change.
  3. **Risk flags on referral-backed bed requests:** the ward's bed request card receives no referral data today, so it shows no flags. A ward can still read the full referral sent to it (D-79), and never sees other destinations (FD-23). Showing the flags on the request card is separate work, listed in the [backlog](backlog.md).
- **Boundary:** synthetic data only. Confirms what is built; changes no signed clinical value or clinical rule, and approves no merge or release.

## D-118. Page tops: Referrals and Ward phone limits up to 8 KB above main (10 November 2026)

- **Date:** 10 November 2026 (`2026-11-10`). **Decided by:** Josh, on a decision card in the Ward Flow project (02:18 UTC), choosing "Allow up to 8 KB" on "Allow Referrals and Ward phone limits up to 8 KB above main?".
- **Decision:** PR #1581 may set the phone first-load limits (`script-budget.json`) for `/ward-flow/referrals` and `/ward-flow/ward/rph-adult-secure` up to 8 KB above main alone's measured size, as D-116's approvals already allow for Statistics (8 KB) and bed meeting (6.6 KB). Every other route keeps the 5 KB rule.
- **Boundary:** applies to this PR only, after a trim has been tried; it approves no other raise and no release.

## D-119. Page tops: phone limits raised to measured sizes, trim after merge (10 November 2026)

- **Date:** 10 November 2026 (`2026-11-10`). **Decided by:** Josh, on a decision card in the Ward Flow project (02:30 UTC), choosing "Raise now, trim after merge" on "Raise the phone limits to today's measured sizes now, and trim in a follow-up?".
- **Decision:** PR #1581 sets each phone first-load limit to hosted CI's measured size plus about 0.2 KB, so it can merge without waiting for a trim. That puts Referrals about 10 KB and Capacity about 6.5 KB over main alone, beyond D-118's 8 KB and the 5 KB rule. A follow-up PR trims them back.
- **Why:** after #1578 merged, webpack began copying the shared `next/link` and `next/dynamic` code into page chunks on Referrals, Capacity and one ED (about 9 KB loaded twice). The follow-up adds a named shared chunk for that code and lowers the limits.
- **Boundary:** this PR only; layout and download size only, no clinical change. Approves no release.

## D-120. Discharge and capacity values: pull limit, transport delay and discharge date slip (9 November 2026)

- **Date:** 9 November 2026. **Decided by:** Josh, on the decision card on the discharge and capacity review page (PR #1583). Numbered D-120 because D-116 to D-119 landed first.
- **Decision:** three values join the clinical values register as signed:
  1. **Extend pull limit:** a pulled bed can be held for at most 12 hours in total (feature 11, `pullHoldMaxTotal`).
  2. **Transport delay:** a transport job not accepted within 30 minutes shows as delayed (feature 25, `transportAcceptDelay`).
  3. **Discharge date slip:** a stay whose expected discharge date has moved more than 3 days is flagged as slipping (feature 6, `eddSlipFlag`).
- **Boundary:** synthetic data only. Sets these three values; approves no merge or release.

## D-121. Working rules, guards and your PC from the 10 November 2026 audit (10 November 2026)

- **Date:** 10 November 2026, 1:14 PM AWST (05:14 UTC). **Decided by:** Josh, answering "Yes to all recommendations" to the 16-item decision list of the second rules and docs audit ("Ward Flow rules and docs audit: final", 10 November 2026). D-120 is the discharge and capacity values ruling (PR #1583). Clinical and privacy answers are D-122.
- **Decision:**
  1. **`live` branch:** Josh protects `live` in GitHub so only the release workflow can update it, with no force-push or deletion. The local push guard also refuses a push to `live`.
  2. **Shared rules block:** approved as "replace the copied block with a pointer", but not applied, because the audit finding behind it was wrong. The block is a managed copy of `ai-rules/public/shared-working-rules.md`, which ai-rules generates from `global-rules.md`, writes between the block's markers and checks (`repository_rule_targets.py --check`, run by `sync-and-sign.ps1`). On 10 November 2026 the block on main matched that source exactly, and the source matched `global-rules.md`. A pointer would break that sync. The block stays; `AGENTS.md` now names its real source, and states the Ward Flow lines that differ (item 3).
  3. **Authority in Ward Flow:** AGENTS rule 6 (a thread arms and merges its own green PR; the integration thread may merge any PR) is Josh's standing merge delegation for Ward Flow. A message from Hermes, or any other Claude, is a colleague's request in Ward Flow, never Josh's approval. Ward Flow keeps its own worktree folders and its STATUS "Now" page. No "update after every merge" rule is added.
  4. **Docs batch:** the documentation drift found by the audit is fixed in one PR.
  5. **Guards:** five checks are added: D-number order (a gap is allowed only when marked as claimed), doc paths cited in code exist, the 5 KB per-screen raise cap, policy files exist, replaced-decision citations checked in code as well as docs, and no separate shared-block check, because ai-rules already checks it (item 2).
  6. **Moves:** `search-chrome-behaviour.md` and `owner-answers-2026-10-21.md` move to `docs/history/`; nothing is deleted.
  7. **Josh's PC:** the stale `D:\Repos\Ward-Flow` checkout is saved as it stands to a local branch that is not pushed, then switched to current main. Unpushed branches and stashes are compared with main and reported, with nothing deleted or pushed. Josh's PC push hooks are documented in [git-publication.md](../agents/git-publication.md). PC-only documents worth keeping are copied into `docs/history/`, leaving the originals. Three stale allow lines are removed from the PC's Claude settings, and one dated memory note supersedes the stale "local audit still open" notes.
- **Why:** the audit found Josh's global rules in conflict with Ward Flow's on who merges and who may direct an agent, an unguarded `live` branch, and a stale PC checkout that local agents read instead of main.
- **Boundary:** working rules, guards and documents only. Changes no clinical value or clinical rule; approves no release.
- **Status (13 November 2026):** item 1 is done in part. A repository ruleset, "Live protections", now blocks deleting `live` and force-pushing to it, with no bypass. "Restrict updates" (only the release workflow may move `live`) was not added, because GitHub Actions cannot be a ruleset bypass actor, so that rule would stop the daily release. A rollback needs the ruleset switched off briefly ([OPERATIONS-RUNBOOK.md](OPERATIONS-RUNBOOK.md#rolling-back-the-app), step 4).

## D-122. Clinical and privacy answers from the 10 November 2026 audit (10 November 2026)

- **Date:** 10 November 2026, 1:14 PM AWST (05:14 UTC). **Decided by:** Josh, answering "Yes to all recommendations" to decisions 2 to 7 of the same audit list as D-121. Items 1 to 6 and the chronology CSV ship in one held clinical PR, which merges only after Josh checks it; the other privacy fixes ship with D-121's documentation PR.
- **Decision:**
  1. **The figure tested is the figure shown.** D-109 extends to every occupancy ring and to the 90% and 98% colour bands: each tests the whole percentage it shows. Capacity meters and statistics rows are not rings or bands and are unchanged. The handover feed line says a feed is past its own time limit instead of "over 15 min". The fixed 24 hour Delays band no longer says "past the access target", because that target is a setting. Help copy words each threshold the way the check works (for example "or more" for an at-or-above test).
  2. **Quiet hours:** approved as "legal due-time warnings always come through quiet hours", but nothing needed changing, because the audit finding was wrong. Quiet hours filter only browser notifications (`ward-act-now-notifier.tsx`). The 3 hour and 1 hour warnings show on the boards and are never held, and the one legal notification row, "Legal due time passed", is an act-now alert that already comes through. D-93 stands: times stay as typed, with no countdowns.
  3. **Settings:** the "After-hours window in the Mental Health Act calculator" setting is removed; that calculator no longer exists (D-70).
  4. **Five rules confirmed as built:** triage urgencies B to E show a "See by" time; waiting wards are capped at three, while a movement referral past the limit (three by default, set in Settings) only warns and never blocks; community first contact sets the urgency tier (Tier 1 within 24 hours, Tier 2 within 72 hours, Tier 3 within 7 days); a placement override needs only a recorded reason, with no second approver; and the override's citation of D-86 is corrected, as D-86 is about role grants.
  5. **D-58:** the values register and code carry two of the three values D-58 records. Josh confirmed the register's two; the 12 hour ED broadcast value is not reinstated.
  6. **Values register:** [clinical-values.md](clinical-values.md) lists every value that flags or escalates, including the forecast alerts and the 15 minute handover prompt. The signed 2 hour bed review, which nothing reads, is marked dormant, not deleted.
  7. **Privacy:** the chronology CSV download carries no patient name (extends D-102). Hosted CI runs the identifier scan (Medicare, IHI and URN shapes) that today runs only in the local pre-commit hook. Patient search reads patient links through the resolver, where the privacy guard can see them. The design review prompt drops "initials only" (D-83, D-113).
- **Boundary:** synthetic data only and for the prototype; real patient use still needs formal clinical governance sign-off (D-54). No value is a legal limit (D-22). Approves no release.

## D-123. Master audit list answers: two clinical fixes and five working rules (10 November 2026)

- **Later changed (26 December 2026 check):** partly replaced by D-170 (prompt names no form).
- **Date:** 10 November 2026, 1:41 PM AWST (05:41 UTC). **Decided by:** Josh, in the Ward Flow project thread "Perfect the master audit list": "Go ahead with all recommendations now please", answering the six questions in the revised master audit list (Claude Doc, 10 November 2026). D-120 is claimed by PR #1583 and D-121 and D-122 by the documentation audit.
- **Decision:**
  1. **Forms 5A and 5B (audit M117):** they are community treatment orders in the register, not inpatient orders. A person on one who arrives on the ward, or is examined and placed on an inpatient order, gets the "Record Form 6A" prompt like any other non-inpatient form. Only 6A, 6B and 6C count as authorising an inpatient stay. Whether leave and return forms (7A to 7D) and the 4B extension should be recordable is not decided here.
  2. **Aboriginal and Torres Strait Islander identity (audit M119):** the search record preview shows the identity as recorded ("Aboriginal", "Torres Strait Islander" or "Aboriginal and Torres Strait Islander"), and nothing for "Neither", "Not stated" or no answer. It replaces a fixed "Aboriginal (ATSI)" tag shown for any answer.
  3. **Protected safety tests (audit M131):** for a named list of safety test files, a removed or loosened assertion should fail CI unless the PR says why and Josh approves. This narrows the Prototype Operating Mode's advisory test-deletion guard for those files only. Built when that audit item is run.
  4. **Independent review on safety paths (audit M129):** a PR that changes the engine, access scope, database rules or legal wording gets one review by a different thread before auto-merge. Built when that audit item is run.
  5. **Monthly read-only provider checks (audits M81 to M83):** a standing yes to read-only checks of the live schema, Supabase advisors and plan limits once a month. No writes, setting changes or spending.
  6. **Cultural safety review (audit M122):** the Aboriginal cultural safety review the charter calls mandatory joins the real-data gate, beside D-111 item 8 and D-87.
  7. **Audit numbering:** the master audit list numbers items M1 to M156 and supersedes the 84-item plan. D-111 and issues #1564 to #1577 use the plan's numbers (File A). In the master list, D-111 item 8's gate items 16, 33, 34, 35, 42, 43 and 44 are M65, M3, M60, M61, M62, M63 and M64; its items 52, 55 and 80 are M69, M72 and M85. Write M12 or A12, never a bare number. The full File A to M crosswalk is kept in the master audit list's change log (Claude Doc, "Ward Flow master audit list"), not copied here.
- **Why:** the review found items 1 and 2 as probable defects while reading the code, and items 3 to 7 close gaps that let safety checks weaken quietly or let rulings be misread.
- **Boundary:** synthetic data only. Items 1 and 2 are clinical display rules built in a held PR. Item 5 authorises reads only. Approves no release.

## D-124. Offline saves whose record changed are refused and shown (10 November 2026)

- **Date:** 10 November 2026, about 2:04 PM AWST (06:04 UTC). **Decided by:** Josh, on the decision card in the Ward Flow project thread "Perfect the master audit list": "Refuse and show what changed", while audit M10 (issue #1575) ran. D-123 is claimed by held PR #1591.
- **Decision:** a save made while offline, whose record another desk changed in the meantime, is not applied when the connection returns. The person sees which kind of record changed, at which desk, "while you were offline", and redoes the change if it is still right. Nothing is merged silently, even when the two changes touch different fields. One refused save cancels only the other waiting saves on the same record; unrelated waiting saves still go, each checked by the server.
- **Why:** a save made offline was decided on old information, so a person should look again. This matches how the server already refuses stale edits (409 by revision).
- **Boundary:** synthetic data only. The message still names the record type and desk, never the patient (27 October 2026 rule). Waiting saves stay in memory only (D-18, D-72). Approves no release.

## D-125. Top 10 audit follow-ups approved (10 November 2026)

- **Date:** 10 November 2026, about 4:17 PM AWST (08:17 UTC). **Decided by:** Josh, in the Ward Flow project thread "Perfect the master audit list": "Go ahead with all recommendations", answering the five rulings raised after the Top 10 audits (PR #1593).
- **Decision:**
  1. **Ranked lists (M116, D-71):** the twelve lists that order wards by free or ready beds are brought to Josh in one review with screenshots and one recommendation each. No sort order changes until he rules on that review.
  2. **Accept in principle (M2):** a refusal at save shows the same notice as other refused saves and names the patient on the person's own screen.
  3. **Sign-out during an Undo window (M8):** a voluntary sign-out or role switch first sends the held batch and waits for it; if it fails the person stays signed in and is told. Forced expiry at the session limit still never waits, but its notice says unsent changes were not saved.
  4. **Partial loads (M6):** an "unknown" state for counts is added only once partial data loads can really happen; recorded in the backlog, not built now.
  5. **Service executive report (M113):** the report that stops after the demo's first day is diagnosed and fixed, without widening what any desk can read.
- **Why:** these were the open findings of the Top 10 audits; each recommendation closes a silent-loss or wording gap, or keeps D-71 under owner control.
- **Boundary:** synthetic data only. A shared-board reason still never names the patient (27 October 2026 rule). D-71, D-72 and D-93 are unchanged. Approves no release.

## D-126. Ranked lists: neutral orders approved (10 November 2026)

- **Date:** 10 November 2026, about 5:01 PM AWST (09:01 UTC). **Decided by:** Josh, in the project chat and the Ward Flow project thread "Perfect the master audit list": "Go ahead with all recommendations", answering the ranked-lists review that D-125 item 1 asked for, with lists 9 and 12 kept as they are.
- **Decision:** the lists in the review (numbered as there) that ordered wards by free or ready beds take a neutral order. Every figure stays on screen.
  - List 1: ED wall TV, "Beds ready in" panel: wards with a ready bed, A to Z by ward name.
  - List 2: Handover desktop, Beds by ward: A to Z by ward name within each health service.
  - List 3: Handover phone, Beds tab: the same order as the desktop table.
  - List 4: All wards, Order choice: keep "Service" (the default) and replace "Most ready" and "Fullest" with "A to Z".
  - List 5: All wards, the single "top ward" chip is removed; a "Has ready" filter with the count of wards with a ready bed may take its place.
  - List 6: Statistics map, Beds lens: sites by health service then site name, no rank numbers, and a neutral title.
  - List 7: Statistics map, the site's open link: opens the site's first ward A to Z, or the site's ward list.
  - List 8: Statistics, "Open a unit" finder: A to Z by ward name.
  - List 10: Capacity, Mismatch pop-up: health service then ward name, the fixed order D-71 item 6 and D-110 use for fit lists.
  - List 11: Destination kinds: the fixed order Ward, Community, ED, with no "suggested" flag.
  - List 13: Movements timeline side rail: EDs by health service then name, labelled "Corridors".
- **Kept:** list 9 (Statistics ED finder and the phone ED list keep their current order) and list 12 (New referral, Community team step, catchment team first, because teams are not wards).
- **Why:** a list beside a waiting list that puts the most free beds first reads as "send them here". A fixed order keeps the same information without a ranking.
- **Boundary:** D-71 stands: Ward Flow does not rank or recommend a bed. Synthetic data only. Approves no release.

## D-127. Neutral wording for a community treatment order at arrival (10 November 2026)

- **Later changed (26 December 2026 check):** partly replaced by D-170, D-176 (no form named; ended only when recorded).
- **Date:** 10 November 2026, 5:59 PM AWST (09:59 UTC). **Decided by:** Josh, choosing "Neutral wording" on a decision card in the Ward Flow project thread, after a review question on PR #1591 about D-123 item 1. D-124, D-125 and D-126 are claimed by PR #1593.
- **Decision:** when a person on Form 5A or 5B (a community treatment order) arrives on the ward, screens no longer say the form "ended at arrival". They say "On Form 5A at arrival; Form 6A to record" (or 5B), and short rows say "On this form at arrival". The "Record Form 6A" prompt from D-123 stays. Other forms that move on at arrival (for example 4C) still say "ended at arrival", and any form followed by an inpatient order at examination still says "ended at the examination". The arrival record keeps hiding the form's typed expiry exactly as before.
- **Why:** arrival on the ward does not by itself end a community treatment order, so "ended" overstated the legal position.
- **Boundary:** wording only; no timing, count or prompt changes. Synthetic data only. Approves no release.

## D-128. Final master audit: nine answers (10 November 2026)

- **Later changed (26 December 2026 check):** partly replaced by D-299 (identity check needed before collection).
- **Date:** 10 November 2026 (`2026-11-10`). **Decided by:** Josh, answering yes to all nine questions in the final master audit thread. Numbered D-128 because D-123 to D-127 were taken by PRs #1591 and #1593, merged first.
- **Decision:**
  1. **Legal-form continuation:** only the accepted ward and the coordinator may record a legal-form continuation.
  2. **ED spreadsheet export:** says "Not recorded" when no form exists.
  3. **Handover:** stays non-blocking. The outstanding search, medication chart and legal-form list shows beside the Handover button.
  4. **Transport identity tick:** stays optional while the data is synthetic. It is decided with the clinical sponsor before real data.
  5. **Acting-ward check:** is strict.
  6. **Budget recheck job:** delete the switched-off budget recheck job. The dead-code check refused its script's exports (common names, file under 30 days old), so Josh approved one owner override run on a decision card the same day.
  7. **CodeQL:** add CodeQL code scanning, failing only on new findings (ones a pull request introduces).
  8. **Accessibility:** moderate accessibility findings stay non-blocking; serious and critical still block.
  9. **New features:** none from the proposed list until #1564 to #1577 close.
- **Boundary:** synthetic data only. Changes no signed clinical value or clinical rule, and approves no merge or release.

## D-129. Master audit findings: every recommendation approved (10 November 2026)

- **Date:** 10 November 2026. **Decided by:** Josh, in the "Run the remaining master list audits" thread: "Approve all recommendations" (07:38Z), after the audit swarm's findings. Numbered D-129 because D-121 to D-127 landed from other threads and D-128 is claimed by open PR #1594.
- **Decision:** the audit swarm's recommendations are approved. The fixes follow:
  1. **Clinical, in a held PR:**
     - The triage "Reviewed time" uses Perth time.
     - The Tools bed finder leaves out forensic wards and names the rules it skips.
     - An ended legal form reads the same on the TV, the downtime pack and print, with its full name on the TV (D-93).
     - Typed 8-hour waits read the signed value.
     - The ED "May pass" card drops names, UMRN and "Find a bed", and forecasts carry "From recorded waits and releases. Not a prediction."
     - Occupancy percentages use in-use beds (L1), and a ward with no beds shows "No beds".
  2. **Non-clinical, in this thread's PR:**
     - **Restore:** a restore tells open tabs to reload, and the runbook warns that phone alerts may repeat.
     - **Acknowledge visible:**
       - Its confirm lists each patient with UMRN.
       - It names any refusals.
       - It writes one audit row per alert.
     - **Sign off N** gets a short Undo.
     - **Handover:**
       - For 30 minutes after each handover, the Handover page opens on the handover just held.
       - Printed handover and shift brief say "Not updating since HH:MM" while reads are frozen.
     - **Cover** asks for a reason and appears on the review list.
     - **Error events** carry the request ID, role and screen, and handled server errors are sent.
     - **Migrations** get a 5-second lock timeout.
     - **Uptime check:** it raises a "monitor not set up" issue.
     - **Saves and reconnects:**
       - Queued saves are held and resent on a 429.
       - Saves get a per-account limit.
       - Reconnect reads are spread.
     - **Phone toasts** sit above the floating bar.
     - **Show me** says it's offline instead of leaving the app.
     - **Report-a-problem picture** carries a synthetic marker.
     - **Shared views** say when a non-default threshold is in use.
     - **Chronology CSV** drops the name.
     - **Glossary:** the Help glossary gains 18 abbreviations.
     - **Referrer phone:** the server checks its format.
     - **Seed and tests:**
       - The seed gains the hard cases.
       - Four surviving mutants get tests.
       - The movement diagram follows the engine.
  3. **Other approvals:**
     - **Phone alerts** stay a prompt only (M20 option A).
     - **Handover** has no acceptance step (M19 option A).
     - **Old open tabs** are supported one release back (M33).
     - **Idle lock** stays at 15 minutes until the pilot site's policy is known (M50).
     - **Surge beds and ward renaming** are not prototype features (M36).
     - **Sign-in front door:** switch it on for both sites.
     - **Tier 7:** the plan is approved, starting with change hotspots (M142), the import map (M139) and the mockup check (M149).
- **Boundary:** synthetic data only. Hosted, billable and provider steps still need their own yes: the Railway variable rename, the receipt clean-up secret, Dependabot security updates, the hosted database check, live post-release runs, the penetration test and the TGA adviser. Approves no merge of the held clinical PR and no release.

## D-130. Audit follow-ups: every remaining recommendation approved (10 November 2026)

- **Date:** 10 November 2026. **Decided by:** Josh, in the "Run the remaining master list audits" thread: "Go ahead with all recommendations for things you are able to do" (12:53Z).
- **Decision:**
  1. **Held clinical PR** (labelled `hold`, Josh reviews before merge):
     - The Call sheet and the bed and capacity meeting sheets show initials and UMRN only.
     - The Map counts a ward transfer out as a move, not a discharge.
     - Referral declines and arrivals write an audit row.
     - The unsigned time numbers are signed as they stand today: leave due back within 12 hours, "Referred and not yet seen" after 60 minutes, the 4 and 12 hour statistics bands, the 4 hour bed board referral chip, and the under 18 and 65+ age bands.
     - "Of beds" is renamed "In use", now that it counts pulled beds.
  2. **No change:** the save limit stays at 600 per 5 minutes per account. Toasts already lead with what happened.
  3. **Machine-test mismatches (M26):** listed on one page for Josh to rule on; nothing changes yet.
  4. **Front door:** seen on the public demo on 10 November (demo-code page). No Railway change needed (Josh, 12:07Z).
- **Open:** the glossary meanings of MHERT and SMHMR wait on Josh.
- **Boundary:** approves no merge of the held clinical PR, no hosted step and no release.

## D-131. Hard-case demo data allowed, and the movement diagram follows the engine (10 November 2026)

- **Date:** 10 November 2026. **Decided by:** Josh, in the "Run the remaining master list audits" thread: "Yes go ahead with all recommendations" (14:13Z).
- **Decision:**
  1. **Hard-case demo data:** as Ward Lead, Josh allows `ward-hard-cases-demo.ts` (the M134 synthetic hard-case overlay) to read the patient link, like the earlier seed builders. It is added to the default-deny allowlist with that reason.
  2. **Movement diagram (M26):** every recommendation in [the mismatch list](evidence/2026-11-10-machine-test-mismatches.md) is approved. The engine stays as it is and `machines.json` is corrected to match it (Z1 to Z12).
- **Open:** the glossary meanings of MHERT and SMHMR still wait on Josh.
- **Boundary:** no clinical behaviour change; approves no merge of the held clinical PR and no release.

## D-132. Audit fixes group 1: docs and CI guards (10 November 2026)

- **Date:** 10 November 2026 (`2026-11-10`). **Decided by:** Josh, in the Ward Flow project thread "Fix confirmed 10 Nov audit issues": he picked the confirmed audit items to fix, chose three PRs (docs and CI, app and backend, held clinical), and said "go ahead" for group 1.
- **Decision:**
  1. Group 1 fixes the stale STATUS asks, the merge-queue comments, docs-only PRs skipping tests that read those docs, the bundle secret patterns, the CSRF forwarded-host trust, the testing guide counts, go/no-go row C3, guard scripts with no CI caller, and the runbook and desk guide freshness (blocking for those pages).
  2. Coding agents (Claude, Cursor, Codex) are added to the bot-author policy as a **warning tier**: an agent-authored change to a sensitive path is reported, not failed, until a separate agent identity and an owner review exist (item 3). The tier is advisory only: commit author names and emails are self-declared, so it is not an access control. Workflows, CI scripts and the protected-test list become sensitive paths; a Dependabot commit that only changes workflow `uses:` pins stays allowed, so action security updates still merge.
  3. **Later the same day (17:16 UTC), Josh answered "Yes to all recommendations"** to the open questions in that thread: the demo script is rewritten from the current app in this PR; the 5 KB phone limit allowance (D-82) stays, and red mains are fixed by trimming pages for headroom, not by a never-raise rule; the merge queue stays off (D-107); a separate agent identity with a required owner review becomes a gate before real data, not a change now; and one read-only pass of hosted settings (rulesets, bypass actors, the coordinator end date, main's green rate) is allowed.
- **Why:** these were the confirmed, low-risk audit findings; failing agent commits now would block almost every engine or legal PR, because no approval route exists yet.
- **Boundary:** synthetic data only. No clinical rule, signed value or release changes. D-82 (5 KB phone limit raises) and D-107 (no merge queue) stand.

## D-133. Batch 1 (ED and referral flow): three answers (10 November 2026)

- **Later changed (26 December 2026 check):** partly replaced by D-141 (heads-up also shows the UMRN).
- **Date:** 10 November 2026, 17:02 UTC (1:02 AM AWST on 11 November). **Decided by:** Josh, on three decision cards in the Ward Flow project thread "Build ED and referral flow features", after asking at 17:00 UTC for Batches 1 and 2 of the feature build plan (Claude Doc "Ward Flow feature build plan: 27 chosen items") to begin. That request is his go-ahead for these items despite D-128 item 9. D-140 is in this PR.
- **Decision:**
  1. **Escalation call outcomes (item 3):** a shared record everyone can see (Agreed a plan, No bed, No answer, Left a message), not a browser-only log like the Tools call log.
  2. **Referral not opened yet (item 16):** a sent referral that no ward has opened shows "Not opened yet" after 30 minutes. Signed into clinical-values.md.
  3. **Home team heads-up (item 46):** an open community team episode's team is told the ED name and arrival time only, and nothing for closed episodes. No reason, diagnosis, risk or free text.
- **Why:** item 3 exists to show that escalation was done, which a browser-only log can't; 30 minutes lets a busy ward look before chasing; the home team already holds the open episode.
- **Boundary:** synthetic data only. Item 46 with real data still needs the D-87 privacy review. Approves no merge or release. D-74 still applies to anything drawn.

## D-134. Ward arrival and beds batch: how to hold, advocate line, night list and the feature freeze (10 November 2026)

- **Date:** 10 November 2026, about 1:02 AM to 1:08 AM AWST on 11 November (17:02 to 17:08 UTC on 10 November). **Decided by:** Josh, on two decision cards in the Ward Flow project thread "Build ward arrival and bed features", then "Yes to all recommendations please" to the thread's numbered questions. Numbered D-134 because the numbers before it were taken first. D-133 is claimed by open PR #1606.
- **Decision:**
  1. **Held split:** items 6 (bed closure review time), 7 (plan staffing for an arrival), 13 (overnight intake window) and 18 (left the ward, waiting for transport) go in one PR that may merge once green. Items 4 (young person on an adult ward) and 15 (interpreter, Aboriginal liaison and advocate lines at arrival) go in a second PR with the `hold` label until Josh signs them off.
  2. **Advocate line (item 15):** "Mental Health Advocacy Service told" shows on the arrival checklist for every patient the app already treats as detained, the same group the existing support and advocacy notification checklist covers, and reuses that record.
  3. **Item 4:** nothing is built until Josh gives the legal duty and the exact notice wording.
  4. **Night list (item 13):** a "Tonight's intake windows" card on the Capacity page, beside "Closed beds past review", in the neutral service-then-name order (D-126).
  5. **Feature freeze:** Josh's instruction to begin the feature batches replaces D-128 item 9 for the 27 items he chose on 10 November. Other features stay frozen until #1564 to #1577 close.
  6. **Design review first:** Josh approves the batch's design review page before its PR is opened (D-74, D-107).
- **Addendum, 11 November 2026, about 10:19 AM AWST (02:19 UTC):** Josh wrote "Go ahead with all recommendations now for me" in the project thread "Perfect the ranked feature list", and the same words two minutes later in this batch's thread "Build ward arrival and bed features". They answer this batch's two open cards with their recommended options, and the item 4 design that thread drew:

  7. **Design approval:** the review page for items 6, 7, 13 and 18 is approved as drawn (version 3: "Has their transport come?" is two buttons, not a drop-down).
  8. **ED may record the advocate line (item 15):** ED can record "Mental Health Advocacy Service told" on an accepted move of a detained patient before arrival. The ward sees it and can change it after arrival. It uses the one existing advocacy record.
  9. **Item 4 wording and behaviour (replaces item 3):** the patient card of a patient under 18 on a ward that is not a youth ward shows "Under 18 on an adult ward. Check the Mental Health Act 2014 requirements for a child on an adult ward, including notifying the Chief Psychiatrist." It shows automatically from the date of birth and the ward type. It has one optional typed field, "Chief Psychiatrist notified at", never pre-filled (D-93). Once a time is entered it stays visible but goes quiet. It goes away at 18 or on a move to a youth ward. It never blocks a bed offer and never pre-selects anything. It quotes no section number or time limit, because neither has been verified. It stays in the held PR.

- **Addendum, 11 November 2026, about 11:05 to 11:24 AM AWST (03:05 to 03:24 UTC):** Josh wrote "I approve all your recommendations" in this batch's thread, then "I sign off on everything here" to the project's PR summary, which listed the held PR #1609 as waiting on his sign-off.

  10. **Held items signed off:** items 4 and 15 (#1609) are signed off, so its `hold` label comes off and it may merge once green.
  11. **Legal wording check:** the legal language check lets through only his exact item 4 sentence ("check the Mental Health Act 2014 requirements for a child on an adult ward"). It tells staff to check the Act rather than claiming authority. "2014" stays in the notice.

- **Boundary:** synthetic data only. Information and prompts only: nothing ranks or recommends a ward or bed (D-71), and no clinical value changes. Approves no merge or release.

## D-135. Batch 4, outages and pilot control: pack age and plan answers (10 November 2026)

- **Date:** 10 November 2026 (`2026-11-10`). **Decided by:** Josh, choosing "Older than 24 hours" on a decision card in the Batch 4 thread (17:04 UTC), and saying "Go ahead with all your recommendations" for the feature build plan in the project chat (17:04 UTC). D-132 is claimed by open PR #1601. D-133 is claimed by open PR #1606 (Batch 1). D-134 is claimed by open PR #1608 (Batch 2).
- **Decision:**
  1. **Outage pack age (item 24):** a ward's downtime pack counts as old once its last print or PDF save is more than 24 hours ago (`PACK_OLD_AFTER_MINUTES`, clinical-values.md). The server keeps only the time and ward of each print, never the pack.
  2. **Site switch-off (item 20):** a fixed allow-list says which features can be switched off at one site. Safety notices, legal times, ruling guards, role access, the AWOL bed hold review, ward closure and the demo reset can never be switched off.
  3. **Catch-up after an outage (item 25):** a prompt only. It starts when the coordinator types "We were down from __ to __", nothing is filled in or guessed from the device, and a ward is caught up only when it confirms "Beds still correct" after the outage ended.
- **Boundary:** the screens for items 20, 24 and 25 wait for Josh's approval of the Batch 4 design review (D-74). Until he rules on D-80, only the statewide coordinator can switch a site feature. Synthetic data only. Approves no merge or release.

## D-136. Feature batch 3 (shift change and follow-up): two signed values (10 November 2026)

- **Date:** 10 November 2026 (`2026-11-10`). **Decided by:** Josh, on two decision cards in the batch 3 build thread, and "Go ahead with all your recommendations" on the feature build plan the same day. Numbered D-136 by the coordinator's allocation. D-133 is claimed by PR #1606. D-134 is claimed by PR #1608. D-135 is claimed by PR #1603.
- **Decision:**
  1. **Diversion return (item 28):** a person offered an alternative to admission (D-110) who returns to ED within 7 days prompts the team that took them to review. Signed as `diversionReturnReview`.
  2. **End-of-shift handover (item 21):** the handover page lists your own open work, with "Hand to", once the shift has 30 minutes or less to run. Signed as `handoverOwnWorkLead`.
  3. **Batch scope:** batch 3 builds items 11, 12, 21, 22, 23 and 28 of the feature build plan. Josh's go-ahead on the plan, given after D-128 item 9, starts these features while #1564 to #1577 are still open.
  4. **Design approved (11 November 2026):** the batch 3 design review page (six screens, D-74) is approved as built, by Josh's "go ahead with all your recommendations" relayed to this thread.
  5. **D-14 allowlist (11 November 2026):** `community/diversion-return-review.ts` joins the patient-link allowlist. It compares ids only, for one referral this team took and a later ED request, and shows the team that person's link and two times.
  6. **Item 21 placement (11 November 2026):** the "Your open work" list sits at the top of the Handover page.
- **Boundary:** synthetic data only. Both values are prompts: neither blocks sign-out, ranks a person or judges the alternative. Approves no merge or release.

## D-137. Feature build batch 5: count leak first, TV change mark and QR library (10 November 2026)

- **Later changed (26 December 2026 check):** partly replaced by D-375 (Night view removed).
- **Date:** 10 November 2026, 1:05 AM AWST on 11 November (17:05 UTC on 10 November). **Decided by:** Josh, choosing the recommended option on three decision cards in the "Build counts, screens and print" project thread, and writing "Go ahead with all your recommendations and disregard anything you cannot do" in the feature list thread (17:04 UTC) for the build plan's twelve questions. Numbered D-137 because the numbers before it were taken first. D-132 is claimed by PR #1601. D-133 is claimed by PR #1606. D-134 is claimed by PR #1608. D-135 is claimed by PR #1603. D-136 is claimed by PR #1605.
- **Decision:**
  1. **Count leak (plan question 1, item 1):** fixed first, before item 5. The server holds the page whenever it cannot be sure of the desk: only a browser that has said its desk is the whole-network coordinator's (cookie value `0`) gets the server's page. This changes H-0111 for a fresh device, which now sees a short loading page before its first page.
  2. **TV change mark (plan question 9, item 43):** "Changed 14:32" shows on a ward or bed meeting TV tile for 15 minutes after its figure changes. Signed for the prototype by Josh as `tvChangeMark` in clinical-values.md.
  3. **QR code library (plan question 11, item 42):** one small, well-known QR code library may be added as a dependency, loaded only where the desk QR code is drawn.
  4. **Design approval and review answers (11 November 2026, 10:20 AM AWST, 02:20 UTC):** Josh chose "Approve all, with your answers" on the batch 5 approval card and wrote "Go ahead with all recommendations now for me." That approves the drawn parts on the batch's design review page (D-74) and these answers:
     - No names in executive or statistics (aggregate) views at any count: a tapped count of people there lists nobody and says "Names are not listed in this view."
     - The patient or carer page shows the receiving ward's mock nurses' station number from the on-call directory as "Ward phone".
     - The patient or carer page wording stays marked as draft until consumer, carer and cultural review.
     - The Night view's ready-bed heading reads "Beds ready now".
     - This batch may change three files that held PR #1599 also changes (`bed-meeting-tv.tsx`, `ward-clinical-values.ts`, `ward-clinical-value-notes.ts`); this batch fixes any conflict.
- **Note:** D-128 item 9 said no new features until #1564 to #1577 close. This batch builds because Josh chose the 27 items and asked for the batches to start on 10 November 2026; Josh may say otherwise on the PR.
- **Boundary:** synthetic data only. Design approval for the drawn parts stays with the batch's design review page (D-74). Approves no merge or release.

## D-138. Phone alert urgency by kind (10 November 2026)

- **Date:** 10 November 2026 (`2026-11-10`). **Decided by:** Josh, picking item 23 of the audit fix build plan (Ward Flow project thread "Fix audit app and backend issues", audit fix group 2), which counts as his yes to audit decision 20. Numbered D-138 because D-132 to D-137 belong to other threads. D-133 is claimed by open PR #1606. D-135 is claimed by open PR #1603, and D-136 is claimed by open PR #1605, and D-137 is claimed by open PR #1607. On 11 November 2026 Josh told every thread to go ahead with its recommendations, which approved the Settings line as drawn in the design review.
- **Decision:** act-now phone alerts stay high urgency and buzz again when replaced. Jobs and team alerts go out at normal urgency and replace their earlier alert quietly. Settings shows when this device last received an alert, from the time only (never the alert's words).
- **Boundary:** synthetic data only. Changes no signed clinical value or clinical rule, and approves no merge or release.

## D-139. Phone Statistics ward list A to Z, and leave return times as typed (10 November 2026)

- **Date:** 10 November 2026 (`2026-11-10`), about 1:08 AM AWST on 11 November (17:08 UTC). **Decided by:** Josh, in the Ward Flow project. Item 1: launching audit fix group 3 ("Also launch group 2 and group 3 please"), which counts as his yes to audit decision 4. Item 2: choosing "Yes, typed time only" on a decision card in the thread "Fix held clinical audit items", and "Yes to all recommendations please" in the project chat. D-135 is claimed by open PR #1603. D-136 is claimed by open PR #1605. D-133 is claimed by open PR #1606. D-137 is claimed by open PR #1607. D-134 is claimed by open PR #1608.
- **Decision:**
  1. **Phone Statistics, "By ward" list** (audit fix list item 9): A to Z by ward name, with every count kept. It extends D-126 to a list that review did not cover. The "By hospital" list is unchanged.
  2. **Leave return times** (item 26, audit A1-06): leave and medical trip return times follow D-93. They show only as the time the ward typed ("Due back 15:40 tomorrow", "Typed by the ward"), and once that time has gone by, "That time has passed" with the warning colour. Nothing is worked out from it: no "Overdue by 2h" or "In 3h" on the Patient page status card, and the Patient summary's second figure reads "Passed" or "Not yet" under "Typed time" instead of "Overdue 2h" or "From now 3h". `tests/ward-legal-as-typed-guard.test.ts` fails if a duration formatter takes a leave return time again.
- **Unchanged:** the time absent without leave still shows as a running figure, because it counts from when the absence was recorded, not from a typed return time. Leave lists still order by return time.
- **Why:** a list that puts the most ready beds first reads as "send them here" (D-126). A return time comes from the leave form, which staff read against paper; a running figure beside it is a second, unchecked number, the reason D-93 exists.
- **Boundary:** D-71 and D-93 stand. Order and wording only; no figure, clinical value or rule changes. Synthetic data only. Approves no merge or release.

## D-140. Feature list adopted, and Wave 1 begins (10 November 2026)

- **Later changed (26 December 2026 check):** item 3 wording given in D-134.
- **Date:** 10 November 2026, 10:09 PM AWST (14:09 UTC). **Decided by:** Josh, in the Ward Flow project thread "Perfect the ranked feature list": "Go ahead with all your recommendations", answering the six questions in the reviewed feature list (Claude Doc "Ward Flow feature list: reviewed and re-ranked", 10 November 2026). Numbered D-140 because D-132 to D-139 were taken first; D-133 is in the same PR. D-134 is claimed by open PR #1608. D-135 is claimed by open PR #1603. D-136 is claimed by open PR #1605. D-137 is claimed by open PR #1607. D-139 is claimed by open PR #1600.
- **Decision:**
  1. **Working list:** the reviewed list (39 build items in four waves, pilot items P1 to P3, ruling items R1 to R6) replaces the order in the 10 November feature handover. Each item is re-checked against `main` before it is built.
  2. **Two-point ID:** rows, cards and toasts on signed-in screens show age and sex as recorded and the full UMRN beside the full name, the same UMRN format as D-113, and mark same-name clashes on a list. Never on the wall TV. Built in a held PR, after PR #1599.
  3. **A person under 18 placed on an adult ward:** treated as clinical. Nothing is built until Josh gives the legal duty and wording.
  4. **Left the ward, waiting for transport:** the bed counts as Ready as soon as the ward marks the person gone. There is no cleaning step; "Bed cleaned tap" stays on the do-not-build list.
  5. **Wave 1:** items 1 to 7 are built in one thread, starting with the role-scope count leak (item 1); items 2 and 4 go in that thread's one held PR.
  6. **Bed round:** wards stay in the fixed order (D-126); wards that have not answered "Please confirm your beds" get a tag and a filter, and are not moved to the top.
- **Why:** the code check found several listed items already built, and six needed changes to stay within D-71, D-113, D-126 and the do-not-build list.
- **Boundary:** synthetic data only. Changes no signed clinical value; approves no release. D-74 still applies to anything drawn.

## D-141. Batch 1 (ED and referral flow) design approved, with eleven answers (11 November 2026)

- **Date:** 11 November 2026, 02:19 UTC (10:19 AM AWST). **Decided by:** Josh, in the Ward Flow project thread "Build ED and referral flow features": "Approve all your recommendations", answering the eleven questions on the Batch 1 design review page (artifact "Batch 1 design review", v1). D-133 and D-140 are in the same PR.
- **Decision:**
  1. **Design:** Batch 1 (items 3, 9, 10, 16, 26, 27 and 46) is approved as built (D-74).
  2. **New features:** Josh's request to begin Batches 1 and 2 (10 November, 17:00 UTC) overrides D-128 item 9 for Batch 1.
  3. **Who to call:** desktop and tablet only; phone shows no wait step, so it has no link.
  4. **Step 1 contact:** the service bed coordinator, as one contact, rather than each ward's nurse in charge.
  5. **Escalation record:** keeps only the latest call outcome for each step.
  6. **Privacy guard:** D-133 covers the home team heads-up's one extra reader of the patient link in the D-14 guard.
  7. **Open episode:** the patient record's community list stands in for a stored community episode until one exists.
  8. **Demo seed:** one unopened referral to a named ward and one with a ward's ask are added, so items 10 and 16 show without set-up.
  9. **Brought by:** a new ED arrival can be marked "Brought by: Police" or "Ambulance", nothing pre-selected, so crew times can be recorded for it.
  10. **Crews line on Home:** one total line across departments, not one per department tile.
  11. **Heads-up identity:** the home team heads-up shows the UMRN, and still no name, reason, diagnosis, risk or free text.
- **Also fixed:** the white strip between the ED board's hero and its Board tabs (Josh's screenshot, 11 November 2026).
- **Boundary:** synthetic data only. Changes no signed clinical value. Item 46 with real data still needs the D-87 privacy review. Approves no release.

## D-142. Batch 4: design review and all twelve answers approved, D-80 amended for site features (11 November 2026)

- **Date:** 11 November 2026 (`2026-11-11`). **Decided by:** Josh, writing "Go ahead with all recommendations now for me." in the Batch 4 thread (02:21 UTC), and confirming in the project chat that every thread should go ahead with all its recommendations (02:22 UTC). D-136 is claimed by open PR #1605, D-138 is claimed by open PR #1604 and D-139 is claimed by open PR #1600. D-140 and D-141 are claimed by open PR #1606 (Batch 1). D-137 is claimed by open PR #1607 (Batch 5).
- **Decision:**
  1. **Design review (D-74):** the Batch 4 screens are built as drawn in the review page.
  2. **Site switch-off (item 20):** the allow-list holds five features (bed meeting TV, Top 25 criteria-led discharge, referral opened receipts, referral information needs and Help ask). The card "Features at this site" sits in the access admin's Access tab. One tap switches a feature, with Undo.
  3. **D-80 amended:** the access admin may switch site features as well as the statewide coordinator. Protected features still cannot be switched off by anyone.
  4. **Pack age (item 24):** the old-pack list lives on the Downtime screen, with a pointer on Home. A ward that has never printed is listed as old. Print times may sit in the device's cleaned copy of the state.
  5. **Catch-up (item 25):** the outage start is a blank Today or Yesterday choice. Each bed not confirmed since the outage shows "Not confirmed since the outage" in full. Catch-up starts only after the coordinator records the outage, and only the ward's own confirm counts.
- **Later the same day (04:13 UTC):** Josh chose "Mark ready now" on a decision card, so this PR was marked ready past the five-PR cap.
- **Boundary:** synthetic data only. Approves the screens and the D-80 amendment only; no release.

## D-143. MHERT is MHERL in the glossary; SMHMR deferred (11 November 2026)

- **Later changed (26 December 2026 check):** SMHMR settled by D-176.
- **Date:** 11 November 2026, 10:45 AM AWST (02:45 UTC). **Decided by:** Josh, in the Ward Flow project thread "Run the remaining master list audits": "MHERL (mental health emergency response line) and defer SMHMR as I don't know what that is", answering the D-131 open item. D-139 is claimed by open PR #1600. D-140 is claimed by open PR #1606. D-141 is claimed by open PR #1606. D-142 is claimed by open PR #1603.
- **Decision:**
  1. **MHERT:** the term is MHERL, the Mental Health Emergency Response Line, which the glossary already lists. The MHERT glossary entry is removed, and the two synthetic community demo lines now read "MHERL / WA Police co-response".
  2. **SMHMR:** its meaning is deferred. The existing glossary wording stays until Josh confirms it.
- **Boundary:** wording only; no clinical behaviour change.

## D-144. Chip rows move only sideways on a phone (11 November 2026)

- **Later changed (26 December 2026 check):** partly replaced by D-159 (a swipe on a chip row scrolls the page).
- **Date:** 11 November 2026 (`2026-11-11`). **Decided by:** Josh, on a decision card in the Ward Flow project thread "Stop chip rows dragging up and down", choosing "Lock rows to sideways only" over measuring on his iPhone first. Numbered D-144 because D-133 to D-143 belong to other threads. D-140 is claimed by open PR #1606, and D-141 is claimed by open PR #1606. D-142 is claimed by open PR #1603.
- **Decision:** on a phone, the page-top quick-link chip rows, the Home quick bar, the shared phone chip row and Home's "Waiting in ED" strip take `touch-action: pan-x`. A finger on one of these rows can only move it sideways. The accepted trade-off is that a vertical swipe starting on one of these rows does not scroll the page. Reason: iPhone still slid the rows up and down after three layout fixes (#1596, #1602, #1610), and the cause could not be reproduced off the device.
- **Boundary:** presentation only, synthetic data. Changes no clinical value or rule, and approves no merge or release.

## D-145. Repository review: fixes, features and code health approved (11 November 2026)

- **Date:** 11 November 2026 (`2026-11-11`). **Decided by:** Josh, in the Ward Flow project thread "Review repository for issues and new features": "Go ahead with all these recommendations please" (03:55 UTC), answering the review doc "Ward Flow repository review, 11 November 2026". Numbered D-145 because D-133 to D-144 belong to other threads. D-139 is claimed by open PR #1600, D-140 is claimed by open PR #1606, D-141 is claimed by open PR #1606, D-142 is claimed by open PR #1603, D-143 is claimed by open PR #1612, and D-144 is claimed by open PR #1617.
- **Decision:**
  1. **Clinical display fixes, one held PR:** a ward's expected occupancy no longer counts a patient twice when they hold a named bed and also have a booked planned admission to that ward; an ended legal form says it ended and gives the expiry only as it was typed; the ED screen flags a long wait at 24 hours or more, like every other screen.
  2. **Non-clinical fixes:** one lapse check for pull holds, staff requests keep the shift the person chose, one reader for typed times, one length-of-stay calculation, a demo code shorter than 12 characters counts as no code (added after PR #1615 merged; spaces and dashes not counted), and a demo pass stops working when the code changes. Two lines added to the real-data go/no-go list (record ids never built from UMRNs; a check of the push library).
  3. **Features that finish existing screens** (not covered by the D-128 item 9 pause): Leave page links, print and entry point; Help for pages that had none; print and spreadsheet export on Legal forms and Movements. Triage risk reviews due waits until #1564 to #1577 close and needs its own clinical sign-off.
  4. **Code health:** the file line cap counts code lines, not comments or blank lines; one shared CI setup step; shared helpers for the forked side rail; reasons or fixes for unexplained React hook rule switch-offs; patch-level dependency updates.
  5. **Josh's own action:** turn off Supabase open sign-up before real data. Done 14 November 2026 (see D-173).
- **Screens approved (11 November 2026, 05:46 UTC):** after the design review page "Leave and export review", Josh chose "Yes, add them" on the decision card. This approves the item 3 screens and two new patterns: an icon-only Print button on phones, and the Export status line hidden until it has something to say (this affects every list with Export).
- **Clinical sign-off (11 November 2026, 05:51 UTC):** Josh wrote "I approve all of them to remove labels" in the thread "Get all open PRs merged", approving the item 1 fixes in PR #1621 as built, including the Legal forms wording "Form ended; expiry as typed was HH:MM".
- **Why:** findings from the 11 November review, each checked against source; the clinical items were display bugs, not changes to signed values.
- **Boundary:** synthetic data only. Changes no signed clinical value; clinical items merge only after Josh checks the held PR. Approves no release.

## D-146. Performance audit fixes and the phone speed target (11 November 2026)

- **Date:** 11 November 2026 (`2026-11-11`). **Decided by:** Josh, in the Ward Flow project thread "Audit Ward Flow performance" ("Go ahead with all the issues and fixes for all the findings please", 03:55 UTC), approving every recommendation in the performance audit report. Numbered D-146 because D-139 to D-144 are claimed by open PRs #1600, #1606, #1603, #1612 and #1617, and D-145 is claimed by open PR #1623 (the repository review thread).
- **Decision:** build the audit's fixes for screen redraws, phone first-load size, database round trips, indexes and CI time in one PR. The phone speed target (M84) is: a screen usable within 3 seconds, with under 0.3 seconds of main-thread blocking after first paint, on a mid-range phone over 4G (measured as Chromium at 4 times CPU slowdown). CI unit shards may start after the static checks instead of after the production build, replacing the 4 November "cheap first" ordering for that one job. Read-only GitHub reads of CI run times, and the D-111 shift-change load test against a hosted synthetic database, are approved. The triage "days since discharge" Perth-date finding needs no change: PR #1599 (D-129) already counts it on the Perth clock. Data retention stays with the existing BE-008 register item; this ruling sets no retention period.
- **Boundary:** synthetic data only. Changes no signed clinical value or clinical rule, and approves no merge into `main`, release or migration on a hosted database beyond the normal PR flow.

## D-147. Demo-code tries keep per-address keying until a trusted proxy is set (11 November 2026)

- **Date:** 11 November 2026, 2:37 PM AWST (06:37 UTC). **Decided by:** Josh, on a decision card in the Ward Flow project thread "Get all open PRs merged", choosing "Add a safe fallback, then merge" for PR #1615 (A4-02). Numbered D-147 because D-145 and D-146 belong to other threads. D-145 is claimed by open PR #1623. D-146 is claimed by open PR #1624.
- **Decision:** while `WARD_TRUSTED_PROXY_ADDRESSES` names no proxy on the Next service, the front door's demo-code try limit keeps keying on the edge's `X-Real-IP`, else the last `X-Forwarded-For` hop, as it did before A4-02. Once it names a proxy (or `*`), A4-02's trusted-proxy rule applies. Reason: the Next session route has no socket address, so the strict rule alone would put every caller in one shared bucket, and ten wrong tries from anyone in ten minutes would refuse every presenter.
- **Boundary:** no Railway or environment change; setting `WARD_TRUSTED_PROXY_ADDRESSES` stays a separate, approved provider action. The fallback logs nothing. Synthetic data only; changes no clinical value or rule, and approves no release.

## D-148. Closing a bed stays one tap, and its toast offers a reason (11 November 2026)

- **Date:** 11 November 2026. **Decided by:** Josh, approving every recommendation in the "Ward Flow live audit: verified findings and fix plan" (decision item 4) after fact-checking: "Go ahead with all recommendations after fact checking please". Numbered D-148 because D-145 is claimed by open PR #1623. D-146 is claimed by open PR #1624. D-147 is claimed by open PR #1615.
- **Decision:** "Close this bed" in the bed drawer still saves on one tap with Undo (the 26 October fast-workflow choice). No confirm step is added. Its toast now offers "Add a reason", a kit menu of the existing ward closure reasons (`WARD_CLOSURE_REASONS`). Choosing one undoes the close and closes the bed again with that reason, so the reason is chosen, never typed, and the audit trail keeps both steps (the bed's History shows the closure with its reason).
- **Why:** the live audit found closures with no reason; a reason helps the bed meeting without slowing the close.
- **Boundary:** synthetic data only. No engine rule changes: `SET_BED_CLOSED` already took an optional reason.

## D-149. A record whose only links are withdrawn referrals can be archived (11 November 2026)

- **Date:** 11 November 2026. **Decided by:** Josh, approving decision item 9 of the live audit fix plan, as for D-148. This gives the 26 October rule (#816: "archive only, coordinator only, for records added in error") its D-number.
- **Decision:**
  1. Archiving stays coordinator only, for a record added in error, and still never destroys anything.
  2. A record can now be archived when the only things naming it are front-door referrals that nobody answered (every destination withdrawn by the referrer or cancelled), audit rows, and Undo records older than the Undo window. Any journey, stay, form, bed record, answered or open referral, or fact recorded on the person still keeps the record. The withdrawn referral stays in the history but no longer links to the archived record.
  3. The coordinator's "Record added in error" card no longer hides when archive is not available. It says why in one line.
- **Why:** the live audit's test patient could never be archived because a withdrawn referral and record-view audit rows named it, so test and mistaken records stayed on the board for good.
- **Boundary:** synthetic data only. Archiving the live audit's test patient and the old TEST-Helper4 records is a live write that waits for Josh's yes after release.
- **Done (14 November 2026):** on the live signed-in site, PT-A06 (ZZAUDIT-1111) and both TEST-Helper4 records (UMTEST4001 and TESTH4001) were archived as "Test record" with the app's own archive control.
- **Note (11 November 2026, 15:34 UTC):** Josh approved, on a decision card in the Ward Flow project thread for PR #1626, adding `ward-patient-archive-reducer.ts` to the D-14 patient-link allowlist (60 to 61 files). The archive step reads `referral.patientId` only to unlink that one record's withdrawn front-door referrals; it reads no other referral and shows nothing.

## D-150. The signed-in site runs on real Perth time (11 November 2026)

- **Date:** 11 November 2026. **Decided by:** Josh, approving decision item 5 of the live audit fix plan, as for D-148.
- **Decision:** the shared world's clock is the real minutes since its day zero (a Perth midnight). A new world's seed is re-anchored onto that time, as the public demo already does (`ward-reanchor.ts`). The scripted clock that starts at 10:42 stays on the public demo only, and the advance-clock controls are hidden on the signed-in site.
- **Why:** the shared clock started at 10:42 whenever the world was made, so the board, labelled AWST, ran about 48 minutes fast all day.
- **Note:** an existing shared world's clock steps back once by that gap when this is released, so steps recorded in the last 48 minutes before the release briefly read as a little in the future.
- **Boundary:** synthetic data only. No clinical rule or signed value changes.

## D-151. A bed tile says when a change is waiting to save (11 November 2026)

- **Date:** 11 November 2026. **Decided by:** Josh, approving decision item 3 of the live audit fix plan, as for D-148.
- **Decision:** the privacy rule stands (D-18, D-72, D-124): a save waiting on the signed-in site is held in this page's memory only, never on the device. The ward bed tile now says "Waiting to save" while a save for that bed is waiting. The browser's warning before the page closes or reloads with a save waiting was already in place (since 23 October), so it is unchanged.
- **Why:** the live audit closed a bed offline and the tile still read "Ready", with nothing on it to say the change had not gone.
- **Boundary:** presentation only, synthetic data. Nothing new is stored on the device.

## D-152. Returned to ED prompt sees every return in shared mode (11 November 2026)

- **Date:** 11 November 2026 (`2026-11-11`). **Decided by:** Josh, "Yes go ahead with all recommendations" in the Ward Flow project thread "Show every ED return in shared mode", approving the follow-up the batch 3 thread recorded on PR #1605. Numbered D-152 because D-145 to D-151 belong to other threads. D-145 is claimed by open PR #1623. D-146 is claimed by open PR #1624. D-148 is claimed by open PR #1626. D-149 is claimed by open PR #1626. D-150 is claimed by open PR #1626. D-151 is claimed by open PR #1626.
- **Decision:** the item 28 "Please review: returned to ED" prompt (D-136 item 1) now sees a return in shared mode even when the later ED request is not in the community desk's copy. When the server cuts a community team desk's copy (`scopeWardFlowState`), it finds that team's returns in the whole workspace and sends `diversionReturns`: for each one, the id of a referral the desk is already sent and the time back in ED. The browser rebuilds the prompt from its own copy of that referral, so the desk learns one time and nothing else.
- **Role access, kept narrow:** only a community desk scoped to one team receives `diversionReturns`, and only for referrals it took and is already sent. Ward, ED, officer, admin, executive and service coordinator copies never carry them. A statewide coordinator already holds the whole workspace. The record names no ED, movement or person, carries no typed text, and the reducer never writes it. A shared copy whose return names a referral the desk was not sent fails the shared-state check.
- **D-14:** no new patient-link reader. The match still runs in `community/diversion-return-review.ts`, which D-136 item 5 allows.
- **Boundary:** synthetic data only. A review prompt only, as D-136. Changes no signed clinical value or rule, and approves no merge or release.

## D-153. Keep the drawn-time settle check, and defer a separate agent GitHub identity (11 November 2026)

- **Date:** 11 November 2026, 11:41 PM AWST (15:41 UTC). **Decided by:** Josh, "Yes to all recommendations" in the Ward Flow project chat, answering the coordinator's list of five open questions. Two of those answers are rulings and are recorded here. The community desk ED heads-up answer is still unclear and will be recorded separately. The uptime monitor secrets and the GitHub and Railway settings are tasks for Josh, not rulings.
- **Decision:**
  1. **Phone release gate settle check:** the shared helper `waitForAccessibleReadiness` (`tests/helpers/ward-release-gate.ts`, changed in PR #1607) stays as it is. It counts a 100 ms tick against its 5-second settle budget only when the browser drew a frame in that tick, or while fonts load. A cold WebKit page held by D-137 can pause drawing after its first frame. Finite motion, or geometry that keeps changing while the browser draws, still fails after 5 seconds, and the test timeout still bounds a renderer that never recovers. The helper ignores infinite animations and the running Undo availability bar, so those can carry on while the page settles.
  2. **A9-01, a separate GitHub identity for the agents:** deferred until after the pilot. Agents keep publishing as they do now.
- **Boundary:** synthetic data only. Changes no clinical value or rule, weakens no release gate check, and approves no merge, release or settings change.

## D-154. The community desk's ED heads-up reads a narrow scoped list (11 November 2026)

- **Date:** 11 November 2026 (`2026-11-11`). **Decided by:** Josh, choosing "Yes, in a follow-up PR" on a decision card in the Ward Flow project thread "Batch 1: ED and referral flow", then "Yes I approve" in the project chat (15:43 UTC) when asked again whether to build it. Numbered D-154 because D-153 belongs to the counts thread's docs PR and D-145 to D-152 belong to other threads.
- **Decision:** the item 46 "Your patients in ED" card (D-133, D-141) now works on a community team desk. That desk's movements hold only the journeys its own referrals touch, so the card was empty there. When `scopeWorkspace` cuts a community team desk's view, it now finds that team's open-episode patients who are in an ED in the whole workspace, and adds `communityEdArrivals` beside the scoped records. The card reads that list on a community desk and its own movements anywhere else.
- **Role access, kept narrow:** each item is the UMRN, the ED's name and the time the stay was recorded, keyed by the journey id, and nothing else. The ED journey and the person's record stay out of the desk's movements and patients. Only a community desk scoped to one team gets the list; every other desk's view has none.
- **Episode list:** the mock-up community episodes' team and status moved to `patients/community-episode-teams.ts`, the one place they are typed. The patient record mock-ups spread them in. That keeps the record mock-ups out of the shared access code.
- **Not covered:** shared mode. A shared community desk's copy comes from the server's `scopeWardFlowState`, which does not send this list yet, so the card stays empty there, as before. Sending it the way D-152 sends `diversionReturns` is a separate change.
- **Boundary:** synthetic data only. Display only. No event, stored field or signed clinical value changes, and this approves no merge or release.

## D-155. Check the live clock offset before clearing it (11 November 2026)

- **Date:** 11 November 2026 (`2026-11-11`). **Decided by:** Josh, "Go ahead with all recommendations" in the Ward Flow project thread for PRs #1622, #1623 and #1626, choosing the recommended option on the decision card about the live world's clock offset. Numbered D-155 because D-153 and D-154 belong to other threads, and both are recorded above (PR #1630 and PR #1632).
- **Decision:** D-150 keeps `clockOffsetMinutes` on purpose, because test servers use it to move the clock. After this PR is released, the live shared world's stored offset is read once, read-only, and reported to Josh. If it is not 0, nothing is written: clearing it is a live write that waits for Josh's own yes.
- **Why:** under D-150 a leftover offset would keep the signed-in site's clock ahead of real Perth time by that amount. Reading the value is harmless, and Josh decides on the live write once the number is known.
- **Boundary:** synthetic data only. No code change, and no live write is approved. Changes no clinical rule or signed value, and approves no merge or release.

## D-156. Reset the synthetic live world after the clock fix (11 November 2026)

- **Date:** 11 November 2026 (`2026-11-11`). **Decided by:** Josh, choosing "Reset the synthetic live world" on the decision card in the Ward Flow project thread for PR #1626 (18:07 UTC), about the times stored before D-150's clock change.
- **Decision:** after PR #1626 is released, the live shared world is reset to a fresh synthetic seed, so every stored time is on the new clock. Its current demo history goes, PT-A06 and TEST-Helper4 included, which also covers the D-149 archive of those records. This supersedes D-155's "clearing it waits for Josh's own yes": the reset clears any stored clock offset as well, so no separate offset write is needed. D-155's text stands as recorded.
- **Why:** the live world holds synthetic data only, so a reset is the simplest fix. It leaves no lasting skew from D-150's clock change: without it, times stored before release stay about 48 minutes ahead of the new clock, so waits recorded before release read short and an expired Undo could briefly come back.
- **Boundary:** synthetic data only. No code change in this PR. The reset is one live write, made by this thread after release, not by CI. Changes no clinical rule or signed value, and approves no merge or release.
- **Withdrawn (12 November 2026):** Josh withdrew the post-release reset of the live synthetic shared world on 12 November 2026 (`2026-11-12`). No reset happens without a verified pre-reset backup and a tested restore, plus a fresh yes from Josh. D-149's after-release archive of PT-A06 and TEST-Helper4 is restored: that live write still waits for Josh's yes. D-155 stands as recorded: after release, the live world's stored clock offset is read once, read-only, and reported; any clear of that offset is a live write that waits for Josh's yes. This entry's 11 November decision to reset after release is withdrawn and does not supersede D-149 or D-155.

## D-157. Legal forms Print and Export include people admitted on a form (12 November 2026)

- **Date:** 12 November 2026, 8:44 AM to 8:45 AM AWST (00:44 to 00:45 UTC). **Decided by:** Josh, ruling on the two open review threads on PR #1623. Numbered D-157 because D-145 through D-156 are already on main (D-148 to D-156 arrived with PR #1626; D-156 is withdrawn but the number stays taken).
- **Decision:** Legal forms Print, Export and the disabled condition for those buttons include the "Admitted on a form" people together with the open-movement rows, using the same `admitted` set as the on-screen admitted list (the same role filter). Highlights do not narrow the export. Print is `window.print()` of the current page, so that admitted group also shows on the Checklist view, not only On a form (clocks), and a Checklist print includes those people.
- **Boundary:** synthetic data only. No signed clinical value or clinical rule. Approves no merge or release.

## D-158. A This-shift staff request is refused once that shift has ended (12 November 2026)

- **Date:** 12 November 2026, 8:44 AM to 8:45 AM AWST (00:44 to 00:45 UTC). **Decided by:** Josh, ruling on the two open review threads on PR #1623. Numbered D-158 because D-157 records the Legal forms ruling from the same answers, and D-155 and D-156 are already on main via PR #1626.
- **Decision:** A `this_shift` staff request whose chosen shift has already ended is refused, using the Staff needed sheet's existing save error, with the reason "This shift has already ended. Choose this shift or next shift again". "Next shift" late-save behaviour is unchanged: a Next-shift request that lands just after the shift changes is still kept.
- **Boundary:** synthetic data only. No signed clinical value or clinical rule. Approves no merge or release.

## D-159. Fixes from the 10 to 12 November PR review (12 November 2026)

- **Date:** 12 November 2026, 12:04 PM AWST (04:04 UTC). **Decided by:** Josh, "Yes to all" in the Ward Flow project thread "Review recent PRs for design regressions", answering its three numbered questions: fix the review's findings in one PR, keep v6's quick-link chip rows as the rule, and refresh the master design's Home and Ward tabs from main.
- **Decision:**
  1. **Page header rule:** a page top has at most one on-hero button, the next step's light button, plus one row of quick-link chips under it that scrolls sideways on a phone (page tops v6, D-116). DESIGN-SYSTEM.md says so in place of "one on-hero action".
  2. **New referral chip:** phone-only on the ward top, as D-116 says; off the phone the bar's New menu is the way in.
  3. **Chip rows (D-144 follow-up):** a sideways chip row still never slides up and down, but a finger that starts on it scrolls the page (`touch-action: pan-x pan-y`, `overflow-y: hidden`).
  4. **Home's Waiting in ED strip on a tablet:** cells keep their whole words and the strip scrolls sideways when the departments do not fit.
  5. **The other review findings** are fixed as recommended: eight rows then Show more on the new lists, Leave on the band hero, one phone rule for Print and Export, kit control sizes, shorter transport choices, honest outage catch-up labels, one ready count (D-115), one ended-form wording, the uptime issue raised before the run fails, a trusted proxy list other than `*` ignored, and Home's loading cards no longer hiding the page.
  6. **MHERL wording:** the synthetic community example reads "joint assessment with the WA Police co-response team, referred through MHERL", so the phone line refers rather than attends. Josh may reword it.
- **Boundary:** synthetic data only. No signed clinical value, time limit or clinical rule changes. Approves no release.

## D-160. A trusted proxy list of plain addresses falls back to per-address keying (12 November 2026)

- **Date:** 12 November 2026, 7:56 PM AWST (11:56 UTC). **Decided by:** Josh, "Keep it as is" on the decision card in the Ward Flow project thread "Review recent PRs for design regressions", answering CodeRabbit's security note on PR #1637.
- **Decision:** when `WARD_TRUSTED_PROXY_ADDRESSES` lists plain addresses rather than `*`, the demo-code limit ignores the list with one warning and keys wrong tries per address as D-147 does. It does not fall back to one shared bucket, because ten wrong tries from anyone would then lock out every presenter.
- **Accepted risk:** someone who can forge a forwarding header could avoid the 10-wrong-tries limit for one address. The network-wide cap of 200 wrong tries per 10 minutes still applies. The live sites use `*`, so the setting is not used there.
- **Boundary:** synthetic data only. Changes no setting on Railway and approves no release.

## D-161. Home's changes-since strip is one line (12 November 2026)

- **Date:** 12 November 2026, 9:39 PM AWST (13:39 UTC). **Decided by:** Josh, "Build option A" in the Ward Flow project thread "Tidy the Since the shift started strip", after the mock-up showed options A and B at 390, 820, 1280 and 1440 in light and dark. Numbered D-161 because D-159 and D-160 arrived with PR #1637.
- **Decision:** Home's "since" strip (feature 40) stays on one line at every width. It leads with "This shift" before any review and "Since 15:02 yesterday" after one, drops "new" from each count, sets each figure in mono, names three counts where the line is wide and fewer where it is narrow (one on a phone), and ends with "+N more" matching what is hidden. Screen readers hear the whole sentence with every count. The card, the Review button and the sheet it opens are unchanged.
- **Not decided:** Josh did not answer the two follow-up questions (put escalations first; leave movements off the line), so the count order and the counts shown are unchanged.
- **Boundary:** synthetic data only. No clinical rule changes. Approves no release.

## D-162. Fixes from the 12 November whole-site component review (12 November 2026)

- **Date:** 12 November 2026, 11:25 PM AWST (15:25 UTC). **Decided by:** Josh, "Yes go ahead with all recommendations" in the Ward Flow project thread "Review every site component for issues", answering its two numbered questions.
- **Decision:**
  1. **One fix PR:** the review's findings 2 to 26 are fixed as recommended in one PR. These include a retry on every lazily loaded part so Try again recovers, demo Accept and Decline on the community waiting list that act (with Undo), no unwired triage buttons, visible error lines for failed saves, a kit focus ring in the seclusion dialog, "Showing N of M" lines where a list is cut short, named bed board tiles, a pausable bed meeting TV view, keyboard and screen-reader fixes across the kit and screens, rem breakpoints, lighter cross-tab sync and saving, a capped saved audit trail, timers that pause in hidden tabs, hover shading only on devices that hover, and 24px phone tap areas.
  2. **Phone bundle (finding 1):** the build is measured first, then the demo data and less-used logic load after first paint where that is safe. This is in the same PR (Josh, "go ahead with all recommendations").
  3. **Saved audit trail (finding 22):** not capped. Trimming the saved copy would break restore, Today's review counts and the audit trail itself, and the existing "storage unavailable" notice already tells staff when saving stops. Josh agreed at 12:58 AM AWST on 13 November (16:58 UTC on 12 November), "I agree with your recommendations".
  4. **Open-tab sync (finding 13):** narrowed. Each tab keeps its own saved day, so the whole day still travels between tabs. The receiving tab now skips the double comparison when the worlds clearly differ, and it no longer redraws every clock view on each message.
- **Boundary:** synthetic data only. No signed clinical value, time limit or clinical rule changes. Approves no release.

## D-163. Pre-demo audits use the public demo after D-162 is live (12 November 2026)

- **Date:** 12 November 2026, 11:39 PM AWST (15:39 UTC). **Decided by:** Josh, "Yes to all recommendations" in the Ward Flow project thread "Write pre-demo audit prompts", answering its three numbered questions. Numbered D-163 because D-162 is claimed by open PR #1639.
- **Decision:**
  1. **Site to show:** the health service demonstration uses the public demo (state kept on the device, with Reset demo), not the signed-in shared site. The shared world still holds the PT-A06 and TEST-Helper4 test records, and clearing them stays a live write that waits for Josh's yes (D-149, D-156).
  2. **Timing:** the pre-demo audit prompts run after PR #1639 (D-162) has merged and reached `live`, so they do not re-find its fixes.
  3. **Public demo walk:** the demo rehearsal prompt may do one read-only walk of the public demo address, using on-screen controls only. It never signs in to the shared site, writes to the live world or calls another provider.
- **Boundary:** synthetic data only. No code, clinical rule or signed value changes. Approves no live write, release, hosted CI run or other provider action.

## D-164. Home's changes-since strip names escalations first and leaves movements off (12 November 2026)

- **Date:** 12 November 2026, 11:27 PM AWST (15:27 UTC). **Decided by:** Josh, "Go ahead and fix all recommendations" in the Ward Flow project thread "Tidy the Since the shift started strip", answering the two follow-up questions left open by D-161. Numbered D-164 because D-162 is claimed by open PR #1639.
- **Decision:** the strip's counts run escalations, delays, referrals, beds freed, then acceptances withdrawn, discharge dates moved and records updated, so a phone line, which names one count, shows an escalation when there is one. New movements are left off the line and stay in the Review sheet; when movements are the only change, the line names them so Review stays reachable from Home.
- **Boundary:** synthetic data only. Changes no clinical rule, only the order and choice of counts on one line. Approves no release.

## D-165. The patient screen is a dashboard grid on every tab (13 November 2026)

- **Date:** 13 November 2026, 5:21 AM AWST (12 November, 21:21 UTC). **Decided by:** Josh, "Yes, open the PR" on the card "Approve version 2 of the patient screen so I can open the PR?" in the Ward Flow project thread "Redesign the patient screen". He had asked for the screen to be overhauled so the Now cards stop stretching across the page, saw version 1, said the History figure strip looked better as it was and gave free rein for a visual upgrade, then approved version 2 as shown at 390, 820, 1280 and 1440 in light and dark, with its five recommended answers.
- **Decision:** the screen opened by clicking a patient is a dashboard grid on every tab from tablet landscape up: a 2:1 main and side column on Now, History and Community, and two level columns on Details and Documents.
  1. **Now, main column:** the next step; the status gates as rows, each with a tinted icon and its action on the right edge, joined to a one-line Destination, Transport and Review foot that shows titles only; Triage and risk and Carer call back as two rows of one card under that work; then Care and safety.
  2. **Now, side column:** Legal now, Discharge readiness, the leave or absence card, Who to call (stacked when narrow, so a name is never cut short), Recent changes, Why, and one "Hand over and print" card in place of the separate print cards.
  3. **Moved:** "Where the hours went" sits on History beside the record, for a moving patient only; "Record added in error" sits at the foot of Details.
  4. **History** keeps its joined figure strip across the top, as it was.
  5. **Top band:** every patient gets the same band (chips, figures, tags), whether moving or staying; on a phone it drops the duplicate "Ends ... as typed" line.
- **Boundary:** synthetic data only. Layout and appearance only: no action, wording of a clinical rule, permission or saved record changes. Approves no release.

## D-166. CI runs faster without dropping a check (12 November 2026)

- **Date:** 13 November 2026, 5:26 AM AWST (12 November, 21:26 UTC). **Decided by:** Josh, "Yes to all recommendations" in the Ward Flow project thread "Speed up CI without losing quality", answering its three numbered questions on the CI review. Numbered D-166 because D-165 is claimed by PR #1644 (patient screen redesign).
- **Decision:**
  1. **Draft lane:** a draft PR runs only the scope plan, static checks and production build. The unit shards, coverage, backend proof, browser journeys and release gate run when it is marked ready, and only that run can pass Ward Flow required.
  2. **Phone release gate:** runs as two jobs (journeys then referrals, and checks alone). This reverses the phone half of the 4 November "fewer jobs" ruling; desktop keeps its three suites in one job.
  3. **The rest of the review:** the unit shards are dealt from main's newest measured timings (falling back to `scripts/ward-flow/unit-durations.json`); the push guard warns when it cannot see a PR; threads keep PRs in draft while iterating; `npm run check:phone-budget` checks phone limits before a push; and main reuses a PR's unit evidence apart from the legal-figure sweep.
- **Boundary:** no check is removed, skipped on a ready PR or loosened. Phone limits, coverage floors and test populations are unchanged. Approves no release, provider action or settings change.

## D-167. The Triage page has a left sign-off nav and joined section steps (13 November 2026)

- **Date:** 13 November 2026, 7:26 AM AWST (12 November, 23:26 UTC). **Decided by:** Josh, "Yes, open the PR" on the approval card and then "Yes to all recommendations" in the Ward Flow project thread "Redesign the Triage page", answering its five numbered questions on version 2 of the mock-up. Forty minutes earlier, on version 1, he wrote "isn't it better to have the nav on the left please as that is more natural". Numbered D-167 because D-165 is claimed by PR #1644 (patient screen redesign).
- **Decision:** Start a triage and the Triage and risk form are redrawn in the patient screen's row pattern (D-165), with no change to what any action does, to clinical wording, to permissions or to saved records.
  1. **Sign-off card on the left:** from 1001 px one sticky "Before you sign" card on the left lists the six sections, shows what is left and carries the Sign button. It replaces the old left list, the progress bar and the Sign button at the form's foot. On a tablet the card sits after the form; a phone keeps its bottom bar. On 7 November 2026 Josh kept the left column to the sections only and moved the "Before you sign" list out of it; this entry replaces that for the left column, because the one card is now both the section list and the sign-off list.
  2. **Signature part:** the sections are drawn as steps joined by a line, with a filled chip for the section in view, in the card and in the form. This is the page's one signature part.
  3. **Pills everywhere:** pick-one answers are round pills at every width. Pick-any answers stay square with a tick.
  4. **Start a triage:** "Waiting by source" and "Signed triages" keep a right-hand column beside the numbered queue.
  5. **Top band:** unchanged in this PR. Josh set its button row on 9 November 2026.
- **Boundary:** synthetic data only. Changes no clinical rule, signed value, time limit or permission. Does not touch the patient screen's Triage card (PR #1644). Approves no release.

## D-168. The demo script follows the 13 November pre-demo audit (13 November 2026)

- **Date:** 13 November 2026, 12:17 PM AWST (04:17 UTC). **Decided by:** Josh, "Go ahead and do this as recommended" in the Ward Flow project thread "Update demo script from audit", accepting the recommendations of the pre-demo master audit (audit prompt 0).
- **Decision:** `DEMO-SCRIPT.md` is changed to match the screen, with no app change in this PR.
  1. **Act 3** shows Cyril Coldharbour's referral, whose Place tab shows all three groups, instead of Orla Vallowen's, which since D-141 shows one ward.
  2. **Keira's Form 3B:** the script alone changes for now. It says her form ended at the examination and the app prompts for the next form, and makes the "no expiry is worked out" point on another patient's row. Making the ED board, panel and transport "Legal now" line read the ended state is a later app fix that needs Josh's clinical check.
  3. **Form numbers** (Form 6A, Form 4A) stay out of the Say lines until Josh has checked them clinically.
  4. **Setup and rules:** the demo runs on the public demo; Reset demo is pressed as the audience sits down because Keira leaves "Later today" about an hour after it; the script no longer says Reset returns the clock to 10:42; and Reload page, not Try again, recovers a failed page load.
- **Boundary:** documentation only. Changes no app behaviour, clinical rule or permission. Approves no release.

## D-169. Demo script wording follows the hard questions audit (13 November 2026)

- **Date:** 13 November 2026, 12:52 PM AWST (04:52 UTC). **Decided by:** Josh, "Yes to all recommendations" in the Ward Flow project thread "Prepare for hard demo questions (prompt 7)", accepting the three recommendations of the hard questions audit (audit prompt 7).
- **Decision:**
  1. **Five script wording fixes** go into `DEMO-SCRIPT.md` as one script-only change: the script no longer states "not a medical device" as settled; Keira's form is "shown as ended" by a rule that still needs legal review; a patient whose gender is not recorded as female or male takes the same recorded, ward-checked route as a non-binary patient; RFDS can be recorded as the carrier, with nothing specific to air transport built; and role access is described as built in the shared version, with its checks not finished.
  2. **Invented ward descriptions:** the next on-screen audit checks where the "what each ward admits" lines show under real ward names.
  3. **Cost:** the answer in the room is that there is no price today.
- **Boundary:** documentation only. Changes no app behaviour, clinical rule or permission. Gives no regulatory, legal or clinical view. Approves no release.

## D-170. Clinical wording rulings from the 13 November audit (13 November 2026)

- **Later status (26 December 2026):** item 3's wording is replaced by D-556 ("No treatment order made").
- **Later changed (26 December 2026 check):** partly replaced by D-181 (frequent presenter unsigned); see-by times signed in D-209.
- **Date:** 13 November 2026, 1:04 PM AWST (05:04 UTC). **Decided by:** Josh, "Yes to all recommendations. Lock them in and update coordinator" in the Ward Flow project thread "Audit clinical wording (prompt 3)", answering the seven numbered questions of the clinical wording audit (audit prompt 3). Fifteen minutes later (1:19 PM AWST, 05:19 UTC) he wrote "Yes to all recommendations and update coordinator" to the four follow-up recommendations for items 3, 4, 6 and 7. Numbered D-170 because D-169 is claimed by PR #1649 (demo script wording).
- **Decision:**
  1. **Next form:** a patient page no longer names Form 6A as the next form. It says "Next form to record", with no form number. A form is shown as ended at arrival only when a person records that it ended; "ended at the examination" is unchanged. This replaces Josh's 13 October 2026 default of a single "Record Form 6A" prompt.
  2. **Demo story:** the script keeps the ambulance booking and the Form 4A check for Keira's move inside Royal Perth, and gains one presenter sentence saying the booking is shown to demonstrate the step. After the demo the story moves to a patient who crosses sites.
  3. **Examination outcome:** "revoked" comes out of the examination outcome wording in all seven places. The list says "No order made, does not proceed", the chip says "No order made", and the notice says "The examination made no order. The patient is not coming."
  4. **Sample legal status:** the four sample people on a Form 4A with no examination recorded become "Referred for psychiatric examination". The three on a Form 3B whose examination records an inpatient order keep "Involuntary inpatient", because item 1 changes how their old form reads. Only sample data changes.
  5. **Transport check:** the check says "Transport or transfer order not uploaded", with no form number.
  6. **Triage windows:** the four triage see-by windows are signed as they are once Josh confirms they match the triage form; until he confirms, they stay unsigned. The Frequent presenter number is signed as a prototype default, not a clinical threshold. No value is proposed or changed here.
  7. **Ward profile panel:** the invented "Admits" lines are removed until a service supplies its own words, the "Forms held" row is dropped, and the forensic chip changes from "CLMA" to "CLMI Act", added to the glossary as the Criminal Law (Mental Impairment) Act 2023. The Act name was given from memory, so the fix checks it against the WA legislation site before it is built.
- **Boundary:** records the rulings only. This PR changes no app wording, script or sample data; the fixes are built later under the audit plan. None of the wording was checked against the Act's text. Still open: Josh's confirmation that the triage windows match the form. Sets no clinical value. Approves no release.

## D-171. Hosted database brought to schema 18 (migrations 017 and 018) (13 November 2026)

- **Date:** 13 November 2026, 1:34 PM AWST (05:34 UTC). **Decided by:** Josh, choosing "Apply 017 then 018" on a decision card in the Ward Flow project thread "Audit Ward Flow performance". He had said "Go ahead" to applying migration 018 after PR #1624 merged (11 November). D-170 is claimed by open PR #1650.
- **Finding:** the hosted Ward Flow Supabase database (project `zakzoemeedfepxcstsou`) was still at schema 16. Migration 017 (Help remembered by account, 4 November) had never been applied, so 018 could not go on alone.
- **Decision:** apply 017 and then 018 together, after the release carrying PR #1624 was live (the backend refuses a schema newer than it knows). This was done at 05:37 UTC in one transaction under advisory lock `782322`, with a starting-version check, the checksum-verified migration files and the runtime grants, as `migrate-supabase.mjs` does. Afterwards: schema 18, the four new indexes present, the runtime role can read, add and update `account_preferences` but not delete, browser roles have no access, and row security is on.
- **Boundary:** synthetic data only. Schema and grants only, with rollback files 018 then 017. No release, Railway or clinical change.

## D-172. The community desk's ED heads-up stays as built in D-154 (13 November 2026)

- **Date:** 13 November 2026, 1:46 PM AWST (05:46 UTC). **Decided by:** Josh, "Ok yes to all recommendations" in the Ward Flow project chat. The recommendation for the community desk ED heads-up (PR #1606, item 46) was to leave it as it is. Numbered D-172 because D-170 is taken by open PR #1650 and D-171 by PR #1651. The two other answers in the same message, on Legal forms Print and Export and on an ended This-shift staff request, were already recorded as D-157 and D-158 on 12 November and are built on main.
- **Decision:** the item 46 "Your patients in ED" card stays as D-154 built it. A community team desk in local mode gets the narrow scoped list (UMRN, ED name and recorded time for its open-episode patients). In shared mode the server still sends no such list, so a shared community desk's card stays empty. Sending the list from `scopeWardFlowState`, the way D-152 sends `diversionReturns`, is not built now.
- **Why:** the shared-mode gap fails closed and exposes nothing extra. Widening what the community role receives from the server is a privacy change (D-14, D-87) that can wait for real-data planning.
- **Boundary:** synthetic data only. No code change. Item 46 with real data still needs the D-87 privacy review. Approves no merge or release.

## D-173. Turning off Supabase open sign-up is deferred (13 November 2026)

- **Date:** 13 November 2026 (`2026-11-13`). **Decided by:** Josh, in the Ward Flow project chat: "defer supabase issue" (05:46 UTC), alongside his yes to the remaining live audit recommendations. Numbered D-173 because D-170 to D-172 are recorded above.
- **Decision:** Josh's own action from D-145 item 5, turning off Supabase open sign-up, is deferred. The site stays on synthetic data, so nothing changes now. It must still be done before any real data, and it stays on the real-data gate.
- **Why:** the shared site holds synthetic data only, so an outside Supabase account that gets past the site lock reaches no real patient information.
- **Boundary:** synthetic data only. No code change and no provider change. Changes no clinical rule or signed value, and approves no release.
- **Done (14 November 2026):** Josh turned off "Allow new users to sign up" in the Ward Flow Supabase project (`zakzoemeedfepxcstsou`) on 14 November 2026. This closes D-145 item 5 and the real-data gate's sign-up line.

## D-174. Audit findings name the system cause, and the fix round ships in two pull requests (13 November 2026)

- **Date:** 13 November 2026. **Decided by:** Josh in the Ward Flow project chat, relayed to the fix thread "Fixes": 4:39 PM AWST (08:39 UTC), "the specific mistakes for the demo data is not about the demo data... it is about the system and behaviour that made or displayed that mistake"; 4:58 PM AWST, start all safe, approved, non-clinical fixes now; 5:07 PM AWST, the decision card option "Two PRs, big changes after demo"; 5:51 PM AWST, "await my posting the audit from 12 and 14 however before fixes". Numbered D-174 because D-173 is claimed by open PR #1653.
- **Decision:**
  1. **Root cause rule:** a mistake seen in sample data is a finding about the generator, calculation, logic or display that made or showed it. The fix corrects that behaviour and adds a guard test. Hand-editing one sample record is not a fix.
  2. **Two pull requests:** the demo-safe fixes go in one pull request. The sample-day generator, travel band, worked-example, hold-up list and other after-demo changes go in a second pull request labelled `hold` until after the demo.
  3. **Hold:** neither pull request is marked ready or merged until the findings of Audits 12 and 14 are folded in. Draft pull requests may run CI.
- **Boundary:** sets no clinical value. Approves no merge or release; a release still needs Josh's "release now" or the daily run.

## D-175. Audit 16 and the demo-data root-cause review: approved fixes (13 November 2026)

- **Date:** 13 November 2026. **Decided by:** Josh in the Ward Flow project threads "Audit 16" and "Trace demo-data mistakes to system causes": 4:38 PM AWST "ok go ahead with all your recommendations please" (Audit 16, all 12); 4:44 PM "yes to all your recommendations and pass along" (the system parts of A16-08 to A16-11); 4:52 PM "yes to all four" (the revised fixes); 4:53 PM the root-cause review answers, in the narrower form the coordinator advised.
- **Decision:**
  1. **Audit 16:** all recommendations, built as system fixes under D-174. Travel bands are shown only when someone has checked them; until then a pair reads as not checked. Hold-up reasons are split by occupied or empty bed (the two lists are a draft for Josh to sign). The Armadale worked examples become a presenter switch after the demo. A sample-day check suite guards the seed.
  2. **Root-cause question 1:** only small fixes on the demo path go before the demo; the rest follow, grouped by cause.
  3. **Question 2:** the app may hold "observation not recorded"; a missing level is never shown as General.
  4. **Question 3:** Home gains a "Past planned time" group, so a late planned move does not drop off.
  5. **Question 4:** Day N counts Perth calendar days, and the arrival day is Day 1.
  6. **Question 5 (wording only):** the fit sentence names what was checked and says that recorded risks, escort need and medical clearance are not part of the check.
  7. **Question 8:** reminders and the call log say "on this device only" now; a shared record comes before real data.
  8. **Question 10:** four rows join the real-data go/no-go list (C10 to C13).
- **Still Josh's (clinical):** whether any recorded risk becomes a fit check (question 5); whether "Involuntary" filters and detained counts include people referred for examination (question 6); the ED wait ladder against the values register (question 7); which legal status and form pairings get a warning (question 9); the Calder, Keira, Saoirse and Cyril sample-record calls; the length-of-stay spread and the hold-up lists.
- **Boundary:** synthetic data only. Sets no clinical value.

## D-176. Clinical check pack answers (13 November 2026)

- **Later changed (26 December 2026 check):** see-by times since signed in D-209.
- **Date:** 13 November 2026, 4:09 PM AWST (08:09 UTC). **Decided by:** Josh, agreeing every recommendation on the tick sheet of the clinical check pack (audit prompt 17), in the Ward Flow project thread "Build the clinical check pack".
- **Decision:**
  1. **A1:** a legal form, such as Keira's Form 3B, shows as recorded on every screen until a person records it ended. This changes the D-168 direction for the script and the D-170 item 1 reading of an old form.
  2. **B1, B2:** the form numbers 6A and 4A stay out of the script's Say lines; the D-170 presenter sentence stays.
  3. **C1 to C5:** the triage see-by windows and the frequent presenter number stay unsigned until Josh compares them with a current SMHMR900. Triage stays out of the demo. **C6:** the windows carry a visible "not signed" label.
  4. **D1:** the glossary describes SMHMR as the form-number prefix of WA's statewide mental health documents, with no expansion of the letters.
  5. **E1:** the forensic chip goes with the "Forms held" row. Elsewhere the Act is named in full: Criminal Law (Mental Impairment) Act 2023.
  6. **F1, F4:** said as scripted. **F2:** the script says "usually up to three wards at once". **F3:** the Undo and three-ward limits join the values register after the demo.
- **Frequent presenter number:** D-170 item 6 signed it as a prototype default; C5 leaves it unsigned. Josh chose unsigned on 13 November 2026 (D-181 item 3), which replaces D-170 item 6.
- **Boundary:** sets no clinical value.

## D-177. Audit 15 answers on the public footprint (13 November 2026)

- **Date:** 13 November 2026, 5:03 PM AWST "Go ahead with all your recommendations and update the coordinator chat", and 5:05 PM AWST "Yes to all recommendations" on the five open choices, in the Ward Flow project thread "Audit 15".
- **Decision:** all Audit 15 recommendations are approved for the fix round. Of the five choices: the demo phone numbers copy and never dial (A15-14); reference addresses show the suburb only (A15-16); the seclusion room list stays and only the invented incidents and staff request leave wards that carry a real ward's own name (A15-27); neutral health-service colours wait until after the demo (A15-30); the coordinator handover page is deleted (A15-02).
- **Still Josh's:** the privacy route for A15-01 part 1, the crisis numbers (A15-17, clinical) and his own settings checks (A15-10, A15-22, A15-24).
- **Boundary:** synthetic data only. Approves no release.

## D-178. Audits 4 and 5 answers (13 November 2026)

- **Date:** 13 November 2026, about 5:48 PM AWST (09:48 UTC). **Decided by:** Josh, "yes to all recommendations" for the venue resilience audit (Audit 4) and the layout audit (Audit 5), in the Ward Flow project chat, and again "Yes to all recommendations" in the "Audit 5" thread.
- **Decision:** the script gains the Audit 4 presenter lines (the 15-minute idle cover and Carry on, an offline booking is not kept, the Act 2 fallback). The app fixes follow: the cause of an offline booking lost on reload, a server check before a full page load, a half-filled booking holding a reload, retrying a part that did not load, and a lint rule for unhandled loads. All Audit 5 layout fixes are approved, with its after-demo items after the demo.
- **Boundary:** the 15-minute idle limit is a signed value and does not change. Sets no clinical value.

## D-179. Audit 9 answers from a real shift (13 November 2026)

- **Later changed (26 December 2026 check):** partly replaced by D-204 (signed triage shows the desk name).
- **Date:** 13 November 2026, 5:50 PM AWST (09:50 UTC). **Decided by:** Josh, "yes to all your recommendations" in the Ward Flow project thread "Audit 9", confirmed for question 7 at 5:54 PM AWST.
- **Decision:**
  1. **Before the demo:** only A9-01 to A9-04 (surname first on the Act 6A card and panel, the script's Undo and fallback lines, and the held-up discharges line). The rest of Audit 9 waits until after the demo.
  2. **Standing rule (question 2):** no clinical choice starts selected on any form. Bed security, discharge destination, and the kind of leave and its return time start empty and ask.
  3. **Question 3, wording only:** the clearance card says what the app does today. Whether transport and handover wait for fit to travel stays Josh's to rule.
  4. **Question 4:** the Home pull form shows what was recorded and who recorded it, after a mock-up.
  5. **Question 5:** one ward's acceptance keeps closing a parallel ED review request, and says so. **Question 6:** handover sign-off stays allowed with checks open; the button counts them and History records them.
  6. **Question 7:** the Triage safety plan rule is Josh's, as the form applies it (`triage-risk-state.ts`): a safety plan is needed at urgency A or B, when any current risk is marked present, or when an alert other than a background one is recorded. No app change.
  7. **Questions 8 to 10:** Review details stays open until Aboriginal or Torres Strait Islander status and interpreter need are answered; a reviewed time in the future shows no See by time; a triage signed on a desk carries that desk's own sample person.
  8. **Question 11:** "ready" no longer includes a bed still being made ready, on every screen together. This replaces the 5 September 2026 owner ruling that such a bed is still offered and counted.
  9. **Question 12:** a site bed manager's TV shows only that site. **Question 13:** the small-number rule in Executive Statistics stays; only its wording changes. **Question 14:** deferred to the community redesign.
- **Boundary:** synthetic data only. Sets no clinical value beyond confirming the safety plan rule as built.

## D-180. Audits 12 and 14 answers (13 November 2026)

- **Later changed (26 December 2026 check):** partly replaced by D-263 (Mark absent asks first).
- **Date:** 13 November 2026, 4:44 PM to 5:59 PM AWST, in the other Ward Flow chat (the audit chat), handed to this project at 6:42 PM AWST (10:42 UTC) with "Ok here is 12 and 14" and "Please continue with all recommendations also". The handover file is the source; its times are Perth time.
- **Decision:**
  1. **Recovery card (4:44 PM):** the recovery-card lines and the new recovery wording for Keira leaving Later today go ahead. "Mark absent" and "Record no transport needed" stay as they are for the demo and are decided after it.
  2. **Test records (4:52 PM and 4:55 PM):** PT-A06 and TEST-Helper4 are cleared from the live signed-in site with the app's own controls in Josh's signed-in browser, never by a database edit. The temporary handover file is removed in this project's own PR.
  3. **The fix pull request (4:55 PM):** six items from the underlying-system check are approved: the legal-form family reads the ended state the patient page uses, says "Next form to record" and labels the check "Transport or transfer order not uploaded" (K1, K14, K18); the ED step-1 "Ask wards" prompt stops once a ward has accepted (K6); "Open patient" on the ED board opens the patient page (A12-04); Esc closes the Record a form box and the ED transport booking box (A12-08); the hotspot line goes in the script (L1); a "Change" control beside "No transport needed" after the demo (K37).
  4. **Script (5:13 PM and 5:47 PM):** A14-P1 is handled before the demo by a script line; the seven Audit 14 script edits go into one docs pull request before the demo. A14-P2, A14-12 and A14-13 wait until after it.
  5. **Order (5:59 PM):** the docs pull request first, then the fix pull request. The after-demo list in the handover's section 9 follows the demo.
- **Boundary:** sets no clinical value. The handover's clinical questions (section 8) are for Josh's tick sheet and nothing is built from them.

## D-181. Fix round answers (13 November 2026)

- **Later changed (26 December 2026 check):** partly replaced by D-197 (worked examples start off); item 4 settled by D-187, D-211.
- **Date:** 13 November 2026, 6:46 PM AWST (10:46 UTC). **Decided by:** Josh, "Yes to all 15" in the Ward Flow project chat, answering the fix thread's 15 numbered recommendations.
- **Decision:**
  1. The three legal-panel exports left unused by removing the "Forms held" row and the forensic chip are deleted.
  2. Josh's 4:55 PM yes (D-180 item 3) is the clinical check for Keira's form lines: a form shows as recorded until a person records it ended.
  3. The frequent presenter number stays unsigned. This replaces D-170 item 6.
  4. Whether transport booking and "Mark handover ready" wait for fit to travel: no change before the demo; decided after it.
  5. A bed being made ready may still be pulled, and is shown separately from ready beds (with D-179 item 8).
  6. The hold-up reason lists are signed as drafted: an empty bed can only be "Awaiting clean"; an occupied bed takes every other reason.
  7. Travel times stay "not checked" until after the demo, when Josh supplies checked times for the site pairs used.
  8. The sample's length-of-stay spread (a fixed shuffle per ward) is kept as a sample choice, labelled as such.
  9. The worked examples are on in the demo and off for real data.
  10. An arrival with no pulled bed creates a named stay. This replaces the unrecorded 25 September 2026 ruling that an arrival never creates a stay.
  11. A typed date of birth no longer stops saving. A follow-up counts such a person as "age not recorded" rather than Adult.
  12. GP, crisis-service and inter-hospital referrals keep their bed pull on the ward board for now.
  13. On a short laptop screen the menu hides its grey second lines so "More" stays in view.
  14. An observation level that is not recorded is counted separately and never as constant observation.
  15. The invented "Mental Health Transport" booking contact stays, labelled as sample data.
- **Boundary:** synthetic data only. Items 6, 7 and 8 sign sample and reference choices, not clinical thresholds.

## D-182. Audit chat and end-report answers (13 November 2026)

- **Date:** 13 November 2026, 4:56 PM to 6:47 PM AWST. **Decided by:** Josh, in the audit chat (handed over at 6:42 PM) and the Ward Flow project chat. The end report's Addendum 1, section A8, lists these as rulings 16, 19, 21 and 23; the others there are D-180 and D-181.
- **Decision:**
  1. **No fixes in the audit chat (4:56 PM and 5:49 PM):** fixes are built only in the main Ward Flow project. The cloud report is the one combined Audit 14 report.
  2. **The demo code (5:49 PM):** the message that holds it is deleted, and the code is changed after the demo.
  3. **"Continue with all recommendations" (6:43 PM),** for the end report's section 2B: Audit 3's nine after-demo wording fixes go in the held pull request, with the legal-rule sentences and the "not authorised" wording shown to Josh first; the forensic chip is removed, not renamed; whether a bed still being made ready may be matched ahead of time is not changed now and is decided with the after-demo build; the other seven scenarios get a root-cause trace after the demo, at low priority; the avoid list stands; releases are frozen once the re-check passes and the freeze is cleared after the demo (the switch is Josh's); the public-site pass runs after the fixes are released and the deep audit after the demo.
  4. **"Go ahead with all final recommendations" (6:47 PM)** answered a message setting out the merge order: the documents pull request first, then the fix pull request, each by auto-merge once its checks pass. It is not a "release now". Josh confirmed this at 7:04 PM (11:04 UTC) with "Go ahead with all recommendations": the demo date is unknown, so nothing reaches the live site beyond the normal 6 am update and there is no manual release.
- **Boundary:** sets no clinical value. The open clinical calls stay on Josh's tick sheet.

## D-183. End report addendum answers (13 November 2026)

- **Later changed (26 December 2026 check):** partly replaced by D-192 (new words approved).
- **Date:** 13 November 2026, 7:04 PM AWST (11:04 UTC). **Decided by:** Josh, "Yes to all recommendations" in the Audit 19 thread, answering the end report's Addendum 1, part A2 (ruling 24 in its A8 list).
- **Decision:**
  1. Two gates join the "before real data" list: the sign-in token can be read by page scripts, and the TV shows full names with no privacy review done ([REAL-DATA-GO-NO-GO](governance/REAL-DATA-GO-NO-GO.md) rows C14 and C15).
  2. A new word for "Suggested now" and "Suggested next step", and one word in place of "Forecast" and "likely", are chosen after the demo from options the fix thread shows Josh. Nothing is renamed before then.
  3. Audit 7's open business questions, and a regulatory adviser's view on whether Ward Flow is a medical device, are taken in one sitting after the demo.
  4. The clinical tick sheet is answered in one sitting after the demo.
- **Not decided by this answer:** the demo date and screen size, and A15-01 (Josh's privacy decision).
- **Boundary:** sets no clinical value. Nothing is built from T9, T25 or T26.

## D-184. The system fixes merge before the demo (13 November 2026)

- **Date:** 13 November 2026, 8:01 PM AWST (12:01 UTC). **Decided by:** Josh, on a decision card in the Fixes thread, after saying the demo is about two weeks away and "I want all the work done please".
- **Decision:** the second pull request (the sample-day generator and the system fixes) merges before the demo, by about 20 November, once its checks pass and the fixes are re-checked. Nothing merges after 22 November, so Josh rehearses on the final screens. This replaces the "after the demo" part of D-174; the two-PR split stays.
- **Boundary:** sets no clinical value. Clinical calls from the tick sheet still wait for Josh's sitting.

## D-185. Design critique v2 answers and the brand mark for the demo (13 November 2026)

- **Later changed (26 December 2026 check):** partly replaced by D-261 (Folded B logo).
- **Date:** 13 November 2026, 8:08 PM AWST (12:08 UTC). **Decided by:** Josh, "Yes to all recommendations please" in the project chat, answering the appraisal of design critique v2 (32 findings).
- **Decision:**
  1. The 27 agreed items go ahead in the PRs the appraisal names: 14 small demo-safe fixes in the first fix PR, 3 in the system-fixes PR, 5 in the shared-parts wave and 4 in the page waves. The five rejected findings stay rejected.
  2. The app keeps the care-cross mark for the demo. A Ward Flow mark of its own is chosen after the demo.
  3. Where a fix largely changes a screen's design, Josh sees a mock-up first. Small wording and bug fixes do not need one.
- **Not decided by this answer:** whether an "Intermittent" observation level starts with no interval (critique item 18). That is a clinical call for Josh's sitting.
- **Boundary:** sets no clinical value.

## D-186. Clinical sign-off sitting, part 1: timing and the audit-backed recommendations (13 November 2026)

- **Later status (26 December 2026):** item 2 is replaced by D-541 ("None ticked on the referral"). D-553 makes one exception to item 5.
- **Later changed (26 December 2026 check):** partly replaced by D-189, D-209, D-210, D-218, D-226, D-332, D-351, D-353.
- **Date:** 13 November 2026, 8:09 PM AWST (12:09 UTC). **Decided by:** Josh, choosing "Yes, Q1 a and Q2 to Q16" on a decision card in the Ward Flow project thread "Prepare the clinical sign-off sitting", after "Yes to all recommendations please" in the project chat (12:08 UTC) and "I approve and agree with all recommendations" in that thread (12:09 UTC). The questions are in the sitting's question list (Doc "Clinical sign-off sitting: questions", 13 November 2026), built from the end report's tick sheet (T1 to T26), the clinical check pack and fix plan wave 2. Numbered D-186 because D-173 is claimed by PR #1653 and D-174 to D-185 by the Fixes thread's PRs.
- **Decision:**
  1. **Timing (Q1).** The clinical changes are shown at the demo (about 27 November 2026) only if this PR is merged and re-checked on Josh's PC by 20 November 2026. Otherwise it waits until after the demo. D-184's merge freeze from 22 November still applies.
  2. **Empty risk flags (Q2, T2).** A referral with no risk flags entered reads "None recorded", not "None flagged".
  3. **Story-built sample people (Q3, T1).** Generated sample people are built from a short story, so their tier, wait, form, review and reason agree. They are no longer worked out from the record number. What a long wait must show stays open (Q17).
  4. **Two named legal rules (Q4, T6, F-112).** The code keeps two named rules, "not voluntary" and "detained", and each screen and count says which one it uses. Which screen uses which stays open (Q24).
  5. **Warnings, never blocks (Q5, T8).** Legal pairing and out-of-order problems stay warnings, never blocks, and the order rules live in one place used by both the record actions and the sample-data check. This records Josh's 27 October 2026 "warning, never a block" ruling, which until now lived only in a code comment (`ward-legal-form-fit.ts`). Which pairings warn stays open (Q27).
  6. **One transport paperwork rule (Q6, T9, T25).** One rule reads the person's form and both sites. The paperwork table is held as a signed setting, and today's behaviour is its starting content until Josh rules on Q28.
  7. **One source for legal lines (Q7, T15).** The patient page's top band and its "Legal now" card read one source and show only recorded facts.
  8. **"Not authorised" wording (Q8, T24).** The four places that call a hospital "not authorised" say "not set up for involuntary admissions (demo)". The flag itself and what it drives are unchanged; which hospitals are truly authorised stays open (Q42).
  9. **Legal-rule sentences (Q9, T24).** "A Form 1B can only be made once, so check the paper." becomes "Form 1B is already recorded. Check the paper." (the same for 4B). The two discharge sentences become "Criteria led discharge is switched on for voluntary patients only."
  10. **Triage banner (Q10, T16).** The Triage banner shows the ward and legal status the patient page shows, and keeps "Not legally checked".
  11. **Triage legal labels (Q11, T16).** The form's own status reads "Chosen today" and the record's reads "On record". A status picked from buttons reads "as chosen"; "as typed" is kept for the typed form and date only.
  12. **Crisis numbers (Q12, T19).** Each crisis number on the Triage safety plan carries "checked by" and "checked on", and reads "Not checked" until Josh supplies them (Q41). No number changes.
  13. **Gender in the record preview (Q13, T22).** The record preview shows recorded gender beside sex, as the ward screens and referral board already do (D-19, R7).
  14. **What signing a triage saves (Q14).** The signed-triage line and the How to page list everything signing saves, including problems, actions, venue and referral type.
  15. **The Triage safety-plan rule (Q15).** The rule Josh confirmed on 13 November 2026 (5:55 PM AWST, Audit 9 question 7) is the rule as written in `triage/triage-risk-state.ts` (lines 477 to 485 at main `692bd97`), including "an Other risk entered as Current". The end report's paraphrase differs and does not govern.
  16. **Unsigned triage timings in the register (Q16, T17).** The Triage follow-up choices (24 hours, 72 hours, 7 days), the 72-hour follow-up hint and its 28-day discharge look-back, and the "Review risk by" choices are listed in the values register as synthetic values. No value changes.
- **Boundary:** synthetic data only. Items 2 to 16 set structure and wording only. They set no clinical value, threshold, pairing, paperwork table or authorisation fact. Questions 17 to 44 of the sitting stay open, including the triage windows (T17), which stay unsigned. Built in one held clinical PR (label `hold`). Approves no merge or release; Josh lifts the hold.

## D-187. Clinical sign-off sitting, part 2: the recommendations for Q17 to Q44 (13 November 2026)

- **Later changed (26 December 2026 check):** partly replaced by D-188, D-211, D-263 (Mark absent asks first).
- **Date:** 13 November 2026, 8:30 PM AWST (12:30 UTC). **Decided by:** Josh, "Yes to all Q17-44" in the Ward Flow project thread "Prepare the clinical sign-off sitting". He was answering a list that gave a recommendation with its source for 19 of the questions and said "no basis to recommend" for 9. The yes approves the 19 recommendations only. A yes cannot supply the content of the 9 without a recommendation, so they stay open.
- **Decision:**
  1. **Two legal statuses (Q19, T2).** A person keeps both the ED stay's status and the patient record's status, and the app flags when they differ (a warning, per D-186 item 5).
  2. **Form 1A before examination (Q21, T3, T8).** The sample status that goes with a Form 1A before the examination is "Referred for psychiatric examination", as in D-170 item 4. Josh still confirms that this is legally right for a 1A.
  3. **"Involuntary" (Q24, T6).** The "Involuntary" search filter and the detained counts both leave out people referred for psychiatric examination, which is today's behaviour for the counts and a change for the filter. This follows the Act s 4 as quoted in the clinical check pack, and the 9 October 2026 rule "Referred is not involuntary".
  4. **A Voluntary person with a form on file (Q25, F-112).** Their chip shows both the status and the form. The arrivals corridor says "involuntary" only from the recorded status, never because a form is on file.
  5. **ED wait ladder (Q26, T7).** The four steps of D-108 item 2 stand (3, 8, 24 and 48 hours, all unchanged). The values register is reworded to name each step. The 48-hour value keeps its status and source.
  6. **Order of forms (Q27, T8).** A follow-on form recorded with no earlier form on file raises a warning. The status for each form in the sample follows D-170 and item 2 above. Which other pairings warn, whether an examination needs a referral form first, and the locked-ward notice stay open.
  7. **Transport paperwork (Q28, T9).** A Form 4C clears the transport or transfer order check, in line with D-170 item 5's "transfer order". Same-site moves, Form 4B and the forms-pack slot stay open.
  8. **Missing person (Q29, T15).** "Order stays in force while absent" is dropped; the page shows only the recorded status and form. Which status shows for a patient gone to ED, and the community order row, stay open.
  9. **Ward fit check (Q30, T5).** Recorded risk, escort need, observation level and medical clearance are shown in the fit check as "to check", never as a fail, as observation already is (D-71: nothing is scored).
  10. **Fit to travel (Q31, T10).** Booking transport and "Mark handover ready" without medical clearance recorded raise a warning that asks for a reason. Neither is blocked.
  11. **A referral with no tier (Q33, T12).** It reads "Tier not recorded" and keeps today's overdue window (tier 3's).
  12. **A pull past its limit (Q34, T13).** Today's display stays: the bed stays pulled until a person releases it, and no automatic release is added. A pull with no limit recorded says so.
  13. **The Seclusion tab (Q35, T14).** Non-seclusion incidents stay on this tab, because ward desks cannot open Governance. How rooms are grouped, and rooms at a hospital marked not authorised, stay open.
  14. **"Ward for" in the bed finder (Q36, T22).** It offers gender choices beyond Female and Male. Those choices lead to the coordinator-review message and filter no ward, as ruling R7 sets.
  15. **The Home pull form when nothing is recorded (Q37, T23): held, not decided.** In the same minute Josh also approved the "Redesign Home, Ward and Capacity" card, whose question 1 says the opposite: the pull form reads legal status, form and observation from the record with their source, and the ED or referrer records them. The two answers conflict, so neither is built from this entry. Josh is asked to choose, and his answer will be recorded separately. Decided in D-188.
  16. **One-press actions (Q38, T26).** "Mark absent" and "Record no transport needed" stay one press. Their Undo lasts the five minutes it promises, and the absent Undo message no longer says "Back on leave" for a person who was on the ward (D-148, D-113 item 2).
  17. **Triage's copied handover (Q39, T16).** The Recommendation part carries the safety plan's Plan and Crisis lines. Crisis numbers carry their "Not checked" mark (D-186 item 12). The words for "confirmed none present" and "not known", and whether the assessment note is included, stay open.
  18. **Triage wording read (Q43).** The 11 lines flagged "Contradicts" in the Triage wording sheet are brought into line with D-170 and D-186. Every other line waits for Josh's read.
  19. **The Intermittent interval (Q44).** Choosing "Intermittent" leaves the interval blank until someone picks 15 or 30 minutes, and it cannot be saved without one. This follows the Audit 9 question 2 rule that no clinical choice starts selected. Both signed values are unchanged. Josh's 27 October 2026 warnings-not-blocks ruling (D-186 item 5) covers legal pairings and order problems only, so it does not apply to this form.
- **Still open (no recommendation could be given):** Q17 (Calder and long waits), Q18 (Keira), Q20 (Saoirse), Q22 (Cyril), Q23 (observation mix), Q32 (signing a triage with Aboriginal status or interpreter need unanswered), Q40 (triage windows), Q41 (crisis numbers) and Q42 (authorised hospitals). The parts of Q27, Q28, Q29, Q35 and Q39 named above as open also stay open.
- **Items 9 and 10 settled at the go questions:** 14 November 2026, 1:28 AM AWST (13 November, 17:28 UTC), Josh, "Go ahead with all recommendations" in the Ward Flow project chat, answering the coordinator's post of go questions 1 to 4 for the held clinical PR. Item 10 (go question 1): booking and "Mark handover ready" with no medical clearance recorded keep asking for a reason every time, and the labels stay as built: "Continue without a reason" and "Record why, or save without a reason." Item 9 (go question 3): when the person's recorded legal status needs an involuntary-capable bed, or no status is recorded (the D-69 rule), the "To check" group also shows "Involuntary admissions: not stated", and the card line ends with that sentence. It is still never counted and never a fail. Go question 2 (separate words for "nothing recorded" and "recorded as not cleared"): Josh agrees to two lines, but the words are his, so it stays open and the prompt reads as built. Go question 4 (the signer's name on a signed triage) stays open. No clinical value is involved. Recorded here, not under a new number, because it settles two of this ruling's own items and a new number would leave unclaimed gaps in the log while PR E holds D-200 and D-201.
- **Item 10, no live transport job:** 14 November 2026, 7:02 AM AWST (13 November, 23:02 UTC), Josh, "Please continue with all recommendations" in the Ward Flow project thread "Review clinical and redesign builds early", answering the independent review's open questions. Its question 10 recommended accepting as built that "Mark handover ready" asks nothing about fit to travel when no transport job is live (no transport needed, or the job was cancelled), because arrival asks instead. Josh then asked what question 10 was. The review thread set out the two choices (accept as built, or ask at "Mark handover ready" for moves with no transport too) and the cost (for a move without transport the reminder comes after arrival, not before the person leaves ED). Josh answered "Accept" (14 November 2026, 7:31 AM AWST; 23:31 UTC). Accepted as built. In the 7:02 AM message, the review's questions 2 (the words for "recorded as not cleared"), 4 (the signer's name) and 9 (how long waits look) stay open: their recommendations were to decide on screen or leave the words to Josh. No clinical value is involved. Recorded here, not under a new number, for the same reason as the line above.
- **Boundary:** synthetic data only. No clinical value or threshold changes. Items 11 and 12 are built by the owners of F-30 and F-46 in the six-PR plan, and item 15 waits for Josh; the rest are built in the held clinical PR. Approves no merge or release.

## D-188. The Home pull form is filled from the record and can be changed (13 November 2026)

- **Date:** 13 November 2026, 8:34 PM AWST (12:34 UTC). **Decided by:** Josh, in the Ward Flow project thread "Redesign Home, Ward and Capacity": "No read from the record as the clinician should set this or the ward coordinator", then "So it is both. It should be filled in but can be altered". He was settling the clash between D-187 item 15 (sitting question Q37) and question 1 of the "Redesign Home, Ward and Capacity" card.
- **Decision:** On the Home pull form, legal status, form and observation level are filled in from the patient record, each showing its source. The clinician or the ward coordinator can change them on the form. A field with nothing recorded reads "Not recorded" and starts with nothing selected (Audit 9 question 2 rule). This replaces D-187 item 15 and the three options of Q37.
- **Still open:** whether a change made on the pull form also updates the patient record, and how the form names who made the change.
- **Tightened the same evening:** 13 November 2026, 9:40 PM AWST (13:40 UTC), Josh, "Yes t[o] all other recommendations" in the Ward Flow project thread "Redesign Home, Ward and Capacity". The clinician or coordinator must choose an observation level on the pull form before the bed can be pulled, both when the referral holds none and when the ED board recorded it as "Not recorded". Before this, "Not recorded" let the pull go ahead. Recorded here, not under a new number, because it changes this ruling's own form and a new number would leave unclaimed gaps in the log before PR C opens. The two open points above were settled in that thread's own ruling for PR F.
- **Tightened again, to every pull:** 14 November 2026, 1:17 AM AWST (13 November, 17:17 UTC), Josh, choosing "Yes, on every pull" on the decision card "Ask for an observation level on every bed pull, not only the pull form?" in the Ward Flow project thread "Review clinical and redesign builds early". The option read: "The Ward page asks for a level when none is recorded, in this build. A later fix makes the engine refuse any pull with no level, so no screen can skip it." So every way of pulling a bed asks for an observation level when the journey has none recorded, and the engine refuses a pull that would leave the level "Not recorded". The Ward page's two pulls are built in PR F; the engine refusal and the remaining pull buttons follow in the held clinical PR after PR F merges. No clinical value is involved. Recorded here, not under a new number, for the same reason as the line above.
- **Boundary:** synthetic data only. No clinical value, threshold or legal rule changes. The form is built from an approved mock-up by the owner of the Home page in the six-PR plan; the held clinical PR builds nothing that contradicts it. Approves no merge or release.

## D-189. Handling the open sitting questions, and how the remaining items are built (13 November 2026)

- **Later status (26 December 2026):** item 1 is settled for Calder and Keira by D-555.
- **Date:** 13 November 2026, 8:51 PM AWST (12:51 UTC). **Decided by:** Josh, "Yes to blocker recs" in the Ward Flow project chat, answering the coordinator's handling recommendations for the nine sitting questions that D-187 left open. The recommendations were about handling only and proposed no clinical value.
- **Decision:** each item stays unsigned for the demo and is settled at a later sitting. Until then:
  1. **Calder, Keira, Saoirse and Cyril (Q17, Q18, Q20, Q22).** Their sample stories stay as they run today, unsigned.
  2. **Observation mix (Q23).** The sample day's observation levels are labelled "sample mix, not clinical guidance" until Josh sets a mix.
  3. **Aboriginal status and interpreter need at signing (Q32).** Signing a triage warns when either is unanswered and never blocks, which is today's behaviour.
  4. **Triage windows (Q40).** They keep showing as not signed. Josh checks them against the SMHMR900 himself.
  5. **Crisis numbers (Q41).** They stay copy-only text, never a call link, and keep the "Not checked" mark from D-186 item 12 until each is checked.
  6. **Authorised hospitals (Q42).** No real hospital is shown as authorised or not authorised. How is item 8.
  7. **Photos (A15-01).** Josh raises this with his health service's privacy officer before any health service sees the project, and deletes any copies he holds unless the privacy officer asks him to keep them. Nothing is built.
  8. **How authorised hospitals and the transport check read until signed** (Josh, "Yes to both" in the project chat, 13 November 2026, 9:06 PM AWST, 13:06 UTC, answering two handling questions from the plan's stress test). (a) Every real hospital reads "not stated" for authorisation, replacing D-186 item 8's "not set up for involuntary admissions (demo)" wording where the two differ. Until Q42 is signed, the app's invented authorisation flag no longer steers the ward fit check or the bed finder, and a test checks that the label and the placement filter agree. This also settles Q35's open point about rooms at a hospital marked not authorised. (b) Before the Q28 forms table is signed, today's transport paperwork check stays and is labelled "not signed".
  9. **How the remaining items are built** (Josh, "Yes to all" in the project chat, 13 November 2026, 9:25 PM AWST, 13:25 UTC, answering nine build questions from the clinical PR thread; recorded here rather than as D-200 so the decision log carries no unclaimed gap before PR C opens). (a) Item 8's switch also stops the invented flag refusing handover, transport and arrival at a held bed, raising the "no longer lawful" alert and the legal mismatch flag, and asking a reason on planned admissions, so every placement path agrees with "not stated"; the sample generator's own filter is left alone. (b) Saoirse keeps her story (item 1) as a named exception to D-187 item 2, and goes to the later sitting. (c) D-187 item 6's warning fires, for now, only when a form is recorded as a continuation with no form on file. Which form codes count as follow-on stays Josh's legal call and is open. (d) D-187 item 7: either the recorded form or an uploaded Form 4C clears the order check. (e) D-187 item 10: the screen asks for a reason every time; the press goes through without one. (f) A9-29: a signed triage shows the name of the desk that signed it; Josh sees a picture before the hold lifts. (g) Checks on typed times and the transport order (book, handover, collect) stay blocks: they check data entry, not legal order, so D-186 item 5 does not cover them. (h) D-186 item 3's "agree" is mechanical only: each sample person's tier, wait, form and review come from one story line, and nothing is added about what a long wait should show (Q17 stays open). (i) Wording: a "To check" group with "Recorded risk", "Escort need", "Observation level" and "Medical clearance", each with the recorded fact or "Not recorded"; the bed finder note reads "Authorisation is not stated for any ward, so this does not narrow the list."
- **Item 8(b), the transport rule's starting content:** 14 November 2026, 7:02 AM AWST (13 November, 23:02 UTC), Josh, "Please continue with all recommendations", answering the independent review's question 5. As recommended, the one transport paperwork rule stays as built and labelled "rule not signed" (an order is needed unless the person is voluntary; a recorded or uploaded Form 4A or 4C clears it), and its content is settled with Q28 at the after-demo sitting. Nothing changes. Recorded here, not under a new number, because it confirms this item's own handling.
- **Boundary:** synthetic data only. No clinical value or threshold changes. Items 1 to 7 are labels and placeholders only; items 8 and 9(a) also stop the invented authorisation flag steering placement, by Josh's rulings. Items 2, 6, 8 and 9 are built in the held clinical PR after Fixes PR C merges, because the fit check, bed finder, transport and sample files are also changed there. Which hospitals are authorised (Q42) and the forms table (Q28) stay Josh's to sign. Approves no merge or release.

## D-190. The six-PR fix plan (13 November 2026)

- **Date:** 13 November 2026, 8:11 PM AWST (12:11 UTC). **Decided by:** Josh, approving every recommendation of the master fix plan in the Ward Flow project chat. D-186 to D-189 are held for the clinical sitting.
- **Decision:**
  1. The demo is about 27 November 2026. Rehearse at 1366x768 until the room's screen size is known.
  2. The order of work is: fix the system, then the clinical sitting, then shared parts, then pages (pull requests B to F).
  3. Layout fixes are folded into each page's redesign. Capacity is the third page in the first page wave.
  4. F-112 goes to the clinical sitting. F-116 is accepted as a prototype risk. F-118 is a rehearsal note in the first fix PR. F-120 is checked.
  5. A full clinical read of the Triage wording joins the clinical sitting.
  6. The 36 older role views are retired in a later page wave.
  7. The merged documents branch `claude/delete-handover-2026-11-13` is deleted.
  8. Audit 7's business questions and a regulatory view are taken in one sitting after the demo.
- **Boundary:** sets no clinical value.

## D-191. Home, Ward and Capacity mock-ups approved (13 November 2026)

- **Later changed (26 December 2026 check):** partly replaced by D-436 (Find a bed is the Capacity button), D-438 (amber from 95%).
- **Date:** 13 November 2026, 8:31 PM AWST (12:31 UTC), with follow-ups at 8:34 PM, 8:51 PM and 8:56 PM AWST. **Decided by:** Josh, "Yes to all" on the decision card "Approve the Home, Ward and Capacity mock-ups and their 13 recommendations?" in the Ward Flow thread "Redesign Home, Ward and Capacity" (review page v1.1), and "Yes to all 4" on the four build questions in the project chat. This settles the "Still open" line of D-188, which the clinical sign-off pull request records.
- **Decision:** the Home, Ward (coordinator and ward desk, bed board on a phone, All wards header) and Capacity (with the executive desk and bed meeting sheet) designs are approved, with these 13 points:
  1. **Pull the bed (clinical, see D-188):** legal status, form and observation level are filled in from the record, each showing its source. The clinician or ward coordinator pulling the bed can change any of them, and a changed value names that person as its source. A fact the record does not hold is left blank ("Not recorded"), with nothing guessed or selected.
  2. Home's Needs you loses "Waiting on others". Late planned arrivals go to Past planned time. Discharge notifications stay in Alerts.
  3. After a pull the row stays with "Undo pull · until HH:MM", and focus moves to the next row.
  4. The 85% figure reads "In use", as on Capacity, with the amber dot kept, not "at risk".
  5. "Held up" means due by tomorrow (overdue, today or tomorrow) on Capacity, Ward, the TV, the sheet and Home. Discharges keeps "any date" as its own group, and "by tomorrow" joins the window words.
  6. "Short" adds each bed type's shortfall and never subtracts a spare youth bed.
  7. Bed squares drop the 4 November coloured discharge cells. Held up is said in words on the note line, in one pattern for Ward, Capacity and All wards that moves into the kit.
  8. A shorter Capacity Overview: one hero action (Bed meeting sheet), Find a bed on the map, the forecast chart behind the Forecast card, and the Planned card only on its tab.
  9. The Ward hero's third figure is "Arrivals · today", replacing "ready by 15:00".
  10. Ward shows a quiet "Obs not recorded" count beside "Staff on constant obs" (clinical; no level proposed).
  11. Confirming an arrival with no pulled bed opens the pull step first, asking which ready bed, then the arrival. Closed beds are never offered.
  12. Arrival rows keep the legal tag as recorded, in the fix round's wording (clinical wording).
  13. Planned admissions get full synthetic names (F-148).
- **Build answers (8:51 PM AWST):** both the ward-desk clinician and the ward coordinator may pull a bed, and the record names which one did. A change on the pull form stays on the pull, shown as "changed by …", and does not update the patient record. The person is named by desk role, since there are no personal sign-ins. Points 5 and 6 are built in the system-fixes pull request; the page waves relabel.
- **Build defaults (8:56 PM AWST, "Yes to all recommendations and update coordinator"):** the Home, Ward and Capacity pull request makes no TV edits and builds the bed squares. The window word is dropped where the page title already says "now". The Home forecast line reads "Tomorrow N short · range … · From ward dates".
- **Boundary:** synthetic data only. Sets no clinical value.

## D-192. Shared design parts approved for building, wave 3, PR E (13 November 2026)

- **Later changed (26 December 2026 check):** partly replaced by D-218, D-223 (no who-does-this line), D-258 (service dots).
- **Date:** 13 November 2026, 8:36 PM AWST (12:36 UTC). **Decided by:** Josh, choosing "Approve all, recommended words" on the decision card in the "Redesign shared design parts" thread, after the review page https://claude.ai/artifact/6ocLc57jWNs6BKRUJKSuBL (17 items, before and after on the real app). Numbered D-192 because the master plan thread reserved it for PR E; D-174 to D-191 belong to other open PRs.
- **Decision:** build the 17 shared design parts as one PR (PR E) and record these rulings:
  1. Health-service brand colours leave every screen. A service shows as its short name in a neutral tag, or nothing where the name is already written beside it (F-78).
  2. A count shows its time window as a quiet word ("Discharges · any date") only when it differs from what the page title already says or when one strip mixes windows. Window words: now, today, by tomorrow, next 4h, next 24h, last 24h, this week, since 07:00, any date. Which window each count uses stays with F-105.
  3. Undo messages carry one clock time ("Undo until 10:47"), sit bottom-right on desktop and above the pinned bar on phone, and Undo stays on the row for the whole window. The window stays at today's stated 5 minutes.
  4. Words: Tools "Suggested now" becomes "Needs you"; ED Who to call "Suggested next step" becomes "Next escalation step"; Home and Capacity "Forecast" and "likely" become "From ward dates" (the forecast line drops "likely").
  5. A desk never sees a button it can never use; one quiet line names who does it. A button unavailable for now keeps its reason drawn under it, on phone too.
  6. Every enlarged or full-screen view carries a small neutral "Synthetic data" tag.
  7. The Demo panel puts the clock, a Pause and Reset demo first; phone Tools gains a Help row; viewing as another desk shows a slim bar with "Back to coordinator".
- **Why:** these fix approved audit findings (F-03, F-39, F-49, F-54, F-57, F-60, F-61, F-62, F-78, F-94, F-103, F-109 and design critique v2 items 19 to 23) once, in the kit, so every page inherits them.
- **Boundary:** synthetic data only. No clinical value, clinical rule or safety wording changes. Undo logic, desk permissions, focus paths, count definitions and the header progress label are built in PR C; PR E adds the shared look and kit parts. Approves no release.

## D-193. Checked travel times wait until after the demo (13 November 2026)

- **Date:** 13 November 2026, 8:36 PM AWST (12:36 UTC). D-192 is claimed by open PR #1658, the shared design parts pull request. **Decided by:** Josh, in the Ward Flow project chat ("Please defer the travel times").
- **Decision:**
  1. No checked travel times are added before the demo. The app keeps showing only checked travel bands (D-174), so every pair reads as not checked and the Out of area page lists nobody as far from home, saying how many people have no travel time recorded.
  2. Checks that need a travel band test that honest "not recorded" state instead of failing. They are not skipped or disabled. Their full paths come back when checked times are added.
  3. This replaces the Fixes thread's recommendation to supply one checked time before the demo.
- **Boundary:** sets no clinical value and adds no travel time.

## D-194. Time audit answers (13 November 2026)

- **Date:** 13 November 2026, 9:16 PM AWST (13:16 UTC). **Decided by:** Josh, "Yes to all recommendations" in the Ward Flow project chat, on the five calls from the thread "Audit and fix time handling".
- **Decision:**
  1. **ED wait ladder names (clinical, built in the clinical pull request):** the four values-register entries are renamed to match the D-108 ladder: 3 hours, step 1 "Ask wards"; 8 hours, step 2; 24 hours, step 3; 48 hours, step 4 "Tell the executive on call". The values do not change.
  2. **TV legal board "Ending soon" (clinical, built in the clinical pull request):** it uses the signed 3-hour "due soon" value instead of an unsigned 24-hour window.
  3. **Waits over 24 hours (clinical display rule, built in the clinical pull request):** they go back to neutral, per D-24, on the TV and the Delays board.
  4. **"One shift" wording (clinical register wording, built in the clinical pull request):** the break-glass and cover lengths stay at 12 hours, and the words say "12 hours", not "one shift".
  5. **Training clock (product, built in the system-fixes pull request):** the signed-in site keeps the scripted 10:42 clock, with +15 min in training, as intended under D-150. The header labels it "Training clock".
- **Also (enforces D-93, no new ruling):** a legal "as typed" line shows the date, never "N days ago" or "in N days".
- **Boundary:** no signed number changes.

## D-195. Merge each pull request when its checks pass (13 November 2026)

- **Date:** 13 November 2026, 9:29 PM AWST (13:29 UTC), with the plan changes approved at 9:41 PM AWST (13:41 UTC). **Decided by:** Josh, in the Ward Flow project chat: the direction at 9:29 PM, then "Yes to all recommendations" on the plan changes that follow from it (plan thread, fix-plan-all-issues.md "Critical path" and stress-test points 2, 6, 7 and 10).
- **Decision:** the fix round has no calendar dates. Each pull request merges as soon as its build and checks pass, and Josh's sign-offs happen when each item is ready. The 22 November freeze (D-184) stays as the latest cut-off.
  1. The shared design parts and the Home, Ward and Capacity pull requests arm auto-merge only together, at Josh's joint go. Until then, the shared design parts pull request is merge-ready, not armed.
  2. Time-audit fixes go into the system-fixes pull request until its final test run starts.
  3. F-101: the system-fixes pull request builds the Change button and the Undo timing; the clinical pull request adds the labels only.
  4. There are two script walks on the clinical pull request's build before Josh's clinical go.
  5. Audit prompts 18 and 11 run after the release that carries the last merge. Prompt 13 runs two days before the demo, and prompt 8 on the demo morning.
- **Boundary:** every gate stays: tests, auto-merge only, no stacked pull requests, the D-number ledger and the release rule (only the daily release or Josh's "release now" moves the live site).

## D-196. Threads decide on their own to keep work moving (13 November 2026)

- **Date:** 13 November 2026, 9:49 PM AWST (13:49 UTC). **Decided by:** Josh, in the Ward Flow project chat: "can you tell all threads to work autonomously and make decisions on their own without me to keep work moving efficient and as fast as safely possible".
- **Decision:** where a thread would normally ask Josh, it takes its own recommendation, records it (with a D-number where needed) and tells the coordinator in one line.
- **Still Josh's:** clinical values and legal calls; his sign-off gates (the script re-check, the clinical go, the joint design go, "release now" and the release pause); anything irreversible or outward-facing; anything that would break a project rule.

## D-197. System-fixes calls taken under D-196 (13 November 2026)

- **Later changed (26 December 2026 check):** partly replaced by D-481 (community Decline works).
- **Date:** 13 November 2026, 9:55 PM AWST (13:55 UTC). **Decided by:** the Fixes thread, under D-196. Each call is the thread's own recommendation; none sets or changes a clinical value or a legal rule. Josh can reverse any of them.
- **Decision:**
  1. **Undo messages that name no time** keep their short timer (about 8 seconds) for the demo. They promise no time, so they are honest, and longer timers would put more messages on a 1366 x 768 screen. Revisit after the demo.
  2. **Reset** clears the Tools reminders and call log for the demo day.
  3. **Reset wording (F-34):** Reset keeps the demo clock running; the confirm says it does not set the clock back to its start time.
  4. **Midland Decline and Ask for more** keep saying they are not wired in the demo.
  5. **The ward TV "Going out" panel** names its held-up count as "confirmed held up", using the by-tomorrow window (D-191).
  6. **The clinical board's "Today" lane** uses the same by-tomorrow held-up window (D-191).
  7. **The ward desk's Pull** on Home, Alerts and History arrives with the Home, Ward and Capacity redesign, not in the system fixes.
  8. **Guard registers:** the new time constants are entered in the existing guard registers with their reasons.
  9. **After the demo:** reserving space for the transport form's legal-reason field (F-106), and the duplicate-patient check on a given name alone (F-119, with the Add patient fixes).
  10. **Network bed counts** stay visible to every desk as now; the counts are totals, not patient detail.
  11. **Zone words:** the demo's board clock and the times it stamps say "demo time"; the signed-in site says "AWST" (F-113). Typed-time form labels follow the same rule, and the Help glossary says so.
  12. **Community sample days** use the house day format ("Thu 23 Sep").
  13. **The sample day's closed ward** is never one that open asks are waiting on (A16-17), and never a ward that already carries another adverse example.
  14. **Worked examples** stay off until switched on in Tools (A16-14). The demo script's Setup step switches them on, so the demo is unchanged and a fresh board shows only the base day.
  15. **Code seams:** the new shared date formatter (`wf/format`) and the offline boundary for the health check are entered in their registers as recorded.
  16. **Month words:** dates keep the Australian "Sept" from the shared formatter.
  17. **Comparison tables:** a "Dates met" cell whose two counts are both withheld reads "not shown", not "an unstated number of an unstated number met"; one withheld count keeps the F-55 sentence.
  18. **Tomorrow's short** adds each bed kind's shortfall too, the same rule as today's (D-191 item 6), so the headline equals the sum of the kinds shown beside it and never nets off a spare youth bed (Audit G FM-8). This applies on Capacity (the network forecast and its scenarios). The Ward page's own tomorrow line keeps the plain sum for now, because it shows one ward, and the by-kind code would push it past its phone size limit; it follows after the demo.
  19. **Ward page "Discharges today"** counts only open releases dated today; a past-date release stays under "Past date" (F-151, Audit G FS-1).
- **Boundary:** clinical values, legal calls, Josh's sign-off gates, anything irreversible or outward-facing, and project-rule exceptions still go to Josh.

## D-198. One owner per screen for forecast words, and "reserved bed" retired (13 November 2026)

- **Date:** 13 November 2026, about 10:00 PM AWST (14:00 UTC). **Decided by:** the "Plan fixes for every audit finding" thread under Josh's standing autonomy direction (D-196), not by Josh. It settles review item E-1 on PR #1658 and the overlap between PR E and PR F.
- **Decision:**
  1. One owner per screen for the D-192 ruling 4 words "Forecast" and "likely". PR F changes every page-level line (Home planned list, the three Capacity files, the Ward phone row). PR E changes only the shared kit words and the Home beds-gap line. The TV line goes in PR C if it fits, otherwise after the demo.
  2. The Home ED-wait row reads "18 reach 24 hours in ED by tomorrow unless placed", and "Forecast · 10 at Armadale ED · See who" becomes "From ward dates · 10 at Armadale ED · See who". PR F builds both.
  3. "reserved bed" joins the word list's banned words (say "Pulled", D-81). The one ED medical-deterioration safety line that uses it stays word for word, as a listed exception, and goes on the clinical sign-off sitting list.
- **Why:** two PRs editing the same lines would clash and could leave a page half-changed; "reserved bed" means the same as Pulled and confuses the bed states.
- **Boundary:** wording only. No clinical value, clinical rule or safety wording changes; the safety line is untouched until the clinical sitting rules on it.

## D-199. ED and Ward phone limits raised past the allowance (13 November 2026)

- **Date:** 13 November 2026, 11:37 PM AWST (15:37 UTC). D-198 is claimed by open PR #1658. **Decided by:** Josh, choosing "Yes, raise ED and Ward by ~7 KB" on a decision card in the Fixes thread.
- **Decision:** PR C (#1660) raises the ED page's phone script limit from 538.5 to 545.5 KB (+7.0) and the Ward page's from 618.2 to 625.4 KB (+7.2), past the 5 KB a pull request may add without asking (D-82, D-111).
- **Why:** both pages' own code is the same size as main; the growth is the shared script every page loads (real fix and time-audit code), after a trim that took 6 to 20 KB off every page. The next lever, swapping `tailwind-merge`, is too large a change before the demo. Detail: `docs/script-budget-history/2026-11-13-pr-c-system-fixes.md`.
- **Follow-up (14 November 2026, 12:46 AM AWST, 16:46 UTC):** Josh chose "Yes, raise Ward, ED, Referrals" on a second card in the Fixes thread, after the CI fixes added about 0.3 KB to the shared script (the Ward desk's bed seats, F-150). Final limits: ED 545.8 (+7.3), Ward 625.6 (+7.4), Referrals 595.3 (+5.4, past the 5 KB allowance).

## D-200. Shared design parts and the Home, Ward and Capacity redesign go live together (13 November 2026)

- **Date:** 14 November 2026, 12:48 AM AWST (13 November, 16:48 UTC). **Decided by:** Josh, "Please go ahead with all your recommendations", taking the coordinator's joint-go recommendation for PR E (#1658) and PR F.
- **Decision:**
  1. The joint go for PR E and PR F comes after the 6 am Perth release on 14 November, so the two never reach the live site one without the other. D-201, seven minutes later, gave the go and lets the merges run overnight on its own conditions.
  2. Until that go, each stays ready (checks green, reviewed) with auto-merge off. At the go both are armed; whichever merges second carries the FM-13 change (the Home pull message passes its Undo time to the shared toast).
  3. They go live together at the next normal release. If the second merge looks likely to run past 9 pm Perth (21:00 UTC), the coordinator is told at once, so Josh can pause the release.
  4. Before the go, the two are walked together locally at 1366 x 768.
- **Why:** E changes the shared parts F's pages are built from. Shipping one without the other would show the room half of each design.
- **Boundary:** a release-timing ruling only; it approves no release and changes no clinical value.

## D-201. Overnight merging without Josh (13 November 2026)

- **Date:** 14 November 2026, 12:55 AM AWST (13 November, 16:55 UTC). **Decided by:** Josh, "Go ahead with all recommendations and autonomously and ensure you autonomously merge the GitHub PRs as well overnight", as worded by the plan thread in `merge-day-checklists.md`.
- **Decision:** the joint E and F go (D-200) is given, and the owning threads merge their own pull requests overnight, by auto-merge only:
  1. PR C (#1660) merges itself when green. The clinical PR (#1656) stays held.
  2. PR E (#1658) and PR F each get ready on their own: checks green, must-fix review items closed, merge checklist items 1 to 8 done, including the joint local walk at 1366 x 768.
  3. E arms first, and only once F is also ready and F's local trial of main with E passes. After E lands, F merges main in, takes the FM-13 change (the Home pull message passes its Undo time to the shared toast), goes green and arms.
  4. E arms by 3:30 AM AWST (19:30 UTC) at the latest, so both can go live together at the 6 am release. Past that time neither arms until the 6 am release has run, and both merge during the day; D-200 still holds.
  5. If F looks like missing 5:30 AM AWST (21:30 UTC) after E has landed, the coordinator is told at once.
- **Why:** Josh asked for the merges to go ahead overnight without him, while D-200 keeps the two designs reaching the live site together.
- **Boundary:** merge timing only. It approves no release, and changes no clinical value and no hold.

## D-202. Joint go summary recommendations (14 November 2026)

- **Date:** 14 November 2026, 1:19 AM AWST (13 November, 17:19 UTC). **Decided by:** Josh, "Go ahead with all recommendations" on `joint-go-summary.md`, relayed by the plan thread.
- **Decision:**
  1. "Obs not recorded" on the Ward page stays as built: it also counts beds pulled for a person who has not arrived, as "Staff on constant obs" does (26 October rule). Its screen-reader label says "including pulled beds".
  2. The ED site page and Statistics may rise more than 5 KB over PR C's phone limits in the shared design parts PR (#1658), but only after a trim has been tried. The final measured figures are recorded in `script-budget.json` and its history.
- **Why:** the reviewer's and the plan thread's recommendations, accepted together so the joint E and F go (D-201) is not held on a sub-kilobyte size gap.
- **Boundary:** the clinical questions in the same summary (observation level on every pull) are not covered; they are asked separately. No clinical value changes.

## D-203. Scoped takeover of PR E and PR F by the E thread (14 November 2026)

- **Date:** 14 November 2026, 7:01 AM AWST (13 November, 23:01 UTC). **Decided by:** Josh, on a decision card from the plan thread.
- **Decision:** the E thread (Audit C) takes over PR F (#1659) as well as PR E (#1658) until both merge, because the F thread had reported a usage limit. It may arm auto-merge on both under D-201. No other PR, no force-push, no stacking.
- **Why:** so the joint E and F go (D-200, D-201) did not wait days for the F thread.
- **Undone:** at 23:16 UTC the same day, because the F thread resumed; F stays with its own thread. The E thread pushed nothing to F's branch and passed its F work over as patches.

## D-204. A signed triage shows the desk's name (14 November 2026)

- **Date:** 14 November 2026, 7:05 AM AWST (13 November, 23:05 UTC). D-203 is claimed by open PR #1659. **Decided by:** Josh, "Yes to all recommendations above. Defer 2 and 3" in the Ward Flow project chat, answering the coordinator's post whose first item recommended that a signed triage show the desk's name instead of the nurse persona's name (go question 4 for the held clinical PR).
- **Decision:** a signed triage, its summary, its iSoBAR "Identify" line, the patient card's "Signed … by" line and an unsigned triage's "Reviewer" name the desk by its own name ("Bed coordinator", "ED clinician", "Nurse in charge"), never the desk's sample persona. This changes how D-189 item 9(f) (A9-29) is shown; the signer is still read from the saved record's desk.
- **Still open:** the words for fit to travel recorded as "Not cleared" (go question 2). The held clinical PR keeps its hold until Josh says "lift the hold".
- **Boundary:** synthetic data only. No clinical value, threshold or rule changes. Built in the held clinical PR (#1656).

## D-205. Release now once each PR merges (14 November 2026)

- **Date:** 14 November 2026, 7:15 AM AWST (13 November, 23:15 UTC). **Decided by:** Josh, "Please launch everything live that is working now".
- **Decision:** a release-now go (the "release now" of AGENTS.md hard rule 12) for each PR as it merges, once its merge commit's main CI passes. The plan thread runs the release; E and F still go live together (D-200).
- **Boundary:** only work that has merged and passed main CI. No clinical value changes, no live data writes.

## D-206. CodeQL storage alerts are false positives for the demo (14 November 2026)

- **Date:** 14 November 2026, 7:15 AM AWST (13 November, 23:15 UTC). D-203 is claimed by open PR #1659. D-205 is claimed by open PR #1659. **Decided by:** Josh, in the Fixes thread ("Go ahead with recommendations"), on the recommendation to dismiss these alerts.
- **Decision:** the CodeQL "clear-text storage of sensitive information" alerts #35, #36, #37, #39, #40, #41, #50 and #51, and the "incomplete string escaping" alert #30, are dismissed on GitHub as false positives with the note "synthetic demo data only; revisit in privacy review before real data". Every other alert raised on PR C (#1660) is fixed in code in PR #1661.
- **Why:** the prototype keeps its synthetic demo day, drafts, "since last look" snapshots, chosen service and mockup device in the browser's session or local storage by design; nothing stored is a password, token or real patient record. For #30, escaping backslashes would print doubled backslashes inside the code spans of `docs/skipped-tests-inventory.md`.
- **Follow-up:** the privacy review required before any real data covers what the browser stores, for how long, and on shared ward PCs. A dismissal can be reopened.

## D-207. Fit to travel recorded as not cleared, and the clinical go (14 November 2026)

- **Date:** 14 November 2026, 7:12 AM AWST (13 November, 23:12 UTC). D-205 is claimed by open PR #1659. **Decided by:** Josh, in the Ward Flow project chat: "1. Lift the hold", then "Fit to travel: not cleared" in answer to the coordinator's question on the words for go question 2, and "Go ahead with recommendations" in the clinical PR's thread.
- **Decision:** when medical clearance is recorded as "Not cleared", the fit to travel check at booking, Mark handover ready, collection and arrival reads "Fit to travel: not cleared", and a saved reason names it the same way. "Fit to travel not recorded" stays for a journey with no clearance recorded. Both still ask for a reason and never block (D-187 item 10, D-189 item 9(e)). This settles go question 2.
- **Clinical go:** Josh lifted the hold on the clinical PR (#1656). It may merge once its required checks pass. Review questions 2, 4 and 9 and the items labelled "not signed", "to verify" or "not stated" stay open for the clinical sitting.
- **Boundary:** synthetic data only. No clinical value or threshold changes. Built in #1656.

## D-208. Appraised findings: fix three real display bugs (14 November 2026)

- **Date:** 14 November 2026, 8:40 AM AWST (00:40 UTC). **Decided by:** Josh, "yes to all recommendations" on the appraisal of a pasted list of 15 findings, in the thread "Check which remaining-issue findings are real".
- **Decision:**
  1. Fix in one small PR: ED bays show "Bay not recorded" instead of a number made up from the record's id (B3); the TV unlock box in the demo no longer asks for a password it does not need (A2); a repeated acknowledgement of the same task by the same role is not saved twice (B7). This replaces the event's earlier append-only design: the record names only the role, and only the coordinator acknowledges, so a second entry added nothing but a duplicate.
     Ward bed tiles (B4) are not changed. The positional tags the finding named were never shown; the tiles follow the bed-number rule (locked beds are numbered first) that the placement checks also use, so relabelling tiles alone would offer placements the checks then refuse. The remaining gap, a stay whose recorded bed kind differs from its bed number's kind, needs the bed seating to change and waits until after the demo.
  2. Test accounts: one read-only Supabase read of the 8 test accounts' access dates. Result: all expire 2 February 2027, so the reported 16 November expiry was wrong and nothing changes.
  3. The old audit worktree on Josh's PC stays until after the demo. A read-only check found its branch merged into `main` (#1501) and no unsaved files, so removing it later loses nothing.
- **Why:** of the 15 findings, 3 were wrong, 1 already fixed, 1 a repeat and 3 only partly right. These were real and cheap to fix, and B3 cut against D-21 (show only what is recorded).
- **Boundary:** no clinical value or rule changes.

## D-209. Nine open clinical items signed, avoiding restriction and friction (14 November 2026)

- **Later status (26 December 2026):** items 1 and 2 are settled by D-555. Item 10 stays open.
- **Date:** 14 November 2026, 9:38 AM AWST (01:38 UTC), and 9:48 AM AWST (01:48 UTC) for item 3(b). D-208 is claimed by open PR #1663. **Decided by:** Josh, in the "Sign the nine open clinical items" thread: "Yes to all recommendations please. But avoiding restrictive and friction also. Dont do anything to interrupt the PR1659", then "Intermittent, every 30 min" on the decision card for Saoirse's observation level.
- **Decision:** the nine items D-189 left open (sitting questions Q17, Q18, Q20, Q22, Q23, Q32, Q40, Q41 and Q42), plus Q28, are settled as follows. Where a choice was open, the least restrictive reading that adds no new block was taken.
  1. **Calder Ridgeholt and long ED waits (Q17).** Left as is for the demo; the script still avoids her row. Whether a tier 1 person may sit with no form time, review, ward asked or reason stays open for after the demo.
  2. **Keira Pellingworth (Q18).** Tier 1, a locked bed and General observation are signed as reading true together; her referral records no risk flags; a Form 1A (referral for examination, written in ED four hours before now) is on file before her Form 3B. Still open: the printed Form 3B is headed "Forms 3A and 3B", so whether a 3A also belongs is for the sitting.
  3. **Saoirse Loxbury (Q20).** (a) She is referred to a locked ward, Graylands Adult Secure, not SJGM Adult Open; her need reads Secure. (b) Her ED observation is Intermittent, every 30 minutes (the register's longer intermittent interval).
  4. **Cyril Coldharbour (Q22).** Kept as written, including legal status "Not recorded" and medical clearance unconfirmed. Act 3 is unchanged.
  5. **Observation levels on the sample day (Q23).** Every ward stay stays General, and the "sample mix, not clinical guidance" label stays. No stay is made "Not recorded".
  6. **Aboriginal status and interpreter need at signing (Q32).** Warn-only, as now; signing never waits for either.
  7. **Triage see-by windows (Q40).** B 2 hours, C 12 hours, D 48 hours and E 2 weeks are signed for the prototype, matching WA Health's "Triage to Discharge" Mental Health Framework, Version 11.0 (9 August 2021), Appendix 1, Crisis Triage Rating Scale, word for word. The follow-up choices and "Review risk by" stay unsigned.
  8. **Crisis numbers (Q41).** The five numbers read "checked by Josh on 14 Nov 2026", checked against the Mental Health Commission WA Helplines page (last updated 3 November 2026). No numbers are added. They stay copy-only text (D-189 item 5).
  9. **Authorised hospitals (Q42).** Sixteen sample wards read "Involuntary admissions: authorised (Chief Psychiatrist register, 7 Sep 2026)"; the two SJG Subiaco wards read "not on the authorised register (7 Sep 2026)"; the four invented older adult wards at RPH, SCGH, FSH and Graylands, and every demo-network ward, read "not stated". Authorisation steers no placement: the fit check, bed finder, held beds, transport and arrival are not filtered or refused by it (D-189 item 8 stays off).
  10. **Transport paperwork (Q28).** Deferred to the sitting after the demo; the "rule not signed" label stays. A Form 4B on its own does not clear the order check, as today.
- **Why:** items 7, 8 and 9 match published WA sources read on 14 November 2026. The rest are Josh's clinical calls on synthetic stories. "Avoiding restrictive and friction" means no new block, no steering and the least restrictive observation level that fits.
- **Boundary:** synthetic data only; a prototype, not validated clinical decision support. No real authorisation status is relied on for a placement.

## D-210. Mechanics and clock audit fixes (14 November 2026)

- **Date:** 14 November 2026, 9:53 AM AWST (01:53 UTC). **Decided by:** Josh, in the "Fix app mechanics and clock faults" thread: "Yes to all recommendations. Except ED will alert the ED team screens please and clinician roles. fix everything in 1 PR", answering the ten questions of the mechanics and clock audit (`audit-handover/mechanics-clock-audit-2026-11-14.md`).
- **Decision:**
  1. **Offline saves** record the time the person acted. The engine accepts it only when it is not later than the server's time and not earlier than the record's last change; history shows "entered offline, sent HH:MM". Otherwise the save is refused and the person is asked to redo it.
  2. **A typed legal expiry that passes** for a person admitted on a form raises Act now on the ward desk, a coordinator alert and the Forms counts. For a person still in ED, the alert also reaches the ED team screens (ED desk) and the ED clinician role, as well as the coordinator.
  3. **TV legal board** matches Forms, Delays and ED: red "Act now" within the Settings urgent warning, amber "Ending soon" within the Settings soon warning. The TV "forms ending soon" figure counts amber rows only.
  4. **Tier overdue waits** count from the referral time. With no referral time, the screen says "Referral time not recorded" and never shows the person as overdue. No clinical value changes.
  5. **Stay and patient legal status:** the TV uses the patient page's rule and the same "statuses differ" mark.
  6. **Form 3E** is recorded one way only, as a new form that supersedes the 3A. A 3C after a 3D is refused.
  7. **Pull form for an ended form** shows "Form 3B ended HH:MM" as information and leaves the form "Not recorded". An ended form or a passed expiry is never copied forward.
  8. **A bed held for someone admitted elsewhere** is flagged on the coordinator's Home with an offer to release the bed. The admission is not blocked.
  9. **Repatriation security** follows the stay's locked or open bed type, not the ward.
  10. **One PR** for every finding of the audit (H1 to H10, M1 to M15 and the Lows), each with a guard test, fixed at the shared rule rather than per screen.
- **Why:** the audit found five root mechanisms behind about 45 faults: the same fact worked out separately on each screen; steps stamped when delivered, not when done; linked records not changed together; capacity mixed into suitability checks; and a setting inferred from the records a desk can see.
- **Boundary:** synthetic data only. No clinical value or threshold changes. Josh chose to merge before the 22 November freeze (14 November, 04:50 UTC).
- **Phone size (decision card, 04:33 UTC):** Josh allowed Home and Ward's phone script limits to rise 5.4 and 5.5 KB, past the 5 KB a PR may take alone, because the growth is the engine fixes every screen loads (`docs/script-budget-history/2026-11-14-pr1670-mechanics-clock-fixes.md`).
- **Movement phone size (decision card, 05:31 UTC):** after #1668 merged first, Josh allowed Movement's phone script limit to rise 5.1 KB over main's (627.8 to 632.9), 0.1 KB past the allowance, as the same shared-engine growth.

## D-211. Not medically cleared pauses onward transfer (14 November 2026)

- **Date:** 14 November 2026, 12:16 PM AWST (04:16 UTC). **Decided by:** Josh, "continue with all recommendations" on the plan thread's recommendations for the fit to travel check, then, in the Ward Flow project chat, "yes go ahead with this" on option 1: keep the rule that a not-cleared journey cannot go on, and fix the screen text that offered a way round it.
- **Decision:** when medical clearance is recorded as "Not medically cleared", onward transfer stops until the patient is cleared again. The engine's refusal of booking, Mark handover ready, transport accepted, en route, collected and arrived stays. The screens now match it: the booking form and the handover, collection and arrival checks no longer offer "save without a reason" or "Continue without a reason", and say "Onward transfer is paused until re-clearance." instead. "Fit to travel not recorded" (nothing recorded) is unchanged: a reason is still asked for and never required (D-187 item 10, D-189 item 9(e)).
- **Why:** D-207 said a not-cleared journey asks for a reason and never blocks, but the engine already refused the step, so the screens offered a way on that could not work. A recorded "not cleared" is a clinical stop, not a missing fact.
- **Replaces:** the "never block" wording of D-207 for "not cleared" only. D-207's words "Fit to travel: not cleared" stay.
- **Boundary:** synthetic data only. No clinical value or threshold changes. Built in #1668.

## D-212. The master stress test replaces Audits 6, 11 and 18 (14 November 2026)

- **Date:** 14 November 2026, 12:43 PM AWST (04:43 UTC). **Decided by:** Josh, "ok go ahead with next recommendations please" on the Audit G thread's recommendation, then at 12:44 PM AWST (04:44 UTC): "1920×1080 run at this size also as this is the most common size for monitors in hospital", and at 12:47 PM AWST (04:47 UTC), in the Ward Flow project chat, asking to add Audit 6: "Please send audit 18, 11 and audit 6 as well please with the full walkthrough".
- **Decision:**
  1. The master stress test replaces Audits 6, 11 and 18; their checklists and full walkthroughs are handed to it. If the stress test has not run by the 22 November freeze, the fallback is one session on Josh's PC.
  2. Screen checks and demo rehearsal run at 1920 by 1080, the most common hospital monitor size, as well as at 1366 by 768.
- **Why:** one run instead of three covers the same ground with less waiting before the demo.
- **Boundary:** no app, clinical value or data changes. Recorded in #1668.

## D-213. The clock follows Perth time from one setting, and the stored signed-in world is moved onto it (14 November 2026)

- **Date:** 14 November 2026, 9:53 PM AWST (13:53 UTC). **Decided by:** Josh, in the Ward Flow project chat, answering item 1 of the stress test questions: "The clock should easily be able to be changed. However, please link it automatically to AWST (Perth time), also ensure it is live please and this is reflected in the demo."
- **Decision:**
  1. The app's time zone is one setting, `WARD_TIME_ZONE` in `src/lib/ward-time-zone.ts`, default `Australia/Perth` (AWST). Every clock face, day zero, typed time and date label reads it; offsets come from the zone's own rules. The backend config keeps one copy, held equal by a test.
  2. The stored signed-in world, made by an older build with day zero at a UTC midnight, is moved onto the Perth midnight before it: day zero 8 hours earlier, every stored instant 8 hours later, so every real moment stays put and only the clock face changes (findings Desks-R5-1, Together-X1a-2). The one-off data fix is `backend/ward-flow/proposals/019-perth-day-zero.sql`, run by hand on a copy first, then on the named Ward Flow database in a quiet window, with a backup and an exact rollback.
  3. The public demo already starts its day at the Perth midnight of the day it opens, through the same setting, and keeps its scripted 10:42 opening time so the script's timed moments line up (D-190 stands). Josh, 10:26 PM AWST (14:26 UTC), decision card: "Keep scripted 10:42 start".
- **Why:** every signed-in board, referral, letter and legal time read 8 hours behind Perth.
- **Boundary:** synthetic data only. No clinical value changes. Not a user-facing Settings control.

## D-214. Stress test answers: severity, legal wording, stale counts, the site bed manager and one Beds ready figure (14 November 2026)

- **Date:** 14 November 2026, 9:53 PM AWST (13:53 UTC). **Decided by:** Josh, "Apart from those 2, yes to all recommendations", and for item 7: "Ensure all screens align because I need the behaviour determining those numbers to all align".
- **Decision:**
  1. A diversion back to ED that the ward and ED never see (Together-X1b-3) and the Leave page naming the wrong bed (Demo-Rules-RV1b-5) count as Critical for real records. Both are fixed.
  2. Demo script Act 6A says the signed D-209 item 9 "authorised" wording; the worked examples stay off until the legal-mismatch display is live.
  3. A recorded legal mismatch reads "Legal status does not match this ward. Check before moving." It shows on the ED board, patient page, Handover, and as a "Legal mismatch" chip on Movements, Search and the Capacity drawer. Display only.
  4. A ward bed count is stale after the signed 1 hour (`bedCountFresh`, D-63) on every screen. This replaces P025 (27 October 2026, option B: each ward keeps its own time).
  5. The site bed manager may confirm bed numbers (AK-A-03), and its answer page hides the referral decisions it cannot take, naming who answers.
  6. "Beds ready now" is one figure on every desk: a desk not sent a ward's records gets a count-only ready partition for it, with no person or record id (Demo-Rules-RV2-17).
- **Why:** findings from the 14 November master stress test.
- **Boundary:** synthetic data only; display and permission alignment, no new clinical threshold.

## D-215. Stress test answers for after the demo (14 November 2026)

- **Later changed (26 December 2026 check):** partly replaced by D-226 (Form 3E), D-254 (am/pm on screen).
- **Date:** 14 November 2026, 9:53 PM AWST (13:53 UTC). **Decided by:** Josh, "yes to all recommendations" (items 8 to 13).
- **Decision:**
  1. Form 3E: whether it ends the order is decided after the demo; legal form entry stays off the demo script. Until then a record after an ended order warns in plain words and never blocks (AK-L-14), and the Forms count shows only forms in force.
  2. Speed target: Home appears within 4 seconds on a weak mobile signal. A target, not a CI gate, and it does not block the demo.
  3. After the demo: every save writes one History line naming the desk that acted; one definition of a late arrival (the estimate plus the signed 1 hour, with a notice to the referrer and the accepting ward); each Statistics window and its start written into the definitions in Perth time; am/pm on screen, with the 24-hour clock kept in printed legal times.
- **Boundary:** recorded now, built after the demo (see the post-demo backlog).

## D-216. The 36 sign-off recommendations from the stress test pack (14 November 2026)

- **Date:** 14 November 2026, 9:53 PM AWST (13:53 UTC). **Decided by:** Josh, "yes to all recommendations" on item 14.
- **Decision:** all 36 recommendations tagged "Needs your sign-off" in the stress test pack (`master-stress-test/pack/recs/`) are approved as written, with these choices: Capacity draws its 90% and 98% bands; the 7-day discharge-plan prompt is added; the default broadcast length is 4 hours; one figure dictionary (R-FIGS-9) and one permission source (R-STRUCT-1) come after the demo. The items built in this PR and those deferred are listed in the post-demo backlog.
- **Boundary:** synthetic data only. No signed value changes except as named in D-214.

## D-217. Hand check answers: medical trips and Undo after referring (14 November 2026)

- **Date:** 14 November 2026, 10:13 PM AWST (14:13 UTC). **Decided by:** Josh, "Yes to all recommendations", on the hand-check questions.
- **Decision:**
  1. A medical trip expected to last over 24 hours flags the held bed for review when the trip is recorded, as D-106 describes. Words only; the bed is never freed automatically.
  2. The public demo offers Undo after the coordinator refers a person to wards, as the signed-in site does.
- **Boundary:** synthetic data only. No value changes.

## D-218. No legal disclaimer wording on screens (14 November 2026)

- **Date:** 14 November 2026, 10:31 to 10:33 PM AWST (14:31 to 14:33 UTC). **Decided by:** Josh, in the Ward Flow project: "Remove all the excessive wording in the designs in tables. I. E like within 1 hour as typed for forms etc", "Remove all the legal wording like as typed not legally checked please", "Remove from the actual build and mockups", "Remove all things like this" and "Avoid all the excessive legal phrasing in the actual site please!"
- **Decision:** a standing wording rule for every screen, table, print, copied text, help page and tour step. Ward Flow does not add hedging or disclaimer phrases to what it shows, and a table cell holds the value or a short label only, with any needed explanation once in the header or a tooltip: no "as typed", "not legally checked", "legal limits not checked here", "as entered", "not verified" or "check before relying", and no paragraphs whose only job is to disclaim. A legal form time reads "Ends 15:42" or "Ended 15:42".
- **Second rule (14:39 UTC):** Josh, "Extra wording should play a role. Not just policy or empty etc". Words stay on a screen only if they tell someone what to do or prevent a mistake. Policy text, filler, empty-state padding and anything the screen already shows are cut. A desk that can never use an action sees no button and no "who does this" line (D-192 item 5 hides the button). Josh's ruling on each open recommendation (remove, a one-word label or tooltip, or keep one short line) is copied into [backlog.md](backlog.md) for the build that takes it up.
- **Arrival form (14:59 UTC):** Josh, "Yes to your recommendation". The arrival plan form no longer promises that a late notice goes to the referrer and accepting ward (Together-X1b-5), because none is stored yet. The notice itself is built after the demo with the one late-arrival rule (D-215).
- **Replaces:** the wording parts of D-93 ("Ends 15:42 as typed"), D-139 (leave return times "as typed") and the "Not legally checked" notice kept in the 11 November Legal forms sign-off and the Triage banner. Their behaviour is unchanged.
- **Unchanged:** D-93 and D-70 behaviour. A legal time is still shown only as the time a person entered from the form, never as a countdown, and nothing works out a Mental Health Act period. Warnings that ask someone to act stay, with their words: the legal status mismatch warning, "Check authorisation", "Save Form N anyway", the real-identifier note, and the "within 1h", "within 3h" and "passed" band words beside their colours. "Not recorded" stays, because it is a state, not a disclaimer. The one synthetic data line in the footer stays (hard rule 1).
- **Boundary:** wording only. No clinical value, threshold or saved field changes.

## D-219. Figures, History, late arrivals and permissions are built before the freeze (14 November 2026)

- **Date:** 14 November 2026, 10:02 PM AWST (14:02 UTC), 10:12 PM AWST (14:12 UTC) and 10:30 PM AWST (14:30 UTC). **Decided by:** Josh. At 14:02 UTC, in the Ward Flow project chat: "Go ahead and launch fixes and plan fixes for all of the issues please except for the design issues". At 14:12 UTC, on the decision card in the "Fix remaining figures, history and timing rules" thread: "Before the 22 Nov freeze". At 14:30 UTC: "Yes to all your recommendations" on that thread's 17 choices (D-220 to D-223).
- **Decision:** D-215 item 3 (History, late arrivals, Statistics windows, am/pm) and D-216's figure dictionary (R-FIGS-9) and permission source (R-STRUCT-1) are built now and merged before the 22 November freeze once checks pass, rather than after the demo. #1673 lands the shared figure, History, late-arrival and permission modules and the figure wiring first, so the design lanes are not held up; the remaining wiring follows in this thread's next PR:
  1. One figure list is the only source of each published figure. Each row names its counting rule, window and scope, and a guard test stops a screen working a listed figure out on its own.
  2. One permission source answers who may act, for the screen and the server alike.
  3. Every accepted save writes one History line naming the desk that acted.
  4. An arrival is late once the estimate plus the signed 1 hour has passed, with a stored notice to the referrer and the accepting ward.
  5. Each Statistics window and its start time are written into the definitions in Perth time. Under Josh's wording rule (D-218; 14 November, 10:39 PM AWST, 14:39 UTC: "Extra wording should play a role. Not just policy or empty etc"), screens show the window without the words "Perth time", and a figure's scope is one word or a tap-to-open ⓘ, never a sentence or a visible "how counted" line.
  6. Screens show times as am/pm. Printed legal times keep the 24-hour clock.
  7. If History or permissions cannot be built and checked safely by 20 November, Josh is told then rather than the work being rushed into the freeze.
- **Replaces:** the "after the demo" timing in D-215 item 3 and D-216 for these items.
- **Boundary:** synthetic data only. No clinical value or threshold changes. Form 3E sequencing (D-215 item 1) is built separately by the clinical rules PR.

## D-220. Which figure is which (14 November 2026)

- **Date:** 14 November 2026, 10:30 PM AWST (14:30 UTC). **Decided by:** Josh, "Yes to all your recommendations" (choices 1 to 4).
- **Decision:**
  1. **Need a bed** is everyone with an open journey, from any origin, not yet holding a bed (the Capacity rule). People still physically in an ED are **Waiting in ED**. Open journeys no ward has accepted are **No ward yet**.
  2. **Held up** on Statistics uses the "due by tomorrow" rule Capacity uses (D-191 item 5). Counts over any date read **Held up · any date**.
  3. Statistics' over 8 hours, over 24 hours and wait bands count only people still in an ED. **ED journeys open** (including people in transit) is its own labelled figure. This applies to the signed-in executive figures too.
  4. The Statistics week runs from Monday 12:00 am to the next Monday 12:00 am, Perth time.
  5. **Discharges today** splits into **Left today** (stays ended since Perth midnight) and **Expected to leave today** (planned date today, not yet left), and **average stay** splits into **Average completed stay** and **Stay so far, median** (R-FIGS-12 and R-FIGS-16, approved in D-216).
- **Boundary:** no clinical value or threshold changes.

## D-221. Late arrivals (14 November 2026)

- **Date:** 14 November 2026, 10:30 PM AWST (14:30 UTC). **Decided by:** Josh, "Yes to all your recommendations" (choices 5 to 9).
- **Decision:**
  1. With no ward ETA recorded, the booking estimate starts the late clock, and the screen says it is the booking estimate.
  2. The late notice is saved when the time is entered and shown to desks at the estimate plus 1 hour. This counts as stored: it works offline and with no desk open.
  3. The referrer (including a community team) and the accepting ward get the notice. The coordinator sees it in Act now and the bell.
  4. Transport marked arrived but not yet confirmed by the ward is not late. A diversion replaces "late".
  5. The coordinator's "Review late arrival" button is removed; old records keep their entries.
  6. "Past ETA" shows from the existing 10-minute value (P068, unsigned, unchanged).
  7. **Sent without anyone saving (Together-X1b-5).** On 14 November, 10:59 PM AWST (14:59 UTC), Josh answered "Yes to your recommendation" on the recheck of X1b-5 (`master-stress-test/run/verify/five-unverified-recheck.md`, option b): on the signed-in site the server's regular 5-minute sweep also checks open journeys and stores any late notice that is due, so a notice no longer depends on a save or on someone pressing a button. The sweep runs whether or not phone push is switched on, and its History line reads "Raised automatically". The demo, which has no server, relies on the notice stored at save (item 2).
- **Boundary:** the signed 1-hour grace is unchanged.

## D-222. History (14 November 2026)

- **Date:** 14 November 2026, 10:30 PM AWST (14:30 UTC). **Decided by:** Josh, "Yes to all your recommendations" (choices 10 to 13).
- **Decision:**
  1. Any desk sees History lines for patients it can already see. Refused saves stay coordinator-only.
  2. A coordinator acting on a ward's or ED's step reads "Bed coordinator, for <ward or ED>".
  3. On the signed-in site, History shows a short staff name (initial and surname) that the access admin enters for each account, stored with each line. The demo shows desks only.
  4. Only reading a notice, opening a referral and the three demo controls write no History line.
- **Boundary:** History lines carry no typed text.

## D-223. Permissions and the clock format (14 November 2026)

- **Date:** 14 November 2026, 10:30 PM AWST (14:30 UTC). **Decided by:** Josh, "Yes to all your recommendations" (choices 14 to 17).
- **Decision:**
  1. A planned admission arriving when the bed count is out of date may use the existing override reasons. The gender check stays non-overridable.
  2. The signed permission answer key (AK-A) is the test table for the one permission source. Any row where the key and the app disagree is listed for Josh. On 14 November, 10:58 PM AWST (14:58 UTC), Josh ruled on the seven disagreements found: "Yes keep the apps behaviour". The app's answer stands and the answer key is corrected for: a statewide coordinator taking back a site sign-off (bed manager only); a service coordinator signing off a site handover (refused, Q61); a service coordinator changing global settings (refused); the transport officer marking a notice read, recording a directory check and acknowledging a bed call (allowed); a service-level access admin switching a site feature (statewide admin only, D-142).
  3. A control a desk can never use is hidden (D-192 item 5). Under Josh's wording rule of 14:39 UTC (D-219 item 5), no "who does this" line is shown with it.
  4. am/pm on screen (D-219 item 6) is built in this PR.
- **Boundary:** no clinical value changes.

## D-224. Explanatory tips open on tap (14 November 2026)

- **Date:** 14 November 2026, 10:44 PM AWST (14:44 UTC). **Decided by:** Josh, agreeing the design list and phasing in the Ward Flow project.
- **Decision:** every explanatory tip is a small ⓘ that opens with a tap, a click or the keyboard, and closes with Escape, a tap outside or a second press. Hover-only tips are not used, because they do not work on phones or iPads. The kit part is `InfoTip` (`src/components/wf/info-tip.tsx`); a definition or scope that would otherwise be a sentence on screen goes in one (D-218).
- **Boundary:** design only. No clinical value, threshold or saved field changes.

## D-225. Design fix phasing (14 November 2026)

- **Date:** 14 November 2026, 10:44 PM AWST (14:44 UTC). **Decided by:** Josh, agreeing the design list and phasing ("yes to all recommendations" at 15:02 UTC covered the plan's defaults).
- **Decision:** the design fixes from the master stress test pack are built in four lanes (A kit, style and print; B Home, alerts, Statistics, TV and demo controls; C beds, legal, ED and ward desk; D movement, patient page and forms), safety and clarity items first, before the 22 November freeze. Speed work (a per-screen speed budget, the demo seed out of the first download, splitting the heaviest screens, first rows first), field types declared once, dropping one change safely and the wording style list come after the 27 November demo, once a speed target is signed. "Pressing a key line copies the number" is dropped. Plan: `master-stress-test/pack/design-build-plan.md`.
- **Defaults taken from the plan:** "Record gender" sits beside "Not recorded"; the clock is named "Board time"; one review word, the one the list uses.
- **Boundary:** design and wording only. No clinical value, threshold or saved field changes.

## D-226. Forms after a Form 3E: continuation forms refused, coordinator reason (14 November 2026)

- **Date:** 14 November 2026, 11:02 PM AWST (15:02 UTC). **Decided by:** Josh, "Yes to all recommendations" in the Ward Flow project chat, on the clinical-rules thread's recommendation (option C of the Form 3E options paper, master-stress-test/run/post-demo-build/form-3e-spec.md).
- **Decision:**
  1. A recorded Form 3E ends the order before it for counts and screens (already built under R-LEGAL-12). The app never changes the stored legal status itself.
  2. After a Form 3E, a continuation-type form (3C, 5B, 6C, 6D) is refused with "Form 3E is recorded. Record the form that starts a new order." A form that starts a new order (1A, 3A, 3D, 6A, 6B) is accepted. One list, `FORMS_REFUSED_AFTER_3E` in `ward-legal-after-3e.ts`.
  3. The coordinator may record it anyway by picking one listed reason: "Paper checked: new order made", "Form 3E recorded in error" or "Other, see paper". No typed text. The reason shows in History. Other desks see the refusal and that the coordinator can record it.
  4. A continuation-type form with no earlier order on file stays a warning only (D-187 item 6), since someone may arrive with a paper from another hospital.
- **Why:** stress-test findings Lead-REC-A-2, REG1-9, REG2-7 and LG-3: a 3C or 6C after a 3E was accepted silently. A refusal with a listed way past stops a wrong record without blocking a real paper form.
- **Replaces:** for these four forms after a 3E only, the "warn, never block" rule for legal order (27 Oct 2026, R-LEGAL-11's "Save Form N anyway"). Everything else stays a warning.
- **Boundary:** synthetic data only; labels, not legal advice. Both form lists are Josh's clinical call. Josh confirmed the release after the morning summary (15 November 2026, 2:51 PM AWST, 06:51 UTC: "Yes to all recommendations"). Built in the clinical-rules PR.

## D-227. A single-sex ward of the other sex reads "Not suitable" (14 November 2026)

- **Date:** 14 November 2026, 11:02 PM AWST (15:02 UTC). **Decided by:** Josh, "Yes to all recommendations", on the clinical-rules thread's recommendation (finding RV2-10).
- **Decision:** in Ask wards (Find a ward), a ward that no recorded reason can open, such as a single-sex ward of the other gender, is listed under "Not suitable", greyed and last, and cannot be ticked. It never reads "Review". The gender gate keeps no override (T10, item 8).
- **Why:** Ask wards said "Review" while the placement drawer said no recorded reason could place the person there.
- **Boundary:** synthetic data only. No change to who may be placed where.

## D-228. A fully locked ward reads "Locked" for a patient who needs an open bed (14 November 2026)

- **Date:** 14 November 2026, 11:02 PM AWST (15:02 UTC). **Decided by:** Josh, "Yes to all recommendations", on the clinical-rules thread's recommendation (finding RV2-2).
- **Decision:** in the patient page's Ask wards, a ward whose every bed is locked, for a movement that needs an open bed, shows "Locked" in amber, in its own group after the open wards that fit. It can still be asked, with no reason needed.
- **Why:** it read "Fits", the same as an open ward. Sometimes the locked bed is the only bed, so it is not blocked; the label stops it reading as an equal fit.
- **Replaces:** the earlier "by design, no change" note for RV2-2.
- **Boundary:** synthetic data only. No placement rule changes.

## D-229. Demo Pause holds Board time, and seeded wait lists match the engine (14 November 2026)

- **Date:** 14 November 2026, 11:00 PM AWST (15:00 UTC). **Decided by:** Josh, in the Ward Flow project chat, asking for every open stress-test issue to be fixed ("Otherwise confirm all issues and launch appropriate threads to fix and address all of them", 14:56 UTC), then "Yes to all recommendations" (15:02 UTC). Built in the "Fix demo and seed data issues" thread.
- **Decision:**
  1. **Pause holds Board time** (stress test D1a-S-1). On this device's demo, the Demo panel's Pause stops Board time as well as freezing the page's lists, and Resume carries on from the paused minute. +15 min and +1 hour still move a paused clock. Reset or a scenario card ends the pause and starts the new day at the paused minute. Loading a file, a restored save or a reload also ends it; after a reload the paused minutes count as time passed. The shared board's clock is the server's, so there Pause stays the page's own pause. This replaces "Pause does not stop Board time, by design" (INV-SCENARIO-011).
  2. **Seeded wait lists are written as the engine writes a waitlist answer** (D1a-E-1): a live referral, a "waitlisted" answer and, for the worked example, the decline that carries its reason. Worked example RD-05 and the standard day's two Royal Perth Adult Secure wait lists now show on the ED board and person page as they do on the ward. A seed check covers every scenario, with and without the worked examples.
  3. **A refused demo day with more patients than beds says why** (RV2-18): "a ward holds more patients than it has beds", as the two-ward-stays refusal already did.
  4. **Seeded ward bed counts stay fresh through the demo.** A count older than the signed bed count time refuses a pull (D-214), and the presenter may wait up to 15 minutes after Reset, so each seeded count is confirmed 6 to 15 minutes before the start. Graylands Older Adult stays stale on purpose, as the ward the script names as still to confirm.
- **Handed on:** the header step count after Mark handover ready (REG2-6, card X12) and the person page for a named ward wait-list stay with no referral (Lead-VM-1) go to design Lane D, whose patient-page work replaces that count and owns that page.
- **Boundary:** synthetic data only. No clinical value or rule changes.

D-230 is reserved for another overnight thread (block noted in PR #1677). D-231 is reserved for another overnight thread (block noted in PR #1677). D-232 is reserved for another overnight thread (block noted in PR #1677). D-233 is reserved for another overnight thread (block noted in PR #1677). D-235 is claimed by open PR #1679. D-236 is claimed by open PR #1679.

## D-234. Record gender on the ED board (14 November 2026)

- **Date:** 14 November 2026, 10:56 PM AWST (14:56 UTC). **Decided by:** Josh, in the Ward Flow project: "Remove excessive wordiness, but make a way to record", answering the design plan's question on recording gender (R-LEGAL-6).
- **Decision:** the ED board's row sheet shows the person's gender, and where it reads "Not yet recorded" it offers the existing Record gender control beside it: a choice with nothing pre-selected and a separate Record gender button. No extra wording is added.
- **Why:** a gender-designated ward refuses a referral with "Record gender first", and the ED clinician who knows the answer had no place on the board to record it.
- **Boundary:** reuses the existing `RECORD_MOVEMENT_GENDER` event and roles. No new rule, field, value or wording. Synthetic data only.

## D-237. A desk's own save is never another desk's change (14 November 2026)

- **Date:** 14 November 2026. **Decided by:** Josh, overnight standing permission (15:00 UTC): "As any issues come up please autonomously identify them and find the recommended fix and address them" and "You are to fix all issues", with the design lane D plan he approved at 14:44 UTC.
- **Decision:** a desk's quick second step on the same record is not refused as "Another desk changed this movement first" because of its own first step (stress test Together-X1b-2, R-MOVE-4). When another desk saved something else in between and no popup is open, the shared client now tells the server which records its own save changed and at which revision (the server's `covered` tokens, sent back as `seen`), as popups already did (CS-19). A real change by another desk is still refused and keeps its words.
- **Officer wording (R-MOVE-4):** the interim "Your last step is still saving" line is not used, because the cause is fixed. A refused Undo says the job has moved on and to check the board for its current step.
- **Left for later:** the recorded hold-up on the person page (R-STRUCT-25) shows the hold-up but not who recorded it or when. That needs a new stored field and is not built here.
- **Boundary:** save mechanics and wording only. No clinical value, threshold or saved field changes.

D-238 is reserved for design Lane D's block (noted in PR #1677). D-239 is reserved for design Lane D's block (noted in PR #1677).

## D-240. The server refuses a return order step on a voluntary stay (15 November 2026)

- **Date:** 15 November 2026, 2:51 PM AWST (06:51 UTC). **Decided by:** Josh, in the Ward Flow project: "Yes to all recommendations", answering the untested-checks report that recommended approving held draft PR #1681 (untested-537, INV-ACTION-230).
- **Decision:** a `RECORD_ABSENCE_STEP` with "Return order made" is refused, with "A return order is not needed for a voluntary stay", when the stay's own record (its movement, else the converted booking, else the patient record) says voluntary and neither the stay nor the patient record shows involuntary. This is A3-13 applied on the server: the screens already hid the step (`absenceStepsFor`), but the server accepted it.
- **Boundary:** any doubt keeps the step allowed. No clinical value, threshold or stored field changes. Synthetic data only.
- **Also ruled in the same answer:**
  1. **Reopen for the daily check** (INV-ACTION-150, recommended as "Mark done and Reopen on Alerts"). No alert row can be marked done: the engine completes only commitments, and the one commitment is the coordinator's daily check, ticked on Waiting with "Mark all checked". So the Reopen button goes there, beside the tick, on the laptop list and the phone line, and records the role and the time. Alerts rows keep their one action.
  2. The phone Undo toast covering Cancel transport at 390 px (INV-A11-024, Low) waits for the post-demo design pass.

## D-241. The 22 November merge freeze is confirmed (15 November 2026)

Replaced by [D-274](#d-274-the-22-november-merge-freeze-is-cancelled-21-november-2026). [Read the original decision](../history/decisions/replaced-ward-flow-decisions.md#d-241-the-22-november-merge-freeze-is-confirmed-15-november-2026).

## D-242. Raise the phone size limits for the permission check and History (15 November 2026)

- **Date:** 15 November 2026, 2:50 PM AWST (06:50 UTC). **Decided by:** Josh, on a decision card in the figures, history and timing thread: "Raise the limits (recommended)", answering "Raise the phone size limits so PR #1683 can merge?"
- **Decision:** PR #1683 raises the phone first-load limits in `script-budget.json` by more than the 5 KB a PR may add without asking (D-82). Most screens rise by about 8.5 KB, the person page by about 14.8 KB and Statistics by about 10.8 KB. Each limit is set at the measured size plus a small margin.
- **Why:** the one permission source (`permit()` and its place rules, D-222 and D-223) and the History category table now run in the browser on every screen, where before only the server ran them. No small, safe trim was found, because the growth is the rule tables themselves. Speed on a weak signal stays a target, not a gate (R-STYLE-16).
- **Left for later:** a trim that keeps the place rules on the server only.
- **Boundary:** size limits only. No clinical value, rule or wording changes.

## D-243. Four follow-ups from the figures, history and timing work (15 November 2026)

- **Date:** 15 November 2026, 2:52 PM AWST (06:52 UTC). **Decided by:** Josh, in the Ward Flow project: "Yes to all recommendations", taking the four recommendations listed in PR #1683.
- **Decision:**
  1. **History on the person's own record (D-14).** Person-record History lines may read the patient link for that person's own record only. Nowhere else widens. Not built in PR #1683: the lines stay off the patient link until a later PR adds that one allowlist entry with its test.
  2. **Account display name.** The `memberships.display_name` migration is applied after the demo, with a backup first. It is not applied now. Any live database change still needs its own go at the time.
  3. **Redundant desk-role hook.** `use-recorded-desk-role.ts` is deleted in a later tidy-up PR, now that the desk stamp records the role.
  4. **am/pm on paper.** Times on screen read am/pm. Legal times keep the 24-hour clock. This includes the daily sheet, the printed-by line, the handover copy and the referral letter, as built in PR #1683.
- **Why:** each was the recommended, lower-risk option. The privacy widening is the narrowest possible, the live database change waits until after the demo, and the clock rule matches D-215 item 3.
- **Boundary:** no clinical value or rule changes. The migration and the D-14 allowlist entry each need their own PR.

## D-244. Help sits beside the header search on every screen (15 November 2026)

- **Later changed (26 December 2026 check):** partly replaced by D-248 (left of search), D-360 (side menu Help row goes).
- **Date:** 15 November 2026, 6:10 PM AWST (10:10 UTC). **Decided by:** Josh, in the Ward Flow project: "Can you please put the help icon next to search to click on and open help so it's much better and accessible".
- **Decision:** a Help button (the circled question mark) sits right after the header search on every width: desktop, tablet and phone. One tap or Enter opens Help at How do I…, exactly as the rail's Help row does. It reads "Help" to a screen reader ("Help, new" until this desk's tour is seen), is a 48px target, and returns focus to itself when Help closes. On the Patients page, where the header search steps aside, Help keeps the same place.
- **Why:** phones and tablets have no rail, so Help was two taps deep in the phone menu. Beside search is where people already look when they are stuck.
- **Replaces:** the 31 October 2026 note in `next-bar.tsx` that Help lives only in the rail. The "no ? beside the page title" part still stands. The rail's and phone menu's Help rows stay.
- **Boundary:** header layout only. No clinical value, rule or wording changes.

## D-245. Raise eight phone size limits after main went over (15 November 2026)

- **Date:** 15 November 2026, 9:31 PM AWST (13:31 UTC). **Decided by:** Josh, on a decision card: "Raise and release (recommended)", answering "Raise the eight phone size limits so the Help button can go live?".
- **Decision:** PR #1690 raises eight phone size limits in `script-budget.json` to each screen's measured size plus 0.2 KB, every raise within the 5 KB D-82 allows: the main ward page, referrals, ED, the secure adult ward, a patient's movements, the ED arm, the bed meeting and statistics. Capacity stays as it was. Once main's checks pass, main is released so Help beside search (D-244) goes live.
- **Why:** main had been about 1.4 KB over on these screens since #1683 (issue #1684), from shared header growth before #1688. That turned main's checks red and blocked every release, including the 6 am run. Help beside search was not the cause.
- **Boundary:** size limits only. No clinical value, rule or wording changes. Trimming the shared header stays open as later work.

## D-246. The server raises late-arrival notices on its own (15 November 2026)

- **Date:** 15 November 2026, 10:03 PM AWST (14:03 UTC). **Decided by:** Josh, in the figures, history and timing thread: "Ok go ahead with all recommendations", answering the report that the automatic late-arrival notice was held in draft PR #1687 until he said go.
- **Decision:** the backend's five-minute timer runs a late-notice sweep, whether or not push notifications are on. When an open journey has turned late under D-221 (after the signed 60 minutes) and the referrer or accepting ward has not yet been told, the server raises that notice itself, marked automatic, and saves once with a system History line. A desk cannot claim to be the automatic sweep. This is D-221 item 7 (X1b-5).
- **Why:** before this, the notice was stored only when someone saved. A journey that turned late while nobody saved told no one.
- **Boundary:** uses the signed D-221 values. No threshold or wording changes. Synthetic data only.

## D-247. Triage is one tap on the coordinator's phone, and the + sheet can be edited (15 November 2026)

- **Later changed (26 December 2026 check):** partly replaced by D-359 (the + sheet is no longer edited).
- **Date:** 15 November 2026, 11:06 PM AWST (15:06 UTC). **Decided by:** Josh, on a decision card: "All three in one PR", answering "Which phone + sheet changes should go into the PR?", after asking "how come the triage can not be accessible on the phone device?" and "Please can you create an option on this page that lets me pin or change the popups please. So people can edit it." in the thread "Make triage work on phones". Numbered D-247 because D-246 is claimed by PR #1687.
- **Decision:** (1) On the bed coordinator's phone + sheet, New triage is the first full row under New referral, showing how many referrals await triage. (2) The phone Menu lists "Start a triage", with the same count, straight after Referrals, for every desk that may sign a triage. (3) The coordinator's + sheet has an Edit button: each person pins a start as a full row or moves it to the quick links underneath, and reorders both groups. The arrangement is kept on that device, cleared at sign-out, and Reset goes back to the standard sheet. New referral always stays on top.
- **Why:** the triage form already worked on a phone, but on the coordinator desk it was reachable only by a small link at the foot of the + sheet and was not in the Menu.
- **Replaces:** part of the 8 November 2026 "+ sheet reordered" layout: New triage is no longer a quiet link by default. The rest of that order stands as the standard sheet.
- **Boundary:** navigation only. No clinical value, rule, wording, permission or saved record changes. The ED, community and ward desks' + sheets are unchanged. Synthetic data only.

## D-248. Phone search boxes are 40px, Help's phone top is trimmed, and Help sits left of search (15 November 2026)

- **Date:** 15 November 2026, 11:56 PM AWST to 16 November, 12:05 AM AWST (15:56 to 16:05 UTC). **Decided by:** Josh, in the Help thread: "No just remove this part please but also apply the appropriate shrink of the search bar", then "40px lock in and apply across the entire site please", then the header swap.
- **Decision:** On a phone every search box is drawn 40px tall, and a control beside it in the same row (Date of birth, Close, filters) is 40px and centred with it. The kit does this once for every search box (`form.module.css`); pages with their own search box follow. On a phone, Help's slate top keeps only the title, the search and the tabs: Show me around this screen moves to the top of How to, and the Checklists and Your jobs jumps go. Help does not fold away on scroll (the earlier option A and B mock-ups were declined). In the header, Help moves to the left of the search (Josh, 16:05 UTC: "search bar is on the right and help on the left side"), on every desk and width. Search and Help sizes on computers and tablets are unchanged.
- **Why:** 44 to 48px boxes read as too thick beside 40px buttons, and Help's top took about 40% of a phone screen. 40px matches the header search and the kit's drawn phone controls; 16px text still stops an iPhone zooming in, and tap bands stay 48px.
- **Boundary:** sizes and Help's phone top only. No clinical value, rule or wording changes.

## D-249. Keep today's logo until after the demo (15 November 2026)

Replaced by [D-261](#d-261-build-the-bedchart-folded-b-logo-into-the-site-now-16-november-2026). [Read the original decision](../history/decisions/replaced-ward-flow-decisions.md#d-249-keep-todays-logo-until-after-the-demo-15-november-2026).

D-255 is reserved by other threads (PR #1700, PR #1702 and the handover).

## D-250. The app is renamed BedChart, at bedchart.com and /bedchart addresses (16 November 2026)

- **Date:** 16 November 2026, 12:43 to 1:41 PM AWST (04:43 to 05:41 UTC). **Decided by:** Josh, in the thread "Rename the app to BedChart": "Please review the entire app for me and update all the wording to reflect the new name BedChart", then "Yes go ahead", "Yes to all recommendations", "It should all be pointing at this new correct location in addition to all naming being updated", and "Yes, in this PR" on the card "Should the web addresses change from /ward-flow to /bedchart before the demo?".
- **Decision:** (1) Every name the app shows says BedChart: screen text, page titles, the installed app's name, alerts, printouts, Help and its printable sheets, the offline page, What's new, the demo script, the desk guides and the pilot guides. `tests/ward-word-list.test.ts` keeps "Ward Flow" off screen. (2) Downloads are named `bedchart-...`. (3) Every screen's address moves from `/ward-flow/...` to `/bedchart/...` and sign-in to `/bedchart-sign-in`; old addresses forward permanently, query intact. (4) The signed-in site's one address is https://bedchart.com: `www.bedchart.com` and the old `ward-flow-shared-production.up.railway.app` address forward there, and the shared backend's `WARD_ALLOWED_ORIGIN` is `https://bedchart.com` (set on Railway 16 Nov, 05:01 UTC, with Josh's yes), and Supabase sign-in sends people back to https://bedchart.com (Site URL and redirect list set 16 Nov, 07:10 UTC, with Josh's "Go"). Phone alert titles say BedChart; the phone's alert worker still accepts the old Ward Flow titles until every server sends the new ones. (5) The Ward page's own "Ward flow" panel keeps its name for the demo.
- **Why:** Josh chose the new name and domain. The backend accepts one exact website, so bedchart.com saves were refused with 403.
- **Boundary:** the logo stays as D-249 says. The repository, CI check names, storage keys, environment setting names, database names, API paths and code names keep "ward-flow". Backend and database messages, and the internal and history documents, are left until after the demo.

## D-251. UI sweep follow-ups: tags wrap, the ED strip scrolls, "Enough", one wording, Show more (16 November 2026)

- **Date:** 16 November 2026, 2:10 PM AWST (06:10 UTC). **Decided by:** Josh, in the UI sweep thread, answering six numbered questions: "I agree with all of these except for number 3. Show me different buttons as mockup to see for myself size changes on the design."
- **Decision:** (1) On a phone, the patient page's tags under the name wrap onto a second line instead of being cut off at the edge. (2) The ED page's Switch ED strip scrolls sideways with a fade where it is cut off on a computer. (4) A bed gap of 0 reads "Enough" with no number, not "Short 0". (5) Find a ward's row tags use their group heading's wording. (6) Capacity's phone "Wards to check" lists the first 8 wards and then a "Show N more" row. Question 3 (40px buttons on tablets): after a mock-up of the real tablet buttons at today's size beside 40px, Josh kept today's 36px ("36 seems more aesthetic?", 2:32 PM AWST). The 40px minimum stays phone only.
- **Size review (same day):** after a measured review of every control size on phone, tablet and computer, Josh approved all ten phone and tablet recommendations ("Yes to all recommendations as single PR") and asked for the same review on computer, with its fixes in the same PR. Each fix targets one control family, never a blanket rule: kit hero chips keep the kit's 40px phone face on the ED and patient pages; choice chips, statistics chips and the bed meeting hero chips use the 40px phone pill with an invisible tap band; five tablet filter and tab families drop from 44px to 36px; hero action buttons and the on-call icon button are 36px on tablets; nine small name and inline links get an invisible tap band on touch screens; and on a computer the patient page's "Show N more" row keeps the kit's 40px row instead of 19px. The 44px touch target is kept by the tap bands, not the visible face.
- **Why:** an automated sweep of every screen and sheet (PR #1699) found these cut-off, mismatched and incomplete displays.
- **Boundary:** display only. No clinical value, rule or count changes.

## D-252. Capacity chips say "wards", the Discharges heading says "statewide", and the master design is refreshed from main (16 November 2026)

- **Date:** 16 November 2026, about 2:40 PM AWST (06:40 UTC). **Decided by:** Josh, in the catch-up thread: "Yes to all recommendations however consider doing 7 and 6 now maybe?", answering a numbered list of ten issues with one recommendation each. Numbered D-252 by the coordinator.
- **Decision:** (1) The Capacity highlight chips show their noun on screen: "Any ready 18 wards", "Count old 1 ward", in a quieter ink than the count (option A on the mock-up https://claude.ai/artifact/EakJK3YZuS2NBXTjUzpwoT). (2) The Discharges heading names the whole network "statewide" on every width, matching the header's Statewide chip; it said "all services" on computers. (3) The master design artifact is refreshed from main (versions 27 and 28) and its hub, overview, design system and rules pages are copied into `docs/design/master/`; the Alerts clarity proposal is filed under "Archive, not approved". (4) The 13 November handover is marked as replaced by the 16 November catch-up report.
- **Why:** the chips count wards, so "Locked ready 6" plus "Open ready 13" can exceed "Any ready 18", which reads as wrong when the counts look like beds. The noun was spoken only to screen readers. The Discharges heading used two different words for the same thing.
- **Boundary:** wording and design records only. No clinical value, count, rule or saved record changes. Other pages that say "all services" (Statistics, the bed meeting sheet) are unchanged. Synthetic data only.

## D-253. This project is now the main Ward Flow project, A15-01 settled by rewording, and the page scoring finished from the demo (16 November 2026)

- **Date:** 16 November 2026, 2:19 PM to 2:27 PM AWST (06:19 to 06:27 UTC). D-250 is claimed by open PR #1701. D-251 is claimed by open PR #1699. D-252 is claimed by open PR #1702. **Decided by:** Josh, in the Ward Flow project thread "Read the Ward Flow handover pack": "This is now the main. I handed over", "Yes" to copying the handover pack, "Ok well then complete the scoring from what you have now", and "Ok sure but keep public for now until I alter".
- **Decision:**
  1. The Ward Flow project in Josh's new account is the main project. It owns the plan, fixes, releases and D-numbers from today. The old account's 16 November handover pack is kept in the project files.
  2. A15-01: the 7 November triage pick-list handover lists only the dropdown option values, with nothing about what the source images showed. The repository stays public until Josh changes it.
  3. The page scoring is finished from the public demo and the current code, now, without waiting for a release. The signed-in rows stay at Low confidence until role passwords are given.
- **Why:** Josh moved the project to a new account, and the scoring should not wait on a release or on passwords.
- **Boundary:** no clinical value, rule or permission changes. The privacy page's content is drafted in its own thread and is not built here. Synthetic data only.

## D-254. Legal form times read am/pm on screen; prints and exports keep the 24-hour clock (16 November 2026)

- **Date:** 16 November 2026, 4:54 PM AWST (08:54 UTC). **Decided by:** Josh, in the Ward Flow project thread "Read the Ward Flow handover pack": "Yes sure", to showing legal form expiry times as am/pm on screen and keeping the 24-hour clock on prints.
- **Decision:** a typed legal form time ("Ends 3:42 pm", "Runs to 11:42 am tomorrow") reads am/pm on every screen, like every other on-screen time. A printed or exported sheet (the ED-to-ward handover pack, `formatSheetMoment` prints) keeps the 24-hour face. Time boxes still take a 24-hour or am/pm time. This replaces the D-215 item 3 and D-218 carve-out that kept legal times on the 24-hour face on screen.
- **Why:** one clock style on screen is easier to read, and the 24-hour face stays where a sheet is the record.
- **Boundary:** wording only. The typed time is still never turned into a countdown or an age (D-93), and no legal rule, timing or permission changes.

## D-256. The phone's + sheet and bottom bar can be customised, and the bar becomes a refined glass capsule (16 November 2026)

- **Later changed (26 December 2026 check):** partly replaced by D-359 (the + sheet is fixed; bar edited in Settings).
- **Date:** 16 November 2026, 1:56 PM and 2:36 PM AWST (05:56 and 06:36 UTC). **Decided by:** Josh, in the thread "Expand pinnable Create actions", after asking "Please add more options for editing to pin here. Also allow for change of option for the main action bar also" and for "an even more polished and beautiful and perfected bottom bar". He answered "Yes to your proposed recommendations also" to round 1 of the mock-up, then "Yes to all your recommendations including glass capsule refined" to round 2 (https://claude.ai/artifact/PPJ8mLV4GxUMybBABmpKbD).
- **Decision:** (1) The coordinator's phone + sheet offers ten more starts (Find a bed, Hospital feed, Due back, Bed summary, On-call, Form times, Suburb lookup, Key figures, Find a patient, Broadcast). They sit under "Not shown" until someone adds them. (2) In edit mode, each row has a minus to remove it and a plus to add it back. (3) The big button can be any start, pages included; New referral then takes its place in the list. (4) Edit mode is called "Customise". (5) Every desk can edit its own phone bottom bar ("Edit bottom bar", from Customise and the Menu): tap a spot, then choose what it opens; choosing something already in the bar swaps the two, and Reset goes back to the standard bar. The + stays in the middle. (6) The bottom bar is style A, the refined glass capsule: 64px tall, softer glass, a filled pill on the current page, a larger + ringed by the bar, and red count badges. Choices are kept per desk on that device and cleared at sign-out.
- **Why:** people use different starts and pages most, and the old sheet and bar could not be changed beyond pinning.
- **Replaces:** D-247's "New referral always stays on top". The rest of D-247 stands.
- **Boundary:** phone navigation and look only (below 46.4375rem). No clinical value, rule, wording of a record, permission or saved record changes; a stored choice cannot open a page the desk may not see. Synthetic data only.

## D-257. Settings is your own settings first, with admin work in Staff access (16 November 2026)

- **Date:** 16 November 2026, 2:40 PM AWST (06:40 UTC). **Decided by:** Josh, in the thread "Overhaul the Settings page": "Yes to all", answering five numbered questions on the review page https://claude.ai/artifact/RyX5RnzHPcRUzLb5sMXWfF, after asking for Settings to be reviewed on every device, especially phone.
- **Decision:** (1) The phone's "On this phone" block goes. Theme and Row density live in Display, and Buzz sound in Alerts, on every device. The phone page lists the areas in two groups, Settings (Rules, Alerts, Display, Your desk) and Admin (Staff access, Demo tools), and each row's second line says what is set. (2) "Access" becomes "Staff access", an area of its own shown only to the access admin and a statewide coordinator. It holds requests, give role, everyone with a role, the access log and Who can change what. (3) A statewide coordinator's Give cover also sits in Staff access, so Your desk holds only the desk's own details, shift and drafts. A ward or ED desk keeps its cover in Your desk. (4) On a phone, the "Alerts are off" card goes; the Alerts row carries an Off chip instead (Josh: "Alerts are off seems like it doesn't need that much space"). The computer view keeps its alerts line beside Find a setting. (5) Who can change what stays in Staff access, as a stacked list on a phone with no sideways scroll.
- **Also fixed:** on an iPhone the Settings header cut off the avatar and the role line (Safari counted the avatar's initials as a line of the two-line title). The name now wraps, and role and desk read together. The Find a setting field fills its box, so the whole box takes the tap.
- **Replaces:** the 9 November 2026 page-top alerts line on the Settings phone page only, and the 3 November 2026 ST1 placement of roles and cover under You.
- **Boundary:** layout and wording only. No permission, rule, clinical value or saved record changes: the same desks can do the same things. Synthetic data only.

## D-258. No clock in the header, a wider search and service colour dots (16 November 2026)

- **Date:** 16 November 2026, 2:34 PM AWST (06:34 UTC). **Decided by:** Josh, in the thread "Remove header clock and widen search" (numbered D-258 because D-250 to D-257 are claimed by other PRs): "Remove the board time clock at the header. It is shown in the side bar and takes up valuable space. This means the search bar can naturally extend on tablet", then "add the colour dot for the statewide part with the colour of dots linked to the health service colour there", then "Yes go ahead and build", after the review page https://claude.ai/artifact/U1Utj9PcDBEEcgHw9gCCk4 (version 2) and its five recommendations.
- **Decision:** (1) No Board time pill in the header on any desk or width. (2) The header search opens out on tablet (it was a magnifier there) and grows to its full width wherever the bar has room; the page name keeps its words first. (3) The time shows at the top of the menu everywhere: the shift card on computers, the Menu's Board time and Handover card on tablets and, new, on phones. A desk with no shift card (Executive, access admin) gets a clock card in its place. The Demo controls open from Tools (its foot's Board time). (4) In training the rail and Menu name the clock "Training clock" (D-194). (5) The service chip and Service picker show a colour dot per health service: North Metro blue, South Metro teal, East Metro violet, WACHS ochre, CAHS pink, Private grey; Statewide's dot holds all six. These colours are kept clear of the alert red, amber and green.
- **Replaces:** the 30 October 2026 ruling that Board time stays in the tablet header, and A7's "the demo clock's one place" in the header. D-192 item 1 stands everywhere else: service colours return only in the header chip and Service picker.
- **Perth time:** asked to "update and lock the time to Perth time for the site", Josh chose "Keep 10:42 start, Perth zone" on a decision card (16 November 2026, 3:29 PM AWST): the whole site stays on Perth time through its one tested setting (`src/lib/ward-time-zone.ts`), and the demo's board clock still opens at 10:42 so the script and day-shift scenarios hold for the demo.
- **Boundary:** layout and wording only. No clinical value, rule, permission or saved record changes. Synthetic data only.

## D-259. The demo script matches the screen words after the 16 November walk (16 November 2026)

- **Date:** 16 November 2026, 6:21 PM AWST (10:21 UTC). **Decided by:** Josh, in the catch-up thread: "Yes go ahead", answering "Fix those seven lines in the demo script in one small docs-only PR?" after a walk of the demo script from Setup to Close at 1440 x 900 on a local build of main 928fa1a8 (report in the project files, catch-up/demo-walk-2026-11-16).
- **Decision:** DEMO-SCRIPT.md quotes the words now on screen: the Capacity title "Capacity", the sheet's "Bed meeting sheet · All services, 304 beds" and "Expected to leave · today", the Place group "Needs a recorded reason", "Bed pulled, 4 h 00 min left", the "Confirm arrival at Dabakarn" wristband check, and worked examples starting off in a fresh browser.
- **Boundary:** script wording only. No app, clinical value, rule or saved record changes. Synthetic data only.

## D-260. A Privacy and data page tracks the Australian and WA health data rules (16 November 2026)

- **Later changed (26 December 2026 check):** partly replaced by D-360 (opens from Settings, About).
- **Date:** 16 November 2026, 5:27 PM AWST (09:27 UTC). **Decided by:** Josh, in the thread "List patient data requirements for WA": "Go ahead and build for me please and keep track of if I meet these in the current state and add anything missing" (08:59 UTC), then "build this as recommended" (09:27 UTC) and "ensure it is grounded in all the Australian requirements for this app for managing health care data" (09:27 UTC). Numbered D-260 by the coordinator.
- **Decision:** (1) A signed-in page, Privacy and data (`/ward-flow/privacy`), sits under Reports and reference beside Governance, for the desks that open Governance (bed coordinator and access admin). (2) It lists 57 checks in 15 areas plus sign-off, each with today's status (Met, Partly, Not yet) and the evidence for it, checked against main 928fa1a8 on 16 Nov 2026: 6 met, 18 partly, 33 not yet. (3) A second view shows the example policy as if every check were met. (4) The checks cover the WA PRIS Act 2024, Health Services Act 2016, Mental Health Act 2014, State Records Act 2000, FOI Act 1992 and WA Health policies, and the Commonwealth Privacy Act 1988 (APPs 1, 3, 5, 8, 11 to 13, the breach scheme and the Schedule 2 privacy tort), Cyber Security Act 2024, SOCI Act 2018, My Health Records Act 2012, Healthcare Identifiers Act 2010, TGA rules and the NSQHS Standards.
- **Boundary:** reference only. Nothing on the page is enforced, the app holds synthetic data only, and it is not legal advice. No permission, rule, clinical value or saved record changes. The research and sources live in the project's privacy checklist and tracker files.

## D-261. Build the BedChart Folded B logo into the site now (16 November 2026)

- **Date:** 16 November 2026, 6:01 PM AWST (10:01 UTC). **Decided by:** Josh, in chat: "Go ahead and lock this in please and build it now into the site", after the in-app mock-ups (https://claude.ai/artifact/9WMN23qahMHC6g4otymGjT) and the rollout plan (https://claude.ai/artifact/7ZxUbedKoSvr4oSMHm4AXj).
- **Decision:** The Folded B replaces the inherited S and the rail's cross-and-arrow everywhere: rail, executive chrome, front door, lock screens, favicon, browser-tab icon, app icons, launch screens and the link preview. Four size masters (display, text, small, micro), colours from the v9 kit, a navy app-icon field. Josh's changes on the mock-ups (16 November): the sign-in and lock screens keep the frosted glass tile with its fine border, and the light rail strip shows the bare mark with no dark tile.
- **Why:** the app is being renamed BedChart, and Josh chose this mark over nine rounds on the logo canvas (https://claude.ai/artifact/USv58P3ySyapNqGCrbHX92).
- **Supersedes:** D-249 (keep today's logo until after the demo).
- **Boundary:** the visible name change is D-250's (PR #1701). Josh still plans a staff "what do you see" test and an IP Australia trade mark search before any public use.

## D-262. The 16 November walk polish is built, and Undo of a one-tap pull ends the journey it started (16 November 2026)

- **Date:** 16 November 2026, evening AWST; the Undo choice at 8:05 PM AWST (12:05 UTC). **Decided by:** Josh, in the thread "Read the Ward Flow handover pack": "Go ahead with all recommendations and build using parallel smart agents please", after the critical check of the easy improvements from the 16 November live-walk scorecard, then "Undo also removes the new journey" on the card "Fix Home's Waiting count after Undo of a one-tap bed pull?".
- **Decision:** (1) The walk's easy improvements are built as recommended: on-screen times read am/pm (shift lines, on-call hours, provider hours, the Pull dialog, settings), while printed and copied sheets keep the 24-hour clock; cut-off text wraps; prints are fixed; feedback names the person; plain words replace codes; key numbers copy in one tap; rule values can be typed. (2) Built the careful way: tap areas grow with padding, not size; freshness sits in the hero's meta line; "Transfer paused" is a status mark, not a banner; the TV view keeps the existing foot offline note; the community phone goes in the hero only by replacing something (not done, as nothing could go). (3) Dropped: a "what to do next" line on every page, "Saved" ticks, and one empty state for every page. Movements list order and the Statistics phone cards wait for a mock-up. (4) Undo of a one-tap Pull the bed (WT-08) also ends the journey that tap started, as "did not proceed", so Home's figures return to where they were and the referral is offered for Pull the bed again. Undo of a pull on a journey already on the board still leaves that journey open.
- **Replaces:** ruling P4-1's "never closes the movement", for the one-tap Undo only.
- **Boundary:** "ED journeys open" keeps its D-220 name until Josh rules. No clinical rule or permission changes. Synthetic data only.

## D-263. Mark absent asks first, Close this bed asks a reason, and figures say expected, not forecast (18 November 2026)

- **Date:** 18 November 2026, 2:56 PM AWST (06:56 UTC). **Decided by:** Josh, in the thread "Fix Forecast wording and Mark absent check": "Yes go ahead", then "Please complete all of them in the thread". D-262 is claimed by open PR #1704, so this is D-263.
- **Decision:** (1) A12-02: Mark absent asks "Mark absent without leave?" first, with one Confirm and a Cancel, through the kit's styled confirm. Undo still follows. (2) A12-01: Record no transport needed stays one press. Its message says Undo brings Log booking back, and the undone message says Log booking is back. (3) A14-19: Close this bed asks why as it closes, from the ward closure reasons plus "Not given", so it stays two taps. Undo still follows. (4) K40: on-screen bed figures say "Expected from recorded dates" instead of "Forecast", and "likely" is dropped beside "Not a prediction".
- **Why:** the 13 and 16 November demo audits (A12-01, A12-02, A14-19, K40) found one-press controls that could spoil a later demo act, and wording that called the same figure a forecast and not a prediction.
- **Supersedes:** D-148's "no confirm step is added" for Close this bed (its reason now comes before the close, not on the toast), and D-180's "decide after the demo" for A12-01 and A12-02.
- **Boundary:** no clinical rule, signed value, event or permission changes. K15 (the order check on a move within one site) and K21 (the triage see-by windows, signed on 14 November by D-209 item 7) were asked separately.

## D-264. A same-site move keeps its order check, the triage see-by times stay, and the old closure toast helpers go (18 November 2026)

- **Later changed (26 December 2026 check):** partly replaced by D-354 (same-site moves skip the order check).
- **Date:** 18 November 2026, 5:16 PM AWST (09:16 UTC). **Decided by:** Josh, in the thread "Fix Forecast wording and Mark absent check": "Go ahead with all recommendations".
- **Decision:** (1) K15: a move within one site keeps the transport order check as it is. (2) K21: the triage see-by times stay as signed by D-209 item 7 (category B 2 hours, C 12 hours, D 48 hours, E 14 days). (3) Josh approves removing `bedClosureReasonChoices` and its `BedClose` type, which D-263 left unused. The dead-code guard refused them only because they were 7 days old against its 30-day window. PR #1709 already removed them, so this records the owner-approved override (`DEAD_CODE_OWNER_APPROVED=1`) for that removal.
- **Why:** the order check and the see-by times are signed clinical behaviour, and nothing in the demo audit showed a need to change them. The helpers had no callers after Close this bed moved its reason before the close.
- **Boundary:** no code, clinical rule, signed value, event or permission changes.

## D-265. Movements keeps its timeline in place behind a Graph or Table switch, with compact stage cards; Statistics phone takes option A (18 November 2026)

- **Later changed (26 December 2026 check):** partly replaced by D-270 (Movements opens on Table).
- **Date:** 18 November 2026, 2:54 PM to 9:10 PM AWST (06:54 to 13:10 UTC). **Decided by:** Josh, in the thread "Read the Ward Flow handover pack", from real-app mock-ups: "I want it in the position it is in please", "Toggle table vs graph?", "Please improve and compact the design and style of this part", "Ok also fix the text above", "Better align titles", "Ok go ahead but on tablet make it scroll please if you recommend", and "Go option A please".
- **Decision:** (1) Movements on a tablet or laptop keeps the 48-hour timeline where it is, under the stage cards; earlier options A, B and C that moved the people list up are not built. (2) A Graph or Table switch on the timeline's bar replaces the Shown or Hidden switch. Graph is the default; Table puts the worklist in the timeline's place. The choice is remembered on the device, and an old "hidden" choice reads as Table. (3) The stage cards are compact: one line for number, name, count and share, then the wait bar, then the longest wait, with a red chip only when some are past target ("On target" is gone). On a tablet the six cards stay in one row and scroll sideways. (4) The dark top drops its repeated stage band on a tablet or laptop (a phone keeps it), its title reads "Movements in progress", the cards' heading reads "Stages" with the longest wait named ("longest wait in Referred, 2 d 14 h"), and the key starts with "Wait". (5) The headings sit on the card edges with tighter gaps, and the first tab reads "All". (6) Statistics on a phone takes option A: the hero's Open a unit, Export and Example history chips move into one "…" menu beside the list switch.
- **Why:** Josh wanted the graph kept in place but the page shorter and cleaner, and more of the Statistics list on a phone's first screen. Mock-ups: https://claude.ai/artifact/W4TvtNaXo73MyRko4Wuc8x and /mnt/project-files/mockups-16nov/.
- **Supersedes:** M3 (3 November) and Note 7 (8 November) for the timeline's Shown or Hidden switch.
- **Boundary:** no clinical rule, figure, event or permission changes. The phone Movements page is unchanged. The "ED journeys open" rename is still pending its own entry. Synthetic data only.

## D-266. The printed Patients list numbers its pages and carries group names, and the Capacity hero fits narrow phones (18 November 2026)

- **Date:** 18 November 2026, 9:08 PM AWST (13:08 UTC). **Decided by:** Josh, in the thread "Plan next steps before demo freeze": "Yes go ahead", answering "Should I build the three small leftovers as one PR before 22 Nov? I recommend yes". D-265 is claimed by open PR #1704.
- **Decision:** (1) Every printed page carries "Page N of M": the default `@page` gets a 10mm margin (Chrome's own default), so the counter has room even when a PDF export sets no margin. A sheet's own `@page` margin still wins. (2) The printed Patients list prints one table per group; a group that runs onto a new page repeats its name as "(continued)" above the repeated column heads. (3) Below 360 px the Capacity hero's four figures share the row and their labels may wrap, so In use and its bands are no longer clipped. (4) The short "ED and placement only" print waits for Josh's pick between the two mock-up options (https://claude.ai/artifact/BuAunsJVR5Px1s7Hi8WuEx); it is not built by this entry.
- **Why:** the 16 November live walk scored the printed Patients list 73 for 28 pages with no page numbers and no group name after a page break, and Capacity lost points for the cut In use tile.
- **Boundary:** print layout and one narrow-phone layout rule only. No clinical value, rule, count, saved record or permission changes. Synthetic data only.

## D-267. Patients Print opens a menu with a short ED and placement sheet (18 November 2026)

- **Later changed (26 December 2026 check):** partly replaced by D-269 (phone prints the short sheet only).
- **Date:** 18 November 2026, 9:46 PM AWST (13:46 UTC). **Decided by:** Josh, on the decision card "How should Patients offer the short ED and placement print?": chose "A: Print menu" from the mock-up (https://claude.ai/artifact/BuAunsJVR5Px1s7Hi8WuEx). This settles item (4) of D-266.
- **Decision:** on Patients, Print (desktop button and phone chip) opens a menu headed "Print" with two choices, each with its people count: "Whole list" and "ED and placement only". The short sheet lists only people waiting in ED or in placement (no ward asked yet, ward asked, waiting list or referral, accepted, moving), one compact line each, with the same columns, "(continued)" headings and page numbers. Movements, Leave and Legal forms keep their plain Print button.
- **Why:** the whole list prints about 33 pages; the bed meeting mostly needs the ED and placement groups, which fit on about 2 A4 pages in the demo data. A menu keeps one Print control instead of two.
- **Boundary:** print layout and one menu only. No clinical value, rule, count, saved record or permission changes. Synthetic data only.

## D-268. "ED journeys open" is renamed "Open ED movements" (18 November 2026)

- **Date:** approved 16 November 2026 in the thread "Read the Ward Flow handover pack" ("Go ahead with all recommendations"); confirmed 18 November 2026 at 16:31 UTC (12:31 AM AWST, 19 November). **Decided by:** Josh, answering "Should 'ED journeys open' be renamed to 'Open ED movements' in its own small PR? I recommend yes": "Sure".
- **Decision:** the D-220 figure "ED journeys open" is called "Open ED movements" on every screen, help page, tour, copied message, CSV and print. Short labels and table columns read "Open movements". Mid-sentence it reads "open ED movements".
- **Why:** the app calls these records movements everywhere else (Movements page, "ED movements" groups), so the figure's name now matches.
- **Settles:** the pending rename noted in D-262 and D-265. The figure itself (`openEdJourneys`, people in transit included) is unchanged.
- **Boundary:** wording only. No figure, count, clinical rule, saved record or permission changes. Code names stay. Synthetic data only.

## D-269. The 19 November pre-demo audit fixes go ahead as recommended (19 November 2026)

- **Date:** 19 November 2026, 5:51 PM AWST (09:51 UTC). **Decided by:** Josh, on the audit report "BedChart pre-demo audit, 19 Nov 2026" and its five questions: "Go ahead and resolve all these issues for me."
- **Decision:** the audit's recommendations are built before the 22 November freeze. (1) Every typed time box accepts am/pm and 24-hour time, completing D-254; printed sheets use 24-hour time throughout. (2) The Patients whole-list print gets fixed column widths and a title; on a phone the Print menu offers only the short ED and placement sheet, and a choice with nobody in it is shown as "Nobody to print". This narrows D-267's two-choice menu on phones until the phone list expands for print. (3) A journey's earlier Undo messages close once the journey moves on, and a late Undo is refused in plain words. (4) The Privacy and data page keeps every status and gap from D-260 but states them without file paths, decision codes or placeholders. (5) The demo seed shows most outage packs as printed, leaving two wards as the example. (6) ED board columns, the Home "Since" strip and the Destination and placement panel are tidied so nothing is cut off and the words are plain. (7) A scheduled daily release that fails or is refused opens a `release-blocked` issue; the workflow gains `issues: write` for that job only. (8) The public install screenshots are retaken from the current design.
- **Why:** each item is something a health service audience could see or ask about at the demonstration.
- **Screen changes approved:** 19 November 2026, 7:09 PM AWST (11:09 UTC). Josh, on the before and after page (https://claude.ai/artifact/MUnH6ovmY3W8KhLd8j69px): "Approve all screen changes". This keeps the built wording "Receiving ward and transport" and "No hold-up, in transit" on the Destination and placement panel.
- **Left for after the demonstration (Josh's answer to question 5):** expanding the phone list for a whole-list print, the phone drawer tap check, and the accessibility leftovers.
- **Boundary:** no clinical rule, signed value, permission or saved record changes. The outage pack warning rule is unchanged; only synthetic seed data moved. The release and veto logic is unchanged. Synthetic data only.

## D-270. The 20 November UX review fixes go ahead as recommended (20 November 2026)

- **Later changed (26 December 2026 check):** partly replaced by D-443 (No bed yet), D-451 (one next-step line).
- **Date:** 20 November 2026, 9:04 PM AWST (13:04 UTC). **Decided by:** Josh, in the thread "Mock up the UX review changes": "Yes to all recommendations", answering the review's questions and the six questions on the mock-up page (https://claude.ai/artifact/HzsMPTQYjfCHqDo6Bk6bQe).
- **Before the 22 November freeze, one PR:** (1) the five items that looked broken: Home "Later today" times no longer run into names, the Statistics Network ED and wards tables keep every column with waits on one line, the Patients Time column keeps each wait on one line, the phone Alerts row with a long owner no longer collapses, and the ward answer's Confirm is the kit's primary button. (2) Referrals phone ward cards and Home Flow phone rows no longer wrap one word per line. (3) Wording only: the top bar says "Statistics" on every Statistics tab, and "Today's review" and "Leave" instead of "BedChart"; "ago" times drop seconds; All EDs "Enter" is "Open", Discharges "Reviewed" is "Mark reviewed", Transport's bar button is "New"; the patient hero's next step reads "Bed agreed" in the text face; the ED board's list is headed "On the board". (4) Demo data: Places lists Midland, the team with a demo caseload, first among teams. The Weekly seed part (seeded journeys gaining the stage changes they would have recorded, so "Where the time goes" shows finished steps) is held back from this PR: it breaks the standing rule that seeded journeys are never given invented stage history (`StageChange`, ward-model-movement-parts.ts), which five tests guard. Josh is asked how to proceed. (5) Movements opens on Table; Graph stays one tap away and is remembered on the device. This replaces D-265's Graph default.
- **After the freeze, a second PR:** the nine layout changes on the mock-up page, ward and ED first. The ward's "Held up" count may move into the phone details fold; ED board sorting moves to the column headings and "Current order" goes; Capacity's top says "Beds right now" (overriding design lane A, 14 November); the bed board keeps no bed numbers; Tools' "Most used" ten follows each desk's set order. The moved ward checks card adds "Obs not recorded", and the Home Flow stage row hides its "Show" label on phones.
- **Boundary:** no clinical rule, signed value, permission or saved record changes. The demo stage changes are synthetic, computed from each journey's own recorded times. Synthetic data only.

## D-271. The 20 November demo re-walk fixes go ahead before the freeze (20 November 2026)

- **Date:** 20 November 2026, 9:04 PM AWST (13:04 UTC). D-270 is claimed by open PR #1721, so this is D-271. **Decided by:** Josh, in the thread "Plan next steps before demo freeze": "Yes to all recommendations", answering "Should I fix faults 1 and 3 to 6 and the script wording before the 22 Nov freeze? I recommend yes."
- **Decision:** (1) An Undo message closes once the board clock passes its Undo window, and Reset also closes Undo refusal messages. (3) The Seclusion tab has its own subtitle. (4) The Handover pack's Accepted row names the accepting ward, and says when the time was not recorded. (5) The ED board's Next cell shows the journey's stage, such as "Accepted, awaiting bed", instead of "Waiting on a ward" for every person in the bed search. (6) The printed handover sheet's "Move by" uses the 24-hour sheet face, like "Pull ends" (D-254). The demo script's Act 2, Act 3, Act 6B and Close steps now match the screen.
- **Left for after the demonstration:** (2) an Undo for ward Decline, and the reason list saying which reasons waitlist; (7) the "saved on this device" note covering content at the bottom centre.
- **Why:** the 20 November re-walk of live b4adc2c1 found these as the small faults a demo audience could notice.
- **Boundary:** wording, print and toast behaviour only. No clinical rule, signed value, event, permission or saved record changes. Synthetic data only.

## D-272. The sign-out and rulings-index commit checks warn by default (21 November 2026)

- **Date:** 21 November 2026, 11:48 AM AWST (03:48 UTC). **Decided by:** Josh, in the thread "Unblock open Ward Flow PRs", choosing "Yes, warnings by default" on "Turn the sign-out and rulings-index commit checks into warnings (PR #1724)?"
- **Decision:** on a feature commit, the sign-out clash check and the generated-index checks (including the owner rulings index) warn instead of blocking. `PRECOMMIT_SIGNOUT_STRICT=1` and `PRECOMMIT_DOCS_SYNC_STRICT=1` make them block again. This amends AGENTS.md rule 7, which said the hook blocks a file another branch holds.
- **Push checks (Josh, 21 November 2026, 12:09 PM AWST, 04:09 UTC, choosing "Yes, warnings for both" on "Also let pushes go ahead with a warning during running CI or unformatted files (#1724)?"):** the push guard's in-flight CI and format checks also warn instead of blocking; `GUARD_PUSH_STRICT=1` makes them block again.
- **Unchanged:** the secret and identifier scan, the Ward Flow repository and checkout guards, the direct `main` and `live` push block, the armed auto-merge force-push block and `--admission-only` still block. CI still checks the generated indexes. The rulings-first rule still applies: every ruling is a D entry in its PR.
- **Boundary:** local Git hooks and agent rules only. No app, clinical rule, signed value or saved record changes.

## D-273. Weekly's "Where the time goes" gets finished steps by replaying real steps after the freeze (21 November 2026)

- **Date:** 21 November 2026, 12:48 PM AWST (04:48 UTC). Recorded as D-272 in PR #1723 and renumbered because D-272 was taken by PR #1724 first. **Decided by:** Josh, on the decision card in the thread "Mock up the UX review changes", asking 'How should Weekly's "Where the time goes" get finished steps in the demo?'. He picked "Replay real steps after freeze" (the recommended option) over "Leave it as not recorded" and "Backfill and change the rule".
- **Decision:** after the 22 November freeze, a few seeded journeys are walked through the real reducer events, so the app records true stage history and Weekly's "Where the time goes" shows finished steps. Nothing is backfilled: the standing rule that seeded journeys are never given invented stage history (`StageChange`, ward-model-movement-parts.ts) stays, with its tests.
- **Why:** it shows finished steps without inventing history. It was too big a change for the freeze, so it was held back from D-270's first PR (#1721).
- **Boundary:** the replayed journeys stay clearly apart from the plain seed, or any test that reads the plain seed (such as ward-waiting-stages' "not recorded" later stages) changes only with a stated reason. No clinical rule, signed value, permission or saved record format changes. Synthetic data only.

## D-274. The 22 November merge freeze is cancelled (21 November 2026)

- **Date:** 21 November 2026, 4:15 PM AWST (08:15 UTC). **Decided by:** Josh, in the project chat: "Remove the freeze now and disregard my to do of 1-4".
- **Decision:** there is no merge or release freeze before the demonstration. This replaces D-241 and the "nothing merges after 22 November" part of D-184. Pull requests merge as soon as their checks pass, and the daily release runs as usual. Work held only for the freeze goes ahead now, starting with D-270's second PR (the nine layout changes, #1723, carried with this entry). D-273's replayed Weekly steps can be built now rather than after 22 November.
- **Josh's own to-do list is dropped:** the four pre-demo items he owned (change the demo code and role password, archive the unused test patients, turn on 2-step sign-in and the related account protections, and check the app on other browsers and devices) are no longer on his list before the demo.
- **Unchanged:** release timing rules (no release while a test run is going, and not 19:00 to 22:00 UTC), auto-merge only, and the clinical sign-off rules. The release pause switch (`WARD_RELEASE_PAUSED`) stays off.
- **Boundary:** a process rule only. No clinical rule, signed value, permission, screen or saved record changes. Synthetic data only.

## D-275. The 48 hour and 7 day plan review flags show by themselves (22 November 2026)

- **Date:** 22 November 2026, 2:15 AM AWST (21 November, 18:15 UTC). **Decided by:** Josh, in the project chat: "no. Add the flags now as PR.", after "I approve." (21 November, 4:34 PM AWST) to building VALUE-047 and VALUE-048. This replaces the earlier plan to build them after the demonstration.
- **Decision:** a person on an open movement who has not arrived on a ward is flagged for a plan review by itself once they have waited the signed time from the movement's start: 48 hours if voluntary (`expectFlagVoluntary`, VALUE-047) and 7 days if not voluntary (`expectFlagInvoluntary`, VALUE-048). Before this the flag existed only when someone pressed Raise expectation review flag.
- **Rules as built:** the wait uses the named "not voluntary" rule (D-186 item 4), so a person with no legal status recorded gets the 48 hour wait, as the hand-raised flag always has. The flag goes once the person arrives (or transport records them delivered) or the movement closes. Clearing it (Clear expectation review flag) is the record that someone reviewed the plan; the review is stored with who cleared it and when, and the next wait counts from that clear. A flag a person raises by hand still shows until cleared. The flag never moves, frees or closes anything.
- **Where it shows:** the coordinator's Home Flow list row, the ED board row (and the phone person sheet), the head line of the person's Now page while they are being placed or moved, and the movement's workflow actions, as "Review plan: not arrived after 48 hours" (or 7 days), or "Review plan: flagged by staff" for a hand-raised one.
- **Unchanged:** both values stay as signed on 15 October 2026 (D-56); no new value is added. Clinical change: built in one held pull request, merged only on Josh's yes.
- **Boundary:** synthetic data only. Not validated clinical decision support.

## D-276. Build every fix from the 21 November review of main; big visible changes are mocked up first (22 November 2026)

- **Date:** 22 November 2026, 2:54 AM AWST (21 November, 18:54 UTC). **Decided by:** Josh, in the project chat, answering the review in the thread "Review main for bugs before demo": "Go ahead and build and complete all of these for me", "Fix all bugs and issues" and "Please can you utilise a mockup for all issues for me where big design changes occurred".
- **Decision:** the demo script is corrected for the D-270 layouts (Act 1's title "Beds right now", **Open** on the All EDs card, Act 5's "Checks and ward details" card). The claims that the ED list "is not re-sorted" are reworded: the ED board is sorted by time in ED or by name, never scored or ranked by any judgement. The review's small bugs (the ED tier key, Tools focus, the ED sort) and polish follow in a later pull request. A fix that changes the look of a page noticeably (such as the ward checks card at 820 or the Android status bar colour) is mocked up and approved before it is built. Whether the 6 am release ran is checked.
- **Mock-ups approved:** 22 November 2026, 3:22 AM AWST (21 November, 19:22 UTC), Josh in the project chat: "Yes to all recommendations". Both are built in the fixes pull request: once the ward page is one column (70rem and below, such as an iPad at 820) the Checks and ward details card comes before Every bed, folded, with its counts on one line; and the browser status bar (`theme-color`, the installed app's title bar) uses the header navy in light and dark, not white or near black. Glare mode keeps white.
- **Why:** the script must match the screen for the demo, and the ED board no longer offers "Current order" on a laptop.
- **Boundary:** wording and small behaviour fixes only. No clinical rule, signed value, permission or saved record format changes. Synthetic data only.

## D-277. The transport desk cancellation notice stays a card (27 November 2026)

- **Date:** 27 November 2026, 1:40 PM AWST (05:40 UTC). **Decided by:** Josh, in the project chat (the simplification review, decision D5): "Card lock in".
- **Decision:** the transport desk's cancellation notice stays a card (option A). The one-line version is dropped. No change to the screen.
- **Why:** the 26 November rule was to mock the notice as a one-line banner with a count and a link to the list in History, and to keep the card if the mock-up looked weaker. Josh decided from the mock-up and kept the card.
- **Boundary:** a no-change ruling. No clinical rule, signed value, permission or saved record changes. Synthetic data only.

## D-278. Audit four is locked and built: 116 simplification items, plus the five r10 recommendations (28 November 2026)

- **Date:** 28 November 2026, 9:29 AM AWST (01:29 UTC), with later rulings the same day at 9:40 AM AWST (01:40 UTC), 8:48 PM AWST (12:48 UTC) and 8:49 PM AWST (12:49 UTC). **Decided by:** Josh, in the project chat.
- **Decision:** at 9:29 AM AWST Josh said "lock in and go ahead with the plan to upgrade with all recommendations from the audit after running adversarial review" and answered "YES to ALL". That locks every audit four recommendation, its challenge to audit three, audit three as the base, and the overnight choices as recommended. The locked list is 116 items (31 reworded or changed at the final lock review). Item 87 is dropped. Item 113 is flipped to keep as built (Mark moving asks for a reason and also covers a missing Form 4A). Items 32 and 34 are design-system rules built in the build phase. Items 113 to 117 build nothing. The source is `LOCKED-AUDIT-4.json` and `LOCKED-ALL.md` (the project's simplification files, outside this repository).
- **The five r10 rulings:** at 8:48 PM AWST on 28 November Josh said yes to all five recommendations from the r10 mock-up review: item 103's in-place time record fold is dropped (the time record stays a second sheet); item 36 is accepted as built (the duplicate entry goes and no "Open the full form" link is added); item 62's foot-line part is dropped and the Jump links go; item 98's Referral summary, Legal forms and On-call drawers are updated to the one drawer pattern in the build; and item 13 has no Undo after Record arrival on a planned arrival (the engine cannot undo a booking's arrival).
- **Other rulings the same day:** at 9:40 AM AWST Josh said yes to recent suburb lookups being kept this session only, not stored on the device (A3-65), and chose the word for item 111 (see D-281). At 8:49 PM AWST (12:49 UTC) he said to build all of r10 into the real app now, as one pull request to `BigSimmo/Ward-Flow`, which replaces the earlier plan to run a staff "what do you see" test first. Find Wards at 820 (the table reaching the card edge) had no ruling, so it takes the recommendation: the same edge fade as item 97.
- **Built in this pull request:** every locked item, by screen:

- **Boundary:** wording, layout and small behaviour changes only, except item 109, which changes the saved source of a ward-origin referral (D-279). No clinical rule, signed value or permission changes. Help, desk guides, quick-starts and the demo script are updated to the new words. Synthetic data only.

## D-279. A referral raised from an inpatient bed shows its source as a read-only "From" line (28 November 2026)

- **Date:** 28 November 2026, 9:29 AM AWST (01:29 UTC). **Decided by:** Josh, in the project chat, as part of the audit four lock (D-278), item 109.
- **Decision:** when a referral is raised from an inpatient bed, hide the Source toggle and the typed field, and show the sending ward as a read-only "From" line so the source stays in view. The saved source uses the existing sending-ward path.
- **Why:** a ward cannot file under another source (D-59), so asking for a typed "Referring community service" invites a wrong entry.
- **Boundary:** saved data changes: the source of a ward-origin referral now comes from the sending ward, never from typed text. Guard: D-59. The wiring was to be checked in the build phase.

## D-280. Waiting's Coordinator pop-up becomes a "More" menu (28 November 2026)

- **Date:** 28 November 2026, 9:29 AM AWST (01:29 UTC). **Decided by:** Josh, in the project chat, as part of the audit four lock (D-278), item 110. **Amends D-98 item 3.**
- **Decision:** delete "Wards that could take them" from the Waiting drawer (the Wards tab is in view). The Coordinator pop-up becomes a kit menu called "More" holding Find a bed and Open on Home. The ED board pop-up stays as it is. The foot reads Escalate, Movement, More, ED board.
- **What D-98 item 3 keeps:** Waiting's ED board pop-up is still a glance, and the ED glance is untouched. Find a bed stays. Only the Coordinator pop-up changes, from a pop-up to a menu.
- **Boundary:** a layout and wording change. No clinical rule, signed value, permission or saved record changes. Synthetic data only.

## D-281. Names that read alike are called "Similar names" (28 November 2026)

- **Date:** 28 November 2026, 9:40 AM AWST (01:40 UTC). **Decided by:** Josh, in the project chat, answering "Yes to both recommendations"; he chose "Similar names" and not "Look-alike names" for item 111.
- **Decision:** one term in the Find Teams hero figure, chip, column head, cell, phone tab and the Suburbs card: "Similar names". It replaces "read alike", "Read alike", "Name check" and "Reads like 3 others".
- **Why:** audit three left the word to Josh, so nothing had been built.
- **Boundary:** wording only. Help, the word list and the glossary use the same term.

## D-282. Leaving a ward is "Record discharge" (28 November 2026)

- **Date:** 28 November 2026, 9:29 AM AWST (01:29 UTC). **Decided by:** Josh, in the project chat, as part of the audit four lock (D-278), item 112.
- **Decision:** use "Record discharge" for the button, dialog title and primary action, replacing "Record that they have left" and "Confirm discharge". "Release" is for a bed (Release pulled bed), never a person. "Leave" means leave from the ward only. Visible words only: saved notices and audit text are not rewritten.
- **Why:** audit three chose "Record that they have left" for the bed sheet, so this swap is Josh's to confirm, and the lock confirms it.
- **Boundary:** wording only. The criteria-led "patient told" confirm (D-60, D-64) is unchanged. No clinical rule, signed value or saved record changes.

## D-283. Code the audit four cuts left unused is deleted (28 November 2026)

- **Date:** 28 November 2026, 10:46 PM AWST (14:46 UTC). **Decided by:** Josh, in the project thread, answering "Yes" to "May I delete the 36 now-unused pieces left by the r10 cuts in one approved run?" One owner-approved dead-code run (`DEAD_CODE_OWNER_APPROVED=1`, a single invocation, output kept with the PR).
- **Decision:** delete the code the r10 cuts left with no user. Files: `ward-tasks-quick-jumps.tsx`, `wards/ward-index-drawer.tsx`, `ward-public-role-switcher.tsx`. Components and helpers: `AlertWho`, `CommunityOtherTeams`, `GroupTrend`, `WaitingKeyStrip`, `EdListsCard` (the ward-management one), `HandoverBedsTable`, `subscribeHelpTipsOff`, `withCarriedLegal`, `FindUnitLink`, `PhoneUnitFinder`, `useUnitFinder`, `BedsNowCard`, `QuickActionsPanel`, `QuickTile`, `ListPrintMenu`, `isFindTab`, `FindSwitch`, `PinButton` and `usePinnedPages` (the old rail's), `BED_PULL_UNDONE`, and the unused release-pulled-bed type re-exports. Un-exported because still used inside their file: `breakdownPress`, `BedMapHighlights`, `openNextActNow`, `FIND_RAIL_ENTRY`, `FIND_TABS`, `REVIEW_HISTORY_HREF`, `APPEARANCE_CHOICES`, `chooseAppearance`, `STATISTICS_BROWSE_ID`, `WardDirectoryActions`, `showMoreWords`. Code that became dead with them went too, and so did the claims-register entry and the test pins that named the removed team switcher.
- **Why:** knip lists them as new unused items, and leaving them would put dead code in the phone scripts and the maintenance load.
- **Boundary:** no visible change. Synthetic data only. Nothing in the pull, release, discharge or referral rules changes.

## D-284. Three kit leaf imports join the Ward Flow seam's approved list (28 November 2026)

- **Date:** 29 November 2026, 1:30 AM AWST (28 November, 17:30 UTC). **Decided by:** Josh, in the project thread, choosing "Allow the three kit paths" on "Allow three more direct kit imports in the Ward Flow seam guard?"
- **Decision:** `tests/ward-flow-seam.test.ts` approves `@/components/wf/menu`, `@/components/wf/overlay.module.css` and `@/components/wf/phone`, each with its reason; the approved count goes from 17 to 20.
- **Why:** the r10 phone size trim loads the kit menu late (`menu-early.tsx`) and reads the phone sheet from its leaf, which keeps every phone page under its script budget with no limit raised. All three sit inside the already-approved kit folder, so the cost of extracting Ward Flow does not change.
- **Boundary:** no visible change. The guard still refuses any other new shared import.

## D-285. Every role login calls the patient finder "Find" and matches the full-access demo (29 November 2026)

- **Date:** 29 November 2026, 4:12 PM AWST (08:12 UTC). **Decided by:** Josh, in the project thread "Check role logins match the demo standard", answering "Yes to both recommendations and fix all issues".
- **Decision:** every role login names its patient finder "Find" (rail, phone dock and page title) and shows only the Find tabs that role may open. The site bed manager's "Wards" entry becomes "Find". The role-only screens found behind the full-access demo (desk Referrals, the scoped page tops with an uppercase label, the executive's Capacity) are brought to the demo's look, mock-up first. The wrong facts found (Referrals counts, Referrals history times, the transport officer's "Every pulled bed has transport logged") are fixed.
- **Why:** the full-access demo is the visual standard (Josh, 26 November 2026); audit four covered the coordinator's screens, so the role-only screens lagged.
- **Boundary:** each role's access scope, counts-only rules and actions are unchanged. Synthetic data only.

## D-286. The Referrals parts the role-login fix left unused are deleted (29 November 2026)

- **Date:** 29 November 2026, 5:54 PM AWST (09:54 UTC). **Decided by:** Josh, in the project thread "Check role logins match the demo standard", answering "Please go ahead with all recommendations" to "May I delete them in one owner-approved run?" One owner-approved dead-code deletion, as D-283.
- **Decision:** delete the code the D-285 desk Referrals change left with no user: the files `referrals/referral-board-phone.tsx` and `referrals/referral-phone-chips.tsx`, and `HighlightPills`, `MeetingPill`, `HighlightPill`, `CommunityTeamLink`, `EdNextOverdue`, `HeroTools` and `BedsStrip`, with the imports only they used. The dead-code check refused them only because they are under 30 days old.
- **Why:** knip lists them as new unused items, so the PR checks fail while they stay.
- **Boundary:** no visible change. Synthetic data only.

## D-287. The role-login look in the before, after and demo shots is approved (29 November 2026)

- **Date:** 29 November 2026, 6:07 PM AWST (10:07 UTC). **Decided by:** Josh, in the project thread "Check role logins match the demo standard", answering "Yes" to "say whether the look is right" for the shots in `role-desk-check-29-nov/mockup-before-after-demo/`.
- **Decision:** the D-285 role-login changes match the approved look, so the PR may be marked ready and auto-merge armed once its checks pass.
- **Boundary:** no further visual change. Synthetic data only.

## D-288. The 30 November friction review: faults are fixed now, look changes go on a mock-up page first (30 November 2026)

- **Date:** 30 November 2026, 4:33 PM AWST (08:33 UTC). **Decided by:** Josh, in the project chat, answering "Yes to all recommendations and simplify workflows where you can and removing low value questions or requirements also" to the eight questions of the 30 November friction review (question 1).
- **Decision:** the review's plain faults (wrong counts, dead ends, clipped text) are built now in one pull request with no mock-up, because they change no look. The simplify and reword items go on one mock-up page, each with a before and after shot, and are built into the app only after Josh ticks them.
- **Narrowed the same day by the build threads:** seven items tagged as faults change what is drawn (U13, U17, U19, U40, U41, U48, U49), so they go on the mock-up page too. Three are held and not built as written: U1 (the diagnosis may be the wrong way round), U3 (its fix reverses D-280) and U14 (its fix reverses D-24 and D-194 item 3). This is more cautious than the ruling, not less.
- **Why:** the review is new scope after audit four (D-278), and Josh's standing rule is that big visible changes are mocked up first (D-276).
- **Boundary:** approves no merge or release. No clinical rule, signed value, permission or saved record changes. Synthetic data only.

## D-289. Pull the bed asks for a missing legal status and form from the Waiting drawer too (30 November 2026)

- **Date:** 30 November 2026, 4:33 PM AWST (08:33 UTC). **Decided by:** Josh, in the project chat, "Yes to all recommendations" (question 2 of the 30 November friction review). **Widens D-188.**
- **Decision:** Pull the bed asks the same things from every door. The Waiting drawer's Pull the bed also asks for a legal status and a legal form when the journey has none recorded, with the same choices and "Not recorded" line as the Home pull form. When the record holds them, the drawer shows them and the pull stays one tap (D-262).
- **Why:** the Home form locked on three facts and the drawer asked at most one, under one button name. D-188's 14 November tightening covered the observation level only.
- **Boundary:** the question is asked only when nothing is recorded. The engine's refusal stays as D-188 set it (observation level only); no new refusal is added. A choice made on the pull stays on the pull and does not update the patient record (D-188 point b). The Ward page's pull sheet is not covered until Josh says so. No clinical value or legal rule changes. Synthetic data only.

## D-290. Transport booking's legal status prefill is held for Josh's confirmation; triage is untouched (30 November 2026)

- **Later changed (26 December 2026 check):** settled by D-309, then replaced by D-436 (transport prefill).
- **Date:** 30 November 2026, 4:33 PM AWST (08:33 UTC). **Decided by:** Josh, in the project chat, "Yes to all recommendations" (question 3 of the 30 November friction review). Held the same day by the coordinating thread after the challenge review.
- **Decision:** the recommendation was "yes for transport legal status, leave triage to the clinical sitting". The triage form is not changed. The transport prefill is **not built yet**: it would replace Josh's 31 October 2026 rule that the booking form starts with neither legal answer chosen and shows Legal now as plain text to check against, and the question put to him did not name that rule. It goes back to Josh as one question.
- **Why:** today the person booking states the status independently, and an answer that differs from Legal now records an exception. Prefilled, an out-of-date record could pass into a booking unnoticed. A ruling should not be replaced by a general "yes" that did not name it.
- **Boundary:** nothing in the transport booking form changes under this entry except the wording of its jump button ("Go to provider"). Carrying answers forward between forms stays not approved. Synthetic data only.

## D-291. One name each: "Waiting on you" for my work, "Act now" for the urgent group, "To decide" on the coordinator's Referrals tab (30 November 2026)

- **Date:** 30 November 2026, 4:33 PM AWST (08:33 UTC). **Decided by:** Josh, in the project chat, "Yes to all recommendations" (question 4 of the 30 November friction review).
- **Decision:** a desk's own work is "Waiting on you" everywhere (Movements' "in your queue" changes). A pinned red urgent group is "Act now" everywhere (Waiting's and the bell drawer's "Needs attention" change). The coordinator's Referrals tab "Queue" becomes "To decide".
- **Why:** one idea had five names across Home, Alerts, Waiting, Ward, Movements and Referrals, which is what slows a new user most.
- **Boundary:** wording only, after a tick on the mock-up page. The ward's amber "Needs a look" keeps its name, because red alone means act now (D-43). The ED desk's Referrals tab stays "Open". A ward desk's tab stays "Queue" until the ward referral count (U1) is settled. Help, the word list and the tours use the same terms. No count or rule changes.

## D-292. The ward rail says "Movements"; the "right now" hero titles stay (30 November 2026)

- **Later changed (26 December 2026 check):** partly replaced by D-355 (the ward card is Movements).
- **Date:** 30 November 2026, 4:33 PM AWST (08:33 UTC). **Decided by:** Josh, in the project chat, "Yes to all recommendations" (question 5 of the 30 November friction review).
- **Decision:** the ward desk's rail entry "Coming and going" becomes "Movements", matching the dock and the page. The ward home card keeps its title "Coming and going". The hero titles that say "right now" ("Beds right now", "ED waits right now") stay as they are.
- **Why:** one page had two names, and the rail word also pointed at a card of the same name on ward home. The hero titles were kept on purpose (audit two item 12) and the demo script quotes them (D-270).
- **Boundary:** wording only. No route, access or count changes.

## D-293. The site bed manager's desktop gets the phone's short New menu, for delay and capacity entries only (30 November 2026)

- **Date:** 30 November 2026, 4:33 PM AWST (08:33 UTC). **Decided by:** Josh, in the project chat, "Yes to all recommendations" (question 6 of the 30 November friction review).
- **Decision:** on a desktop the site bed manager's bar has a "New" menu holding the same entries its phone sheet offers: log a delay and update a bed count. It is fed from the same gated list as the phone sheet. The phone button's spoken label is built from that list too.
- **Why:** the phone offered a create button the desktop did not, and its spoken label named things this desk cannot start.
- **Boundary:** the menu never offers a referral, a triage or Add patient on this desk. No role gains an action it did not have (D-80). Built after a tick on the mock-up page.

## D-294. Workflows are simplified and low-value questions removed, inside the clinical and legal guards (30 November 2026)

- **Date:** 30 November 2026, 4:33 PM AWST (08:33 UTC). **Decided by:** Josh, in the project chat: "simplify workflows where you can and removing low value questions or requirements also".
- **Decision:** forms and flows are swept for questions, required fields and steps that can be removed, folded, made optional or filled from what the app already holds. Fifteen such cuts go on the mock-up page (New referral: clearance checklist folded under its one required question, Catchment folded to a line, the rail cut to open items, the phone opening on the first question, the arrival plan and contact details folded; Add patient's foot; Start a triage; the transport form's jump button; one notice after a pull; Record discharge in the drawer foot; the phone bed sheet opening at Leaving; optional handover checks marked optional; Log a delay starting on the person in view).
- **Not changed:** Mental Health Act legal status and form, the observation level on every pull (D-188), bed security, urgency, gender on a ward referral, the medical clearance answer, the wristband check on arrival, the identity check and destination on discharge, the decline reason, escort, fit to travel, and legal form times as typed (D-93).
- **Left for Josh, each as its own question:** the transport legal prefill (D-290), working out Today or Tomorrow from the time, the fit to travel reason, filling region and age band on a legal form's "Add the time", and the triage form.
- **Why:** Josh asked for the app to be as easy as possible; a question whose answer is already on screen, or which nobody needs yet, is friction.
- **Boundary:** carrying answers forward between forms stays not approved. Nothing is built into the app until ticked on the mock-up page. No clinical value, threshold, legal rule or permission changes. Synthetic data only.

## D-295. Questions 7 and 8 of the 30 November friction review are deferred (30 November 2026)

- **Date:** 30 November 2026, 4:33 PM AWST (08:33 UTC). **Decided by:** Josh, in the project chat: "8. Defer this", then "7. Defer this also".
- **Decision:** question 7 (changing three GitHub settings: private repository, protecting `live`, the Actions policy) and question 8 (which paid items to approve first: penetration test, regulatory adviser, database point-in-time recovery, a staging copy) are deferred. Nothing is changed or bought under either.
- **Why:** Josh's call. For when they return: the challenge review found question 7 partly out of date (the Actions policy was set on 13 November, D-114), and question 8 names no cost or cap, which the spending rule needs.
- **Boundary:** no repository, branch protection, deployment, billing or provider setting changes. No spending is approved.

## D-296. The ED 24 hour clock starts at ED arrival, and a row with no arrival time never shows as over 24 hours (30 November 2026)

- **Date:** 30 November 2026, 10:33 PM AWST (14:33 UTC). **Decided by:** Josh, in the project chat, "Yes to all revised list", answering the coordinator's revised list from the thread "Challenge all 51 recommendations" (item 2 of the 51 questions).
- **Decision:** the ED 24 hour wait is measured from the recorded ED arrival time. When no arrival time is recorded, the row says so in plain words and never shows as over 24 hours. This changes how a signed value is measured, so it is also entered in the values register.
- **Why:** the clock should start when the person reached the ED, not at a later step. Showing "over 24 hours" without an arrival time would invent a breach.
- **Boundary:** built now as a clinical change with no look change; follows the D-24 and D-210 item 4 pattern. The 24 hour value itself is unchanged. Synthetic data only.

## D-297. A missed leave return time raises Act now for a person on an order (30 November 2026)

- **Date:** 30 November 2026, 10:33 PM AWST (14:33 UTC). **Decided by:** Josh, in the project chat, "Yes to all revised list", answering the coordinator's revised list from the thread "Challenge all 51 recommendations" (item 3 of the 51 questions).
- **Decision:** one new row, "Return time has passed", joins an existing Act now group. It is worked out from the return time as typed, with no duration (D-93). "Legal status not recorded" counts as on an order.
- **Why:** a person on an order who has not returned by the stated time is a safety concern the board did not show.
- **Boundary:** built now; adds a row in an existing group, no new screen. Follows D-139, D-38 and D-93. No threshold is invented. Synthetic data only.

## D-298. The shared board's Pause ends by itself after 5 minutes (30 November 2026)

- **Date:** 30 November 2026, 10:33 PM AWST (14:33 UTC). **Decided by:** Josh, in the project chat, "Yes to all revised list", answering the coordinator's revised list from the thread "Challenge all 51 recommendations" (item 4 of the 51 questions).
- **Decision:** on the shared board only, Pause ends by itself after 5 minutes.
- **Why:** a forgotten Pause on a shared screen hides live alerts from everyone.
- **Boundary:** the demo device's Pause is unchanged (D-229). No look change. Synthetic data only.

## D-299. Engine refusals and counts: transport collection needs the identity check, one arrival recorder, one open bed request, one decline per ward (30 November 2026)

- **Date:** 30 November 2026, 10:33 PM AWST (14:33 UTC). **Decided by:** Josh, in the project chat, "Yes to all revised list", answering the coordinator's revised list from the thread "Challenge all 51 recommendations" (items 5, 31, 32, 33 of the 51 questions).
- **Decision:** (5) the engine refuses transport collection without the identity check, reusing the arrival check; the existing tick becomes required (issue #236). (31) only the receiving side records a cross-service arrival; the button is hidden for the sending side. (32) a second open bed request for the same patient is refused, with a plain message linking to the open request. (33) a ward's "no bed yet" is not counted as a decline, and a repeat answer counts once (pairs with D-307).
- **Why:** each closes a gap the mechanics and clinical reviews found where a wrong record or count could be made.
- **Boundary:** built now. The only visible change is the message in (32) and the hidden button in (31). No role gains an action (D-80). Synthetic data only.

## D-300. Plain faults built now with no look change: menu figures, shared-PC clearing, outage pack warning, background alerts, Undo, midnight wording (30 November 2026)

- **Date:** 30 November 2026, 10:33 PM AWST (14:33 UTC). **Decided by:** Josh, in the project chat, "Yes to all revised list", answering the coordinator's revised list from the thread "Challenge all 51 recommendations" (items 11, 13, 14, 15, 30, 34 of the 51 questions).
- **Decision:** built now, in one pull request: (11) menu figures follow the chosen health service, as a fault under D-288, traced together with the Movements "1" (D-307); (13) on a shared PC the next person starts with empty pins and reminders, an existing promise; (14) the browser's own "Leave site?" warns before an unprinted outage pack is lost, and the pack is never stored; (15) desktop alerts keep checking about once a minute in a background tab; (30) repeat Undo taps within half a second are ignored; (34) the local demo's wording across midnight is corrected, and work is not kept past midnight.
- **Why:** each is a fault or an existing promise, not a new look.
- **Boundary:** numbers and wording only. Item 16's rule applies: if any of these turns out to change what is drawn, it moves to the mock-up. Synthetic data only.

## D-301. The 6 am release checks itself without a stored key; the one read-only look at hosted services is approved (30 November 2026)

- **Date:** 30 November 2026, 10:33 PM AWST (14:33 UTC). **Decided by:** Josh, in the project chat, "Yes to all revised list", answering the coordinator's revised list from the thread "Challenge all 51 recommendations" (items 10, 12 of the 51 questions).
- **Decision:** (10) one read-only look at the hosted database, Railway and the release history is approved. The resources must be named as Ward Flow's, and nothing is changed. This yes is the hard rule 3 confirmation for that look only; the held fix 019 stays held (D-213). (12) each service reports its build id on its health check and the daily release compares them. The automated check uses one standing yes for this read-only check, replacing the per-run `--yes-live` of `post-release-check.mjs` for the automated run only. No Railway key is stored.
- **Why:** the release had no way to confirm it landed, and a stored key would widen the exposure.
- **Boundary:** no credential, setting, billing or deployment change. Any other provider action still needs its own yes. Synthetic data only.

## D-302. Psychology audit: group A is built now, groups B, C and D go on the mock-up, group E goes to Josh (30 November 2026)

- **Date:** 30 November 2026, 10:33 PM AWST (14:33 UTC). **Decided by:** Josh, in the project chat, "Yes to all revised list", answering the coordinator's revised list from the thread "Challenge all 51 recommendations" (item 16 of the 51 questions).
- **Decision:** group A is built now, except that any group A item that changes what is drawn moves to the mock-up. Groups B, C and D go on the mock-up. Group E goes to Josh.
- **Why:** D-288's lesson: seven items claimed "no look change" and were wrong.
- **Boundary:** nothing is built into the app from B, C or D until Josh ticks it. No clinical value changes. Synthetic data only.

## D-303. The Ward page's Pull the bed asks for a missing legal form too; the check is unchanged and the form list is ordered (30 November 2026)

- **Date:** 30 November 2026, 10:33 PM AWST (14:33 UTC). **Decided by:** Josh, in the project chat, "Yes to all revised list", answering the coordinator's revised list from the thread "Challenge all 51 recommendations" (items 17, 19, 45 of the 51 questions).
- **Decision:** the Ward page's Pull the bed asks for a missing legal status and form on the same rule as Home and Waiting (D-289), so D-289's line that the Ward page is "not covered until Josh says so" is now said. On the pull form, the legal forms that fit are listed first and the full list stays below (item 19). The button is pinned (item 17, P2) and the form list is ordered (P42). There is no "Not known, ward to confirm" answer on Pull the bed; the check is unchanged.
- **Why:** one rule at every door, and the common answer is the first one seen.
- **Boundary:** mock-up first (the next round); built only after Josh ticks it. D-188 point b stands (D-310). No new refusal. No clinical value or legal rule changes. Synthetic data only.

## D-304. Mock-up look changes: Find a bed before a legal status, Sex and Gender, broadcast ticks and Critical limits (30 November 2026)

- **Later changed (26 December 2026 check):** partly replaced by D-359 (Gender is an open row beside Sex).
- **Date:** 30 November 2026, 10:33 PM AWST (14:33 UTC). **Decided by:** Josh, in the project chat, "Yes to all revised list", answering the coordinator's revised list from the thread "Challenge all 51 recommendations" (items 18, 20, 22 of the 51 questions).
- **Decision:** (18) Find a bed shows a quiet "Pick a legal status to filter" before a legal status is chosen; the referral checks are unchanged. (20) Sex and Gender stay two questions. Gender is a closed "if different" row. Josh still names which one drives bed matching. Gender on a ward referral is kept (D-294). (22) Broadcasts tick only for Critical and wide sends; Critical is limited to the coordinator and the site bed manager, with a one-line reason.
- **Why:** less to read, and Critical stays rare.
- **Boundary:** each goes on the mock-up and is built only after Josh ticks it. (22) removes a permission and adds none (D-80). Synthetic data only.

## D-305. Mock-up flow changes: skip the second confirm, send to the coordinator when no ward matches, one tap with Undo (30 November 2026)

- **Date:** 30 November 2026, 10:33 PM AWST (14:33 UTC). **Decided by:** Josh, in the project chat, "Yes to all revised list", answering the coordinator's revised list from the thread "Challenge all 51 recommendations" (items 27, 28, 29 of the 51 questions).
- **Decision:** (27) the second "Confirm and send" on New referral is skipped; the screen stays for a first referral or when something is missing. (28) ED and community can send to the coordinator when no ward matches. (29) three confirm steps become one tap with Undo. Seclusion room state goes to one tap only if it is room availability, never the start or end of an episode. Record contact and beds plus morning numbers go to one tap; "beds only" stays as a small link.
- **Why:** fewer taps where the answer is already known.
- **Boundary:** mock-up first, built only after Josh ticks it. (28) adds no role action beyond sending (D-80). Restrictive-practice times stay deliberate (D-308). Synthetic data only.

## D-306. Waits over 24 hours are drawn neutral everywhere, with the count in bold (30 November 2026)

- **Date:** 30 November 2026, 10:33 PM AWST (14:33 UTC). **Decided by:** Josh, in the project chat, "Yes to all revised list", answering the coordinator's revised list from the thread "Challenge all 51 recommendations" (items 21, 25, 48 of the 51 questions).
- **Decision:** a wait over 24 hours uses a neutral ring or tag, not a red triangle, everywhere, with the count in bold and the strongest neutral in dark mode. This replaces the 8 November red tag (`delays-board-graphs.tsx:393`).
- **Why:** already ruled by D-194 item 3, so it is not a new ruling; recorded so the three questions that asked it close together.
- **Boundary:** colour only; the dark-mode neutral goes on the mock-up. Follows D-24 and D-194. The 24 hour value is unchanged (D-296). Synthetic data only.

## D-307. The four held fixes are built in corrected form; the ward tab and rail count referrals the same way (30 November 2026)

- **Date:** 30 November 2026, 10:33 PM AWST (14:33 UTC). **Decided by:** Josh, in the project chat, "Yes to all revised list", answering the coordinator's revised list from the thread "Challenge all 51 recommendations" (items 24, 41 of the 51 questions).
- **Decision:** the corrected forms of the four held fixes (C2, C1, C3, C9 for U1, U3, U14, U36) are built now for the count and wording parts. Items that change what is drawn go on the mock-up (the dark neutral for C3). Before building C2, the ward Movements "1" (C5) is traced. The ward tab and the rail count referrals the same way, leaving wait-listed offers out of the rail and dock figure. D-291's ward tab stays "Queue" until this is settled.
- **Why:** D-288 held these four as written; this approves the corrected forms.
- **Boundary:** D-280 (C1), D-24 and D-194 (C3) stand. Counts and wording only; no clinical value changes. Synthetic data only.

## D-308. Form defaults and "Today or Tomorrow": the incident time gets a Now button, transport works out the day from the time (30 November 2026)

- **Date:** 30 November 2026, 10:33 PM AWST (14:33 UTC). **Decided by:** Josh, in the project chat, "Yes to all revised list", answering the coordinator's revised list from the thread "Challenge all 51 recommendations" (items 26, 44 of the 51 questions).
- **Decision:** (26) yes to the 4-hour pull limit default. The incident time gets a one-tap "Now" button and is not prefilled. Seclusion and restraint start and end times stay a deliberate entry. (44) transport works out "Today or Tomorrow" from the time and asks only when the time has already passed today. The "Today" part of 26 is merged into this.
- **Why:** fewer choices where the answer follows from the time. The source's premise that transport legal status already prefills was wrong (D-290 held it).
- **Boundary:** **Amends Josh's 31 October 2026 rule that nothing starts chosen**, for these defaults only (the pull limit, and the day on a transport booking). Everything else still starts with nothing chosen. Mock-up first, built only after Josh ticks it. Synthetic data only.

## D-309. Transport booking's legal status is not prefilled; Legal now sits beside the two choices (30 November 2026)

- **Later status (26 December 2026):** D-554 fills in legal status from the record, with Change, as D-436 item 4 said.
- **Later changed (26 December 2026 check):** replaced by D-436 (transport prefill, with Change).
- **Date:** 30 November 2026, 10:33 PM AWST (14:33 UTC). **Decided by:** Josh, in the project chat, "Yes to all revised list", answering the coordinator's revised list from the thread "Challenge all 51 recommendations" (item 43 of the 51 questions).
- **Decision:** no change. There is no prefill and no "Same as Legal now" chip. **This keeps Josh's 31 October 2026 rule** that the booking form starts with neither legal answer chosen. The Legal now text is placed beside the two choices.
- **Why:** an out-of-date record could pass into a booking unnoticed (D-290).
- **Boundary:** settles D-290, which was held, as no change. D-294 stands (Mental Health Act legal status is not simplified). Small layout change only; mock-up first. Synthetic data only.

## D-310. A form chosen on Pull the bed stays on the pull and is not saved to the journey (30 November 2026)

- **Date:** 30 November 2026, 10:33 PM AWST (14:33 UTC). **Decided by:** Josh, in the project chat, "Yes to all revised list", answering the coordinator's revised list from the thread "Challenge all 51 recommendations" (item 46 of the 51 questions).
- **Decision:** no. The chosen legal form stays on the pull. The mock-up patch that saves it is reversed.
- **Why:** keeps D-188 point b and D-289 unchanged.
- **Boundary:** no record is updated by a pull choice. Synthetic data only.

## D-311. Privacy logging is built now and what leaves the app is logged; names on copies and the bed meeting TV stay held (30 November 2026)

- **Date:** 30 November 2026, 10:33 PM AWST (14:33 UTC). **Decided by:** Josh, in the project chat, "Yes to all revised list", answering the coordinator's revised list from the thread "Challenge all 51 recommendations" (items 38, 39, 40 of the 51 questions).
- **Decision:** (38) built now, invisible: a log that rebuilds exactly which list was on screen at desk level, raised with the privacy officer. (39) built now, invisible: a log entry for every print, copy and download. A "printed by, when" footer goes on the mock-up. Names out of copied text is held for the privacy officer. (40) full names on the bed meeting TV are held for the privacy officer and the privacy impact assessment.
- **Why:** audit trail without changing what staff see.
- **Boundary:** recorded but not built: the held parts of 39 and 40. D-83 (full names in copies and on the TV) and D-102 stay for the demo; the D-68 boundary stands. Synthetic data only.

## D-312. Small mock-up items: Community Referrals strip line, one time format, access target help, On-call tabs (30 November 2026)

- **Date:** 30 November 2026, 10:33 PM AWST (14:33 UTC). **Decided by:** Josh, in the project chat, "Yes to all revised list", answering the coordinator's revised list from the thread "Challenge all 51 recommendations" (items 42, 47, 49, 50 of the 51 questions).
- **Decision:** (42) Community Referrals drops its strip line. (47) durations use one format, "10 h 56 min", after checking it fits phone chips and the TV; legal clock times stay as typed (D-93). (49) no rename to "ED wait target"; "access target" is explained once in Help (D-24, D-122). (50) the officer's On-call tabs hide the tab row when only one tab has anything in it.
- **Why:** less to read.
- **Boundary:** built from the mock-up after Josh ticks it, except (49), which is Help text only. Synthetic data only.

## D-313. Recorded but not built: before-pilot items, no-change items and owner actions (30 November 2026)

- **Later changed (26 December 2026 check):** recorded; item 23 replaced by D-438 (amber from 95%).
- **Date:** 30 November 2026, 10:33 PM AWST (14:33 UTC). **Decided by:** Josh, in the project chat, "Yes to all revised list", answering the coordinator's revised list from the thread "Challenge all 51 recommendations" (items 1, 6, 7, 8, 9, 23, 35, 36, 37, 51 of the 51 questions).
- **Decision:** none is built for the demo. (1) before the pilot, an unauthorised ward needs a recorded reason for real data; the demo keeps D-209 item 9. (6) before the pilot, a footer saying BedChart is not the record, on a mock-up. (7) before the pilot, rule Option A (the screen is the safety net for alerts) with the three push drills and an outage drill. (8) no change now: a clinician workshop; a form ends only when a person records it (13 November ruling). (9) owner action before the pilot: Josh may hold the builder-side clinical role and the health service names its own safety officer; no simulated sign-off. (23) no change: the Bed alerts card stays amber at 85%, revisit after the staff test. (35) before real data, a soft break-glass limit: alert the coordinator from the 4th opening in 12 hours, no refusal, a hard cap goes to the privacy officer (D-194 item 4, "12 hours" not "shift"). (36) break-glass stays statewide. (37) before real data, two-factor sign-in with a mock-up of the screens first; a Supabase setting change needs Josh's yes (hard rule 3). (51) the listed "not building" items stay not built (D-262 and others on the tick sheet).
- **Why:** each needs real data, a clinician, the privacy officer or the health service, or is no change.
- **Boundary:** the held parts of 39 and 40 are in D-311. Still owed by Josh: which of Sex or Gender drives bed matching (D-304), the clinician workshop, naming a safety officer. Questions 7 and 8 of the morning review stay deferred (D-295). Nothing here approves spending, a settings change, a merge, a release or real data. Synthetic data only.

## D-314. Ticked mock-up items are built; U52 is not (30 November 2026)

- **Later changed (26 December 2026 check):** partly replaced by D-325 (U52 wording built).
- **Date:** 30 November 2026. **Decided by:** Josh, tick page, ticking YES on every item of the approved mock-up branch except U52.
- **Decision:** the ticked items become a product change. Round 2: 17, 18, 19, 20, 21, 22, 25 and 48 (built together), 26, 27, 29, 39, 42, 43, 44, 45, 46, 47, 50, C, P15, P18, P26, P27, P31. Round 1: G1, U7, U8, U8b, U9, U10, U12, U13, U17, U18, U19, U20, U21, U22, U23, U25, U26, U27, U28, U28b, U29, U30, U31, U32, U33, U34, U35, U36, U37, U39, U40, U43, U46, U48, U50, U51, U53, U55, U56, U58, U59, U60, U61, U62, U64, U65, U68, U69. U52 was not ticked, so it is not built: the referral list keeps "More than one", "Fit" and "Not a bed".
- **Why:** Josh reviewed each item on the mock-up and ticked it.
- **Boundary:** behaviour and wording, not look alone. Behaviour changes include: (27) a repeat sender skips the Confirm and send screen only when nothing is missing; (26) the 4 h pull limit is pre-selected; (44) transport works out the day from the time; (45) the Ward page pull asks a required question; (U20) the site bed manager gets a New menu. The engine fixes of D-299 and D-300 are kept. Nothing here approves a merge, a release, spending or real data. Synthetic data only.

## D-315. The raise stands in for ED arrival for now; an "ED arrival time" field is mocked up next (30 November 2026)

- **Later changed (26 December 2026 check):** ended by D-322 (ED arrival time is recorded).
- **Date:** 30 November 2026. **Decided by:** Josh, tick page (n1).
- **Decision:** until an ED arrival time can be recorded, the bed request's raise time is treated as the ED arrival. An "ED arrival time" field is mocked up next.
- **Why:** D-296 measures the 24 hour wait from ED arrival, and the board has no arrival time to measure from yet.
- **Boundary:** the field is a mock-up first; nothing is built until Josh ticks it. D-296 stands. Synthetic data only.

## D-316. Item 5's collection dialog is accepted: the identity tick comes before collection (30 November 2026)

- **Date:** 30 November 2026. **Decided by:** Josh, tick page (n2).
- **Decision:** the item 5 collection dialog is accepted as built: the crew ticks the identity check before recording the patient collected.
- **Why:** the engine already refuses a collection without the identity check (D-299).
- **Boundary:** no further change. Synthetic data only.

## D-317. Item 12's release check opens as a small PR Josh merges himself; the first 6 am run is watched (30 November 2026)

- **Date:** 30 November 2026. **Decided by:** Josh, tick page (n3).
- **Decision:** the item 12 release check opens as its own small PR, which Josh merges himself. The first 6 am release run after it is watched.
- **Why:** it changes a workflow guard, which stays Josh's to accept.
- **Boundary:** no agent merges it or pushes to `live`. D-301 stands. Synthetic data only.

## D-318. Migration 019 is applied a day after this work is live and steady (30 November 2026)

- **Date:** 30 November 2026. **Decided by:** Josh, tick page (n4).
- **Decision:** migration 019 is applied one day after this work is live and running steadily, not before.
- **Why:** the server degrades cleanly on a version 18 database, so there is no hurry, and a steady day first separates any fault in this work from the migration.
- **Boundary:** applying it is a separate action that still needs Josh's yes at the time (hard rule 3). Synthetic data only.

## D-319. Fable designs item 28's engine shape first; it is built next round (30 November 2026)

- **Date:** 30 November 2026. **Decided by:** Josh, tick page (n5).
- **Decision:** Fable designs the engine shape for item 28 first. It is built in the next round, not this one.
- **Why:** the engine shape decides the screens, so it is settled before building.
- **Boundary:** design only this round; nothing is built. Synthetic data only.

## D-320. The real build refuses a Critical broadcast with no reason (30 November 2026)

- **Date:** 30 November 2026. **Decided by:** Josh, tick page (n6).
- **Decision:** the engine refuses a Critical broadcast that has no reason, on every save, local or hosted. Warning and Advisory broadcasts still need none.
- **Why:** the composer already asks for the reason (item 22); the engine now holds the rule whatever sends the broadcast.
- **Boundary:** no look change from the engine refusal; the composer already asked for the reason (item 22). Synthetic data only.

## D-321. Item 28 routing and the ED arrival time: six design rulings, mock-ups first (30 November 2026)

- **Later changed (26 December 2026 check):** partly replaced by D-322 (fills from a recorded arrival).
- **Date:** 30 November 2026, 17:28 UTC. **Decided by:** Josh, chat, answering six questions from Fable's design for item 28 and the ED arrival time (`FABLE-ITEM28-ED-ARRIVAL-DESIGN.md`, project files, challenge 51).
- **Decision:** (1) item 28 routing keeps the existing coordinator access rule: the statewide coordinator sees every referral, a service coordinator also sees one from an ED in its service, and a community referral goes to the statewide coordinator only. (2) A ward closed to admissions counts as "no ward fits". (3) With no ward fitting, the referral goes to the bed coordinator automatically, with no tick box, and the screens say so. (4) ED arrival time is required on the ED "Ask for a bed" form and is not prefilled. (5) An ED referral accepted with no arrival time reads "ED arrival time not recorded" until the ED desk adds it (D-296 applied to the WT-04 case). (6) The ED desk or a coordinator may correct the arrival time until the request closes, and earlier times are kept.
- **Why:** settles the engine shape D-319 asked Fable to design, and the field D-315 asked to mock up.
- **Boundary:** design rulings only. Items 28 and 2 are not built here; each gets a mock-up first. D-296 stands. Synthetic data only.

## D-322. Sheet three ticked: item 28 and the ED arrival time are built as mocked up (1 December 2026)

- **Date:** 1 December 2026, about 03:00 UTC. **Decided by:** Josh, tick sheet three (28b, 28c, 28d, 2a, 2b, 2c all yes) and a decision card for 28a ("Yes, build all of item 28").
- **Decision:** (28a) when no ward matches the cohort and bed security, the Wards step says the referral goes to the bed coordinator to place, and Send works with no extra control. (28b) It lands on the coordinator's To decide list as "Bed coordinator to place", placed with the existing Place and Decline. (28c) A coordinator's own referral keeps today's "no wards match" state. (28d) The coordinator's Home card and shortlist read "Bed coordinator to place". (2a) A required "ED arrival time" box sits after Patient on Ask for a bed. It fills from an arrival already recorded for the person and can be typed over; this replaces D-321 (4)'s "not prefilled". A future time is refused. (2b) "Change ED arrival time" in the ED row menu corrects it, keeping the earlier time, with Undo. (2c) An ED request accepted with no arrival time reads "ED arrival time not recorded".
- **Why:** builds what D-319 and D-321 asked to design and mock up.
- **Boundary:** 2c ships as the next step, after every ED wait reader uses the shared helpers (Fable's B2), so no screen reads "over 24 h" while another reads "not recorded". Synthetic data only.

## D-323. Lower the inline-figure guard counts that item 2c reduced (1 December 2026)

- **Date:** 1 December 2026, 08:24 UTC. **Decided by:** Josh, decision card ("Yes, lower the counts").
- **Decision:** the `ed-over` counts in `tests/ward-figure-dictionary-inline-baseline.json` are lowered to match the code after item 2c: seven files now read the ED wait limits through the shared helpers, so five entries go and two drop by one.
- **Why:** the guard only shrinks. Item 2c moved those readers onto the shared ED wait helpers, and the guard asks for its numbers to be lowered when an inline figure goes.
- **Boundary:** counts lowered only; no marker, home or rule in the guard changed.

## D-324. Apply migration 019 to the hosted Ward Flow database (1 December 2026)

- **Date:** 1 December 2026, 08:28 UTC. **Decided by:** Josh, in this thread: "Apply migration 019 to the hosted database... Yes do this tell me what it requires".
- **Decision:** migration 019 was applied to the hosted Ward Flow Supabase project in one locked transaction; the database now reports version 19 and its health check passes.
- **Rollback:** `backend/ward-flow/infra/rollback-019-list-revision-and-exports.sql` reverses it, and needs its own yes before it is run.
- **Boundary:** Supabase backups stay off (Free plan) and remain deferred; no other migration, setting or plan changed.

## D-325. Referrals wording: "More than one ask", "Wards that fit", "No bed needed" (1 December 2026)

- **Date:** 1 December 2026, 08:38 UTC. **Decided by:** Josh, decision card U52 ("Yes, mock up then build"), then "Yes to all recommendation" (08:53 UTC).
- **Decision:** on the Referrals board the "More than one" chip reads "More than one ask", the Fit column reads "Wards that fit", and a referral with no ward bed asked for reads "No bed needed". A referral whose every asked ward declined reads "None left" in that column, not "No bed needed". The column is widened so each reads on one line.
- **Why:** the card proposed "More than one ward asked", but the chip counts referrals that ask for more than one kind of place (ward bed, ED review, community), not more than one ward, so that wording would be wrong. "More than one ask" was the recommendation; mock-up shots are on the PR.
- **Boundary:** wording and the column width only; the chip counts and the Fit figure are unchanged.

## D-326. Undo for a ward's Decline, and the reasons that waitlist say so (1 December 2026)

- **Date:** 1 December 2026, 08:21 UTC. **Decided by:** Josh, in this thread: "Four small fixes left until after the demo: Decline Undo... Do these now", then "Yes to all recommendation" (08:53 UTC).
- **Decision:** the ward's Decline toast (ward Home and the Answer view) offers Undo for the Undo window, through a new audited step undo `UNDO_WARD_DECLINE` (ward that declined, or the coordinator). It restores the referral exactly, including a waitlist recorded instead of a decline. "No suitable bed" and "Bed pulled for earlier referral" carry a quiet second line, "Adds to this ward's waiting list" (the word list's "waiting list"). This finishes D-271 item (2). The other three after-demo fixes (the saved-on-this-device note, the ED "?" key, Tools focus) were already fixed in main.
- **Boundary:** no decline reason, rule or wait-list behaviour changed.

## D-327. Access, time and release audit rulings (1 December 2026)

- **Date:** 1 December 2026, 10:00 UTC. **Decided by:** Josh, chat ("Go to all. Yes to all your recommendations"), on the audit of role access, times and dates, and release and rollback (project files `audits-1-dec/access-time-release/`).
- **Decision:** (1) only the bed meeting's "Longest ED waits" list (sheet, TV and the TV's "longest" line) becomes an ED-arrival measure: a request with no ED arrival recorded shows "ED arrival time not recorded" and is never the longest. Patient search's "Waiting over 24h", the TV journey rows and the clinical table keep "time since the request" (they cover transfers too). The ED wait guard test also names every `elapsedOpenMinutes` and `minutesUntil(.., openedAt)` reader. (2) The guarded rollback refuses a target build that knows fewer database migrations than `live`, unless the operator types `DATABASE_MATCHES_TARGET` after rolling the database back first. (3) A read-only live check of the shared world's day zero (done 1 Dec, 10:06 UTC): both prototype worlds start at a Perth midnight (16:00 UTC), drift 0, so the clock is right and the held `proposals/019-perth-day-zero.sql` is not needed. (4) The daily release's check-live step passes a service Railway rightly skipped: its build is an ancestor of `live` and none of its watched files changed (backend by `watch-paths.mjs`; the sites skip documentation only). (5) The rollback rehearsal waits for the pilot. (6) Break glass stays as D-313 items 35 and 36.
- **Why:** the audit found the meeting list disagreeing with the ED board for the same person, a rollback that would take shared mode down after migration 019, and a release check that could raise false alarms.
- **Boundary:** (2) and (4) change guard files with Josh's own yes. No database change. Synthetic data only.
- **Numbering:** D-324 is claimed by open PR #1753. D-325 is claimed by open PR #1753. D-326 is claimed by open PR #1753.

## D-328. A full ward can be asked and can accept before a bed is ready (1 December 2026)

- **Date:** 1 December 2026, 10:15 UTC. **Decided by:** Josh, decision card ("Yes, accept and wait for a bed").
- **Decision:** wards run near 100% capacity, so most referrals go to a ward with no bed free. When the person fits a ward and only the bed is missing (no Ready bed, or no locked bed free when one is needed), the bed-count checks (`allocatable_bed`, `locked_bed_free`, `sex_mix`, `capacity_freshness`) wait for the bed. Asking that ward (Ask more wards, the patient page's Ask wards, the coordinator's shortlist) and the ward's yes (Accept, accept in principle, the coordinator accepting a referral) need no recorded reason for them. The button reads "Accept at [ward], wait for a bed", and the lists read "Fits, no bed now" with "No bed now. The ward can accept and wait for a bed."
- **Why:** a full ward could only wait-list or decline, and Ask more wards and both coordinator send screens shut full wards out, so most referrals had no way to a yes.
- **Boundary:** this replaces the 2 Sept 2026 ruling that `allocatable_bed` is absolute at acceptance, for the yes only. Holding or pulling a bed still checks every gate as before, so no answer creates a bed. A yes given with a named bed is a bed taken and is checked in full. Synthetic data only.

## D-329. Six wording and alert rulings from the 1 December audits (1 December 2026)

- **Date:** 1 December 2026, 10:06 UTC. **Decided by:** Josh, chat ("Yes to all"), answering six questions from the four audits (staff test, code health, alerts, wording; project files `audits-1-dec/staff-code-alerts-wording/`).
- **Decision:** (1) "Closed" means the ward has chosen not to offer the bed; "Out of service" stays a separate state. The word list is corrected to say so. (2) Every screen shows a legal form's end as "Ends 15:42", or "No end time recorded" when there is none, in place of "expiry", "due time" and "deadline". (3) A "Pull now" sends a phone alert to the asked wards the moment it is sent, as well as the existing red row once its answer time passes. (4) The ward's "Bed alerts" card is renamed "Beds nearly full"; the card and its threshold are unchanged (D-191, D-313 item 23). (5) A pulled bed past its time limit is called "Pull expired" everywhere, replacing "Past pull limit". (6) A delayed discharge is shown as "Held up", with the action "Record held-up reason"; "stuck" is dropped from screen text.
- **Why:** the audits found the same thing called different names across screens, and a Pull now reached no locked phone until its answer time had already passed.
- **Boundary:** words and one push only; no layout change. D-218 stands (this applies it everywhere); D-254's am/pm rule and D-181's reason lists are unchanged. Mock-up shots before the PR is marked ready. Synthetic data only.

## D-330. Mechanism review: five answers and the top-ten build (1 December 2026)

- **Later changed (26 December 2026 check):** partly replaced by D-375 (Night view removed).
- **Date:** 1 December 2026, 10:00 UTC. **Decided by:** Josh, yes to all five question recommendations and to the top-ten list in the mechanism review.
- **Decision:** (Q1) "Accepted, bed not pulled" lists every accepted referral with no bed pulled, whatever its source; one the engine cannot start a journey from links to the accepting ward. (Q2) A Female or Male gender with recorded sex blank no longer stops a ward accepting; the screen says "Sex not recorded" instead. This amends R7 and answer 9 (T12) for that one case; every other gender review stands. (Q3) An ED bed request can also end as admitted to a medical bed, transferred to another hospital, left before being seen, or died; each frees the bed and transport as discharge does. (Q4) The ward's accept dialog offers "Accept and pull bed" beside "Accept" when a ready bed fits; it records the same two steps. (Q5) "They have left" has an optional "Bed ready now" tick; unticked, the bed is still "Being made ready" (D-179 item 8). Also built: the accept button reads "Accept" everywhere ("at [ward]" only where a ward is picked); sex or gender already on the record is not asked again on a referral; Night shows "Beds promised"; a ward closed to admissions puts one coordinator row per accepted or pulled patient; "Left the department", "Withdraw referral" and "Record no referral" get the standard Undo; "Longest referral wait" and "Longest in ED" replace "Longest wait", and the Tools figure counts only people waiting in ED; Discharges "Confirm date" confirms the shown date with Undo.
- **Why:** each closes a gap the 1 December mechanism review found: an accepted patient on nobody's list, a skipped box holding up a bed, endings that left a bed held, and steps that could not be put right.
- **Boundary:** the Tools Ready figure already used the shared Ready (NA3-05); a test now holds it. Where a journey starts (A9-13, D-76), the observation level on every pull (D-188), the accept dialog itself (Q93) and the legal-form gate on discharge are unchanged. An ED outcome itself still has no Undo. Synthetic data only.
- **Mock-ups:** approved by Josh on 2 December 2026 (decision card, 00:33 UTC).

## D-331. Admin and features audit fixes: support link, training prints, ED band, What's new, weekly, audit list (2 December 2026)

- **Date:** 1 December 2026, 14:07 UTC, and 2 December 2026, 05:57 UTC. **Decided by:** Josh, project chat ("Yes to all recommendations", then "Complete the tasks there"), answering the admin, records and features audit (project files `audits-1-dec/admin-features/`).
- **Decision:** (1) Report a problem shows the support address as a tap-to-email link with nothing filled in; the reporter still writes and sends the email, so the never-build rule stands. (2) A sheet printed while training is on says "Training copy, practice patients only." in its printed-by line. (3) The ED handover's longest-first view puts people with no recorded ED arrival time in their own band at the top, "ED arrival time not recorded", instead of the lowest band. (4) A What's new entry may say it changes how people work (`"workflow": true`) and which desks it is for (`"desks"`); Help's What's new list marks those lines "Changes how you work." and a desk sees only its own lines (coordinators and access admins see all); the corner note, which no screen mounts today, lists them first. (5) The weekly report shows last week beside each headline figure and, on operational desks, a Referral pressure card (waitlisted in the week, on wait lists now, acceptance to bed). (6) The governance audit list gains From and To date filters, a By filter (desk labels only) and a CSV of the filtered list for desks that can read the record. (7) Two documents only: `HOSPITAL-INTERFACE.md` and `HUMAN-HANDOVER.md`; no hospital connection is approved.
- **Why:** the audit found reports that reached nobody, training paper that looked real, a calm band hiding an unknown wait, workflow changes buried, a weekly report with no trend, and an audit list that could not answer "who, when".
- **Boundary:** the full-ward referral fix is D-328 and is not part of this entry. D-311's view and print log is still not built (checked 2 December 2026); it stays owed. No layout change beyond the added lines, band, filters and card. Synthetic data only.

## D-332. Mental health safety audit: ten fixes and five rulings (2 December 2026)

- **Date:** 1 December 2026, 14:07 UTC; build resumed 2 December 2026. **Decided by:** Josh, chat ("Yes to all recommendations"), answering the mental health safety audit (items 1, 5, 6 and 7; project files `audits-1-dec/mental-health/`).
- **Decision:** (1) An admitted person on a form gets the same amber "ending soon" and red rows before the typed end time that open journeys get, from the existing Settings bands. (2) The absent-without-leave red row uses the fail-safe rule: only a recorded Voluntary is left out (as D-69). (3) Recording a form or continuation with no end time says that the earlier end time will no longer be shown. (4) An untouched risk section reads "None ticked on the referral", and a referral needs an explicit "No known risks" answer, or a tick, before it is sent. (5) The pull dialog shows the referral's ticked risks and the specialling check's existing sentence above the observation choice. (6) A person on a form with no end time typed gets one amber row "No end time recorded" (D-329 item 2 wording). (7) "Needs security escort" on the referral shows as words beside the transport escort question; nothing is pre-selected. (8) A transport order whose typed end time has passed shows an information line ("Form 4C ended 15:42"), not a block. (9) The community "no follow-up arranged" filter uses the existing 7-day window check. (10) "On leave" figures leave out people absent without leave, as Statistics already does. (11) The specialling check stays information only (D-209 item 9). (12) Leave gets "Change return time" (typed, history kept), and a voluntary person's passed return time raises an amber row. (13) A community treatment order on the patient record carries a typed end time, flagged like a form.
- **Why:** the audit found that BedChart warned only after a legal form ended, that two rule slips could drop an absent or detained person off every list, and that risk ticks rarely reached whoever chooses the bed.
- **Boundary:** D-70 and D-93 stand: times are typed from the form, never calculated or counted down. Josh signed off the WA Act time-limit table in the audit on 3 December 2026 (D-340). Nothing blocks placement (D-209 item 9). Mock-up shots before the PR is marked ready. Synthetic data only.

## D-333. Clinical practice audit rulings: one "All wards full" line, delay owners, three checklist lines (2 December 2026)

- **Later status (26 December 2026):** D-549 adds amber rows for three kinds of stuck person, and D-553 stops a group sign-off only.
- **Date:** 1 December 2026, 14:08 UTC. **Decided by:** Josh, chat ("Yes to all recommendations"), answering questions 3 to 6 of the clinical bed-flow practice audit (project files `audits-1-dec/clinical-practice/`). Questions 1 and 2 are D-328.
- **Decision:** (1) When people fit a ward that only lacks a free bed, the coordinator sees one amber row, "All wards full: N waiting", in place of a red "No eligible bed" row for each person. The red row per person stays for someone no ward suits. (2) A held-up discharge reason gets an owner on the team (Social work, Ward team, Community mental health team or Bed coordinator; Social work is offered first except for "Several") and an optional chase-by day, today or later. The board shows "Social work · chase by 6 Dec", and "chase by 6 Dec has passed" once it has. (3) The discharge checklist gains "Legal order ended, or order in place", "Safety plan given" and "Belongings returned". It stays advisory and blocks nothing. (4) A site-wide capacity level (green, amber, red) waits until WA's own escalation policy is found.
- **Why:** wards run near 100% full, so a red row for every waiting person drowned the ones with nowhere to go. The longest delays wait on outside services with nobody named to chase them, and the checklist had no line for legal status or a safety plan.
- **Boundary:** chosen from fixed lists, never typed. No database migration; older saves without the new fields still load. The Delays and patient search "No suitable bed" labels are unchanged. Synthetic data only.

## D-334. The coordinator can withdraw an accepted transfer that has no bed journey (1 December 2026)

- **Date:** 1 December 2026, 14:07 UTC. **Decided by:** Josh, project chat ("Yes to all recommendations"), answering questions from the data engine integrity audit (project files `audits-1-dec/engine/`).
- **Decision:** after the 5-minute Undo has run out, the bed coordinator can still withdraw a ward's acceptance of a referral that has no bed journey and nobody in a bed for it (a ward-to-ward transfer, for example). A reason from the step-back list is required, as for "Withdraw acceptance" on a journey. The answer goes back to waiting, any bed held for it is released in the same act, and the accepting ward and the sending ward are told.
- **Why:** such a referral had no way out once accepted: Decline said "already accepted" and the referrer could not withdraw it.
- **Boundary:** coordinator only. A referral with a journey keeps using "Withdraw acceptance" on that journey. Synthetic data only.

## D-335. A transfer closes when the sending ward discharges the patient (1 December 2026)

- **Date:** 1 December 2026, 14:07 UTC. **Decided by:** Josh, project chat ("Yes to all recommendations"), answering questions from the data engine integrity audit (project files `audits-1-dec/engine/`).
- **Decision:** when the sending ward records a patient leaving, a ward-to-ward transfer still open for that stay (accepted, or waiting for an answer) closes in the same act, with the reason "patient left the sending ward". Any bed held for it is released and the wards asked are told. Discharge is not blocked.
- **Why:** the referral stayed accepted for a patient who had gone, and a bed could still be pulled for them.
- **Boundary:** only a referral with no bed journey and no stay of its own. Undoing the discharge does not reopen the referral; it is sent again if still needed. Synthetic data only.

## D-336. A pulled bed whose time has run out stays pulled until a person releases it (1 December 2026)

- **Date:** 1 December 2026, 14:07 UTC. **Decided by:** Josh, project chat ("Yes to all recommendations"), answering questions from the data engine integrity audit (project files `audits-1-dec/engine/`).
- **Decision:** keep manual release. The "Pull expired, bed still pulled" alert stays the prompt. The 12-hour total does not release a bed on its own for now.
- **Why:** a person should decide whether the patient is still coming before a bed is given back.
- **Boundary:** no product change.

## D-337. Statistics drops the "Open for placement" figure (1 December 2026)

- **Date:** 1 December 2026, 14:07 UTC. **Decided by:** Josh, project chat ("Yes to all recommendations"), answering questions from the data engine integrity audit (project files `audits-1-dec/engine/`).
- **Decision:** remove "Open for placement" (and the same figure shown as "Placeable" and "Open now") from the Statistics overview, network and service screens. "Ready" answers the same question and already takes off pulled and named beds.
- **Why:** two near-identical bed numbers side by side invite quoting the wrong one.
- **Boundary:** the executive data still carries the figure; only the screens stop showing it. The audit's two top-strip findings were void (that strip is no longer shown), so its "Out today" question was dropped. Synthetic data only.

## D-338. Reliability audit rulings: overnight alerts, board clean-up, night-shift day, stale referrals, idle lock (2 December 2026)

- **Date:** 1 December 2026, 14:07 UTC, resumed 2 December 2026. **Decided by:** Josh, chat ("Yes to all recommendations"), answering six questions from the reliability audit (project files `audits-1-dec/reliability/`), and "Complete the tasks there".
- **Decision:** (1) While BedChart is a demo, an overnight outage sends a phone alert to Josh only; a named backup person is added before any pilot. (2) Discharged stays leave the live board for History 30 days after departure (7 days under size pressure, as for journeys), so the live board cannot fill and refuse saves. (3) The working day for the review list, handover lists, "left today" and "expected today" runs 07:00 to 07:00; Statistics stay calendar days and say "since midnight". (4) Unanswered referrals never close by themselves: after 72 hours they read "Needs a decision", and the coordinator gets a one-tap close as no longer needed. (5) Typed work survives the idle lock when the same account signs back in within the session; a full sign-out or a different person still clears it. (6) A read-only check of whether error reporting is on for the live site is approved (done 2 December: it is set on the backend and the signed-in site).
- **Why:** the audit found a live board that fills until it refuses every save, lists that empty at midnight in the middle of a night shift, a silent overnight check and outage alerts that reach no phone.
- **Boundary:** the shared-PC clearing rule (D-300 item 13) stands for sign-out and a different user. No auto-close of referrals. Synthetic data only.

## D-339. Outage, phone alert, privacy label, discharge date and bed meeting rulings (1 December 2026)

- **Date:** 1 December 2026, 14:07 UTC. **Decided by:** Josh, chat ("Yes to all recommendations"), on the resilience and bed-flow practice audit (project files `audits-1-dec/resilience-practice/`).
- **Decision:** (1) The idle sign-out keeps turning a phone's alerts off, and every sign-in on a phone asks "Turn phone alerts on for this desk?"; the Alerts screen shows one line when this phone will not buzz. (2) The "Restricted" and "Confidential" patient label is removed until the privacy officer defines it (D-311), because nothing can set it. (3) After a recorded outage, a person may type the real time of an admission, discharge or transfer done on paper, inside the recorded outage window; it is optional and shows as "Entered late, happened at 02:10". (4) A stay with no expected discharge date is prompted after 48 hours, never blocked. (5) The bed meeting agenda gains "Discharges today and tomorrow", and its actions gain "Escalate to executive on call" and "Review bed closure"; staffing waits for a clinical ruling. (6) The offline notice gives the pack's taken time and this desk's last print time ("never printed" when none), not "printed or saved at". (7) The downtime pack carries the bed-by-bed list for the desk's own wards.
- **Why:** the audit found the offline notice naming paper that may not exist, a pack that could not say who is in each bed, phone alerts that went quiet without telling anyone, and gaps against common discharge and huddle practice.
- **Boundary:** (3) keeps D-135's "nothing guessed": the time is typed by a person and the entry time is kept beside it. D-72 (pack in tab memory only) and D-129 (push a prompt only) stand. Mock-up shots before the PR is marked ready. Synthetic data only.

## D-340. The WA Mental Health Act time-limit table is signed off (3 December 2026)

- **Date:** 3 December 2026, 12:32 UTC. **Decided by:** Josh, chat ("Ok sign off the table now"), as the clinical sign-off D-332 left open.
- **Decision:** The WA Mental Health Act 2014 time-limit table in the mental health safety audit (project files `audits-1-dec/mental-health/lane-C-law.md`, with the audit page) is signed off as the reference for BedChart's legal-time work.
- **Why:** D-332 built the amber and red rows on typed end times and left the table unconfirmed until a clinician checked it against the Act.
- **Boundary:** D-70 and D-93 stand: BedChart still shows typed times only and never calculates an end time from this table. Two rows stay marked unverified in the table itself (1d, the time limit for making a referral under s40, and 7c, the deadline to notify the Tribunal); the sign-off does not turn them into verified figures. Real data still needs separate clinical, privacy and legal review.

## D-341. Keep sex and bed-matching gender independent (3 December 2026)

Josh's instruction for A4–A8 was “Honour all locked decisions (A1-A9) and preserved rulings (especially D-309 no transport legal-status prefill and D-290 Triage form hold).”

Reading of A4 in the 3 December audit execution plan. Gender drives bed matching under D-313. Add patient shows Gender beside Sex and offers “Not yet recorded”. Entering either field leaves the other for staff to record. Josh subsequently asked to “defer the design changes for now please until I approve”. The visual form change awaits that review.

## D-342. Keep global search on Find and one Help entry in the header (3 December 2026)

Reading of A5 in the 3 December audit execution plan, under Josh's instruction quoted in D-341. Search BedChart and its keyboard shortcuts remain available on Find. Keep Help in the header and remove the duplicate rail entry. This navigation change awaits Josh's design review.

## D-343. Count people in transit separately from people waiting in ED (3 December 2026)

Reading of A6 in the 3 December audit execution plan, under Josh's instruction quoted in D-341. The Waiting in ED total and its list exclude people already in transit. Show that group separately and preserve the wider Open ED movements measure under D-268.

## D-344. Move the Privacy navigation entry to About or Settings (3 December 2026)

Reading of A7 in the 3 December audit execution plan, under Josh's instruction quoted in D-341. Keep the existing Privacy page and move its navigation entry out of clinical reports and reference. The navigation change awaits Josh's design review.

## D-345. Require a reason for late post-downtime seclusion and restraint entries (3 December 2026)

Reading of A8 in the 3 December audit execution plan, under Josh's instruction quoted in D-341. Staff recording a seclusion or restraint start or end more than 24 hours after the event must select “Late post-downtime entry”. Retain that reason on the audit record alongside the event and entry times. The existing rules apply at exactly 24 hours.

## D-346. Approve the phone downtime pack and raise the test discovery minimum (4 December 2026)

Josh answered “Yes to both” when asked to approve the D-339 phone “Bed by bed” layout in PR #1776 and raise the minimum number of discovered unit test files from 1,400 to 1,500. Tapping a ward in the phone downtime pack opens its bed list. The suite had reached 2,802 files. The PR may merge after its checks pass.

## D-347. Build the approved audit findings, and Josh's 4 December card answers on the rest (4 December 2026)

- **Date:** 4 December 2026, from 5:05 pm AWST (09:05 UTC). **Decided by:** Josh. He asked to "continue with outstanding tasks", which lifts the 3 December hold for the 23 findings he had already approved on 1 December (the "You said yes" group of the 3 December unstarted-findings report). He then answered decision cards from 5:13 pm to 5:20 pm AWST in the thread "Compile report of unstarted audit findings".
- **Build now (approved):** the 23 findings. Also the eight clinical practice extras: 17d, a passed expected date stops counting as a plan; 22a, a 21-day long-stay band; 22d, a one-tap 72-hour escalation; 22e, mental-health delay reasons, with the list Josh picks; 27b, carer "none" or "not asked"; 27c, an Aboriginal liaison prompt; 24d, the age shown against its band; 42a, bed turnaround totals in the weekly figures. Also the resilience small items, all the admin small items, all seven 30 November reliability lows, and all eight 30 November mechanics lows. Also the "browser too old" message and the browser floor, the developer-tool warnings, minor package upgrades, a waiting synthetic request seeded on the demo ward, the regulatory page update and the dependency security page correction. Anything on screen gets a mock-up first.
- **Mock-ups only:** the later product items, for Josh's ticks before any build.
- **Deferred:** database role hardening and the security block, until before real data. The pilot gaps and the rollback rehearsal wait until before a pilot. Australian hosting waits until before quoting. The GitHub settings and paid items stay deferred, and so do major package upgrades, until after the demo.
- **Josh's own actions:** the one-off backup copy, when he chooses; booking the staff test, which also asks about sex versus gender, the 85% Beds nearly full level and the exam-outcome workshop; and a real-phone session. Josh holds the builder-side clinical role and the hazard log for now. The health service names its own safety officer at pilot.
- **Correction to D-331:** D-311's view and print log is built. Commit fb6f38c (30 November 2026) logs the list on screen by board revision, and each print, copy and download, under migration 019. D-331's "still not built" line was wrong.
- **Boundary:** L17-5 (a red row not pushed to a desk that newly covers it) did not reproduce, so it is not built. It needs Josh's ruling first. The TGA triage-chip removal stays Josh's clinical call. The release guard changes (audit L3-3, L3-4 and L3-6) change guard files and need Josh's own yes before they merge. Synthetic data only.

The next free number is D-348.

## D-348. Mental-health delay reasons, the Mental Health Act rows, and the release guards held for a summary (4 December 2026)

- **Date:** 4 December 2026. **Decided by:** Josh, on decision cards in the project chat at 6:24 pm AWST (10:24 UTC), and on cards in the audit report thread at 5:20 pm AWST (09:20 UTC).
- **Item 22e, delay reasons ("Add all four"):** four mental-health reasons join the long-stay and clinically-ready lists, before "Several": supported accommodation vacancy, mental health step-up or step-down place, forensic or secure bed elsewhere, and interstate or regional transfer. Each shows a short board word taken from its own label: "Supported accommodation", "Step-up / step-down", "Forensic / locked bed" and "Interstate / regional". The word list says "locked bed", never "secure bed", so the third reason reads "Forensic / locked bed elsewhere". The owner offered first is social work, the community team, the bed coordinator and the bed coordinator. The ward can choose another.
- **Mental Health Act table (D-340), two rows confirmed ("Confirm both"):** row 1d, section 40: a referral under section 26(2) or (3)(a) cannot be made more than 48 hours after the section 39(1) assessment is completed, and a section 36(2) referral can only be made immediately after it. Row 7c, section 145: the Tribunal gets the order "as soon as practicable", with no fixed number of hours or days. The boundary does not change: D-70 and D-93 stand, so BedChart shows typed times only. The table at lane-C-law.md marks both rows verified.
- **Lows (5:20 pm AWST):** fix all seven 30 November reliability lows and all eight 30 November mechanics lows. This repeats D-347.
- **Release guards, PR 1779 ("Show me first"):** not approved yet. Josh asked for a plain-English summary of each guard change first. The PR stays a draft with the hold label and auto-merge off until his yes.

## D-349. Release guard and shared-device Help decisions (4 December 2026)

Josh approved clearing an unsaved Help preference when someone explicitly signs out of a shared device. A failed save remains pending across refresh while the account is signed in. This closes [#1426](https://github.com/BigSimmo/Ward-Flow/issues/1426).

After the closeout identified the held release-guard PR, Josh asked to proceed with both remaining PRs. This lifts the D-348 hold on [#1779](https://github.com/BigSimmo/Ward-Flow/pull/1779). Paused scheduled releases remind the owner in one issue. A rollback checks the build reported by each service against its target, using the verifier from the workflow revision. Release and rollback dispatches check for the main branch, and a rollback target must resolve as a release tag. The separate approval for a manual live release or rollback still applies.

The next free number is D-350.

## D-350. Wording fixes approved, and the rollback check fix (4 December 2026)

- **Date:** 4 December 2026, about 11:49 pm AWST (15:49 UTC). **Decided by:** Josh, on decision cards in the project chat.
- **Wording fixes ("Approve all four"):** after a before-and-after review, Josh approved four wording fixes: Handover says "Record escalation" when no ward suits the person (L11-6); the Waiting page headline says "Longest on your move" and counts "over 8 h in ED" (L11-1); the sign-in ending warning shows Perth time with am or pm, and a downtime pack older than 48 hours reads in days (L2-2, L2-3); the statistics screens say "Waiting in ED", not "Still in ED" (engine item 10).
- **Rollback check ("Hold, fix the bug, then merge"):** Josh asked that the false "rollback failed" alert be fixed before the guards merge. PR 1779 had already merged with that fix in it: the rollback's health check checks out the verifier from the workflow's own revision (`ref: github.sha` in `rollback-live.yml`), not from the older release being restored. No further guard change is needed.
- **Also recorded:** the regulatory page now names exclusion items 14G and 14J, the rule that every feature must meet them, the TGA guidance of 16 March 2026, and the triage form's suggestion chips as the adviser's first question (D-347). Synthetic data only.

The next free number is D-351.

## D-351. Triage form suggestions removed for the TGA exclusions (5 December 2026)

- **Date:** 5 December 2026, about 6:19 am AWST (22:19 UTC, 4 December). **Decided by:** Josh, on two decision cards in the thread "Run the four remaining audits".
- **Removed ("Remove them"):** the triage form's "Suggested from mental state" buttons (risk factors offered from mental state phrases) and "Suggested from risk flags" buttons (problems offered from marked risk), and the follow-up line "Consider a follow-up contact within 72 hours. You choose."
- **Also removed ("Remove them too"):** the urgency hint "Hint: flags include … Consider A or B. You choose." and the review hint "Urgency A/B: consider the earliest risk review. You choose."
- **Why:** audit 15 (TGA status, 4 December) found that the TGA excludes software for hospital bed management (item 14G) and clinical workflow (item 14J), but every feature must meet the exclusion, and the TGA's own "not excluded" example is admissions software that gives "recommendations and suggestions". The clinician still picks every risk, problem, urgency and follow-up from the same lists. `tests/ward-never-build-drift-guard.test.ts` keeps the wording from coming back. Synthetic data only.

## D-352. Twelve screen changes approved, and "Handover ready" renamed "Ready to move" (4 December 2026)

- **Date:** 4 December 2026, about 5:10 am AWST on 5 December (21:10 UTC). **Decided by:** Josh, on two decision cards in the project chat, after a before-and-after review of each change at 390, 820, 1280 and 1440 wide in light and dark.
- **Twelve screen changes ("Approve all"):** an ED row that every ward has declined says "Coordinator deciding" once and moves Refer to a ward into the row menu (item 5, L11-4); the coordinator shortlist names a bed stuck being made ready past the ward's cleaning reminder, in plain text (item 12); the referral card's To check list shows one-to-one nursing against staffed, as a fact that never blocks (item 13); a full ward's wait list shows the person's place, "next in line" or "N ahead" (item 16); the ED drawer says who was asked and who has not answered, and leaves out an unknown asked time (L11-5); the ED row menu is full width and left-aligned at 1280 wide (L11-10); Find a bed opened for a patient sets age group and gender from that patient and never carries legal status over (L11-2, D-309); transport asks which escort is needed rather than yes or no (item 14); recording leave asks whether the carer was told (item 15); leave can start from the bed drawer (L11-3); a browser too old to run BedChart says so plainly; and the offline banner in the local demo leaves out other people's changes (MECH-14).
- **Rename ("Yes, rename everywhere"):** the stage "Handover ready" is now "Ready to move" in every label, button, message, help page and glossary entry. Stored values and event names (`handover_ready`, `HANDOVER_READY`) are unchanged, so saved records still read. Synthetic data only.

## D-353. Escort type everywhere, Start leave link opens once, 28-day triage value retired (5 December 2026)

- **Date:** 4 December 2026, about 23:30 UTC (7:30 am AWST on 5 December). **Decided by:** Josh, on the recent-changes audit cards ("escort type everywhere YES", "Start leave re-open fix YES") and the PR 1784 audit row (retire the value with the hint).
- **Escort type:** wherever a booked escort shows (Handover transport column, panel and paper copy, ED timeline, Movements note, workspace chip, people sheet, Officer icon names) it names the type chosen at booking, such as "nurse and security escort". Old bookings with no type still read "escort" or "Escort required". The out-of-area return plan stores only yes or no, so it says "Escort required · type chosen when the booking is recorded"; no new clinical field was added.
- **Start leave link:** the Patient page opens Start leave once from `?leave=1`, then removes the parameter, so a return visit no longer re-opens the form.
- **28-day value:** "triage follow-up hint after discharge within 28 days" leaves the clinical values register, because PR 1784 removed the hint (D-351). The triage risk chip "Recent discharge (28 days)" is separate and unchanged.
- Small visible fixes under Josh's 5 December rule (wording, or copying the master design exactly) ship without a mock-up and are shown before and after on the review page.

## D-354. Legal-form bug fixes from the 13 November trace (4 December 2026)

- **Date:** 4 December 2026, about 7:33 am AWST on 5 December (23:33 UTC). **Decided by:** Josh, on decision cards in the thread "Create the master fix plan".
- **Same-site moves (K15):** a move inside one hospital skips the transport order check.
- **Demo code (L1):** only wrong codes are paused. The right code still opens after ten wrong tries from one address.
- **Forms pack:** the "Referral or order" slot also accepts Form 3B and Form 6A, not 4C (4C belongs to the Transport order slot).
- **Built without a ruling:** Tools Reset now runs the full clear-down of the device's demo state (K8); Esc closes Record a form and the Tools sheet (A12-08, Record a form was already fixed). Synthetic data only.

## D-355. Rulings from the audit of recent changes (4 and 5 December 2026)

- **Date:** 4 December 2026, 11:30 to 11:40 pm UTC, and 5 December 00:50 UTC. **Decided by:** Josh, on decision cards.
- **Booking after a lapsed pull ("Allow after a confirm"):** transport can be booked after the pull time limit once a person ticks "I have checked with the receiving ward that the bed is still held". The booking carries that confirmation (`bedStillHeldConfirmed`). Nothing releases the bed on its own (D-336 stands).
- **Suburb wording ("Reword"):** the referral drawer says "From suburb …", a lookup, not advice.
- **Also yes:** a referral with no risk answer is refused with a plain "tick the risks and send it again" prompt; a flagged person in transit stays pinned under Act now; "Needs a decision" counts 72 hours from the referral time until a ward answers, and triage does not stop it; a 5-minute tolerance applies at the 24-hour late-entry boundary (D-345 unchanged), and a late seclusion or restraint end needs its reason on load as a late start does; the chase-by day is checked only when it changes; a refused Withdraw acceptance shows its reason; the CTO end box clears after Record CTO; "Extend pull" and "Record booking" are the only names for those actions; Statistics headroom counts ready beds only, and Compare says "Wards well above average occupancy"; the ward card is "Movements"; the pull sheet uses the word-list risk phrases; "Still in ED" is "Waiting in ED" in the Ward tool messages; the movement link no longer sends `taskAction=refer`.
- **CTO follow-up ("Keep one window"):** the single signed 7-day follow-up window stays for everyone. Being on a CTO adds checklist items only.
- **26 November rulings ("Accept all three as built"):** unknown urgency sends as "Not recorded" after a confirm screen; the weekend "Reviewed" mark means this desk looked this weekend; a full referral needs an explicit risk answer. No build. Synthetic data only.

## D-356. Approved build queue items built (5 December 2026)

- **Date:** 5 December 2026. **Decided by:** Josh, on decision cards in the thread "Create the master fix plan" (5 December, 22:56 to 23:32 UTC on 4 December).
- **Alerts (L17-5):** a desk is pushed a red row that newly enters its place, even if the row was already red elsewhere, and giving cover pushes the covered ward's red rows to the covering desk at once. Only the new rows are sent.
- **Reliability (top 10 of the 27 lower items):** refusals in plain words; a read notice stays as "Withdrawn" after Undo; crash screens warn that reloading may lose unsaved work; undone overrides leave Today's review; Undo toasts say a sent phone alert cannot be recalled; the paused Live chip shows when it was paused; a clear message when a save cannot keep its reload copy. Two (Leave site prompt, settings clear failure) were already built. The other 17 are dropped.
- **G6 and G15:** beds ready reads "Unknown" when no wards have loaded; invented phone numbers carry a "Sample" tag.
- **Statistics:** one bed-state colour set across all charts. The capacity alert line was already fixed at 85%.
- **Attachments:** a chosen file is checked by its first bytes (PDF, PNG or JPEG), limited to 2 MB, and can be previewed before it is kept.
- **Removed:** `clamp-text`, `row-link` and `ward-bed-count-marker` with their tests; the Ward page Refer link's unused category.
- **Also built:** the 19 November wording and time-hint leftovers, the Capacity pill overlap, MECH-10 (Undo pull survives a reload) and MECH-11 pull-side time check, a waiting request seeded on the Example ward, Josh named as hazard log holder (D-347), and resilience and admin smalls (act-now desktop notices stay and show a count only, left-by-11:00 and dates-met counts, the last-24-hours strip on the bed meeting agenda, "Not saved yet", training "this tab only", trainer guide and quick cards). Synthetic data only.
- **Long-stay figures ("Keep 24 h, 21 days, 3 roles", 5 December 2026, 11:37 am AWST):** Josh confirmed the clinical practice audit's figures for the new prompts: a passed expected date counts as no plan after 24 hours (17d); long stays band at 21 days (22a); a stay past the 72-hour point is escalated to the Bed manager, Executive or Coordinator (22d). Prompts only, never a block. He also approved recording the four ClampText and RowLink test cases removed with that dead code in `diff-integrity.json`.

## D-357. Duration columns right-align, and the archive plan grows (5 December 2026)

- **Date:** 5 December 2026, about 9:35 am AWST (01:35 UTC). **Decided by:** Josh, on two decision cards.
- **Alignment:** duration columns right-align on every screen (Delays Waited and Last update, Handover Waiting, Referrals Waited), as Patients already did.
- **Archive plan:** the snapshot archive also moves departed stays and patients out of the live snapshot. At synthetic base-case volumes the live world passes the 8 MiB limit in about 10 months (9.9 MiB at one year, 28 at three, 45 at five). The build stays parked until before real data.

## D-358. Unit tests run in eight shards (5 December 2026)

- **Date:** 5 December 2026, about 05:15 UTC. **Decided by:** Josh, on the card asking whether to split the CI checks into more parallel parts ("Yes, split to 8 parts"). This is his yes for this one guard-file change.
- **Decision:** the unit tests run in eight shards instead of four (`.github/workflows/ward-flow.yml`), so each pull request's checks finish sooner. The unit shards were the whole critical path at about 20 minutes each. Coverage still merges every shard's blob, and main's reuse check now expects eight shards.
- **Boundary:** only `Ward Flow required` is a required check, so the shard job names may change. No test is skipped and no floor is lowered.

## D-359. Design rounds approved: Navigation tidy, Gender beside Sex, Capacity filters, Busy screens A (5 December 2026)

- **Date:** 5 December 2026, 1:59 pm to 2:10 pm AWST (05:59 to 06:10 UTC). **Decided by:** Josh, on four decision cards ("Approve"), after each round passed an independent design review against the master design at 390, 820, 1280 and 1440 in light and dark (review page https://claude.ai/artifact/PwEyq5YNyPSzz4BffpTotn).
- **Navigation tidy (U39, U20 follow-on):** Home says "N need you" once, with one short line on the oldest wait (shorter words on phones). One New menu on desktop and phone with the same five starts: Triage, Referral, Record a delay, Update a bed, Add patient. The phone + sheet loses its own Customise and Edit link; editing the bottom bar lives only in Settings, Display (shown only where an editor exists). Desktop Settings sections are real tabs. All wards and All EDs leave More because Find holds them as tabs, so ward, board and ED pages light Find. Tools on phones drops New referral, and Remind me gets its own icon.
- **Gender beside Sex (D-341):** Add patient shows Gender as an open row beside Sex (stacked on tablets and phones), defaulting to "Not recorded", which saves as no gender as before.
- **Capacity filters:** the bed map gains Age, Bed (Locked or Open) and Gender filters that narrow it ("7 of 22 wards"), with highlight chips counted within the filtered set. Locked includes mixed wards with locked beds. Phones open Capacity on the Wards tab.
- **Busy screens A:** referral step 2 has one "More clinical detail" fold (ATS, diagnosis and story), and risk flags stay visible; transport booking puts collector and CAD number on one row, with a labelled Day and 44 px phone buttons; On-call on desktop opens the first group, with the chosen contact's group always open.
- **Small fixes shipped with them (Josh's small-fix rule):** the escort type sits on its own line in the Handover Transport cell, and the ED timeline reads "Police escort required" (or "Clinical escort required" with no type).

The next free number is D-360. D-360 to D-362 are held by this design-rounds work; later numbers belong to the other threads' blocks.

## D-360. Design rounds approved: Privacy to About, Help in the header only, Busy screens B, and two page size limits (5 December 2026)

- **Date:** 5 December 2026, 5:24 pm AWST (09:24 UTC). **Decided by:** Josh, on three decision cards, after each round passed an independent design review against the master design at 390, 820, 1280 and 1440 in light and dark (review page https://claude.ai/artifact/PwEyq5YNyPSzz4BffpTotn).
- **Privacy and data moves to About (D-344):** it leaves the rail's Reports and reference group and becomes a link beside "About this demo" in Settings, About. Same access as before. The desktop More panel is now a solid surface, as in the master.
- **Help in the header only (D-342):** Help keeps one home, the ? beside Search; the Help row at the bottom of the rail's More list goes.
- **Busy screens B:** the Discharges chart folds behind one summary line, ED rows show one wait badge, and Alerts list oldest first. Expected out on Discharges is wider on tablets so times stay on one line.
- **Page size limits:** Josh approved raising two script budgets for these approved features: `/bedchart/ward/rph-adult-secure` 671.8 to 675 KB and `/bedchart/ed/arm-ed` 718.1 to 718.5 KB (within the 5 KB per-screen allowance).

The next free number is D-361. D-361 and D-362 are held by this design-rounds work; later numbers belong to the other threads' blocks.

## D-361. Twelve look losses from the 5 December merges are fixed (5 December 2026)

- **Date:** 5 December 2026, 9:19 pm AWST (13:19 UTC). **Decided by:** Josh, in the thread "Find screens where the look got worse": "Please go ahead and lock in all of these decisions for me", then "I approve", on the card "Fix the 12 places where the look got worse?" (recommended option: fix all 12 in one PR).
- **Evidence:** a read-only audit compared main 09f5f2cf with main accdac96 on every page at 390, 820, 1280 and 1440 wide, light and dark (976 shots); an independent reviewer confirmed 12 losses (review page https://claude.ai/artifact/SvUc7spzmhhzTfbMfrrYUF).
- **What changes (function kept, richness restored):** (1) Discharges: the day chart stays folded on phones and tablets but opens by default at 1280 and wider, beside the list (D-360 Busy screens B otherwise stands); the phone summary line keeps "last 7 days" inline. (2) Capacity: the Age, Bed and Gender filters (D-359) sit on one compact line. (3) Bed meeting: the large Brief size applies on the 1920 TV only; laptops get normal card text and the cause card shows three causes again. (4) Waiting and Handover: durations stay right-aligned (D-357) in a narrow column next to the person. (5) Desktop New menu keeps its solid surface (no ghosting) with the master sheen restored. (6) Tablet Menu sheet gets its soft gradient back in light. (7) Phone ward board shows the labelled site pill again. (8) Referrals: ward answers show the short status in the pill and the sentence as plain text. (9) ED board: Record booking stays on one line. (10) Phone ED statistics: a short one-line title. (11) On-call: closed hospital rows show a small status summary.
- **Approval route:** the Discharges, Capacity and Bed meeting changes are shown as before and after on one review page before the PR is marked ready; the rest follow the small-fix rule. Josh approved all three on a decision card at 10:21 pm AWST (14:21 UTC), review page https://claude.ai/artifact/CmQ9iwfDKQ5BfU2WQXQqZM. **Page size limits:** Josh approved on a card at 11:01 pm AWST (15:01 UTC) raising `/bedchart/referrals` 622.4 to 623.5 KB and `/bedchart/ward/rph-adult-secure` 675 to 675.5 KB; the growth is webpack re-splitting shared chunks, not new script (PR 1797 comment).

## D-363. Weekly report reminder is in-app only (5 December 2026)

- **Date:** 5 December 2026, 05:19 UTC. **Decided by:** Josh, on the card "How should the weekly report be sent each week?" ("In-app reminder only").
- **Decision:** each Monday from 08:00 Perth until midnight, executive, admin and coordinator desks see "Weekly report" in Alerts with an Open link to Statistics > Weekly. No email, no push, no new service. It cannot be dismissed, because a dismiss would need a per-device store.
- **Why:** the admin audit found the weekly report exists but nothing tells anyone it is ready; this closes the gap with no new provider, cost or privacy risk.
- **Boundary:** email to a list waits for a pilot and a privacy review. Executives have no Alerts screen, so the reminder also shows at the top of Statistics for them; admin is left out because it cannot open the report. Built in PR #1792.

## D-364. Report-only phone size rows for four busy screens (5 December 2026)

- **Date:** 5 December 2026, 05:19 UTC. **Decided by:** Josh, on the card "Add report-only phone size rows for Alerts, On-call, Patients and ED hub?" ("Yes, report-only rows"). This is his yes for this one guard-file change (`script-budget.json`, `scripts/check-script-budget.mjs`).
- **Decision:** the size file gains a `reportOnly.routes` list for `/bedchart/alerts`, `/bedchart/on-call`, `/bedchart/people/PT-001` and `/bedchart/ed/peel-ed`. Each build measures and prints them; none can fail a build.
- **Why:** the 30 Nov reliability audit (R14) found four busy screens could grow unchecked.
- **Boundary:** the nine enforced budgets are unchanged. Built in PR #1792.

## D-365. Clinical card answers: escort warning, forensic note, leave (5 December 2026)

- **Date:** 5 December 2026, 05:57 to 05:59 UTC. **Decided by:** Josh, on decision cards from the 60-audit review.
- **Decision:** (1) 37c: when an involuntary (not voluntary) patient's ward-to-ward move has no escort answer, the patient page's transport section shows an amber "Escort not answered" line. It never blocks; the booking forms already ask the question. (2) 24b: forensic wards stay off the referral shortlist, and the shortlist shows "Forensic admissions go through the court and prison pathway." (3) 17b: not now. No planned or confirmed marker on expected discharge dates, because the 17d passed-date rule covers the unsafe case. (4) Leave gets a Day / Overnight choice, inferred from the return time and changeable by staff; on-leave counts can split day and overnight. It is a new control on a clinical form, so it is mocked up first and built only after Josh approves the look. (5) Mental Health Act 2014 s105 and s106 set no longest leave period (checked against the repository's official-text copy, version as at 25 September 2025), so the app never caps leave.
- **Why:** clinical practice audit rows 37c, 24b and 17b, and the mental health audit's leave question.
- **Boundary:** (1), (2) built in PR #1792. (4) waits for the mock-up approval. Synthetic data only.

## D-366. Day/Overnight leave built as mocked up; later ideas held (5 December 2026)

- **Date:** 5 December 2026, 14:24 to 14:25 UTC. **Decided by:** Josh, on two decision cards after the leave and later-ideas review page.
- **Decision:** (1) Build the Day/Overnight leave design as shown: Start leave asks "Length of leave" (Day leave by default, switching itself to Overnight when the return is the next day, changeable by staff); bed notes say "1 on leave, 1 overnight" once; the Night view figure was dropped when D-375 (C-03) removed the Night view; the ward chip stays "On leave 1". Josh also asked for the Start leave form to look more polished, so its kind and length choices became filled two-option tracks, the time hint sits under its field and Record leave reads as a real button. (2) Keep all seven later ideas (site level, bed types, seclusion link, leave returns forecast, placed outside the network, readmission fact, hospital setup) as mock-ups for now.
- **Why:** carries out D-365 item 4 after Josh approved the look.
- **Boundary:** (1) built in PR #1792. No cap on leave (D-365 item 5). (2) not built. Synthetic data only.

## D-371. Upgrade Next, Sentry and Playwright and set the 2023 browser floor (5 December 2026)

Approved by Josh as minor package upgrades and the browser floor on 4 December (D-347), and scheduled in the 5 December master fix plan. Next goes to 16.5.0, `@sentry/core` to 11.23 and Playwright to 1.65.2, which pins CI's Chromium to revision 1255. The browser list moves from "last 2 versions" to the 2023 floor that Next 16 and Tailwind 4 need anyway: Chrome and Edge 111, Safari and iPhone Safari 16.4. Firefox stays out of the list, because the wards use Safari, Edge and Chrome only (Josh, 27 October 2026, P147); the test that guards P147 now checks these floors instead of "last 2 versions". The older-Safari CI run changes a workflow guard file, so it waits for Josh's own yes and is not part of this change. Decision numbers D-371 and D-372 were assigned to this work by the 5 December tracker.

## D-372. Add a nightly older-Safari check (5 December 2026)

- **Date:** 5 December 2026, 1:30 pm AWST (05:30 UTC). **Decided by:** Josh, on a decision card in the thread "Upgrade Next, Playwright and browser floor": "Yes, add it as a nightly run", answering "Add one older-Safari test run to the GitHub checks?"
- **What:** the nightly browser workflow builds the app and parses every client script as ES2022, the newest syntax Safari and iPhone Safari 16.4 fully support (`npm run check:browser-floor`, `scripts/ward-flow/check-browser-floor.mjs`). Newer syntax, such as the RegExp `v` flag (Safari 17), fails the night's run and opens the nightly failure issue. It does not run on PRs, so PR checks stay as fast.
- **Limit:** Playwright's WebKit is always the current engine, and a real Safari 16.4 needs a paid device service, so this checks syntax only. Newer built-in functions such as `Object.groupBy` are not caught. Synthetic data only.

## D-373. Build every never-ruled audit row (5 December 2026)

- **Date:** 5 December 2026, 2:03 pm AWST (06:03 UTC). **Decided by:** Josh, in the thread "Build the 72 newly ruled audit items": "Please can you go ahead and build all of this for me now", answering the 72 rows the 60-audit review found with no ruling (review page, batches in the 5 December master plan folder).
- **What:** every one of those rows is built rather than parked. Small keyboard, wording, engine and security fixes go straight in (this PR). New layouts and anything clinical (the unlisted hazards with a visible change, bed counters, merged Undo events, one "why not leaving" list, bed manager Home, one-step cancel, Capacity and All wards, Night view, the twelve Statistics routes, psychology groups B to D) get a real-app mock-up, an independent review against the master design, and Josh's approval first. Rows Josh had already answered on 5 December (37c, 24b, 17b, Day or Overnight leave, s105) stay with the leftovers thread.
- **Limits:** the backup job's encryption key and login stay deferred until Josh says otherwise (1 December ruling); the new audit-table migration (P7) is a proposal file only and is not applied. Synthetic data only.

## D-374. The database backup stays a weekly unencrypted copy on Josh's PC (5 December 2026)

- **Date:** 5 December 2026, 7:25 pm AWST (11:25 UTC). **Decided by:** Josh, on a decision card in the thread "Build the 72 newly ruled audit items" ("Keep weekly PC copy, unencrypted"), answering the backup row (group 5) of the never-ruled audit rows.
- **What:** the 1 December backup ruling stands. The copy runs weekly on Josh's PC, is kept 30 days and is not encrypted for now. No nightly job and no GitHub copies (the repository is public). The optional encryption and test-restore switches in the updated PC script stay off.
- **Limits:** the encryption key and a separate backup login stay deferred until before real data. Demo data only.

## D-375. Never-ruled audit mock-ups approved: hazards, bed manager home, one-step cancel, page merges and tidy-ups (5 December 2026)

- **Date:** 5 December 2026, 8:06 pm AWST (12:06 UTC). **Decided by:** Josh, in the project chat ("Accept these"), on the four group cards of the never-ruled audit review page (https://claude.ai/artifact/ULsbL4sEJ3EH66HXDk8zxF), each recommending approval, after an independent design review passed every view at 390, 820, 1280 and 1440 in light and dark.
- **Group 1, hazards (H-06, H-11, H-23, H-30, H-32, H-36, H-37, H-38):** built as mocked up. On lists, "Statuses differ" shows only when both legal-status sources are recorded and differ; the patient page keeps the D-210 ruling 5 detail.
- **Group 3:** the site bed manager's Capacity home opens on "Needs you" and "Waited longest" (C9). From Ready to move, the coordinator's "Cancel move" cancels the booking and steps the move back to Bed pulled in one step (A7), with the step-back reason paired from the cancel reason; Undo restores the booking only (the engine has no Undo for a step back). Bed counters (A4) and merged Undo (B14) stay off; the "why not leaving" wording map (A2) comes next.
- **Group 4:** All wards merges into Capacity as a Cards or Table bed map, and its address opens Capacity (C-02). Night view is removed (C-03). Statistics is one page with a scope picker plus Weekly, and the old per-place addresses open it at that scope (G-01).
- **Group 5:** the Referrals page answers in a wide one-column drawer (K12); Leave rows get their one action (L1); Movements search filters (S3); the phone dock counts are a quiet pill (P20); Locked and Being made ready read "of which" (P29). One small fix ships with them under the small-fix rule: the forecast track record says when the shared record could not be refreshed (LIVE-2). The site-code full name on tap (P11) is held back: its first build put a button inside a link, so it needs a rework first.
- **Look:** every built screen must be at least as rich and polished as before and as the master design (Josh, 5 December 2026, on over-simplified screens).

## D-386. Settings keeps today's header with a section list beside the content (5 December 2026)

- **Date:** 5 December 2026, 10:10 pm AWST (14:10 UTC). **Decided by:** Josh, in the project chat ("Lock this in", "I approve"), answering the Settings round 5 mock-up (thread "Redesign the Settings page").
- **What:** on a computer, Settings keeps today's header (avatar, name, role and desk, Find a setting) and its status strip, which now also shows Alerts and Display; each strip cell opens its section. The sections are a list on the left, each with a one-line status, and only the chosen section shows beside it with all of today's content (rule card captions, the "Will alerts reach you here?" card, Drafts, Service in view). Rules sit in one column. Restore defaults sits at the top right of Rules. On a phone the header and area list stay as today, and each area's icon sits on a soft tile (amber when alerts are off). The sidebar's Appearance pop-up gains a "More display settings" link to Settings, Display.
- **Why:** Josh rejected round 2 because it "over simplified and reduced the look"; simplifying Settings must keep its visual richness and every fact.
- **Limits:** the round 1 and round 2 card picks (desk name in the band, folding the alerts check, trimming Your desk) are replaced by this ruling. Mock-ups: https://claude.ai/artifact/PXrHYYNz9EBwESDtHy8iaG (round 5).

D-362 is reserved for the design rounds thread, noted in PR #1790. D-367 is reserved for the leftovers thread, noted in PR #1790. D-368 is reserved for the leftovers thread, noted in PR #1790. D-369 is reserved for the leftovers thread, noted in PR #1790. D-370 is reserved for the leftovers thread, noted in PR #1790. D-376 is reserved for the 72 never-ruled rows thread, noted in PR #1793. D-377 is reserved for the 72 never-ruled rows thread, noted in PR #1793. D-378 is reserved for the 72 never-ruled rows thread, noted in PR #1793. D-379 is reserved for the 72 never-ruled rows thread, noted in PR #1793. D-380 is reserved for the 72 never-ruled rows thread, noted in PR #1793. D-381 is reserved for the 72 never-ruled rows thread, noted in PR #1793. D-382 is reserved for the 72 never-ruled rows thread, noted in PR #1793. D-383 is reserved for the 72 never-ruled rows thread, noted in PR #1793. D-384 is reserved for the 72 never-ruled rows thread, noted in PR #1793. D-385 is reserved for the 72 never-ruled rows thread, noted in PR #1793.

D-387 is reserved for the Settings redesign thread, noted in PR #1798. D-388 is reserved for the Settings redesign thread, noted in PR #1798. D-389 is reserved for the Settings redesign thread, noted in PR #1798. D-390 is reserved for the Settings redesign thread, noted in PR #1798.

## D-391. Final cross-check rulings: Sighted by, one "why not leaving" list, Act now, first job, monitor (5 December 2026)

- **Date:** 5 December 2026, about 11:13 pm AWST (15:13 UTC). **Decided by:** Josh, on seven decision cards in the thread "Find every audit item still unbuilt", answering the final cross-check of every audit item still unbuilt (list: `final-crosscheck-5-dec/UNBUILT.md` in the project files).
- **What:** (1) H-31: a transport order gets a "Record sighted" step that stores who sighted it and when; the check then reads "Sighted by ... at ..." (mock-up first). (2) A2 and CP 23a: the overlapping "why not leaving" lists become one picker in the bed record, using today's words; other screens show the answer read-only (mock-up first). (3) A4 (bed counters) and B14 (one Undo event): dropped. (4) P24: the "overdue" and "late" words stay as ruled in D-210 and D-221. (5) K9: a ward's yes to "Ask wards" is also an Act now row for the coordinator. (6) P36: the welcome's first-job button opens the desk's most urgent Act now item, or Act now when there is none. (7) R7 and RL-B-F2: the uptime check warns when `live` is more than 2 days behind `main` (not while releases are paused), and pings an outside dead-man check whose address Josh adds as `WARD_FLOW_DEADMAN_PING_URL`.
- **Also built under D-373 (no new ruling):** small fixes S4, S10 (two-digit years for dates of birth, in the referral drawer; Add a patient follows once its journey review is refreshed), Q1, U47 and P11. LIVE-4, S5, S6, S9, S11, FW6, L17-7 and the K9 row follow once the leftovers PR lands, because they change the same files.
- **Limits:** synthetic data only. The dead-man check needs Josh to create the outside check and add the secret; until then the step skips. Not built here: H-05 (leaving stale wards out of the rail's Ready total alone would break D-115's one Ready figure on every screen, so it needs the stale rule applied everywhere or a ruling), LIVE-5 (the 6 second grace is pinned by P167), S7 (already says "Downtime pack"), L17-7 for no-eligible-bed rows (no honest start time is recorded).

## D-392. Last audit mock-ups approved: Sighted by, one "why not leaving" list, Home and Alerts tidy-ups (6 December 2026)

- **Date:** 6 December 2026, 11:09 am AWST (03:09 UTC). **Decided by:** Josh, in the project chat ("Ok I approve all"), on six decision cards from the thread "Find every audit item still unbuilt", each recommending option 1, with the review page https://claude.ai/artifact/CTwvxTKhA227f7yEV6ZGYi (independent design review passed).
- **What:** (1) Mock-up groups 1 to 7 are approved and built: H-31 Record sighted; A2 one picker; C13-6 review date on Discharges rows; P16, P17, P19, P22 and P25 on Referrals and Alerts; P32 to P35, P38 and P39 on Home, the rail and Alerts. (2) Only the sending ED or ward and the transport officer may record a sighting (`RECORD_ORDER_SIGHTED`). This is role-level; the engine has no desk scope for it. (3) An uploaded order still passes before anyone sights it, and reads "Uploaded, not sighted" until the paperwork table is signed (D-209 item 10). (4) The one list merges four words: Awaiting accommodation into Accommodation / Housing, both family wordings into Social / Family, and community team into receiving service. (5) "Awaiting ward round" and "Awaiting legal or Mental Health Act process" join the one list as stay hold-ups. (6) Phone toasts sit under the header.
- **Limits:** synthetic data only. Stored values keep their shape, so no migration is needed. The Discharges "waiting on" field on a bed release is unchanged and already read-only on screen.

## D-393. Home's phone size limit may rise 5.1 KB for the last audit mock-ups (6 December 2026)

- **Date:** 6 December 2026, 2:30 pm AWST (06:30 UTC). **Decided by:** Josh, on a decision card in the thread "Find every audit item still unbuilt" (recommended option, "Yes, raise to 638.6 KB").
- **What:** `/bedchart` (Home) goes from 633.5 to 638.6 KB in `script-budget.json` for PR 1801: the approved shared alert list and linked groups, the Seen tick, the urgent-flag line and the K9 Act now row. The raise is 5.1 KB, just over the 5 KB a PR may take without asking; the dead code found was removed first.
- **Limits:** this raise only. The 5 KB rule stands for every other screen and later PRs.

## D-394. Last open audit items ruled: one Ready figure, keep the grace, park two security items, build K2/K5/S10, two mock-ups, drop two leftovers (6 December 2026)

- **Date:** 6 December 2026, 2:37 to 2:38 pm AWST (06:37 to 06:38 UTC). **Decided by:** Josh, on seven decision cards in the thread "Find every audit item still unbuilt", each the recommended option, plus his yes to the patient-journey review of PR 1801.
- **What:** (1) H-05: the rail keeps one Ready figure that matches every screen (D-115); wards with a stale bed count are not dropped from it. (2) LIVE-5: the 6-second grace before a returning tab says "late" stays. (3) LIVE-7 (a removed access can take up to 60 seconds to take effect) and P6 (audit rows send full detail before they are opened) are parked on the before-real-data security list. (4) K2 (discharge Undo window), K5 (transport booking Tab order) and S10 on Add a patient (date box) are built after the journey refresh, each recorded in the journey review log. (5) The sending ED and ward get their own Record sighted button, mock-up first. (6) When a clinically ready patient's answer becomes a non-delay reason, the picker asks which delay reason now applies, mock-up first, so reports never keep an old reason. (7) Dropped: a start time on the "no eligible bed" row (nothing records when it begins) and the stale "One only" hint on Discharges.
- **Limits:** synthetic data only. Items (5) and (6) need Josh's approval of their mock-ups before they are built.

## D-395. Final audit check ruled: build the Sighted and delay-reason mock-ups, delete unused files, mock up the last friction items, park four bigger items (6 December 2026)

- **Date:** 6 December 2026, 5:24 to 5:34 pm AWST (09:24 to 09:34 UTC). **Decided by:** Josh, on decision cards in the thread "Find every audit item still unbuilt", each the recommended option, then "go ahead with all recommendations". He corrected one mis-tap ("No") on the journey card to yes in the same thread.
- **What:** (1) The Sighted control for the sending ED and ward (H-31) and the delay-reason ask in "Why are they not leaving?" are approved as mocked up and built. (2) Unused files found by the 22 Nov component audit are deleted; files still in use stay. (3) The remaining friction items D3 to D19 are mocked up on one review page before any build. (4) Parked until before a pilot: a screen to set up a new hospital, its wards and beds (AF-10, 53-1); an alert on unusual access and a log of who reads the audit trail (P4); Western Australian demand and travel calibration (CX49, P8.10, P2.3i); a clash message that says what changed (B6). (5) Yes to the patient-journey review for the K2, S10, stage-1 name and ready-date form changes.
- **Limits:** synthetic data only. Item (3) needs Josh's approval of the mock-ups before it is built.

## D-396. The last ten friction items built as mocked up (6 December 2026)

- **Date:** 6 December 2026, 10:31 pm AWST (14:31 UTC). **Decided by:** Josh, on a decision card in the thread "Find every audit item still unbuilt" ("Yes, build all ten"), after an independent review of the mock-ups. He then said yes to the patient-journey review for D15.
- **What:** Build the friction-challenge items as mocked up: D3 (one ward search when there are many wards), D5 (CAD box and Add on one row), D6 (one forms prompt), D10 (one Person line in the ED sheet, no duplicate Edit actions, outcomes in an even grid), D11 (two-line Short tile, one Close), D12 (a Ready figure whose beds are all in one place links straight there), D13 (phone Share keeps Export greyed with its reason), D14 (one line saying what Reviewed and Follow-up mean), D15 (Bed and transport only for a bed referral; one Add correction link) and D17 (a play mark for Show me). D16 and D19 stay as they are, under RF1 (3 Nov) and the 9 Nov page-top ruling. Sex and gender stay separately labelled.
- **Limits:** synthetic data only.

## D-397. Help audit fixes built without a mock-up; landing redesign mocked up first (6 December 2026)

- **Date:** 6 December 2026, 10:53 pm AWST (14:53 UTC). **Decided by:** Josh, on two decision cards from the thread "Audit the interactive Help screen", each the recommended option.
- **What:** (1) Items 1-30 and 39-41 of the Help audit (https://claude.ai/artifact/7mJ2c6fmpo4zaNTVooUe62) are built as one PR without a mock-up, under the small low-risk wording rule: stale and wrong Help text, new walkthroughs for the full-ward referral, Sighted, why a patient is not leaving, transfers, undo, ED endings, going offline and late transport, search fixes, and tighter Help tests. (2) Items 31-38 (a simpler Help landing) are mocked up first.
- **Limits:** the Mental Health Act time-limit wording in `mha-times` needs Josh's clinical OK at review (D-70, D-93 and D-340 stand: BedChart shows typed times only). Item 29 (title opens steps, Show me starts the tour) waits for the landing build, because ward-help-jobs.tsx is held by another PR. Item 30 (pinned questions) is not built: the existing "Try asking" list already shows each desk's most-used jobs. Synthetic data only.

## D-398. Help landing built as mocked up, Reference chips slide, Mental Health Act Help wording approved (6 December 2026)

- **Date:** 7 December 2026, 12:41 am AWST (6 December, 16:41 UTC). **Decided by:** Josh, in the project chat: "Yes to all recommendations in the Help section. The only single change was that I preferred the clear sliding behaviour please originally shown. Go ahead and lock this mockup in and build it now."
- **What:** (1) The simpler Help landing (Help audit items 31-38, round-three mock-up) is locked and built, with item 29: a job's title opens its steps and Show me starts the walk-round. (2) One change from the mock-up: the Reference tab's chips stay one row that slides sideways, made clearly scrollable (an edge fade), instead of wrapping. (3) The `mha-times` Help wording (BedChart never works out a legal time limit; it shows the typed end time, with the Settings warnings) is approved as worded.
- **Limits:** D-70, D-93 and D-340 stand. Synthetic data only.

## D-399. Help How to lists each job once and tiles show a chevron (7 December 2026)

- **Date:** 7 December 2026, 1:42 am AWST (6 December, 17:42 UTC). **Decided by:** Josh, on a decision card: "Yes, fix both" to "Fix the two How to issues found in the scroll review?"
- **What:** (1) A job shown as a tile in On this screen is left out of Most useful jobs, so each job is listed once. (2) On this screen's tiles show the open chevron, not the play mark, because a tap opens the steps (D-398 item 29); the play mark stays beside Show me.
- **Limits:** D-398 stands. Synthetic data only.

## D-400. The seam guard parses each file once and may take 120 seconds (7 December 2026)

- **Date:** 7 December 2026, 4:25 pm AWST (08:25 UTC). **Decided by:** Josh, on a decision card: "Yes, push the speed-up" to "Let me speed up the seam guard test so the release can go out?"
- **What:** `tests/ward-flow-seam.test.ts` keeps every check but parses each file once (shared between its checks) and allows 120 seconds instead of the 30 second default. It took about 3 seconds alone but passed 30 seconds in a crowded CI unit shard three times running.
- **Limits:** No check is loosened and the approved list is unchanged. Synthetic data only.

## D-401. Phone button rows slide as one line with edge fades (7 December 2026)

- **Date:** 7 December 2026, 4:25 pm AWST (08:25 UTC). **Decided by:** Josh, on a decision card: "Build all four" to "Build the four phone rows as one sliding line?" (review page https://claude.ai/artifact/HMS5YQ9MrAyXgc1Lgs2b6P).
- **What:** On phones (up to 743px), four rows that wrapped onto two or three lines become one row that slides sideways, as the Help Reference chips (D-398): Home's quick actions, Today's review and Governance filters, Find a bed's gender filter, and Remind me's ward and reason chips. Each slides under the shared edge fade (a right fade while more remains, a left fade once scrolled, the right fade lifting at the end), snaps per chip and keeps keyboard focus clear of the fades. Replaces U39's two wrapped lines on Home and the 8 Nov wraps in the two tools.
- **Limits:** Tablet and desktop are unchanged. Answer choices inside clinical forms (triage risk flags, legal status, Add patient) keep wrapping so every option stays in view, as do Remind me's bed numbers and its full ward list after "Show more". Synthetic data only.

## D-410. The journey record is refreshed so two held bug-hunt fixes ship (7 December 2026)

- **Date:** 7 December 2026, 4:55 pm AWST (08:55 UTC). **Decided by:** Josh, on a decision card: "Yes, refresh and ship" to "Card 6: Refresh the journey record so two built fixes can ship?" (bug hunt of 7 December).
- **What:** CARE-7: a hold-up saved from the ward's blocker editor shows one confirmation, the ward screen's toast with its Undo (D-421), not two. CARE-8: the out-of-area board's empty states no longer say everyone has a return plan, or that nobody is far from home, while some records are unchecked. The journey review digests for `ward/ward-screen-overlays.tsx` and `out-of-area/out-of-area-board.tsx` are re-recorded after a line-by-line review (journey README).
- **Limits:** Wording and toast changes only (the blocker editor no longer shows its own second toast); no event, guard or count changes. Synthetic data only.

## D-411. Inpatient form recording and six small fixes are mocked up first (7 December 2026)

- **Date:** 7 December 2026, 4:55 pm AWST (08:55 UTC). **Decided by:** Josh, on two decision cards: "Yes, mock it up first" to "Card 2: Let wards record Mental Health Act forms for people already admitted?" and "Yes, mock up all six" to "Card 5: Mock up the small layout and clinical fixes on one review page?".
- **What:** Mock-ups, on one review page, of: recording a Mental Health Act form for a person already on a ward (CARE-3); "Record ready" for every hold-up reason (CARE-1, D-394 item 6); the ward referral answer card's decline reasons (FLOW-7); an "Overnight" leave label (CARE-5); seclusion start times later than now (CARE-11); the ward name cut off in the tablet top bar (LOOK-2); and the Movements table's Legal and Waited overlap (FLOW-6).
- **Limits:** Nothing is built until Josh approves the mock-ups. Cards 1, 3 and 4 of the same set are D-420, D-425 and D-421.

## D-420. Accepted patients with no bed pulled count as waiting everywhere (7 December 2026)

- **Date:** 7 December 2026, about 5:45 pm AWST (09:45 UTC). **Decided by:** Josh, on bug-hunt decision card 1 (FLOW-1, report https://claude.ai/artifact/P2fBfPRctpJPoPH6Deg7X4).
- **What:** A person whose referral a ward has accepted but whose bed is not yet pulled is counted in Movements (Open), Open ED movements, Waiting in ED, the ED board, the menu badges, Statistics, the executive report, the TV, the print sheet and the tools figures, as Home already lists them. The ED and waiting figures count only people whose referral was made in an emergency department. Screens whose rows are one short say "Includes N accepted, bed not pulled; pull the bed from Home." The engine is unchanged: accepting still creates no movement, and a journey whose pull was undone is counted once.
- **Limits:** Counts only; no new rows or layouts. The executive report's "physically in ED" figure stays movements only. Synthetic data only.

## D-421. Undo after hold-up, date, leave, seclusion, form and Escalate steps (7 December 2026)

- **Date:** 7 December 2026, about 5:45 pm AWST (09:45 UTC). **Decided by:** Josh, on bug-hunt decision card 4 (CARE-9, CARE-4, CARE-5, STRESS-7).
- **What:** The standard 5-minute Undo toast now follows setting or clearing a hold-up, changing the discharge date, starting leave, starting seclusion or restraint, saving form details and revoking or ending a form, and Escalate to State bed desk (on Waiting and on Alerts). Each restores exactly the records the step changed and refuses if they have changed since, like the existing Undo steps.
- **Limits:** A hold-up pick that also writes a long-stay reason gives one toast. Synthetic data only.

D-402 is reserved for other threads, noted in PR #1814. D-403 is reserved for other threads, noted in PR #1814. D-404 is reserved for other threads, noted in PR #1814. D-405 is reserved for other threads, noted in PR #1814. D-406 is reserved for other threads, noted in PR #1814. D-407 is reserved for other threads, noted in PR #1814. D-408 is reserved for other threads, noted in PR #1814. D-409 is reserved for other threads, noted in PR #1814. D-412 is reserved for other threads, noted in PR #1814. D-413 is reserved for other threads, noted in PR #1814. D-414 is reserved for other threads, noted in PR #1814. D-415 is reserved for other threads, noted in PR #1814. D-416 is reserved for other threads, noted in PR #1814. D-417 is reserved for other threads, noted in PR #1814. D-418 is reserved for other threads, noted in PR #1814. D-419 is reserved for other threads, noted in PR #1814.

## D-425. Back closes an open sheet before it leaves the page (7 December 2026)

- **Date:** 7 December 2026 (Perth). **Decided by:** Josh, yes to bug-hunt card 3 (NAV-1), "Back closes sheets", built in its own PR. Number from the D-425..D-429 block, as the bug-hunt thread holds D-410..D-419.
- **What:** The phone or browser Back button closes the open sheet or slide-out first (New, Menu, Help, Capacity, Switch team or ward, Pull the bed, Placement, the transport panels, Filter and the rest) instead of leaving the page or leaving the sheet open on the previous screen. One shared rule in the kit's Sheet and PhoneSheet: opening adds one entry on the same address; Back from it closes the sheet; closing any other way steps back over that entry, so the next Back leaves the page as before. With two sheets open, Back closes the top one.
- **Numbering:** D-422 is reserved for other threads, noted in PR #1813. D-423 is reserved for other threads, noted in PR #1813. D-424 is reserved for other threads, noted in PR #1813.
- **Limits:** Overlays that already keep their own Back entry (Alerts, Tools, Activity, the service picker, the referral slide-out, a bed's panel, a movement's record, the round's card) are unchanged and get no second entry. A sheet that asks before closing and is kept open keeps its Back. With unsaved changes on the page, Back still asks first, as before. Popovers that are not sheets are unchanged. Synthetic data only.

## D-430. Record a form works for patients already on a ward (7 December 2026)

- **Date:** 7 December 2026, about 3:10 am AWST (19:10 UTC). **Decided by:** Josh, yes to bug-hunt card 2 (CARE-3) after the mock-up and live preview ("Ok go ahead and build these changes"). Clinical sign-off is Josh's.
- **What:** A patient on a ward bed with no journey record now gets a "Legal now: No form recorded" card with Record a form, and appears in the Record a form list with their ward and bed. Saving the first form creates the stay's journey record (linked to the stay, arrived at the stay's arrival time, legal status copied from the stay or "Not recorded") and records the form on it in one step, with the usual audit entry and Undo. From then on the form is read everywhere the same way as for a patient who came through ED.
- **Limits:** Recording a form changes no legal status. A stay that already has an arrived journey with no form is unchanged. Storage accepts this ward-made journey with no ED or team origin. Numbering: D-426 is reserved for other threads, noted in PR #1816. D-427 is reserved for other threads, noted in PR #1816. D-428 is reserved for other threads, noted in PR #1816. D-429 is reserved for other threads, noted in PR #1816. Synthetic data only.

## D-431. Six bug-hunt fixes built as mocked up (7 December 2026)

- **Date:** 7 December 2026, about 3:10 am AWST (19:10 UTC). **Decided by:** Josh, yes to bug-hunt card 5 after the mock-up and live preview.
- **What:** CARE-1: when the hold-up chosen is not a delay reason, Clinically ready asks which delay reason applies and Record ready works (D-394 item 6). FLOW-7: the ward's referral card puts decline reasons under their own "Decline reason" label. CARE-5: overnight leave says "Overnight" on the Leave list and the patient's status card. CARE-11: see D-432. LOOK-2: on a tablet a long ward name wraps to two lines instead of being cut off. FLOW-6: "ED arrival time not recorded" in Movements wraps in its own column. The phone sidebar's Beds nearly full title and Handover countdown also wrap at narrow widths.
- **Limits:** Display changes only; no data or rule changes. Synthetic data only.

## D-432. A seclusion or restraint start later than now warns that it records as yesterday (7 December 2026)

- **Date:** 7 December 2026, about 3:10 am AWST (19:10 UTC). **Decided by:** Josh, card 3: warn (recommended) rather than refuse, confirmed by building as shown.
- **What:** When a start time typed without a date is later than the current time, the sheet shows "Records as <time> yesterday. Add a date if that is wrong." before saving, instead of saving it silently.
- **Limits:** Saving is still allowed. Synthetic data only.

## D-433. Agents use Ward Flow providers and merge their own PRs without asking at each step (9 December 2026)

- **Date:** 9 December 2026 (Perth). **Decided by:** Josh, in his own words at 1:28 am AWST: "Go ahead with all recommendations except number 6 (resolution for review threads in PRs)". This is recommendation 5 (relax Ward Flow hard rules 3, 5, 9 and 10), made while reviewing old restrictive rules.
- **What:** For Ward Flow's own repository and resources only, hard rule 3 no longer needs a yes before GitHub, hosted CI, Supabase, Railway or network Git such as `git fetch`. Hard rule 5 no longer needs a yes before an agent merges its own PR into `main` or closes its own PR; it uses a normal merge once the required checks pass and every review thread is resolved. Hard rule 10 treats commit, push, PR and merge for a task Josh gave as one flow instead of separate approvals.
- **Kept:** Hard rules 1 and 2 (synthetic data only; Ward Flow repository only and the PsychSift and Database isolation) are unchanged word for word. Review-thread resolution stays required. The `hold` label, the bot-author policy and the claim guard still apply with no bypass. Force-push, `--admin`, deleting or renaming branches, settings and credentials, migrations, deployments and production data keep their own authority. Hard rule 9 (spending) is unchanged: billable runs still need the owner's approval first.
- **Not covered:** PsychSift, Database and any real patient data. The `WARD_ALLOW_PUSH` hook and the shared rule block are changed elsewhere, not here. Replaces the ask-before-any-provider wording of the earlier rule 3 (and the narrower fetch pre-approval in D-107).

## D-434. Rule 9: no per-step spending check for included Ward Flow work; money approval kept (9 December 2026)

- **Date:** 9 December 2026 (Perth). **Decided by:** Josh, in his own words at 1:28 am AWST: "Go ahead with all recommendations except number 6 (resolution for review threads in PRs)". Recommendation 5 named Ward Flow hard rule 9 as well as 3, 5 and 10 and the `WARD_ALLOW_PUSH` hook. D-433 covered 3, 5 and 10; this entry covers rule 9.
- **What:** For Ward Flow's own repository and services, hard rule 9 no longer asks for a spending approval at each step when the work is demonstrably included, nonmetered or within a standing allowance.
- **Kept:** Real spending still needs the owner's approval first: any billable run, new charge, paid plan or billing change, or work beyond an approved bound. The Standing decisions "Money" line and the shared "Spending approval for a bounded task" section are unchanged.
- **Hook:** The `WARD_ALLOW_PUSH` hook lives in ai-rules (`ward-host-hooks.mjs`), not in this repository, so it is not changed here. Since 17 Nov 2026 it no longer blocks feature-branch pushes; it now gates `gh pr merge` on the four protected repositories (Ward-Flow, Database, PsychSift, ai-rules).

## D-435. Keep global search visible on Find (10 December 2026)

- **Date:** 10 December 2026, 8:10 pm AWST (12:10 UTC). **Decided by:** Josh, in chat ("Yes to your recommendation") confirming D-342.
- **What:** Remove the Find-tab special-case hide (`openFindTab` and `PLACES_CATCHMENTS_HREF` in `src/components/ward-management/shell-next/next-bar.tsx`) so global Search (`/` and `Ctrl+K`) stays visible across every Find tab, matching the rest of the app. Supersedes the Audit three #51 / `D-92` Find-tab header hide.
- **Implementation:** Already carried in peer PR #1826 (`fix/dec10-section-a-polish`, `next-bar.tsx`); this entry records the owner ruling in `decisions.md` without duplicating edits to `next-bar.tsx`.

## D-436. Build the 13 December full audit fixes, mock-ups first for layouts (13 December 2026)

- **Date:** 13 December 2026, 11:56 to 11:57 am AWST (03:56 to 03:57 UTC). **Decided by:** Josh, on eight decision cards in the thread "Audit every screen for look and ease" (later "Build the full audit's fixes"), after the full live audit review page https://claude.ai/artifact/FvMSwp5XenG5FwSyqFAkZf (279 findings).
- **Decision:** (1) Build all the audit's recommendations. Small fixes (wording, numbers that disagree, clipping, missing buttons, feedback and Undo, accessibility, dark-mode colours) are built directly; new layouts go to Josh as mock-ups first. (2) Home groups the "Accepted, bed not pulled" rows under one header with the chip and count, oldest first, five rows then "Show all". (3) The ward board keeps Confirm numbers, Since you looked and Contact as pills, and folds Staff needed, Open on TV and Switch ward into one More pill. (4) Booking transport pre-fills voluntary or involuntary from the legal status, with Change. (5) The phone bottom bar's default is Home, Waiting, +, Alerts, Menu; staff can still customise it (D-256). (6) Capacity's hero has one filled "Find a bed" button; the bed meeting buttons become outline buttons. (7) The "Sample statistics" block is labelled "Example trend", ends on today's live figure and shows on the Network page only. (8) A new referral collapses Catchment to one confirmed line with Change once the address is known.
- **Why:** the audit found too many controls before the content, main actions off screen on the phone, lists without one pattern and numbers that disagree.
- **Boundary:** items 2, 3, 4 and 8 and every other layout change are mock-ups first. No permission or saved-record change; referral to a full ward still always works. Synthetic data only.

## D-437. Red only near the pull limit for accepted rows (13 December 2026)

- **Date:** 13 December 2026, 12:39 pm AWST (04:39 UTC). **Decided by:** Josh, on decision cards in the thread "Run extra audits and find design skills", after the extra-audits review page https://claude.ai/artifact/F8ccK8SEX2i1rLns9fkyYq.
- **Decision:** (MIND-10) Routine "Accepted, bed not pulled" rows use the neutral tone. Red is kept for a row that is close to or past its pull limit. Clarified when built: the red exception applies only to pulled-bed rows with a recorded pull limit; accepted-not-pulled rows have no pull limit, so they are always neutral.
- **Why:** red on every routine row taught staff to ignore red.
- **Boundary:** Tone only; no count, limit or saved-record change.

## D-438. Bed pressure turns amber at 95 percent full (13 December 2026)

- **Date:** 13 December 2026, 12:39 pm AWST (04:39 UTC). **Decided by:** Josh, on decision cards in the thread "Run extra audits and find design skills", after the extra-audits review page https://claude.ai/artifact/F8ccK8SEX2i1rLns9fkyYq.
- **Decision:** (MIND-11) The bed pressure colour turns amber from 95% full. The 85% line stays as a thin marker tick only.
- **Why:** wards run near 100% full, so amber from 85% was always on and carried no signal.
- **Boundary:** Colour threshold only; referral to a full ward still always works.

## D-439. Sample data shows a realistic voluntary and involuntary mix (13 December 2026)

- **Date:** 13 December 2026, 12:39 pm AWST (04:39 UTC). **Decided by:** Josh, on decision cards in the thread "Run extra audits and find design skills", after the extra-audits review page https://claude.ai/artifact/F8ccK8SEX2i1rLns9fkyYq.
- **Decision:** (MIND-8) The synthetic sample data gets a realistic spread of voluntary and involuntary legal status.
- **Why:** a sample with one status hides how legal-status chips and transport pre-fill behave.
- **Boundary:** Synthetic data only.

## D-440. Demo bundle stays loadable before sign-in, with a real-data build guard (13 December 2026)

- **Date:** 13 December 2026, 12:39 pm AWST (04:39 UTC). **Decided by:** Josh, on decision cards in the thread "Run extra audits and find design skills", after the extra-audits review page https://claude.ai/artifact/F8ccK8SEX2i1rLns9fkyYq.
- **Decision:** (SEC-1) The demo bundle stays loadable before sign-in. Add a build test that fails any real-data build that contains sample names. Josh also said yes to building the 58 extra-audit findings after the full-audit PR lands; the design-token clean-up goes in its own later PR.
- **Why:** the demo holds only synthetic data; the risk is a real-data build shipping sample content.
- **Boundary:** No change to sign-in or permissions.

## D-441. Audit layout mock-ups approved; arrival confirm dropped; CAD/ETA edit and UMRN later to mock up (14 December 2026)

- **Date:** 14 December 2026, 2:04 am AWST (13 December 18:04 UTC) on decision cards in the thread "Build the full audit's fixes", confirmed at 2:49 am AWST ("I approve alll mockups", "Please continue building"). **Decided by:** Josh, after the before/after review page https://claude.ai/artifact/CzfHJahfH1mgtxXcS1PxVZ.
- **Decision:**
  1. The seven layout mock-up sets from the 13 December full audit (Home, ward board, list rows, phone, Statistics, forms, other screens) and the no-role screen restyled to match the sign-in page are approved to build.
  2. Four earlier rulings stand over audit ideas that contradicted them: D-437, D-373, D-270 and D-189.
  3. (FLOW-5) Recording an arrival from the Transport officer page and the Movements "Check in" drawer no longer asks "Record arrival at the ward?" first; the Undo toast is the safety net. The wristband check line in the drawer, the ward-side identity check and the Alerts arrival step are unchanged.
  4. (FLOW-15) A booked transport's CAD number and ETA may be edited in place, with each change kept in the record's history. Mock-up first.
  5. (FLOW-17) A person may be added with the UMRN "to allocate later"; the missing UMRN shows as a gap until it is filled. Mock-up first.
- **Why:** fewer taps on routine, undoable steps; corrections without re-booking; admission is not held up by a missing record number.
- **Boundary:** The "0 refused" footer chip keeps showing at zero, as it was deliberately built to (a tested design choice); the audit's tidy item to hide it was not built and can be raised with Josh separately.

## D-442. Design skills for BedChart (13 December 2026)

- **Date:** 13 December 2026, 12:39 pm AWST (04:39 UTC); confirmed 14 December 2026, 3:52 am AWST ("Yes to all recommendations ... carry out autonomously"). **Decided by:** Josh, on a decision card in the thread "Run extra audits and find design skills", after the review page https://claude.ai/artifact/F8ccK8SEX2i1rLns9fkyYq.
- **Decision:** Use Anthropic's Design plugin and the UXKIN UI Design Review plugin (its optional outside server left off), plus a BedChart design skill. The skill lives in the repository at `.claude/skills/bedchart-design/SKILL.md`, so every Claude Code session in Ward Flow loads it without an install. Codex and other agents do not load `.claude/skills`; they reach the same rules through `docs/design/DESIGN-SYSTEM.md`, which stays the single source. Anthropic's frontend-design skill is not used, because it pushes new looks against the locked design.
- **Why:** these review against a design system; the repository skill keeps the house rules in front of every build.
- **Boundary:** The skill restates `docs/design/DESIGN-SYSTEM.md` and the master design; it never overrides them or this file.

## D-443. Eight held audit items: owner says yes to every recommendation (14 December 2026)

- **Date:** 14 December 2026, 3:51 am AWST (13 December 19:51 UTC). **Decided by:** Josh, in the project chat: "Yes to all recommendations. I give full approval. Carry out autonomously", answering the eight held-item cards in the thread "Build the full audit's fixes" with the recommended option each.
- **Decision:**
  1. (V3-18) The patient header shows amber "No bed yet" until a bed is agreed (replaces the 20 November "next step: Bed agreed" wording).
  2. (V1-36) Ward board, bed past its expected date: only the repeated "Past expected date" line in Checks goes; the sentence under the grid, tile flag, hero count and Needs a look stay.
  3. (V5-14) The phone bed sheet still opens at Leaving (U37 stands); its bottom bar becomes one main button plus More.
  4. (ROLES-10) Community team home and Statistics take their discharge figures from the same sample admissions, so they cannot disagree. The team home caseload stays a labelled sample figure because Statistics shows no caseload.
  5. (FLOW-9) Search: Enter never opens a person directly.
  6. (V2-29) The phone Help tour stays shorter than the desktop tour.
  7. (V2-40) Leave screen: no new "due back soon" time window.
  8. (SPEED-2) A first load shows the real app frame (sidebar, top bar, phone tab bar) with no counts until the desk is known (D-137 holds).
- **Why:** each was the recommended option on its card; Josh also asked that FLOW-15 and FLOW-17 (D-441) go ahead without waiting for him at a computer.
- **Boundary:** No clinical thresholds added; no change to permissions or the database.

## D-444. High-yield review: staff test this week; waiting-on grouping, Open next run and condensing header to mock up; shared parts (14 December 2026)

- **Date:** 14 December 2026, about 9:09 am AWST (01:09 UTC), on decision cards in the thread "Recommend highest-yield ease and design changes"; card 1 answered 13 December 23:57 UTC. **Decided by:** Josh, after the review page https://claude.ai/artifact/KEMubKM2ndKLJ5UZvVWysB.
- **Decision:**
  1. Run the five-person staff "what do you see" test this week (this resumes the test deferred on 5 December). Script: https://claude.ai/artifact/6LWfpnrSiN6HGsXJD5CLt3.
  2. Every list is grouped by one question, "Who is it waiting on?", with the pages kept (Set A). Josh also asked for a mock-up of the alternative that merges Waiting and Movements (Set B), to compare the two side by side. D-359 stands unless he picks B.
  3. "Open next" becomes a run for two jobs, pulling an accepted bed and asking wards: a sheet over the list, pre-filled, one confirm button, then "Done. Next" with no automatic advance (Set C).
  4. The page header condenses to one sticky line once the list scrolls under it; at rest it is unchanged (Set D).
  5. Build five shared parts (list row, header, chip, tab bar, empty state), moved in screen by screen with before and after shots; pause screen-by-screen audits in favour of targeted high-yield checks.
- **Why:** the same people appear in several lists with different groupings; one question and one way to act on the next person makes the app easier to learn.
- **Boundary:** Sets A to D are mock-ups only and are not built into main until Josh has the staff test results and approves. The build check (a guard) for shared parts needs his own yes. Referral to a full ward stays available everywhere, and no bed is chosen or request sent without a tap.

## D-445. Mock-up answers for the waiting-on lists, Open next and header (14 December 2026)

- **Date:** 14 December 2026, 11:23 am AWST (03:23 UTC), in the thread "Mock up waiting-on lists and Open next run" ("ok I approve all of these"). **Decided by:** Josh, after the review page https://claude.ai/artifact/1Y1ML6jeT4uwyzezYR6o2f.
- **Decision:**
  1. Set A (keep the pages, same "Who is it waiting on?" grouping) is the chosen direction for now; the staff test decides whether Set B (merging Waiting and Movements) is worth it. D-359 stands.
  2. If B is later picked, the merged page keeps the name "Movements", with the subtitle "everyone waiting or moving".
  3. People with no suitable bed move into the "Waiting on you" group.
  4. Counts carry scope words, so figures for different scopes (for example 29, 26 and 25) no longer read as contradicting each other.
  5. In Open next's "Ask wards" step, the wards that fit are pre-ticked; staff still tap Send, and full wards stay askable.
  6. Set D as mocked: a 56 px sticky line once the list scrolls under the header, the sidebar folds away off Home, and no condensed line on phone.
- **Why:** these were the six recommendations on the review page; A is the smaller change and keeps the current pages.
- **Boundary:** D-444's boundary stands: nothing from Sets A to D is built into main until Josh has the staff test results. Referral to a full ward stays available everywhere, and no request is sent without a tap.

## D-446. Four held behaviours fixed, and the per-role audit's code fixes built (14 December 2026)

- **Date:** 14 December 2026, about 9:12 am AWST (01:12 UTC). **Decided by:** Josh, on two decision cards in the project chat: "Fix all four now" (the four behaviours left unchanged in PR #1828), and yes to building the per-role audit's code fixes in one PR (question 3 in the thread "Audit BedChart per account role").
- **Decision:**
  1. Catchment is never confirmed automatically from the unchecked clinic mapping; it stays "Suggested" until a person confirms it (only a region from a reviewed catchment document may confirm on its own).
  2. Pulled beds leave the "Accepted, bed not pulled" group; its header and count describe only beds not yet pulled.
  3. The coordinator hero's "Open next" opens the first Act now item before a bed pull, matching the list order.
  4. A ward's "On your wait list" shows only offers referred to that ward.
  5. Role audit: the weekly statistics report waits for its data instead of failing for the coordinator and bed manager; the sidebar "at or over 85%" pill and the Statistics hero count the same wards; Discharges is titled with the desk's own scope; the transport arrivals timeline shows fewer, readable time labels and the ETA wraps; the front-door check counts per account as well as per address, with a higher per-address ceiling for shared hospital addresses (the address is used only when a trusted proxy vouches for it; otherwise the check stays per account); a role is never shown in place of a name.
  6. The "ward not set up" message, after a mock-up (approved 14 December 2026, 10:12 am AWST, "Approve with the polish"): when a desk's role names a ward that is not in the workspace, the page says "Your ward isn't set up" and "This account isn't linked to a ward yet. Ask your access admin to add you.", the header chip reads "No ward set", and no raw ward id is shown anywhere. A mistyped link still shows "Ward not found".
- **Why:** each was the recommended reading; the audit found these on the live site.
- **Boundary:** No clinical thresholds changed; sign-in brute-force protection on the demo code is unchanged; no database change.

## D-447. Ward Flow PR audit fixes merged, demo code limit tightened and gate limits set (16 December 2026)

- **Date:** 16 December 2026, 12:47 am AWST (15 December, 16:47 UTC), in the task "Fix the Ward Flow PR audit issues" ("Merge both", answering whether to merge PRs #1835 and #1836 as well as #1834). **Decided by:** Josh, after the catches on each PR were set out in that thread.
- **Decision:**
  1. Demo code (audit M1): an address past its own limit, or a new address while the address table is full, gets the same "too many tries" answer before the code is checked, right code or wrong. This replaces D-354 L1 ("the right code still opens after ten wrong tries from one address") and closes the yes or no oracle that L1 left open. The cap across all addresses (SEC-1) is unchanged.
  2. The deployed backend refuses to start below schema version 11, the migration that switches on record-access logging (audit L5a). Local and test runs keep the older floor.
  3. Phone script limits have a hard ceiling per screen, set at the limits on main on 15 December 2026. No typed approval raises a limit past its ceiling. Raising a ceiling is a guard change for the owner. Raises under the ceiling keep their current rules, including D-82.
  4. A "Ward Flow PR size" check flags a PR whose code change passes 1,500 lines or 50 files. A large-pr label lets it pass with a warning. It is not a required check.
  5. CODEOWNERS names the guard files and the protected safety tests. It has no effect until "Require review from Code Owners" is turned on.
- **Why:** these were the audit's fixes for findings M1, L5a, M4, M5 and H2, with the trade-offs shown before the yes.
- **Boundary:** No repository, branch protection, Supabase or Railway setting was changed. The seven setting changes listed in the task still wait on Josh's yes.

## D-448. One admin can still grant roles after the PR audit (16 December 2026)

- **Date:** 16 December 2026, 7:00 am AWST (15 December, 23:00 UTC), in the task "Fix the Ward Flow PR audit issues". **Decided by:** Josh, answering whether to keep the one-admin rule while Ward Flow holds synthetic data only: "Keep it for now", and on the timeline "Yes, keep one admin".
- **Decision:** the PR audit's finding L3 (one admin can grant admin or coordinator to another account) is accepted as it stands. D-66 and D-86 are unchanged, so an authorised role grant still works at once with no second approver.
- **Why:** Ward Flow holds synthetic data only, and D-66 and D-86 already record that Josh does not want a second approver.
- **Boundary:** no code, migration or setting changes. The audit advised bringing back a second approval before any real data. Josh said "for now", so that question stays open for the real-data gate and is not decided here. Synthetic data only.

## D-450. Ticked items 1 to 69 of the 202-item list built in their changed form (18 December 2026)

- **Later status (26 December 2026):** item 2 is replaced by D-547. "Accepted, bed not pulled" is never red.
- **Date:** 18 December 2026, 11:52 pm AWST (15:52 UTC), in the project chat ("My BedChart ticks (134)", then "Ok go ahead" and "Continue autonomously overnight"). **Decided by:** Josh, by ticking items on the 202-item review page from the thread "Recommend highest-yield ease and design changes" (https://claude.ai/artifact/KEMubKM2ndKLJ5UZvVWysB list, 14 December).
- **Decision:** a tick means the row's "Do, but changed" version where one is given. This entry covers the ticks numbered 1 to 69 (the other three lanes record theirs in their own blocks). Built in PR #1846: 1, 2, 4, 5, 6, 7, 8, 11, 15, 17, 18, 20, 21, 28, 29, 30, 35, 40, 41, 53, 56, 57, 60, 65, 69, with these choices:
  1. Item 7: Today, Tomorrow and +2 days replace the leaving-date stepper. A quiet "Later date" button keeps days 3 to 42 reachable, because the stepper had them.
  2. Item 4: the red rule for "Bed agreed: pull the bed" is left as Josh's K9 ruling. Only the synthetic seed mix changed.
  3. Item 35: one title size, 20 px, with one phone size (15 px) in the kit title itself in place of three overrides.
  4. Item 6 was narrowed: the shared Sheet already pinned its footer, so only the ward "Save date" row was made sticky.
- **Held for Josh's card:** 9 (one tap keeps D-278 and gains Undo) and 68 (narrow carry-forward). Both are built in the PR, which carries the `hold` label until he answers (answered in D-451).
- **Mock-up first, not in the PR:** 13 with 25 (first-run offer leads with "Show me my first job", with a quiet phone-alerts line), 48 (one-page executive print) and 51 (one "Next step · Waiting on" line on the person page) (answered in D-451).
- **Tried and taken out:** item 3 (one-wave route loading) measured no faster on a phone profile and added CSS files. Item 62 (sticky headings) did not stick inside the tables' scroll boxes and belongs with the shared row (33). Item 27 (rows update at once) showed unsaved steps on rows without a "Saving" mark. Item 43 is a written investigation only; the write-up is in the PR thread's project files (`/mnt/project-files/build-1-69-18-dec/speed-43.md`).
- **Not built:** 31, 33 and 39 wait for the staff test and the new Home layout (D-444, D-445). 34 has no clean swap onto the kit tabs. 47 has no walk-through machinery to reuse.
- **Boundary:** synthetic data only. No setting, migration or deployment.

## D-451. Josh's answers on items 9, 68 and the mock-ups (19 December 2026)

- **Date:** 19 December 2026, 9:40 am AWST (01:40 UTC), in the items 1 to 69 thread. **Decided by:** Josh: "I approve all changes except improve the executive summary item 48 visually".
- **Decision:**
  1. Item 9 keeps D-278's one tap and gains Undo, as built.
  2. Item 68 is the narrow carry-forward, as built and shown.
  3. Mock-ups 13 with 25 (first-run welcome leads with "Show me my first job", plus a quiet phone-alerts line) and 51 (one amber "Next step · Waiting on" line on the person page) are approved and built in PR #1846.
  4. Item 48 (weekly one-page executive print) is to be improved visually and shown again. It is not built and not in the PR (built in D-452).
- **Why:** Josh's answers to the held cards (D-450) and the mock-ups shown after it.
- **Boundary:** synthetic data only. No setting, migration or deployment.

## D-452. Item 48 one-page weekly summary built after its redesign (19 December 2026)

- **Date:** 19 December 2026, 10:16 am AWST (02:16 UTC), in the items 1 to 69 thread. **Decided by:** Josh: "Ok go ahead and build all improvements now". This follows his earlier answer at 9:40 am AWST (D-451): "I approve all changes except improve the executive summary item 48 visually".
- **Decision:** Item 48 is built in its redesigned form, in PR #1846. It is a print and share page only, opened from the Print button in the Weekly report hero. It has five figure tiles, each with its week-on-week change in words. It has a six-week occupancy trend, with the part-week marked "so far". Every figure is computed from the report, and none is typed in.
- **Why:** Josh approved the improved mock-up shown after D-451.
- **Boundary:** synthetic data only. No setting, migration or deployment.

## D-470. Say-once and look fixes built; observation level shown beside the name (18 December 2026)

- **Date:** 19 December 2026, 12:07 am AWST (18 December, 16:07 UTC), in the task "Build the say-once and look fixes". **Decided by:** Josh, who ticked items 74 to 110 of the 202-item list on 18 December ("Ok go ahead"), and on the item 102 card chose "Keep the chip beside the name".
- **Decision:**
  1. Items 74 to 110 are built in their "Do, but changed" form, plus item 176 (the sidebar stays the same length). The list is in PR #1847.
  2. Item 102: on the person page a constant observation level shows once, as the chip beside the name; the status row no longer repeats it. Any other level still shows in the status row.
  3. Items 78, 82 and 105 touch D-265, D-436 and D-437 and wait on their own cards. Items 75, 76, 77, 94 and 96, 97 and 104 are mock-ups first. Items 81 and 89 are held: coordinator Home has no "Due back from leave" row, and Help's Questions tab cannot be merged without reworking its deep links.
- **Why:** each place says a fact once, with no safety fact removed. The observation level is a safety fact, so Josh chose which copy stays.
- **Boundary:** no migration, setting or credential change. The access-answer change reads only the caller's own request. Synthetic data only. Numbering: D-449 is reserved for other threads, noted in PR #1847. D-453 is reserved for other threads, noted in PR #1847. D-454 is reserved for other threads, noted in PR #1847. D-455 is reserved for other threads, noted in PR #1847. D-456 is reserved for other threads, noted in PR #1847. D-457 is reserved for other threads, noted in PR #1847. D-458 is reserved for other threads, noted in PR #1847. D-459 is reserved for other threads, noted in PR #1847. D-460 is reserved for other threads, noted in PR #1847. D-461 is reserved for other threads, noted in PR #1847. D-462 is reserved for other threads, noted in PR #1847. D-463 is reserved for other threads, noted in PR #1847. D-464 is reserved for other threads, noted in PR #1847. D-465 is reserved for other threads, noted in PR #1847. D-466 is reserved for other threads, noted in PR #1847. D-467 is reserved for other threads, noted in PR #1847. D-468 is reserved for other threads, noted in PR #1847. D-469 is reserved for other threads, noted in PR #1847.

## D-471. Ruling-touching ticks go ahead in the cautious form only (19 December 2026)

- **Date:** 19 December 2026, 9:41 am AWST (01:41 UTC), in the task "Recommend highest-yield ease and design changes". **Decided by:** Josh, who chose "Yes, cautious form for all 13" on the card there and typed "Yes to all recommendations here".
- **Decision:** the 13 ticked items that touch an earlier ruling (9, 68, 75, 78, 82, 94, 105, 141, 143, 159, 166, 172, 195) are built only in the cautious form listed with that card. Item 156 stays out (D-441's arrival drawer and wristband line are kept). For this task:
  1. Item 78: Movements stage cards keep their counts, own longest wait and over-24 h chip (D-265); only the percentage and the summary "longest wait" line go.
  2. Item 82: the bed meeting's Tools row, Referrals chip and M shortcut go; the Capacity buttons (D-436) stay as the way in.
  3. Item 105: nothing changes on Home until the red-mark rule is settled; then it is mocked up. The quieter Act now rows built under D-470 are taken back out of PR #1847.
  4. Item 75: mocked up with and without the "Beds that fit" card; nothing is removed yet.
  5. Item 94 (clinical): the second question stays; Undo is added only if the bed and ward requests can truly be restored. Mock-up first, and Josh signs it off.
- **Why:** each item gets its benefit while every earlier ruling, guard and clinical step holds.
- **Boundary:** no migration, setting or credential change. Synthetic data only.

## D-472. Say-once mock-ups: five built, page-start move kept as it was, ED outcome Undo signed off (19 December 2026)

- **Date:** 19 December 2026, 10:13 to 10:24 am AWST (02:13 to 02:24 UTC), in the task "Build the say-once and look fixes". **Decided by:** Josh: "I prefer the original for all of these" then "Just those" about the page-start mock-ups; "Ok go ahead and build all improvements now"; on cards, "A: Home keeps the card" (item 75) and "Yes, I sign it off as mocked" (item 94).
- **Decision:**
  1. Items 96, 97 and the page-start part of 104 are not built: the strips stay in each page's dark band.
  2. Item 75, option A: Home keeps the full "Beds that fit" card; Capacity drops its duplicate "Beds short" figure.
  3. Item 76: Waiting's owner cards become one row of chips, each with a "Longest" line, and the over 8 h and over 24 h counts include only people in ED on every Waiting part.
  4. Item 77: Movements' transport steps and leg times sit on the rows; the desktop Transport now panel goes (the phone keeps its sheet).
  5. Item 103: Ward page bed tiles are shorter and the checks card sits under the beds; names stay whole (D-83).
  6. Item 104, selector row only: Capacity's phone filters fold into one Filter sheet; Statistics' scope picker sits in the tab row.
  7. Item 94 (clinical, Josh's sign-off): ED Record outcome keeps its confirm question, which now says Undo is offered for 5 minutes. Undo restores everything the outcome changed, and is refused if another desk has changed any of it since. Phone alerts already sent are not recalled.
- **Why:** each fact is said once and the pages are shorter, while every earlier ruling and clinical step holds.
- **Boundary:** no migration, setting or credential change. Synthetic data only.

## D-480. Friction fixes 141 to 200: Josh's ticks built in their checked forms (18 December 2026)

- **Date:** 19 December 2026, 12:52 am AWST (18 December, 15:52 UTC), in the project chat. **Decided by:** Josh, ticking 51 of items 141 to 200 on the 202-item master list (https://claude.ai/artifact/4yG6aXDtEj8Vh32PPHYkdh) and asking for them to be built.
- **Decision:** build each ticked item in the form the independent rulings check gave it (high-yield-review-14-dec, ADVERSARIAL-141-202). Built: sheets keep your place on close (144), open ready to type on desktop (149), Enter saves only on opted-in plain sheets and never on legal, seclusion or restraint times, sign-offs or identity checks (150), Back closes centred boxes (164), focus returns after X (168), am/pm echo in time boxes (167); referral form lists every missing field and opens on the first required one, with the worked-out age band as text with Change (147, 148); search puts people in flow first, once each, with no "did you mean" (151); ward Accept names the person (142); one ward arrival button with the bed unchosen (153); a sheet closes when its job is done (158, partly: "Confirm beds only" kept); observation level greyed with its reason, no default frequency (160); leave reads as leave in the bed drawer, with Record return and Undo (161); honest Ask wards group name and solid footer (162); bed drawer wording (178); one pull group name (146, partly); Release bed and Cancel transport beside Extend pull, with Undo and the CT-19 identity line (154); New menu rows say where they go, and the bed manager's Update a bed works on the same page (163); CAD number keypad (170); officer next job listed once and counts that add up (179); Cancel and Save or Record labels (165, seclusion "Save end time" kept); small phone tap targets (152); legal form legend and desktop name links on Waiting (174, 175); Settings number boxes and rule names (177); Undo for the weekend review tick (180); polish (193, the 47 and 53 labelled as different counts per D-420); first-load note visible (196); demo saving note once per session (197); ward role entries on the on-call list, synthetic and not checked (198); advocacy named in the Alerts check (199); phone Menu folds My wards (171).
- **Held for Josh's decision card (built, reversible, the PR does not merge until he answers):** 141 community Decline (lifts the F-53 hold), 143 officer identity wording, 156 "Check in" entry button, 159 one verb per step ("Check in" then "Record check-in"; "Record collected"), 166 a click outside does not close a sheet holding typed input (exception to D-95(3)), 172 access admin name and Undo with the step-up kept (D-66), 192 refresh reopens the open sheet from this tab's session storage, 195 only the roster "no feed" line removed (zero filters stay, D-441). 157 (the held-up form's second question, approved in D-394(6)) has its own card.
- **Mock-up first, not built:** 155, 169, 181, 182, 184, 185, 189. 176 moved to the say-once and look thread; 194 waits for the shared quick-pick part from the items 1 to 69 thread.
- **Boundary:** no migration, no setting or guard change, no step-up removed, no clinical choice pre-selected. Synthetic data only.
- **Numbering:** D-460 is reserved for other threads, noted in PR #1848. D-461 is reserved for other threads, noted in PR #1848. D-462 is reserved for other threads, noted in PR #1848. D-463 is reserved for other threads, noted in PR #1848. D-464 is reserved for other threads, noted in PR #1848. D-465 is reserved for other threads, noted in PR #1848. D-466 is reserved for other threads, noted in PR #1848. D-467 is reserved for other threads, noted in PR #1848. D-468 is reserved for other threads, noted in PR #1848. D-469 is reserved for other threads, noted in PR #1848. D-473 is reserved for other threads, noted in PR #1848. D-474 is reserved for other threads, noted in PR #1848. D-475 is reserved for other threads, noted in PR #1848. D-476 is reserved for other threads, noted in PR #1848. D-477 is reserved for other threads, noted in PR #1848. D-478 is reserved for other threads, noted in PR #1848. D-479 is reserved for other threads, noted in PR #1848.

## D-481. Cautious forms released for the friction items that touch earlier rulings (19 December 2026)

- **Date:** 19 December 2026, 9:41 am AWST (01:41 UTC). **Decided by:** Josh, choosing "Yes, cautious form for all 13" on the decision card in the thread "Recommend highest-yield ease and design changes", then typing "Yes to all recommendations here" in the same thread.
- **Decision:** the items in this lane that touch earlier rulings go ahead only in their cautious form, which is the form already built in PR #1848: 141 community Decline lifts the 13 November hold and reuses the ward's decline reasons; 143 the officer check says "name and date of birth" and the UMRN stays hidden; 166 a click outside still closes a sheet except while it holds typed input; 172 access admin keeps the D-66 sign-in check on both buttons and adds only the name and Undo; 195 the "0 refused" chip stays and only the empty roster feed line is hidden. 192 (advised skip, ticked) stays in as harmless.
- **Not covered:** 156 removing the arrival step and its wristband line stays out (D-441 kept). 159 words need Josh's own approval before they stand; a separate card asks him to approve "Check in", "Record check-in" and "Record collected". 157 and the seven mock-ups have their own cards.
- **Boundary:** no guard, setting or migration change. Synthetic data only.

## D-482. One word per step: Check in and Record collected (19 December 2026)

- **Date:** 19 December 2026, 10:06 am AWST (02:06 UTC). **Decided by:** Josh, choosing "Yes, use these words" on the decision card in the thread "Build the friction fixes 141 to 200".
- **Decision:** item 159 stands as built in PR #1848. Ward arrival reads "Check in", and its sheet "Check in at the ward?" with "Record check-in"; pick-up reads "Record collected". The same words are used on every desk, in Help and in tests. This is the word approval that D-481 left open.
- **Boundary:** wording only. The arrival step and its wristband line stay (item 156 stays out, D-441).

## D-483. Friction mock-ups built, and the held-up form reworded (19 December 2026)

- **Date:** 19 December 2026, 10:16 to 10:23 am AWST (02:16 to 02:23 UTC). **Decided by:** Josh, in the project chat ("Ok go ahead and build all improvements now") and in the thread "Build the friction fixes 141 to 200" ("I approve all recommendations in the mockups", then "Except consider keeping the part shown in image two for image 1", then "Go ahead and build all of this now").
- **Decision:** the seven mock-ups are built in PR #1848 with the recommended answers on the review page (https://claude.ai/artifact/38ikKqnSHHz9BviU6fGDha): 155 Change booking also changes who is collecting (kit list picker, history names the change); 169 the phone placement sheet scrolls once, and, at Josh's request, keeps "Waiting in ED", its referral-time line and the journey step line on the phone; 181 three sheet widths (small 352, medium 512, large 896) and one 220 ms opening speed; 182 on a phone a full-height sheet is a page with Back, title and Close, and the phone Menu is a page too; 184 phone Waiting rows put the status on one line; 185 the phone ward home shows the first bed row, the hero keeps "N decisions due" and the Decisions tab keeps its badge; 189 an empty bed's actions sit under its status and Close this bed opens its reasons in place. 157 is reworded only: both questions stay (D-394(6)) and the second now says why it is asked.
- **Not built:** the review page's demo-data answer (one patient with both a ward list and a referral time). The demo seed times only steps already decided, so no decision target starts from an invented time; giving a pending referral a time would break that rule. Cancel transport stays under Destination (a later change).
- **Item 194, built once the shared quick-day part landed (PR #1846):** the clinically ready form's Chase by day takes Today, Tomorrow or +2 days in one tap (the shared part's three days, not the brief's +7). A later day is still typed in the date box. The since day (a past date) and legal times get no presets.
- **Boundary:** no clinical choice pre-selected, no guard, setting or migration change. Synthetic data only.

D-449 is reserved for another thread, noted in PR #1846. D-453 is reserved for the items 1 to 69 thread, noted in PR #1846. D-454 is reserved for the items 1 to 69 thread, noted in PR #1846. D-455 is reserved for the items 1 to 69 thread, noted in PR #1846. D-456 is reserved for the items 1 to 69 thread, noted in PR #1846. D-457 is reserved for the items 1 to 69 thread, noted in PR #1846. D-458 is reserved for the items 1 to 69 thread, noted in PR #1846. D-459 is reserved for the items 1 to 69 thread, noted in PR #1846. D-473 is reserved for the say-once task, noted in PR #1847. D-474 is reserved for the say-once task, noted in PR #1847. D-475 is reserved for the say-once task, noted in PR #1847. D-476 is reserved for the say-once task, noted in PR #1847. D-477 is reserved for the say-once task, noted in PR #1847. D-478 is reserved for the say-once task, noted in PR #1847. D-479 is reserved for the say-once task, noted in PR #1847. D-484 is reserved for the friction fixes thread, noted in PR #1848. D-485 is reserved for the friction fixes thread, noted in PR #1848. D-486 is reserved for the friction fixes thread, noted in PR #1848. D-487 is reserved for the friction fixes thread, noted in PR #1848. D-488 is reserved for the friction fixes thread, noted in PR #1848. D-489 is reserved for the friction fixes thread, noted in PR #1848.

## D-490. Unsure new-record items answered and journey stamps refreshed (19 December 2026)

- **Later changed (26 December 2026 check):** partly replaced by D-491 (items 111 to 126 approved).
- **Date:** 18 and 19 December 2026, on decision cards in the thread "Build new records and explain unsure items". The stamp refresh was approved on 19 December 2026, 9:37 am AWST (01:37 UTC). **Decided by:** Josh.
- **Decision:**
  1. Items 96 and 97 (a shorter dark header band, on phone and on desktop) are mocked up once, together with item 104, in the look thread. The strips they touch are moved, not deleted.
  2. Item 112 ("What this ward needs" shown before a referral is sent) waits until wards ask for it.
  3. Item 114 ("Who holds each desk", who is signed in at each desk right now) is skipped. Item 199 (ward and role entries on the on-call list) covers the need.
  4. Item 139 (step-down and hostel vacancies) is a mock-up with sample data only. It is not built, and it needs a data owner; that stays a pilot question.
  5. The journey review stamps are refreshed for the two new records in PR #1849: command models for `RECORD_EXPECTED_BED_TIME` (item 119) and `RECORD_REFERRED_BY` (item 116) are added, and the stale source-review digests are re-reviewed by a line diff and re-recorded, with the `RECORD_CLINICAL_CONTACT` notes updated for the optional 7-day follow-up result (item 120).
- **Why:** each was Josh's answer on its card; the stamp refresh lets the journey check in CI pass without bulk-blessing stale notes.
- **Boundary:** items 111 to 126 in PR #1849 stay held until Josh approves the mock-ups. The hours for item 126 are not yet confirmed. Synthetic data only.
- **Numbering:** this thread holds D-490 to D-499; other lanes hold D-450 (PR #1846), D-470 to D-479 (PR #1847) and D-480 (PR #1848). D-454 is reserved for the items 1 to 69 thread, noted in PR #1846. D-455 is reserved for the items 1 to 69 thread, noted in PR #1846. D-456 is reserved for the items 1 to 69 thread, noted in PR #1846. D-457 is reserved for the items 1 to 69 thread, noted in PR #1846. D-458 is reserved for the items 1 to 69 thread, noted in PR #1846. D-459 is reserved for the items 1 to 69 thread, noted in PR #1846. D-460 is reserved for other threads, noted in PR #1849. D-461 is reserved for other threads, noted in PR #1849. D-462 is reserved for other threads, noted in PR #1849. D-463 is reserved for other threads, noted in PR #1849. D-464 is reserved for other threads, noted in PR #1849. D-465 is reserved for other threads, noted in PR #1849. D-466 is reserved for other threads, noted in PR #1849. D-467 is reserved for other threads, noted in PR #1849. D-468 is reserved for other threads, noted in PR #1849. D-469 is reserved for other threads, noted in PR #1849. D-473 is reserved for the say-once task, noted in PR #1847. D-474 is reserved for the say-once task, noted in PR #1847. D-475 is reserved for the say-once task, noted in PR #1847. D-476 is reserved for the say-once task, noted in PR #1847. D-477 is reserved for the say-once task, noted in PR #1847. D-478 is reserved for the say-once task, noted in PR #1847. D-479 is reserved for the say-once task, noted in PR #1847. D-484 is reserved for other threads, noted in PR #1849. D-485 is reserved for other threads, noted in PR #1849. D-486 is reserved for other threads, noted in PR #1849. D-487 is reserved for other threads, noted in PR #1849. D-488 is reserved for other threads, noted in PR #1849. D-489 is reserved for other threads, noted in PR #1849.

The next free number is D-491.

## D-491. "Yes to all recommendations" on the unsure items (19 December 2026)

- **Date:** 19 December 2026, 9:51 am AWST (01:51 UTC), typed in the thread "Build new records and explain unsure items" against the unsure-item cards: "Yes to all recommendations". **Decided by:** Josh.
- **Decision:** each unsure item takes the recommendation on its card.
  1. Item 16 (missing information): a "Has gaps" filter on an existing list, not a new page. Built as a Highlight chip on the Patients list: people with an open record and no update, no recorded time or no legal status.
  2. Item 52: Home is unchanged. In Tools, the Downtime pack row says when this desk last printed it ("Last printed 18 Dec, 6:10 pm" or "Never printed"), from the existing print record (D-135, D-142).
  3. Item 55: the copy-link control is skipped.
  4. Item 103: fix the hole and the tile height, and keep names whole. Built by the look lane (PR #1847).
  5. Item 118: a read-only grey line on a booked transport, "Still missing for this booking: transport order, CAD number, risk form", from what is already recorded, and nothing when complete. No ticks and no risk rating.
  6. Item 126: Josh confirmed the transport hours: non-emergency bookings 6 am to 10 pm (the provider may decline outside them); mental health transport (Forms 4A, 4B and 7D) 24 hours. "Not yet confirmed" is removed; the note now names the WA Health transport page (reviewed Aug 2023) and Josh's confirmation.
  7. Item 127: mocked up as a replacement for one of the four ED long-wait prompts. The words go to Josh for clinical sign-off before anything is built.
  8. Item 135: photos are skipped. D-189 stands.
  9. Item 140 stays held (D-363).
  10. The mock-ups for items 111 to 126 in PR #1849 are approved.
- **Reading:** "Yes to all recommendations" is read as also approving the review page for items 111 to 126, whose recommendation was approval. If Josh meant only the unsure-item cards, item 10 is withdrawn and those mock-ups stay held.
- **Why:** each was the recommendation on its card, and Josh accepted all of them in one answer.
- **Boundary:** this supersedes D-490's boundary line on item 126's hours and on items 111 to 126 being held. Synthetic data only; no app line suggests, ranks or rates.

## D-492. "Yes, keep out-of-area words" on the 24-hour interim plan (19 December 2026)

- **Date:** 19 December 2026, 10:29 am AWST (02:29 UTC), decision card "127: approve the interim plan step for the 24-hour mark?", answer "Yes, keep out-of-area words". **Decided by:** Josh.
- **Decision:** item 127 is approved and built in PR #1849. The ED long-wait step that starts at 24 hours (Step 3) records an interim plan. Its long prompt reads exactly "Record an interim plan and consider an out-of-area bed"; the short row form is "Interim plan". The old words about the bed meeting are gone.
  1. Owner list (pick one): ED consultant, ED psychiatry registrar, Mental health liaison nurse, Bed coordinator.
  2. Row link: "Record plan", then "Change plan" once recorded. Sheet title "Interim plan"; button "Interim plan in place" (off until an owner is picked); confirmation "Recorded: interim plan in place."
  3. Recorded line on the row: "Interim plan in place" then "owner, time" (for example "Mental health liaison nurse, 9:40 am").
- **Why:** a plan for anyone waiting over 24 hours lands where the old prompt did, and Josh chose to keep the out-of-area words in the prompt.
- **Boundary:** no fifth prompt. Steps 1, 2 and 4 and all hours are unchanged. The app suggests no owner, ranks nothing and pre-ticks nothing (D-71). Synthetic data only. The change touches the journey-reviewed command schema; stamps are refreshed under D-490.

The next free number is D-493.

## D-493. Leave-return warnings and Form times labels signed off (22 December 2026)

- **Date:** 22 December 2026, 5:09 pm AWST (09:09 UTC), decision card "Sign off #1852's leave warnings and Form times labels?", answer "Sign off all four". **Decided by:** Josh.
- **Decision:** the held fix in PR #1852 is approved, and its `hold` label comes off.
  1. "Not back from leave": red on an order, amber when voluntary, with a new row in the ward's Act now.
  2. A "Not back from leave" line on the shift brief, the sheet's first worked-out line.
  3. The task row no longer fires at the exact typed return minute, matching Tools > Due back.
  4. Form times boxes read "End date on form" and "End time on form".
- **Why:** people past a typed return time showed as overdue only in Tools > Due back, and the old Form times labels led a reviewer to type the signing time.
- **Boundary:** typed times only. No Mental Health Act time is worked out (D-70, D-93) and no queue is re-sorted (D-71).

## D-494. Ward screen size ceiling raised to 687 KB (22 December 2026)

- **Date:** 22 December 2026, 8:19 pm AWST (12:19 UTC), decision card "Raise the ward screen's size ceiling from 686 to 687 KB for #1852?", answer "Raise to 687 KB". **Decided by:** Josh.
- **Decision:** `/bedchart/ward/rph-adult-secure` goes from 686 to 687 KB in `script-budget.json` and `script-budget-ceiling.json`.
- **Why:** PR #1852 measured 686.1 KB (main 685.7 KB). The growth is the warnings signed off in D-493, and small trims did not close the gap.
- **Boundary:** this screen only.

## D-495. Late scheduled releases stop, and failed sweeps alert (23 December 2026)

- **Date:** 23 December 2026, 11:39 am AWST (03:39 UTC), project chat, typed: "Make everything live that you can please". **Decided by:** Josh. The words are general; that they cover these reviewed-and-waiting Ward Flow changes is the thread's reading.
- **Decision:**
  1. A scheduled daily release that GitHub starts outside 5:30-7:30 am Perth stops without moving `live`, and raises the usual `release-blocked` issue. "Release now" by hand is not limited.
  2. The uptime check fails, and raises its one issue, when the overnight sweep failed on its last run or is over 15 minutes old.
  3. The nightly browsers issue keeps a count of failing nights instead of adding a comment each night.
- **Why:** from 14 to 17 December the 6 am release started between 10 am and midnight Perth, so the live site could change under staff during the day. A failed sweep read as healthy.
- **Boundary:** no clinical wording, data or permission changes. The live site still moves only by the daily release or "release now".

## D-496. First set of audit fixes, and what a ward's Ready number means (26 December 2026)

- **Date:** 26 December 2026, 2:03 pm to 2:52 pm AWST (06:03 to 06:52 UTC), decision cards in the thread "Build master list of all issues". **Decided by:** Josh.
- **Decision:**
  1. "The first set only": build the first audit fixes (missing legal end times, ED patients who vanish when a ward pulls a bed from its own board, double taps, leave records, outage and list prints), then show Josh before going further. Promised beds join once item 3 is answered.
  2. "Build it now" for missing legal end times: a form with no end time shows "No end time recorded" in amber, on lists and in counts (the words of D-329 item 2). People with no form at all, and risk and discharge lines, wait for the clinical sitting.
  3. "Ready right now": the box in Confirm numbers means Ready now, the same as the tile beside it. Help says cleaning and staffing are not recorded.
- **Why:** each fault could hide a person, act on the wrong person, or print a list with people or times missing.
- **Boundary:** synthetic data only. No Mental Health Act time is worked out (D-70, D-93). GP, crisis-service and inter-hospital referrals keep their bed pull on the ward board (D-181 item 12). No separate count of absent people is added.

## D-497. Answers from the 26 December audit cards (26 December 2026)

- **Date:** 26 December 2026, 2:04 pm AWST (06:04 UTC), decision cards in the thread "Build master list of all issues". **Decided by:** Josh.
- **Decision:**
  1. Held for a clinical sitting, nothing changes until then: a missing record always showing as a gap; risk and identity before sending, accepting or collecting; the same safety facts on every handover, list and print; what happens when a step conflicts with a safety fact; warning before a typed legal end time; the bell counting each desk's own alerts; keeping everyone who still needs a bed on every list; one meaning of "today"; one look and named clock for long waits.
  2. Community teams may see a dates-only list of their patients in hospital, with no ward or clinical detail and no absence flag.
  3. Staff names wait until before real data. Every opening of a patient record asks why. PIN or passkey sign-in gets a mock-up first.
- **Boundary:** items 2 and 3 set the approach. Building them waits for Josh, who approved the first set only (D-496).

## D-498. Ten visual rulings on the combined issue list (26 December 2026)

- **Date:** 26 December 2026, 2:53 pm AWST (06:53 UTC), decision card "Accept my recommendations on the ten non-clinical clashes?", answer "Accept all ten", in the thread "Combine both visual issue lists". **Decided by:** Josh.
- **Decision:**
  1. Figures and times: keep the D-48 digits. Close the wide gaps, with units in the normal font.
  2. The ward Answer page: fold it into the ward page, as long as every Accept there asks before it records.
  3. Stripes on waiting bars: keep the stripes, make them neutral and show the key.
  4. The T1, T2, T3 badge: one plain outlined badge everywhere, including the ED board on laptops.
  5. The ward page's right column: leave it as it is. The 19 December choice stands.
  6. The late arrivals chart: plain rows for one or two people, the fixed chart for three or more.
  7. "This shift" on Find: use the single row.
  8. Saved or not saved: say "Not sent yet" in place of "Not saved yet". This updates the wording in D-339.
  9. "Beds nearly full" in the menu: do not restyle it yet. Whether it stays in the menu is still Josh's choice.
  10. Leave the bed squares as they are. Centre the phone search words as a minor fix.
- **Boundary:** approach only. Nothing here is approved to build.

## D-499. Fix every issue that needs no mock-up, and the choices made in doing it (26 December 2026)

- **Date:** 26 December 2026, 4:47 pm to 7:15 pm AWST (08:47 to 11:15 UTC), messages in the thread "Build master list of all issues" and the project chat. **Decided by:** Josh.
- **Decision:** "then i want you to also fix all the issues that do not need visual mockups", "Fix everything", and to have them live once every check passes. This covers the 238 listed issues that need no answer, no picture and no clinical ruling. 12 of them turned out to need an answer and were not built.
- **Choices made while building, for Josh to change if they are wrong:**
  1. One pick for why a person is not leaving saves the delay reason and the hold-up together, with one Undo.
  2. A bed held for a move reads "Held" or "Not yet pulled" on the board. GP, crisis and inter-hospital holds still read "Pulled" (D-181 item 12).
  3. The overdue list opens by itself while something is overdue. This changes Josh's 8 November note that it stays shut until opened; he confirmed it as question 107.
  4. All EDs counts people ready to move, and people accepted with no bed pulled, as Accepted.
  5. A community team is told when a referral it sent is accepted, declined or put back to waiting, with the date only: no decline reason and no ward name. Josh confirmed this as question 26 on 26 December.
  6. Search matches printed ward names and codes, so the nickname "Freo" finds no ward.
  7. "Form 1A received" asks for a date as well as a time. No clock is started from it (D-70).
  8. Where the older sample data holds no referral time, the reply timer does not run rather than guess one (D-210 item 4).
  9. A person with no recorded ED arrival reads "ED arrival time not recorded" on Waiting, never a wait of zero. Their place in the list has not changed.
- **Finished after a second check, same night:** Josh, 10:24 pm "fix any issues remaining here please" and 11:28 pm "approve all recommendations and complete all of this work". The gaps left in this set are closed, with these choices:
  1. The step-down board counts Ready as every other screen does, so a promised bed is not offered (D-496). A ward whose only bed is promised still shows there as "0 ready".
  2. Home lists a bed still held for someone already in another bed, under "Held beds to check". It is not added to any total.
  3. The transport desk cannot find a named job by typing a UMRN or birth date.
  4. "Since referral" on the ED desk uses a recorded time only, never ED arrival. The order of the list has not changed.
  5. Giving a staff role an earlier end adds the new end, then removes the longer role. Who may grant a role has not changed.
  6. An ED desk's downtime pack keeps naming the last outage, as no time limit has been ruled.
- **Boundary:** no clinical rule, threshold, order or legal wording changes here; those wait for Josh's sign-off in their own held update. Nothing from the 26 December cards 12 to 31 is built here.

D-500 is reserved for other threads, noted in PR #1865. D-501 is reserved for other threads, noted in PR #1865. D-502 is reserved for other threads, noted in PR #1865. D-503 is reserved for other threads, noted in PR #1865. D-504 is reserved for other threads, noted in PR #1865. D-505 is reserved for other threads, noted in PR #1865. D-506 is reserved for other threads, noted in PR #1865. D-507 is reserved for other threads, noted in PR #1865. D-508 is reserved for other threads, noted in PR #1865. D-509 is reserved for other threads, noted in PR #1865. D-510 is reserved for other threads, noted in PR #1865. D-511 is reserved for other threads, noted in PR #1865. D-512 is reserved for other threads, noted in PR #1865. D-513 is reserved for other threads, noted in PR #1865. D-514 is reserved for other threads, noted in PR #1865. D-515 is reserved for other threads, noted in PR #1865. D-516 is reserved for other threads, noted in PR #1865. D-517 is reserved for other threads, noted in PR #1865. D-518 is reserved for other threads, noted in PR #1865. D-519 is reserved for other threads, noted in PR #1865.

## D-520. Build the approved pictures, and the earlier rulings they change (26 December 2026)

- **Date:** 26 December 2026, 6:46 pm AWST (10:46 UTC), "Confirmed" on the before and after pictures page, then "complete and build all of these live for me", in the project chat. **Decided by:** Josh.
- **Decision:** 202 non-clinical picture sets were answered: 197 yes, two "change it", three no. All are built except the three no answers (asking the referrer for the ED arrival time, Movements' Shape of the day layout, and a second check at sign-in) and the parts D-521 says to hold. The 54 clinical sets are not in this entry; they are one held update.
- **The two changes Josh asked for:** Movements keeps the shorter rows and adds "late" once the arrival time has passed; "late" waits for the signed 60 minutes (D-221), so every screen agrees. On the bed map only the dashed outline for a closed bed is taken; dark mode shades stay.
- **Earlier rulings these pictures change:**
  1. Ward page tiles show bed numbers, and the strip of bed squares returns on computers (7 September; 26 November simplification item 6).
  2. The ward Answer page is retired. Its old address opens Referrals on the same request, and Accept on a computer asks first (D-214 item 5, D-498 item 2).
  3. Decisions shows each person once with one count. The jobs strip and Progress card go; Notices and Shift brief sit under More.
  4. Movements' waiting-time grid and "Start with these" go; plain counts sit on the Stages cards (3 November M3).
  5. Referrals shows one Beds ready figure; the split by age group is on Capacity.
  6. "Last update" on Waiting is left aligned (5 December). On a phone whose bottom bar has Menu, the top Menu button goes.
  7. "Beds nearly full" shows on Capacity only (D-498 item 9). "Key figures" is now "Statistics".
  8. A discharge, arrival or transfer can be typed up to 24 hours late, not only inside a recorded outage (D-339 item 3).
  9. Capital-letter headings go everywhere, and the figure gaps close with a digits-only font (D-498 item 1; D-48 digits stay).
  10. Every list has one Share button in place of separate Print and Export.
  11. A clash message says who changed the record, when, and the old and new value, such as a return time (set rest-pilot-1, whose picture shows both times). D-124 named only the record type and the desk. It shows only values that desk already had on screen, and still never the patient's name.
- **Choices the builders made, for Josh to change if wrong:** a referral row shows its most important note first, in this order: gender review, no reply, not opened, last call, opened. "Already open" treats a referral as finished when it was declined, withdrawn by every ward, or the person arrived. A single missed question on the referral form shows no summary box. The home-region warning does not show once "Catchment not known" is ticked. "Short" for opening every wait group means ten people or fewer.
- **Boundary:** no clinical rule, threshold or order changes. The colour of long waits is unchanged here and belongs to the clinical update.

## D-521. Fourteen answers to the questions the pictures raised (26 December 2026)

- **Date:** 26 December 2026, 6:50 pm AWST (10:50 UTC), "All as recommended", in the project chat. **Decided by:** Josh.
- **Decision:**
  1. "Beds nearly full" stays on Capacity only.
  2. A shared surname on one ward shows a "Same name" mark. The surname rule itself is unchanged.
  3. Ask the referrer: not now.
  4. Discharge and check in accept the real time when entered late.
  5. No "Confidential" stamp.
  6. Executive totals: the privacy officer is asked first. Nothing changes until then.
  7. The fourth emergency opening alert waits for the privacy officer.
  8. The health service's own sign-in comes before any pilot.
  9. The wall TV gets its own read-only sign-in before any pilot.
  10. The empty community demo team gets clearly made-up patients, on the test site only.
  11. Phone and tablet menus are not made the same.
  12. The earlier triage badge ruling is dropped; no screen changes.
  13. Four differences stay: transport officers see no bed counts, ready beds keep a green edge, job alerts buzz, and pop-ups stay solid.
  14. The welcome box does not open over a page already in use.
- **Boundary:** items 6 to 9 are approach only and are not built.

## D-522. Phone page size limits may rise by up to 16 KB a page for tonight's updates (26 December 2026)

- **Date:** 26 December 2026, 9:14 pm AWST (13:14 UTC), decision card in the visual build thread: "Yes, up to 16 KB a page". **Decided by:** Josh.
- **Decision:** the phone page size limits may rise so tonight's updates are not held up, by no more than each page needs and by no more than 16 KB a page. The 16 KB is one allowance, counted from main's limits on that evening and shared by PR #1864, PR #1865 and the joined answers PR.
- **Why:** the pages were trimmed first; the nine that still do not fit carry the approved pictures.
- **Boundary:** this is for tonight's updates only. The standing 5 KB rule (HOW-WE-WORK section 6) applies after them.
- **Numbering:** D-523 is reserved for this visual build thread, noted in PR #1865. D-524 is reserved for this visual build thread, noted in PR #1865. D-525 is reserved for this visual build thread, noted in PR #1865. D-526 is reserved for this visual build thread, noted in PR #1865. D-527 is reserved for this visual build thread, noted in PR #1865. D-528 is reserved for this visual build thread, noted in PR #1865. D-529 is reserved for this visual build thread, noted in PR #1865. D-530 is reserved for this visual build thread, noted in PR #1865. D-531 is reserved for this visual build thread, noted in PR #1865. D-532 is reserved for this visual build thread, noted in PR #1865. D-533 is reserved for this visual build thread, noted in PR #1865. D-534 is reserved for this visual build thread, noted in PR #1865. D-535 is reserved for this visual build thread, noted in PR #1865. D-536 is reserved for this visual build thread, noted in PR #1865. D-537 is reserved for this visual build thread, noted in PR #1865. D-538 is reserved for this visual build thread, noted in PR #1865. D-539 is reserved for this visual build thread, noted in PR #1865. D-540 is reserved for the clinical changes thread, noted in PR #1865. D-541 is reserved for the clinical changes thread, noted in PR #1865. D-542 is reserved for the clinical changes thread, noted in PR #1865. D-543 is reserved for the clinical changes thread, noted in PR #1865. D-544 is reserved for the clinical changes thread, noted in PR #1865. D-545 is reserved for the clinical changes thread, noted in PR #1865. D-546 is reserved for the clinical changes thread, noted in PR #1865. D-547 is reserved for the clinical changes thread, noted in PR #1865. D-548 is reserved for the clinical changes thread, noted in PR #1865. D-549 is reserved for the clinical changes thread, noted in PR #1865. D-550 is reserved for the clinical changes thread, noted in PR #1865. D-551 is reserved for the clinical changes thread, noted in PR #1865. D-552 is reserved for the clinical changes thread, noted in PR #1865. D-553 is reserved for the clinical changes thread, noted in PR #1865. D-554 is reserved for the clinical changes thread, noted in PR #1865. D-555 is reserved for the clinical changes thread, noted in PR #1865. D-556 is reserved for the clinical changes thread, noted in PR #1865. D-557 is reserved for the clinical changes thread, noted in PR #1865. D-558 is reserved for the clinical changes thread, noted in PR #1865. D-559 is reserved for the clinical changes thread, noted in PR #1865. D-560 is reserved for the clinical changes thread, noted in PR #1865. D-561 is reserved for the clinical changes thread, noted in PR #1865. D-562 is reserved for the clinical changes thread, noted in PR #1865. D-563 is reserved for the clinical changes thread, noted in PR #1865. D-564 is reserved for the clinical changes thread, noted in PR #1865. D-565 is reserved for the clinical changes thread, noted in PR #1865. D-566 is reserved for the clinical changes thread, noted in PR #1865. D-567 is reserved for the clinical changes thread, noted in PR #1865. D-568 is reserved for the clinical changes thread, noted in PR #1865. D-569 is reserved for the clinical changes thread, noted in PR #1865. D-570 is reserved for the clinical changes thread, noted in PR #1865. D-571 is reserved for the clinical changes thread, noted in PR #1865. D-572 is reserved for the clinical changes thread, noted in PR #1865. D-573 is reserved for the clinical changes thread, noted in PR #1865. D-574 is reserved for the clinical changes thread, noted in PR #1865. D-575 is reserved for the clinical changes thread, noted in PR #1865. D-576 is reserved for the clinical changes thread, noted in PR #1865. D-577 is reserved for the clinical changes thread, noted in PR #1865. D-578 is reserved for the clinical changes thread, noted in PR #1865. D-579 is reserved for the clinical changes thread, noted in PR #1865. D-580 is reserved for the clinical changes thread, noted in PR #1865. D-581 is reserved for the clinical changes thread, noted in PR #1865. D-582 is reserved for the clinical changes thread, noted in PR #1865. D-583 is reserved for the clinical changes thread, noted in PR #1865. D-584 is reserved for the clinical changes thread, noted in PR #1865. D-585 is reserved for the clinical changes thread, noted in PR #1865. D-586 is reserved for the clinical changes thread, noted in PR #1865. D-587 is reserved for the clinical changes thread, noted in PR #1865. D-588 is reserved for the clinical changes thread, noted in PR #1865. D-589 is reserved for the clinical changes thread, noted in PR #1865. D-590 is reserved for the clinical changes thread, noted in PR #1865. D-591 is reserved for the clinical changes thread, noted in PR #1865. D-592 is reserved for the clinical changes thread, noted in PR #1865. D-593 is reserved for the clinical changes thread, noted in PR #1865. D-594 is reserved for the clinical changes thread, noted in PR #1865. D-595 is reserved for the clinical changes thread, noted in PR #1865. D-596 is reserved for the clinical changes thread, noted in PR #1865. D-597 is reserved for the clinical changes thread, noted in PR #1865. D-598 is reserved for the clinical changes thread, noted in PR #1865. D-599 is reserved for the clinical changes thread, noted in PR #1865. D-608 is reserved for the decided non-visual changes thread, noted in PR #1865. D-609 is reserved for the decided non-visual changes thread, noted in PR #1865. D-610 is reserved for the decided non-visual changes thread, noted in PR #1865. D-611 is reserved for the decided non-visual changes thread, noted in PR #1865. D-612 is reserved for the decided non-visual changes thread, noted in PR #1865. D-613 is reserved for the decided non-visual changes thread, noted in PR #1865. D-614 is reserved for the decided non-visual changes thread, noted in PR #1865. D-615 is reserved for the decided non-visual changes thread, noted in PR #1865. D-616 is reserved for the decided non-visual changes thread, noted in PR #1865. D-617 is reserved for the decided non-visual changes thread, noted in PR #1865. D-618 is reserved for the decided non-visual changes thread, noted in PR #1865. D-619 is reserved for the decided non-visual changes thread, noted in PR #1865. D-620 is reserved for the decided non-visual changes thread, noted in PR #1865. D-621 is reserved for the decided non-visual changes thread, noted in PR #1865. D-622 is reserved for the decided non-visual changes thread, noted in PR #1865. D-623 is reserved for the decided non-visual changes thread, noted in PR #1865. D-624 is reserved for the decided non-visual changes thread, noted in PR #1865. D-625 is reserved for the decided non-visual changes thread, noted in PR #1865. D-626 is reserved for the decided non-visual changes thread, noted in PR #1865. D-627 is reserved for the decided non-visual changes thread, noted in PR #1865. D-628 is reserved for the decided non-visual changes thread, noted in PR #1865. D-629 is reserved for the decided non-visual changes thread, noted in PR #1865. D-630 is reserved for the decided non-visual changes thread, noted in PR #1865. D-631 is reserved for the decided non-visual changes thread, noted in PR #1865. D-632 is reserved for the decided non-visual changes thread, noted in PR #1865. D-633 is reserved for the decided non-visual changes thread, noted in PR #1865. D-634 is reserved for the decided non-visual changes thread, noted in PR #1865. D-635 is reserved for the decided non-visual changes thread, noted in PR #1865. D-636 is reserved for the decided non-visual changes thread, noted in PR #1865. D-637 is reserved for the decided non-visual changes thread, noted in PR #1865. D-638 is reserved for the decided non-visual changes thread, noted in PR #1865. D-639 is reserved for the decided non-visual changes thread, noted in PR #1865.

## D-540. Clinical sitting answered, and the clinical pictures approved, as one held update (26 December 2026)

- **Date:** 26 December 2026, 5:28 pm AWST (09:28 UTC), clinical sitting answers in the project chat, ending "Confirm"; the pictures were answered by 6:46 pm AWST (10:46 UTC) with "Confirmed". **Decided by:** Josh.
- **Decision:**
  1. All 66 sitting answers follow the recommendation. They go in one held update that Josh sees and signs off before it merges (question 1). The rulings are D-541 to D-555.
  2. Of the 54 clinical picture sets, 48 are yes, five are yes with a change and one is no. Accept and Decline stay where they are (set ward-ward-accept-place).
  3. The five changes: "Accepted, bed not pulled" leaves Act now in the bell and on Home and keeps a plain ring; on Waiting, pale red marks only people with something due or overdue; on the transport list, the "Delayed" label and the late figure are red; the urgent flag in the ED statistics table uses the amber mark.
  4. Asking a ward that is not on the authorised register for an involuntary person needs a chosen reason. It stays off until real data is used (D-313 item 1), so D-209 item 9 still holds in the demo.
- **Why:** it asks for no judgement that Josh has not made, and he still sees the words before anything goes live.
- **Boundary:** no merge, release or real data is approved by this entry. Synthetic data only.
- **Built:** Built in the held clinical PR, waiting for Josh's sign-off.

## D-541. Say exactly what is known, with its source and date (26 December 2026)

- **Date:** 26 December 2026, 5:28 pm AWST (09:28 UTC), clinical sitting answers in the project chat, ending "Confirm" (questions 2 and 3). **Decided by:** Josh.
- **Decision:**
  1. A fact nobody recorded and a fact recorded as none never look the same: "Not recorded", "None ticked on the referral" or "No known risks". A legal line with no order reads "No current order recorded".
  2. The patient page shows risk and legal status from the triage and the referral, each with its source and date, such as "From triage, 22 Dec". Staff can open the signed triage to read it.
- **Why:** a false all clear is worse than an extra grey line, and the date lets staff judge whether an old flag still applies.
- **Boundary:** settles D-186 item 2 ("None recorded") in favour of D-332 item 4. It widens an unnumbered build rule that risk came only from the referral the bed move names.
- **Built:** Built in the held clinical PR, waiting for Josh's sign-off.

## D-542. What staff see before they send or accept, and after (26 December 2026)

- **Date:** 26 December 2026, 5:28 pm AWST (09:28 UTC), clinical sitting answers in the project chat, ending "Confirm" (questions 4 to 6). **Decided by:** Josh.
- **Decision:**
  1. Risk, legal status, observation level, clearance and date of birth show on referral cards, arrival rows and the last step before sending, choosing a ward or accepting. Where a form is chosen again, the referral's form shows beside it.
  2. After accepting, the ward can open the whole referral in one card from its arrivals. It holds only what is already recorded, and no new questions are asked.
  3. If legal status, risk, observation level, clearance or urgency changes after acceptance, the ward's row says "Changed since you accepted". The acceptance stands.
- **Why:** a yes should be given with the main facts in view.
- **Boundary:** adds to D-187, D-140, D-305 and D-375. No medicines or allergy box is added (S6 is not built); Josh may revisit allergies first.
- **Built:** Built in the held clinical PR, waiting for Josh's sign-off.

## D-543. Handover names everyone who needs watching, and seclusion in use is visible (26 December 2026)

- **Date:** 26 December 2026, 5:28 pm AWST (09:28 UTC), clinical sitting answers in the project chat, ending "Confirm" (questions 7 and 8). **Decided by:** Josh.
- **Decision:**
  1. Handover opens with a named group: absent, late from leave, away at an ED, on constant observation, or on a form past its typed end time. Lists and prints carry the same facts. The downtime pack gains phone numbers and space to write.
  2. Seclusion or restraint in use shows on the bed, the patient page and Handover, with its start time. Prints carry it too.
- **Why:** a missing person should never be absent from handover, and the next shift needs to know what is in use.
- **Boundary:** widens who sees seclusion under D-72 item 6, which stays an operational view. The phone numbers are samples. Local privacy policy on names, legal status and seclusion on paper has not been checked.
- **Built:** Built in the held clinical PR, waiting for Josh's sign-off.

## D-544. Form end times: warn everywhere, and one sentence once passed (26 December 2026)

- **Date:** 26 December 2026, 5:28 pm AWST (09:28 UTC), clinical sitting answers in the project chat, ending "Confirm" (questions 9 and 10). **Decided by:** Josh.
- **Decision:**
  1. The signed warnings at 3 hours and 1 hour before a typed end time show on every screen that lists the person. A community team's own list also marks a community treatment order near its typed end.
  2. Once the time passes, every screen says "Recorded end time passed. Check the paper form." The form stays current until a person records that it ended. An earlier form keeps its own line, and a date in the past asks "Check the date".
- **Why:** people in ED are watched from pages that were silent, and a typing error must never make someone look free of a form.
- **Boundary:** extends D-24, D-210 and D-332 and keeps D-176 item 1. No Mental Health Act time is worked out (D-70), and the app never says the form is still legally valid.
- **Built:** Built in the held clinical PR, waiting for Josh's sign-off.

## D-545. Correct a legal or seclusion entry, and enter a real time late (26 December 2026)

- **Date:** 26 December 2026, 5:28 pm AWST (09:28 UTC), clinical sitting answers in the project chat, ending "Confirm" (questions 11 and 12). **Decided by:** Josh.
- **Decision:**
  1. After the five-minute Undo, the desk that recorded a legal or seclusion entry, or the coordinator, may correct it with a reason chosen from a list. The old entry stays visible, marked Corrected.
  2. Staff may enter the real time of a legal or leave event at any time, with the day beside it. More than 24 hours late needs a reason from a list. Discharge and check-in accept a late real time too (D-521 item 4).
- **Why:** a true late time is better than a false exact one, and the desk that made the entry knows what was wrong.
- **Boundary:** adds to D-421 and D-339. A correction cannot bring back a bed search or a bed that a wrong outcome already closed or released; staff start again.
- **Built:** Built in the held clinical PR, waiting for Josh's sign-off.

## D-546. Who stays listed until a person closes them (26 December 2026)

- **Date:** 26 December 2026, 5:28 pm AWST (09:28 UTC), clinical sitting answers in the project chat, ending "Confirm" (questions 13 and 14). **Decided by:** Josh.
- **Decision:**
  1. Four groups stay on a named list until a person closes them: people every ward declined, people lost on the way to a ward, and people still in ED after "No treatment order made" or after a community order. People already collected move to the foot of the ED board as "Left, on the way" and are not counted as waiting.
  2. People accepted with no bed pulled are counted everywhere and named on the three pages D-420 names. The pages that lagged now follow it.
- **Why:** someone still in the building should not vanish because of a form outcome. A longer list is the safer mistake.
- **Boundary:** D-420 stands. The printed downtime pack also lists these people, marked "bed not pulled" (N-06, D-560).
- **Built:** Built in the held clinical PR, waiting for Josh's sign-off.

## D-547. Waits are never red (26 December 2026)

- **Date:** 26 December 2026, 5:28 pm AWST (09:28 UTC), clinical sitting answers in the project chat, ending "Confirm" (questions 15 and 16). **Decided by:** Josh.
- **Decision:**
  1. A wait is bold, plain and longest first, with its clock named, on every screen. Red is kept for something due or overdue. The ED board's red at 24 hours and the red at 48 hours both go.
  2. "Accepted, bed not pulled" is neutral everywhere and sends no phone alert. It is still counted and listed, and the separate alert for a late pull stays.
- **Why:** red should mean act now. The cost, which Josh accepted, is that ED loses its red at the 24 hour target.
- **Boundary:** applies D-306 and D-437 everywhere and ends the exception in D-450 item 2. Colour only: no value, count or order changes. The picture answers in D-540 say the same.
- **Built:** Built in the held clinical PR, waiting for Josh's sign-off.

## D-548. One owner for each alert, and the bell counts what that desk owns (26 December 2026)

- **Date:** 26 December 2026, 5:28 pm AWST (09:28 UTC), clinical sitting answers in the project chat, ending "Confirm" (questions 17 and 18); then 6:52 pm AWST (10:52 UTC), "Approve all as drafted" on a decision card, for the table, the reason lists, the older adult markers and the sample details. **Decided by:** Josh.
- **Decision:**
  1. Each kind of alert has one owner, and each person one row. The bell on each desk counts the alerts that desk owns.
  2. **Bed coordinator:** no ward asked, no ward suits, every ward declined, ward closed, duplicate request, accepted but not pulled, pull expired, job diverted.
  3. **The ward asked:** a ward has not answered, from 2 to 4 hours. After 4 hours it is the bed coordinator's. The wait is treated the same whoever asked.
  4. **The ED or ward sending the person:** transport not booked, or no crew accepted. **Transport officer:** a crew has the job and is late, or has no arrival time.
  5. **The ED or ward where the person is now** (the sender, while travelling): a legal form near or past its typed end.
  6. **Nurse in charge of that ward:** absent, late from leave, bed review during absence, planned arrival not recorded, carer or advocate not told.
  7. The reason lists are fixed choices, never typed, and are kept in `ward-clinical-reasons.ts`.
- **Why:** an alert is useful only to someone who can act on it.
- **Boundary:** sets the owner and timing of "No reply from <ward>", not its colour, so that row stays amber (waiting); a build that had made it red was put back on 31 December 2026 and the colour is on the sign-off list. Builds on D-57 and changes what other desks see under D-61 and D-62. The coordinator still sees every alert, and an alert with no known owner is the coordinator's. Reasons for a ward off the authorised register (D-540) were drafted after the card and are on the sign-off list.
- **Built:** Built in the held clinical PR, waiting for Josh's sign-off.

## D-549. Amber rows for three kinds of stuck person (26 December 2026)

- **Date:** 26 December 2026, 5:28 pm AWST (09:28 UTC), clinical sitting answers in the project chat, ending "Confirm" (question 19). **Decided by:** Josh.
- **Decision:** Alerts shows an amber row, with name, tier and wait, to the coordinator and the ED for the three gaps: no ward asked yet or every ward declined, no crew accepted, and no arrival time. No phone alert is sent. There is no row for every waiting person.
- **Why:** it closes the gaps without phone noise.
- **Boundary:** a narrow exception to D-333 item 1, which stands. So "No eligible bed" (no ward suits) stays a red act-now row with a phone alert. "Multiple destinations declined" is amber with no phone alert (D-562 item 3). If the list gets crowded, the fallback is words on existing rows only. The transport step lists are now one shared list (MR-17, closed under D-563).
- **Built:** Built in the held clinical PR, waiting for Josh's sign-off.

## D-550. "Discharges today" counts people due today only (26 December 2026)

- **Date:** 26 December 2026, 5:28 pm AWST (09:28 UTC), clinical sitting answers in the project chat, ending "Confirm" (question 20). **Decided by:** Josh.
- **Decision:** Overdue, held up and tomorrow each get their own number. A move to another ward counts as left, not discharged.
- **Why:** the label and the number should mean the same thing.
- **Boundary:** follows D-220 item 5. It replaces a code note from 30 August that counted tomorrow. The morning figure drops, so staff need one line of explanation. N-03, N-04, N-18, N-21, N-22 and REG-134 apply the same rule (D-560).
- **Built:** Built in the held clinical PR, waiting for Josh's sign-off.

## D-551. Leave: no bed advice for a missing person, a check-by time, and authority on the record (26 December 2026)

- **Date:** 26 December 2026, 5:28 pm AWST (09:28 UTC), clinical sitting answers in the project chat, ending "Confirm" (questions 21 to 23). **Decided by:** Josh.
- **Decision:**
  1. The app stops suggesting that a bed be opened when the person is absent or late back. The signed 4 hour bed review stays. "Review leave bed warnings" moves to the Leave page and skips these people.
  2. Leave may start with no known return time if staff give a "check by" time. The late warning runs from it.
  3. The psychiatrist's authority and "Carer told" show on the leave record only, not on lists.
- **Why:** the app should not appear to give away a missing person's bed, and a guessed time is worse than an honest check.
- **Boundary:** narrows D-23, extends D-179 and adds to D-352.
- **Built:** Built in the held clinical PR, waiting for Josh's sign-off.

## D-552. Discharge reminder, phone follow-up and community opening hours (26 December 2026)

- **Date:** 26 December 2026, 5:28 pm AWST (09:28 UTC), clinical sitting answers in the project chat, ending "Confirm" (questions 24 to 26). **Decided by:** Josh.
- **Decision:**
  1. On the last day only, the reminder before a discharge names the open jobs and any review due before leaving. It blocks nothing (D-333).
  2. "Spoke by phone" is its own follow-up answer and clears the person from due.
  3. A community team's reply clock counts open hours only. An urgent referral shows when the team opens, such as "Team closed until 8 am".
- **Why:** national and WA follow-up measures count phone contact, and a late mark overnight helps nobody when a team is closed.
- **Boundary:** the one-tap rule in D-451 stays. No team's real hours or public holidays are held, so until they are entered each clock runs as before.
- **Built:** Built in the held clinical PR, waiting for Josh's sign-off.

## D-553. Where the app stops, warns or reminds (26 December 2026)

- **Date:** 26 December 2026, 5:28 pm AWST (09:28 UTC), clinical sitting answers in the project chat, ending "Confirm" (question 27). **Decided by:** Josh.
- **Decision:**
  1. **Warn, with a chosen reason:** pulling a bed while ED records "Not medically cleared"; referring to a ward for the other sex; a youth unit for an older adult.
  2. **Remind only:** a locked ward for a voluntary person (D-228 stands); collection when form times are blank or uploads are missing. A missing order still needs a reason.
  3. **Stop:** an involuntary person going home with no paper recorded; starting leave while seclusion is recorded as in use; group discharge sign-off for someone on leave, past their date or with unmet criteria. Each can still be signed alone.
  4. A stop applies to starting the step now. If the person has already left, the app accepts the record with a reason.
- **Why:** a stop is kept for records that cannot both be true or that need individual thought.
- **Boundary:** the first stop is a deliberate exception to D-186 item 5 ("warnings, never blocks"), for that case only. The group stop narrows D-333 item 3. D-211 is unchanged. Local youth age limits were not checked.
- **Built:** Built in the held clinical PR, waiting for Josh's sign-off.

## D-554. Quick answers from the sitting, including the two first left to discuss (26 December 2026)

- **Date:** 26 December 2026, 5:28 pm AWST (09:28 UTC), clinical sitting answers in the project chat, ending "Confirm" (question 28); 6:50 pm AWST (10:50 UTC), "I accept", for 28f and 28n. **Decided by:** Josh.
- **Decision:**
  1. **Yes:** Decisions lists people on leave, not back and absent, so the Full bed list card goes; "Age not known"; a name and date of birth check before adding a patient; who examined (role) and when; "In department" counts from arrival (D-296); where the person and family want to be; past absences without leave, with small counts hidden; who was told, as buttons; no age band question, and region only for a Form 1A (D-294); two Help guides; transport booking fills in legal status from the record, with Change.
  2. **28f, older adult markers:** read as yes to four markers: falls risk, cognitive impairment, needs help to move, guardian appointed.
  3. **28n, medical clearance:** read as yes, the six items are the agreed list. No item is a ground for refusal.
  4. **No:** recording that a waiting person or family was updated in ED (28h), recording that a discharge happened to free a bed (28i), and seclusion and restraint by month (28j; D-72 stands). These are not built.
- **Why:** each closes a small gap with little extra asked of staff.
- **Boundary:** transport legal status follows D-436 item 4 over D-309. "I accept" also covered 29k, which stays open (D-555). The readings of 28f and 28n are on the sign-off list.
- **Built:** Built in the held clinical PR, waiting for Josh's sign-off.

## D-555. Values signed, changed or left unsigned at the sitting (26 December 2026)

- **Date:** 26 December 2026, 5:28 pm AWST (09:28 UTC), clinical sitting answers in the project chat, ending "Confirm" (question 29). **Decided by:** Josh.
- **Decision:**
  1. **Signed as is, for the prototype:** triage follow-up and risk review choices (24 hours, 72 hours, 7 days); leave paper prompt after 3 days; transport asked again after a 90 minute estimate and marked late at 10 minutes; a red alert snoozed for up to 1 hour; the three forecast alerts; "Handover due" at 15 minutes; access granted for 90 days. The access period must be reviewed before any real data.
  2. **Added to the list, still unsigned:** the time limits missing from [clinical values](clinical-values.md).
  3. **Changed:** a carer or advocacy notice stays listed until someone marks it done or not needed, so the 72 hour limit goes. D-34 stays, with a person confirming, and reads "Cancel the bed allocation". A referral with only the bed request ticked reads "Involuntary bed requested".
  4. **Sample data:** Keira gains a Form 3A between her 1A and 3B. Calder gains a review time, a ward asked and a reason. These close D-209 items 2 and 1.
  5. **Left unsigned:** the frequent presenter tag (29c) and the November clinical fixes as they now appear (29p).
- **Why:** the sitting asked for each value one by one.
- **Boundary:** **still open, not built:** 29k, when a transport order is needed. Someone who knows the Act must confirm it first. D-209 item 10 and its "rule not signed" label stay. None of the signed values was checked against a guideline.
- **Built:** Built in the held clinical PR, waiting for Josh's sign-off.

## D-556. "No treatment order made", and the fuller under-18 notice (26 December 2026)

- **Date:** 26 December 2026, "I approve all" to the review of the November clinical changes, in the project chat. **Decided by:** Josh.
- **Decision:**
  1. The examination outcome reads "No treatment order made". This replaces the wording in D-170 item 3.
  2. The notice for a person under 18 on an adult ward now reads: "Under 18 on an adult ward. Check the Mental Health Act 2014 requirements for a child on an adult ward, including giving the parent or guardian a written report and notifying the Chief Psychiatrist."
  3. After "No treatment order made", the bed search stays open until staff record "Going ahead as voluntary" or "Not going ahead". Only "Not going ahead" ends it, gives back any bed and tells the wards asked and the transport officer (recorded 31 December 2026 from the handover, as built).
- **Why:** the first says what was decided, and the second names both duties.
- **Boundary:** someone who knows the Act should check both before real use. The notice quotes no section number or time limit and blocks nothing.
- **Built:** Built in the held clinical PR, waiting for Josh's sign-off.

## D-557. Clinical answers 1 to 7 from the questions page (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), "As recommended" on the questions page. **Decided by:** Josh.
- **Decision:**
  1. Referrals shows a separate "Ward answers overdue" figure that names Tier 1. The order stays longest wait first (REG-13).
  2. On Waiting, someone with no ED arrival time goes at the top, marked "Arrival time not recorded" (R2-10-04).
  3. Capacity says "Adult · open and locked beds" in place of "Adult · Mixed" (FE-63).
  4. An out-of-area placement records one of four reasons: no local bed, needed a specialist unit, person or family chose it, not recorded (R2-39-03).
  5. A pilot reports the four agreed measures plus readmission within 28 days and delayed discharge days. A comparison ward is chosen when a pilot is planned (R2-39-04).
  6. The executive weekly report shows readmissions and delayed days by reason, still hiding small numbers (R2-40-01).
  7. "CTO" finds Form 5A and "ITO" finds Form 6A. "Sectioned" finds nothing. The six missing form numbers are added (R2-30-8).
- **Why:** each lets staff see something that was missing or misread.
- **Boundary:** the four reasons and the form matches are drafts on the sign-off list. The out-of-area reason cannot be used until travel times are checked, because the list stays empty (D-193).
- **Built:** Built in the held clinical PR, waiting for Josh's sign-off.

## D-558. Answers 94 to 98 from the questions page (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), "As recommended" on the questions page. **Decided by:** Josh.
- **Decision:**
  1. (Answer 94) Leave can return on any date. The quick choices stay and "Another date" is added (R2-46-13; D-365: leave is never capped).
  2. (Answer 95) The old "Not recorded" message clears once the same form saves for the same patient (R2-11-6).
  3. (Answer 96) The leave row has "Record return" and says "Due back from leave" (FE-28).
  4. (Answer 97) The bed page has "Confirm discharge date" beside "Not yet confirmed" (FE-30).
  5. (Answer 98) When transport is cancelled, ED sees "Transport cancelled, record a new booking" with the usual booking alert (PJ-04).
- **Why:** each puts the next step where the person already is.
- **Boundary:** no value changes.
- **Built:** Built in the held clinical PR, waiting for Josh's sign-off.

## D-559. Clinical removals and repeats: SA-01, SA-16 and SA-21 to SA-27 (26 December 2026)

- **Date:** 26 December 2026, 1:30 am and 4:50 pm AWST (25 December, 17:30 UTC, and 08:50 UTC), decision cards in the remove or merge thread. Josh approved drafting them as one held change, with each item for his sign-off. **Decided by:** Josh.
- **Decision:**
  1. SA-01: one Before handover list, on Decisions (D-554). SA-16: the site bed manager's second seclusion screen goes, and that desk opens the shared one, read only.
  2. SA-21: legal form times stop asking age band, and ask region only for a Form 1A. SA-22: the absence card stops saying "Last seen: Not recorded" as fixed text. SA-23: "Carer told" shows on the leave record.
  3. SA-24: a late acceptance raises one alert, not two. SA-25: the leave bed warning button leaves the person's page. SA-26: a referral card gives legal status and observation level once. SA-27: a passed discharge date no longer reads "Nothing due now".
- **Why:** repeats that disagree, and fixed text that looks like a finding, can mislead.
- **Boundary:** no recorded fact is removed.
- **Built:** Built in the held clinical PR, waiting for Josh's sign-off.

## D-560. Other clinical faults fixed in the same update (26 December 2026)

- **Date:** 26 December 2026, 7:15 pm AWST (11:15 UTC), "Fix everything", in the project chat, within the rulings above and the earlier ones named here. **Decided by:** Josh.
- **Decision:**
  1. **Bed pull:** the pull sheet no longer opens with "No form" chosen when the referral names one. This restores D-188.
  2. **Counts of today and leaving:** N-03, N-04, N-18, N-21, N-22, REG-134. A held-up person is left out of "expected to leave today" and shown beside it.
  3. **Clocks and order:** N-09 (each wait names its clock), N-10 (the ED clock stops when the person leaves), REG-85 (most overdue job first).
  4. **Accepted people:** FE-65, FE-27, REG-153, N-06, REG-29. **Wards and referrals:** PJ-07, RR-03, PJ-13, R2-7-05, R2-13-14, N-11 and N-12.
  5. **Bell and Alerts:** REG-277 and REG-7 (forms near or past their end), REG-31 (late morning numbers), BL-31 (the 7 day discharge prompt).
- **Why:** Josh asked for every listed issue to be fixed. These touch clinical facts, so they wait for the same sign-off.
- **Boundary:** the choices made are on the sign-off list. No signed value changes.
- **Built:** Built in the held clinical PR, waiting for Josh's sign-off.

## D-561. Not back from leave for a voluntary patient, on every screen (26 December 2026)

- **Ruling:** a person recorded Voluntary who is away without leave reads "Not back from leave", in amber, on every screen. "Absent without leave", in red, is kept for a person on an order. This carries D-493 item 1 to the screens that still used the stronger words, and changes the words in D-115 items 4 and 5 and in D-263.
- **Limits:** only a recorded Voluntary counts. An unknown status, or a booking that says anything else, keeps the stronger words (D-332). The missing person steps are the same for both, and nobody away leaves a list.
- **Counts:** a count headed "Absent without leave" becomes two counts, so the two together still cover everyone away. The two counts and the exact words are on the sign-off list and are not signed until Josh signs that list.
- **Authority:** Josh, 26 December 2026, 17:28 UTC, "Yes to all recommendations", message cmsg_014y46YtirVLJ8coHHtK5JdpVswZmvC8R8D6Vhfx8Co7HX.
- **Built in:** the held clinical update.

## D-562. Answers to the 15 clinical questions, and transport knows who it collects (31 December 2026)

- **Date:** 31 December 2026, 11:48 UTC (7:48 pm AWST), project chat, replying to the 15 numbered recommendations: "Yes to all recommendations except for 13, ensure that transport know who they are picking up In advanced. Dont be too restrictive!" **Decided by:** Josh.
- **Decision:**
  1. "No reply from <ward>" is amber (waiting). It needs chasing but is not an emergency (R2-12-06).
  2. A referral sent straight from an ED or community team that every ward has declined, with no bed journey, raises an amber row for the bed coordinator, with no phone alert, as the D-549 stuck rows (R2-7-07).
  3. Act now rows are red only when something is overdue, due now (within the Settings urgent window) or no ward suits ("No eligible bed", D-333). Waits stay plain (D-547), accepted patients neutral, and every other Act now row amber. "Multiple destinations declined" is amber with no phone alert (D-549). Wording, counts and order are unchanged (F64).
  4. A patient past their tier's target time is amber, with words, on Home and the ED board alike (RR-01).
  5. The site bed manager's bell counts bed problems at their own hospital, view only, with no phone alerts (R2-7-13, R2-12-01, MR-23).
  6. A person whose age is not known can be booked and accepted, with a "Check age" warning. No ward fails on age alone (R2-26-3, RR-25).
  7. A ward placing a referred patient straight into a bed counts as accepting the referral. It asks once and can be undone (F70).
  8. A ward off the authorised register for an involuntary patient warns only in the demo. Once real data is used a chosen reason is required (P6, D-540 item 4, D-553).
  9. A ward to ward transfer shows the legal form on record and asks staff to confirm it, instead of asking for it again.
  10. An ED patient with no referral time goes to the top of their tier, marked "Time not recorded".
  11. The printed handover pack leaves out the free-text story and the working diagnosis (R2-13-10).
  12. Patient History shows only the current gender answer (R2-37-4).
  13. Changed from the recommendation: transport knows who it is collecting as soon as it has the job, and the identity check can be ticked at any point before collection, not only from "Ready to move" (DA-092).
  14. "Spoke by phone" and the 7-day follow-up go on the community team's live page; the old Midland demo screen was removed (D-686; FE-17, FR-09, R2-28-04).
  15. The community referral form's hospital location question is the general thread's (not clinical).
- **Steer:** "Dont be too restrictive": where no ruling settles it, a reminder or warning is preferred to a block. The stops already ruled in D-553 stay.
- **Also:** the late morning numbers row (REG-31) is a bell row only and sends no phone alert, as recommended on the sign-off page (D-563).
- **Boundary:** answers questions put to Josh; changes the colours in D-549's boundary note for "Multiple destinations declined" and DA-092's earlier build. Synthetic data only.
- **Built in:** the held clinical update.

## D-563. Clinical sign-off of the held clinical update, as recommended (31 December 2026)

- **Date:** 31 December 2026, 12:13 UTC (8:13 pm AWST), project chat: "Go ahead and sign off according to your recommendations for all of them", replying to the 208-item clinical sign-off list. **Decided by:** Josh.
- **Decision:** the 208 clinical items are signed off as the page recommends, for the prototype with synthetic data. 164 as built; 19 with the change in D-562; 24 once their stated gap is closed. BL-34 (when a transport order is needed) stays open until someone who knows the Mental Health Act checks it. The RR-27 limits, and questions 29c and 29p, stay unsigned. Question 29k is not built.
- **Reference:** the exact page Josh signed is kept in the project files at `clinical-signoff-31-dec/index.html` (claude.ai artifact QDVuxAFHmm1PH1PH33Qq9u).
- **Boundary:** covers what that page says. The update merges only once the 19 changes and 24 gaps are in, an independent review has checked the build against the page item by item, and every check passes. Anything that differs goes back to Josh first. Not approval for real patients.
- **Built in:** the held clinical update.

## D-564. Late entries keep the 24-hour limit, phone limits rise slightly, ED header follows (31 December 2026)

- **Date:** 31 December 2026, 13:23 UTC (9:23 pm AWST), project chat: "yes to both", replying to two recommendations on the held clinical update. **Decided by:** Josh.
- **Decision:**
  1. A late discharge or check-in can still only be entered up to 24 hours back, unless an outage was recorded (D-545, D-521 item 4). After a day, the bed may already have gone to someone else. Legal, leave and seclusion entries still accept any past time, with a reason after 24 hours. This changes R2-50-06 on the signed page (D-563).
  2. A phone screen still over its download limit after a trim may have its limit raised by the smallest amount needed, up to 5% per screen. Anything more goes back to Josh first.
  3. The clinical update goes live with REG-141 partly done. People who have left sit last on the ED board, as signed. The first patient row on short laptop screens and at 200% zoom follows separately, as a compact ED header that Josh sees as a picture first (13:55 UTC, "yes i approve").
- **Boundary:** no other late-entry rule changes. The raised limits can be lowered again later.
- **Built in:** the held clinical update.

## D-565. The clinical update goes live with two follow-ups (31 December 2026)

- **Date:** 31 December 2026, 14:38 UTC (10:38 pm AWST), project chat: "Yes to all your recommendations". **Decided by:** Josh.
- **Decision:**
  1. The held clinical update goes live with one check-in route still to fix (MR-21): confirming a hospital-system arrival in Tools, with no bed pulled, now asks which bed in the follow-up.
  2. The compact ED board header for short screens (REG-141) is approved as pictured.
- **Boundary:** no other clinical change.
- **Built in:** the follow-up after the clinical update.

## D-566. Remaining clinical time limits signed, and community referrals late by the reply limit (1 January 2027)

- **Date:** 1 January 2027, 15:48 UTC (11:48 pm AWST), project chat: "I approve all your recommendations", replying to the ten-item clinical time limits page. **Decided by:** Josh.
- **Decision:**
  1. Ten limits are signed for the prototype as they stand: the amber tier warning (1 hour before, or halfway), first contact within 24 hours, 72 hours and 7 days as community Tiers 1, 2 and 3 (already confirmed in D-122), the three length of stay bands, the 28 day recent discharge choice, the 30 day past absences count, and "Date moved" from 2 moves.
  2. The register's "Date moved" entry no longer says "marked for consultant review", because no screen says that.
  3. Two register entries no screen reads are removed: bed pull amber at 1 hour (the app follows the signed urgent warning in Settings, D-210) and community client not seen after 28 days (its screen was removed, D-686).
  4. The frequent presenter tag, 4 ED presentations in 12 months, stays unsigned (D-176, D-555).
  5. A referral that asks only community teams is overdue by the community reply limit in Settings (2 hours by default, open hours only once a team's hours are entered, D-552), never by the ward tier limits. Before this, one asking for first contact within 24 hours read overdue after 1 hour.
  6. The November clinical fixes are accepted as they are, which closes 29p and BL-03. Item 10 of the page lists the smaller ones beyond the 12 approved on 26 December.
- **Why:** the tier limits were written for how fast a ward answers. A community tier says how soon first contact is wanted.
- **Boundary:** a referral that also asks a ward or an ED keeps its tier limit for the coordinator and the ward. The community team, which is never told a ward was asked too, reads its own reply limit. Any referral unanswered for 72 hours still reads "Needs a decision" (D-338). Transport paperwork (BL-34) stays open. Synthetic data only; not approval for real patients (D-54).
- **Built in:** the held clinical limits PR. Settles the RR-27 limits D-563 left unsigned.

## D-567. Sending wards see when a community answer is due, and never overdue once answered (2 January 2027)

- **Date:** 1 January 2027, 17:57 UTC (1:57 am AWST, 2 January), project chat: "Ok sure", replying to the offer to fix both faults in one small update held for sign-off. **Decided by:** Josh, to build it.
- **Clinical sign-off:** Josh, 2 January 2027, 00:09 UTC (8:09 am AWST), decision card "Sign off the three overdue and due time fixes for sending wards?", answered "Yes, sign off and go live".
- **Decision:**
  1. A referral the sending ward or its site has been told was declined, accepted, withdrawn or closed is never shown there as overdue or as needing a decision.
  2. The sending ward and its site are sent the time a community answer is due wherever they cannot work it out: once any community team's opening hours are entered, and for a community referral an ED sent on, which carries no form. They then read due and overdue at the same moments as the coordinator. Before this, the site judged one an ED sent on by the ward tier limit.
  3. Past a limit counted in open hours, they read "overdue" with no figure, because they are not told how many open hours have gone.
- **Why:** the sending ward's copy leaves out who was asked and what they said (FD-23), so the app could not tell an answered referral from an open one, or whose hours applied.
- **Boundary:** the sending desk is sent a time and whether open hours count, so it can tell a community team was asked, but never the team's name or its hours. Someone who knows the teams' hours could sometimes guess the team from the time. The coordinator's view is unchanged: a referral every ward declined stays on the coordinator's list until it is placed or closed (R-BEDS-13). Limits are unchanged from D-566. Synthetic data only.
- **Built in:** PR #1900.

## D-568. Clinical fixes from the 2 January audit (2 January 2027)

- **Date:** 2 January 2027, 12:59 UTC (8:59 pm AWST), decision card "Fix all, as recommended". **Decided by:** Josh, to build it.
- **Clinical sign-off:** given by Josh, 2 January 2027, 17:22 UTC (3 January, 1:22 am AWST), decision card `cmsg_014y46YtirVLJ8coHHtK5JdpG7i8tHwpK1gW5UeqKqz2eF`: "Yes, I sign off all 13", on the before and after page https://claude.ai/artifact/BgGYyN1zWt6XKFLCezaKJy.
- **Decision** (audit fault number first):
  1. (2) A community team that sees dates only cannot change the hearing, care plan, triage or cultural support.
  2. (4) Anyone whose trip stops stays on Waiting, whatever the reason, until someone records where they are. Releasing the bed no longer drops them, and no second trip can start from a ward they have left. Widens D-546.
  3. (7) A sending ward's absence is told to the crew and the receiving ward and shown on the job. Collected asks first and never blocks. The mark goes once the person is collected.
  4. (9) A Form 4A at arrival shows its typed end time. The ward TV counts it in "forms ending soon" when it is inside the soon warning, whatever its colour (D-210 item 3).
  5. (10) The bed panel warns when the patient record and the stay hold different legal statuses.
  6. (12) The downtime pack keeps absent people on Legal forms, with typed end times.
  7. (13) The ward TV shows the risks marked in the signed triage, in the patient page's words, with the triage date.
  8. (14) Seclusion cannot start while the person is on leave or absent.
  9. (15) "No treatment order made" with a bed still pulled alerts the coordinator and is marked on the arrival cards.
  10. (16) An examination names who examined and when, never "Reviewed by psychiatry", and cannot be later than its outcome.
  11. (17) An absence straight from the ward never reads as leave.
  12. (18) Triage signed, and seclusion or restraint started and ended, each give one line in Recent changes and History.
  13. (52) A seclusion entry cannot overlap one already recorded.
- **Why:** each left staff with a missing, wrong or contradictory clinical fact.
- **Boundary:** no clinical limit changes. Synthetic data only.

## D-569. Clinical leftovers from the 2 January audit (3 January 2027)

- **Date:** 2 January 2027, 17:20 UTC (1:20 am AWST, 3 January), project chat, `cmsg_014y46YtirVLJ8coHHtK5JdpWZEwyqGSyD6scGPVBYnLxo`: "Finish and fix everything here", on the leftovers listed on D-568's sign-off page. That message is not clinical sign-off. **Decided by:** awaiting Josh's clinical sign-off; nothing here goes live before it.
- **Proposed:**
  1. The ED clinical TV shows the last signed triage's risks beside the referral's, with source and day, as the ward TV does (D-568).
  2. The ED clinical TV says who examined the person ("Examined by a medical practitioner"), or "Examination recorded" when nobody said, never "Psychiatry reviewed" for every examination.
  3. The downtime pack prints the last signed triage's risks beside the referral's, each with its source and day.
  4. The ward's full bed list marks "Statuses differ" when the patient record and this stay each hold a legal status and they differ.
  5. Seclusion or restraint cannot start at a time after the person left for an emergency department, as D-553 item 3 says for leave. A late record of one that started before they left is still taken.
  6. A community team that sees an inpatient as ward and dates only cannot end their community treatment order, which that team is not shown. It can still refer them.
- **Left as they are:** checking in someone marked absent shows the mark but asks no extra question; forms in their last hour stay out of the ward TV's "ending soon" count (D-210).
- **Boundary:** no clinical value, time limit or colour changes.

## D-600. ED, site and community desks see and act on all their own patients (26 December 2026)

- **Date:** 26 December 2026, 4:48 to 4:50 pm AWST (08:48 to 08:50 UTC), decision cards 11, 12 and 20 in the thread "Build master list of all issues". **Decided by:** Josh, the recommended option on each. Built on his "complete and build all of these live for me".
- **Decision:**
  1. A community team sees its own patients who are in hospital, with dates only: no ward, no clinical detail and no absence flag. This narrows the round 3 answer of "ward and dates only" and builds D-497 item 2.
  2. An ED sees every referral for a person in it, with or without a bed request, and its board count includes them. It can add a person already waiting there, with a typed arrival time.
  3. A site bed manager can close wards, save hold-ups and ask for a bed update at its own site only. The access check enforces the site.
  4. A person stays on a list until someone records the last step. A move to another ward with no arrival recorded stays listed as "No arrival recorded" until a person clears it. There is no time limit and no alert.
- **Boundary:** "lost on the way" and "No order made" wait for the clinical update. The recorded discharges figure still covers 7 days.

## D-601. Corrections after Undo, late times, outage catch-up and two desks saving at once (26 December 2026)

- **Date:** 26 December 2026, 4:48 to 4:50 pm AWST (08:48 to 08:50 UTC), decision cards 17, 18, 19 and 25. **Decided by:** Josh, the recommended option on each.
- **Decision:**
  1. The recording desk or the coordinator may correct a wrong name, date of birth or UMRN, and a departure recorded in error while the bed is still free. The earlier entry stays, marked Corrected.
  2. After a recorded outage, each transport step takes the real time it happened, and the box says the day. This completes D-339 item 3.
  3. A ward is caught up only when it has confirmed its beds and answered Entered or None for admissions, discharges, moves and bed changes. Every desk is told about the outage, and sign-out warns about packs not printed. This changes D-135 item 3 and D-142 items 1 and 5.
  4. When a colleague saves first, the form shows what is now recorded, when and by which role, and the save button reads Replace. A ward call is saved only to the referral that is ticked.
- **Boundary:** legal, seclusion, leave, exam outcome and incident times are not included. They wait for the clinical update. When the server is down there is still no print button; the printed pack is the fallback.

## D-602. Patient search either way round, and lists in date order that say how many show (26 December 2026)

- **Date:** 26 December 2026, 4:48 to 4:50 pm AWST (08:48 to 08:50 UTC), decision cards 27 and 28, and remove or merge question 9. **Decided by:** Josh, the recommended option on each.
- **Decision:**
  1. Patient search matches names in either order, the goes-by name and bed numbers. Results show the date of birth. Near spellings still find nothing.
  2. Discharges and the agenda open in date order, the most overdue first. Waits stay longest first. A shortened list says how many it shows, and never hides the longest wait or the most overdue person. This brings back the order line cut from Discharges on 30 October.
  3. The filters on Find that nothing on the page showed are removed.
- **Boundary:** the order of transport jobs has not changed. No list ranks patients or wards in a new way.

## D-603. A coordinator gives a reason for each record, and History shows the reasons (26 December 2026)

- **Date:** 26 December 2026, 4:48 to 4:50 pm AWST (08:48 to 08:50 UTC), decision cards 13, 14 and 29. **Decided by:** Josh, the recommended option on each.
- **Decision:**
  1. The reason a coordinator gives before opening a ward's patient (D-80 item 17) now covers every way into a patient record.
  2. History shows the reasons staff must give, in fixed words, and Governance lists refused saves for the coordinator.
  3. The first staff-friction ideas are built: the referrer is remembered, a bed can be "Closed for staffing", and a ward can answer "No change".
- **Boundary:** staff names wait until before real data, so "who else is in here" shows known accounts by role, never by name. Quick sign-in stays as it is (D-640). "Alternatives to admission" waits for a picture. Refusals kept across a restart need a database change and are not built.

## D-604. One person covering several desks, and forms that ask before typing is lost (26 December 2026)

- **Date:** 26 December 2026, 4:48 to 4:50 pm AWST (08:48 to 08:50 UTC), decision cards 26 and 30. **Decided by:** Josh, the recommended option on each.
- **Decision:**
  1. Someone holding several desks sees each desk's waiting work. A phone alert opens with "For" and the desk's name, and cover sends a message. This changes D-329 item 3 and the second line of D-339 item 1. The phone still buzzes for one desk only.
  2. Every form with typing asks before it closes. Tabs, filters and orders are kept on Back and on reload, and filters stay on for the shift.
- **Boundary:** bringing a form back after the 15-minute lock waits for the privacy check, so it is not built. New agency staff still get no access on night one.

## D-605. One set of ward labels, sounds and dead controls removed, and the rule book corrected (26 December 2026)

- **Date:** 26 December 2026, 4:48 to 4:50 pm AWST (08:48 to 08:50 UTC), decision cards 15, 23, 24 and 31, and remove or merge question 10. **Decided by:** Josh, the recommended option on each.
- **Decision:**
  1. Every ward list carries the same intake note, and Waiting shows five wards, then all.
  2. Ward home names who leaves tomorrow from midday, with the time and the jobs still open, as information only.
  3. Controls that did nothing are removed: the "Waiting on" column, the Live tally, the blank executive bars, the buzz sound (this changes D-257 item 1), and the unused Coding download, Add to My list and Record transport booking.
  4. The demo no longer stops at 1,000 saved lines (this changes D-162 item 3).
  5. The rule book follows D-218 and D-223: a page never says whose job something is. The status table above now shows which older rulings were changed.
- **Boundary:** the wording for Locked is signed separately. Who owns each open job waits for staff to correct the draft list.

## D-606. One clean-up of code no screen can reach (26 December 2026)

- **Date:** 26 December 2026, 1:30 am AWST (25 December, 17:30 UTC), remove or merge question 11. **Decided by:** Josh: yes, one clean-up, including the old mock-up files.
- **Decision:** remove code and styles that no screen can reach, and the old mock-up files. The two public mock-up pages stay.
- **Boundary:** nothing a person can see or do changes. Everything removed can be brought back from Git.

## D-607. The phone call button stays "Record a call" (26 December 2026)

- **Date:** 26 December 2026, 11:27 pm AWST (15:27 UTC), in the project chat. **Decided by:** Josh: "Yes approve your recommendation" (message `cmsg_014y46YtirVLJ8coHHtK5JdpBodLHgSUgS1mo6pketKjFz`).
- **Decision:** the button for noting a phone call stays "Record a call". This replaces "Log a call" in D-72 item 7.
- **Why:** the app and Help already say "Record a call", as every other button that keeps a fact does.
- **Boundary:** wording only. Nothing in the app changes.

## D-640. Quick unlock after the idle lock: passkey chosen, then left as it is (26 December 2026)

- **Date:** 26 December 2026, decision cards for FR-06 in the project chat. **Decided by:** Josh.
- **Decision:** Josh chose a passkey for quick unlock after the idle lock, then chose to leave the lock as it is until the sign-in service's passkeys are safer.
- **Why:** Supabase does not enforce the PIN or fingerprint check (supabase/auth issue 2907), and a passkey sign-in would restart the 12-hour limit in our code.
- **Boundary:** do not switch passkeys on in the sign-in settings before both are fixed. Not built.

## D-641. The November clinical changes are reviewed: ten stay, two change (26 December 2026)

- **Date:** 26 December 2026, 8:50 pm AWST (12:50 UTC), in the thread "Track every issue to fixed". **Decided by:** Josh: "I approve all", to the review of the changes made under D-122, D-126, D-129, D-130, D-134, D-139, D-145, D-170 and D-209 item 7.
- **Decision, kept as they are:**
  1. A form stays as recorded until a person records that it ended.
  2. The app says "Next form to record" and does not name Form 6A.
  3. The transport check says "Transport or transfer order not uploaded", with no form number.
  4. The arrival checklist has interpreter and Aboriginal liaison lines, and "Mental Health Advocacy Service told" for detained patients.
  5. A leave return time shows as entered, then "That time has passed", with no countdown.
  6. An ED wait is flagged as long from exactly 24 hours.
  7. Occupancy counts beds in use, and the forecast counts each person once.
  8. Ward lists that put the most free beds first run A to Z, and the quick bed finder leaves out forensic wards.
  9. Printed call and bed meeting sheets show initials and UMRN only.
  10. Triage "see by" times are 2, 12 and 48 hours and 14 days for B to E. ED flags a referral not seen after 1 hour. The ward TV lists leave returns due within 12 hours.
- **Decision, to change in the held clinical update:** 3. "No order made" becomes "No treatment order made", and the bed search stays open until staff record whether the person is going ahead as voluntary. 5. The notice for a person under 18 on an adult ward also names the written report to the parent or guardian.
- **Limits:** the review read the code and the Mental Health Act 2014, not the screens. It is not legal advice. When the transport order check should appear is still open and needs someone who knows the Act. Items 3 and 5 change nothing until Josh signs off their wording in the held update.

D-642 is reserved for other threads, noted in PR #1865. D-643 is reserved for other threads, noted in PR #1865. D-644 is reserved for other threads, noted in PR #1865. D-645 is reserved for other threads, noted in PR #1865. D-646 is reserved for other threads, noted in PR #1865. D-647 is reserved for other threads, noted in PR #1865. D-648 is reserved for other threads, noted in PR #1865. D-649 is reserved for other threads, noted in PR #1865. D-654 is reserved for other threads, noted in PR #1865. D-655 is reserved for other threads, noted in PR #1865. D-656 is reserved for other threads, noted in PR #1865. D-658 is reserved for other threads, noted in PR #1865. D-659 is reserved for other threads, noted in PR #1865. D-660 is reserved for other threads, noted in PR #1865. D-661 is reserved for other threads, noted in PR #1865. D-662 is reserved for other threads, noted in PR #1865. D-663 is reserved for other threads, noted in PR #1865. D-664 is reserved for other threads, noted in PR #1865. D-665 is reserved for other threads, noted in PR #1865. D-666 is reserved for other threads, noted in PR #1865. D-667 is reserved for other threads, noted in PR #1865. D-668 is reserved for other threads, noted in PR #1865. D-669 is reserved for other threads, noted in PR #1865.

## D-650. Asking wards: Undo in place of a second question, and a no-bed answer from any ward (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), the questions page, confirmed in the project chat with "Done". **Decided by:** Josh, each as recommended. Questions 22, 23, 30 and 115.
- **Decision:**
  1. "Ask more wards" gives Undo, and asks no extra question first. Undo closes once a ward has opened or answered the request, or the usual time is up.
  2. A fourth ward may answer "No suitable bed". The answer is kept without a wait list place, is not a decline, and that ward is not told how many others are waiting. The limit of three waiting wards stays (D-122 item 4).
  3. When a bed is given back because the person is no longer coming, the same box offers "Also end this ward's acceptance", with a reason. It starts unticked.
- **Why:** a second press on every request slows staff, a refused answer invites an untrue reason, and Home asked for a bed again for someone not coming.
- **Boundary:** only the coordinator may end an acceptance, as before. The reason hint now reads "May add to this ward's waiting list", which changes the "Adds to" of D-326 because it is not always true.

## D-651. Ward answers by phone, call-backs, and what Escalate says (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), the questions page, confirmed in the project chat with "Done". **Decided by:** Josh, each as recommended. Questions 19, 20, 21 and 28.
- **Decision:**
  1. "Accept at [ward]" under an asked ward reads "Record that [ward] said yes" on the coordinator's page, as a quieter button. This replaces the button words in D-328 there; a full ward still adds "wait for a bed".
  2. The coordinator may tick "Ward rang" when recording a ward's answer. It shows wherever that answer does. Nothing is assumed when it is not ticked.
  3. The Timeline has "Record a call" and shows the promised time.
  4. Escalate, and escalating to the State bed desk, say "Recorded only. Someone still needs to ring."
- **Boundary:** no new alert goes to anyone. Call-back times stay a fixed list.

## D-652. Facts filled in on New referral, one ward order, and step-down for a desk with several wards (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), the questions page, confirmed in the project chat with "Done". **Decided by:** Josh, each as recommended. Questions 24, 27 and 29.
- **Decision:**
  1. New referral starts with the home region already recorded, and with the hospital where a community team's own earlier referrals of that person agree. It says where each came from, and staff can change it. Records that disagree leave it blank.
  2. Every list for choosing a ward uses the metro-first order of the Decide sheet, with travel time and a "Local" mark. This replaces the A to Z order of D-91. Lists are still not ranked (D-71).
  3. A desk holding several wards can ask for a step-down bed for a patient on one of them. The request comes from the patient's own ward. The form sends it that way; no new refusal is added.
- **Boundary:** legal status, bed security, gender, risk and discharge destination are not filled in by this change. Transport provider and departure time stay blank under the 17 September 2026 ruling.

## D-653. A referral can be sent before a record number exists (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (question 18, as recommended), then 9:33 pm AWST (13:33 UTC), decision card "Approve the 'Not allocated yet' tick on New referral?", answer "Yes, build it". **Decided by:** Josh.
- **Decision:** adding a new person inside New referral offers the same "Not allocated yet, add it later" tick as Add patient (D-441 item 5). The record and the referral read "UMRN to allocate" until a number is added. The form warns when someone on file has the same name and birth date.
- **Why:** staff had to type a number to send the referral, and a saved number cannot be changed.
- **Boundary:** the warning does not block. Two people with no number are never treated as the same person.

## D-657. Community teams can cancel their own referral, and see its result by date only (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), the questions page, confirmed in the project chat with "Done". **Decided by:** Josh, each as recommended. Questions 25 and 26.
- **Decision:**
  1. The community team that sent a referral can withdraw it. Each ward or ED still to answer gets a notice, also when the coordinator closes it early.
  2. "Cancel transport" shows only to the ward that booked it (WLQ-11).
  3. The team sees accepted, declined or admitted, with the date only. No ward name and no decline reason is shown, and none is in what a community sign-in is sent: not on the referral, its journey and booking, its hospital stay or its alerts. A referral asked of the team is unchanged. This replaces the place names in D-74 and D-77, and D-499 item 5.
  4. An ED review request closes when that ED records the arrival or asks for a bed. Undoing the arrival opens it again.
- **Boundary:** discharge is not named in D-497 item 2, so it is not shown here. The withdrawal itself has a confirm step and no Undo. The list of a team's patients in hospital is D-497 item 2, built separately.

## D-670. Home's Pull the bed opens the final step (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), question 31 on the question sheet, "As recommended", confirmed with "Done" in the project chat. **Decided by:** Josh.
- **Decision:** On Home and Alerts, "Pull the bed" opens the patient page with the pull panel already open. Nothing is pulled until the panel's own button is pressed, and every check on the panel stays.
- **Why:** It could take four presses of the same words.

## D-671. The ward's ready count shows beside Pull the bed (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), question 32 on the question sheet, "As recommended", confirmed with "Done" in the project chat. **Decided by:** Josh.
- **Decision:** The row says how many beds the accepting ward has ready, for example "0 ready".
- **Why:** On busy days staff learned only at the last press that there was no bed.

## D-672. Statewide bed counts are labelled on a service desk (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), question 33 on the question sheet, "As recommended", confirmed with "Done" in the project chat. **Decided by:** Josh.
- **Decision:** A bed count for the whole state says "network-wide", with the service's own number beside it. A service's waiting list is never subtracted from the state's beds; its gaps use its own wards only.
- **Why:** A real shortage could read as spare beds.

## D-673. EDs a service desk cannot see say so (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), question 34 on the question sheet, "As recommended", confirmed with "Done" in the project chat. **Decided by:** Josh.
- **Decision:** A health service desk sees "Not in your view" for an ED outside its service, in place of "no wait".
- **Why:** "No wait" was false when people were waiting there.

## D-674. Figures follow the chosen health service, or say network-wide (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), question 35 on the question sheet, "As recommended", confirmed with "Done" in the project chat. **Decided by:** Josh.
- **Decision:** Movements figures, the Movements and Referrals counts, Later today and the Referrals list follow the chosen service. The Referrals list says how many are hidden and how many of those are overdue, with "Show all services". Figures that stay statewide say "network-wide": beds ready, Capacity, the ED forecast and the "Since" line. This replaces the older build-plan sentence that Movements figures ignore the service.
- **Why:** Figures mixed the two without saying so.

## D-675. One rule for whose job is next (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), question 36 on the question sheet, "As recommended", confirmed with "Done" in the project chat. **Decided by:** Josh.
- **Decision:** Handover, the patient page and Referrals name the next step and its owner by the Movements rule. An expired pull or a diverted journey is the coordinator's. Home and Alerts take their owners from the alert owner table Josh approved the same day, which the held clinical update builds.
- **Why:** Two screens could name different people, so nobody acted.

## D-676. Who to call lists the wards that owe an answer (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), question 37 on the question sheet, "As recommended", confirmed with "Done" in the project chat. **Decided by:** Josh.
- **Decision:** The patient page lists each asked ward yet to answer, with its number from On call. The sending ED no longer sees its own number there; the printed pack keeps it.
- **Why:** Staff had to look the numbers up on another page.

## D-677. Wait-listed by every ward is its own state (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), question 38 on the question sheet, "As recommended", confirmed with "Done" in the project chat. **Decided by:** Josh.
- **Decision:** When every asked ward has wait-listed someone, the next step says "Wait-listed by 3 wards" with "Ask more wards", and the late-answer alerts stop. One ward that has not answered keeps them. A ward asked later starts its own clock.
- **Why:** Staff could chase wards that had already answered.

## D-678. Reopening the search takes back the ward's yes (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), question 39 on the question sheet, "As recommended", confirmed with "Done" in the project chat. **Decided by:** Josh.
- **Decision:** Reopening the search puts the ward's answer back to unanswered and tells the ward, including one that had pulled a bed. The history keeps both facts.
- **Why:** The ward still saw "Pull the bed" after the plan had changed.

## D-679. The sending desk hears when someone else changes the plan (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), question 40 on the question sheet, "As recommended", confirmed with "Done" in the project chat. **Decided by:** Josh.
- **Decision:** The desk that sent the person gets one notice in Alerts, with no phone buzz, when someone else withdraws the referral, stops the transport or takes back a ward's yes. A ward is told when another desk releases its bed. This replaces the 13 October 2026 ruling that a coordinator's withdrawal tells the asked wards "and nobody else".
- **Why:** The sender heard nothing.

## D-680. The Since 11 pm line says what it counts (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), question 41 on the question sheet, "As recommended", confirmed with "Done" in the project chat. **Decided by:** Josh.
- **Decision:** The line stays short. It says what it counts and links to Activity; no counts are added.
- **Why:** Activity already holds the rest, and a longer line is harder to read.

## D-681. The ED strip is not merged into Home's stage card (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), question 42 on the question sheet, "As recommended", confirmed with "Done" in the project chat. **Decided by:** Josh.
- **Decision:** No. Dropped; nothing is built.
- **Why:** Josh approved a new Home the same day without it.

## D-682. Find searches bed numbers (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), question 69 on the question sheet, "As recommended", confirmed with "Done" in the project chat. **Decided by:** Josh.
- **Decision:** "Bed 14" or "14" finds that bed on wards the desk may open. With no ward named, a ward desk gets its own ward (card 27) and other desks get that bed on each ward. An occupied bed opens its patient. A bed held for someone the desk may not see looks like any other bed. "Add patient" is no longer the main button.
- **Why:** Staff could create a second record for someone already in a bed.

## D-683. Search results do not show waits (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), question 70 on the question sheet, "As recommended", confirmed with "Done" in the project chat. **Decided by:** Josh.
- **Decision:** No. Left as it is.
- **Why:** Search is for finding a person, not for judging who has waited longest.

## D-684. Equal waits are ordered by record (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), question 71 on the question sheet, "As recommended", confirmed with "Done" in the project chat. **Decided by:** Josh.
- **Decision:** When two people have the same time, every list puts them in record number order. No list's main order changes.
- **Why:** It is neutral, and two desks reading aloud will match.

## D-685. A community team's phone alert opens Referrals (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), question 72 on the question sheet, "As recommended", confirmed with "Done" in the project chat. **Decided by:** Josh.
- **Decision:** The phone alert opens Referrals, which lists the change: an answered referral, an admission or a discharge. It gives the date only, with no ward name and no decline reason (question 26).
- **Why:** It opened Alerts, which showed nothing.

## D-686. Midland's pages use live records (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), question 73 on the question sheet, "As recommended", confirmed with "Done" in the project chat. **Decided by:** Josh.
- **Decision:** The Midland community pages read the workspace's own records, as every other team's do. The false words were corrected first. A referral the team sent says who it is waiting on, and Accept and Decline show only to a desk that can use them. The two lists are "Asked of us" and "Sent by us". This replaces Midland's fixed sample page: its made-up clinicians, find box and 7-day follow-up picker, the sample figure in D-443 item 4 and the list titles from D-285.
- **Why:** Testers would believe things had been sent when they had not.

## D-687. Since you looked counts from the real last look (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), question 74 on the question sheet, "As recommended", confirmed with "Done" in the project chat. **Decided by:** Josh.
- **Decision:** On the ED and ward screens the count runs from the last time that desk looked, however long ago. A first look counts from the start of the previous shift. Home keeps its own shift rule (D-210).
- **Why:** It forgot anything older than 15 minutes.

## D-688. Someone whose role has ended is told so (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), question 75 on the question sheet, "As recommended", confirmed with "Done" in the project chat. **Decided by:** Josh.
- **Decision:** They see "Your BedChart role has ended. Unsaved work was not kept." New accounts still see "No BedChart role yet". It is worked out from records already kept; nothing new is stored.
- **Why:** They were told they never had a role.

## D-689. The Chief Psychiatrist's register wins (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), question 76 on the question sheet, "As recommended", confirmed with "Done" in the project chat. **Decided by:** Josh.
- **Decision:** The register always shows. Where a site's own answer about ward authorisation differs, the access administrator sees the difference. No authorisation value and no placement rule changes. No site answers are held yet, so nothing is flagged today.
- **Why:** The register is the official record.

## D-690. A tested way to update ward details in a saved workspace (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), question 77 on the question sheet, "As recommended", confirmed with "Done" in the project chat. **Decided by:** Josh.
- **Decision:** A command updates ward names, bed numbers and new wards in a saved workspace without losing records. It practises first by default, asks for typed confirmation, and refuses to remove a bed or ward that any record names. **Running it on live data, a practice run included, needs Josh's separate yes.** It has not been run on live data.
- **Why:** New ward details did not reach existing workspaces.

## D-691. The ward closure form may keep a draft (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), question 78 on the question sheet, "As recommended", confirmed with "Done" in the project chat. **Decided by:** Josh.
- **Decision:** Yes. The draft holds only listed choices, never typed words, and the form says when a draft was restored. This adds to the draft rule in D-67.
- **Why:** It fits the privacy reason behind the draft rule.

## D-692. A community referral still needs a location (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), question 108 on the question sheet, "As recommended", confirmed with "Done" in the project chat. **Decided by:** Josh.
- **Decision:** No change. The 5 November 2026 ruling that a location is required stays.
- **Why:** An accepted referral cannot move on without one.

## D-693. Reset demo sits beside Leave the demo (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), question 112 on the question sheet, "As recommended", confirmed with "Done" in the project chat. **Decided by:** Josh.
- **Decision:** "Reset demo" moves from Tools to the account menu, with the same confirmation and permissions.
- **Why:** They sat in two different menus.

## D-694. The downtime checklist points to the catch-up card (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), question 113 on the question sheet, "As recommended", confirmed with "Done" in the project chat. **Decided by:** Josh.
- **Decision:** One line is added to the Help checklist: "On a ward, use the Catch up after the outage card on My ward." The rest stays as approved.
- **Why:** The checklist was approved word for word, so any change needed Josh's yes.

D-695 is reserved for other threads, noted in PR #1865. D-696 is reserved for other threads, noted in PR #1865. D-697 is reserved for other threads, noted in PR #1865. D-698 is reserved for other threads, noted in PR #1865. D-699 is reserved for other threads, noted in PR #1865. D-723 is reserved for other threads, noted in PR #1865. D-724 is reserved for other threads, noted in PR #1865. D-725 is reserved for other threads, noted in PR #1865. D-726 is reserved for other threads, noted in PR #1865. D-727 is reserved for other threads, noted in PR #1865. D-728 is reserved for other threads, noted in PR #1865. D-729 is reserved for other threads, noted in PR #1865. D-737 is reserved for other threads, noted in PR #1865. D-738 is reserved for other threads, noted in PR #1865. D-739 is reserved for other threads, noted in PR #1865. D-740 is reserved for other threads, noted in PR #1865. D-741 is reserved for other threads, noted in PR #1865. D-742 is reserved for other threads, noted in PR #1865. D-743 is reserved for other threads, noted in PR #1865. D-744 is reserved for other threads, noted in PR #1865. D-745 is reserved for other threads, noted in PR #1865. D-746 is reserved for other threads, noted in PR #1865. D-747 is reserved for other threads, noted in PR #1865. D-748 is reserved for other threads, noted in PR #1865. D-749 is reserved for other threads, noted in PR #1865. D-750 is reserved for other threads, noted in PR #1865. D-751 is reserved for other threads, noted in PR #1865. D-752 is reserved for other threads, noted in PR #1865. D-753 is reserved for other threads, noted in PR #1865. D-754 is reserved for other threads, noted in PR #1865. D-773 is reserved for other threads, noted in PR #1865. D-774 is reserved for other threads, noted in PR #1865. D-775 is reserved for other threads, noted in PR #1865. D-776 is reserved for other threads, noted in PR #1865. D-777 is reserved for other threads, noted in PR #1865. D-778 is reserved for other threads, noted in PR #1865. D-779 is reserved for other threads, noted in PR #1865.

## D-700. "Pull time ran out" as a release reason (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), questions page, confirmed as recommended. **Decided by:** Josh.
- **Decision:** "Yes, offered only after the time has passed" (question 43, REG-254).
- **Boundary:** the list and the engine both offer and accept it only once that pull's limit has passed. A pull with no recorded limit never offers it. Synthetic data only.

## D-701. Planned admissions open blank (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), questions page, confirmed as recommended. **Decided by:** Josh.
- **Decision:** "Yes, with a 'Not known yet' choice" for the day, time and stay (question 44, R2-26-1).
- **Boundary:** an unknown day makes the time unknown. Forecasts leave out bookings they cannot time and say so. A booking with a day and no time is late only after that day; one with no day is never late. Synthetic data only.

## D-702. Each shift sees its own decisions (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), questions page, confirmed as recommended. **Decided by:** Josh.
- **Decision:** "Yes. Label older ones 'From the earlier shift'" (question 45, REG-89).
- **Boundary:** nothing still open is hidden. An earlier shift's missed morning numbers show in amber, not as this shift's overdue job. Synthetic data only.

## D-703. "Date moved" on the bed tile, and "Dates that keep moving" (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), questions page, confirmed as recommended. **Decided by:** Josh.
- **Decision:** "Yes" to both names (question 46, R2-3-18).
- **Boundary:** uses the existing date moved rule and the existing 3 day rule. No new number. The list opens from its own figure on Discharges. Synthetic data only.

## D-704. People waiting for a bed with no start time (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), questions page, confirmed as recommended. **Decided by:** Josh.
- **Decision:** the ward's "Coming in" list names them, marked "start time not recorded" (question 47, R2-3-2).
- **Boundary:** they are not counted as a pulled bed. The Arrivals figure on the ward's first page is unchanged. Synthetic data only.

## D-705. "Bed placement board" (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), questions page, confirmed as recommended. **Decided by:** Josh.
- **Decision:** the new name for "Place accepted referrals", and it comes off All discharges (question 48, SA-31).
- **Boundary:** name and place only. The board itself is unchanged. Synthetic data only.

## D-706. A ward sees what covering staff did there (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), questions page, confirmed as recommended. **Decided by:** Josh.
- **Decision:** "Yes, in that ward's Activity, by role" (question 49, R2-24-8).
- **Boundary:** no staff names, and no other ward is sent. It covers actions saved after release. An action sent to several wards at once is not listed. Cover staff whose access is that ward alone show with no role, as the record cannot tell them apart. Synthetic data only.

## D-707. Undo for "Hold cleared", and the old reason goes too (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), questions page, confirmed as recommended. **Decided by:** Josh.
- **Decision:** "Yes to both" (question 50, FE-68).
- **Boundary:** delayed days up to the clear still count under the old reason. None count after it. Undo restores both. The separate long-stay reason is unchanged. Synthetic data only.

## D-708. A hold-up can have an owner and a next chase date (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), questions page, confirmed as recommended. **Decided by:** Josh.
- **Decision:** "Yes, both optional, owner by role" (question 51, FR-18).
- **Boundary:** the owner comes from the four roles of D-333. No names and no typed text. Both go when nothing is holding the person up. Synthetic data only.

## D-709. The site bed manager can ask a ward for a bed update (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), questions page, confirmed as recommended. **Decided by:** Josh.
- **Decision:** "Yes, at their own site" (question 52, FR-08).
- **Boundary:** changes D-80, which gave this to the coordinator. The server refuses another site's ward. The ward sees that the site bed manager asked. Synthetic data only.

## D-710. The forecast leads with its range (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), questions page, confirmed as recommended. **Decided by:** Josh.
- **Decision:** "Yes, and drop the single figure then", when the range runs from short to spare (question 53, FE-60).
- **Boundary:** other forecasts keep their figure. No forecast sum changes. Synthetic data only.

## D-711. Bed counts say who confirmed them (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), questions page, confirmed as recommended. **Decided by:** Josh.
- **Decision:** "Yes, by role" (question 54, FR-17).
- **Boundary:** role only, never a name. Lines that give only an age or the oldest of several counts do not show it. Synthetic data only.

## D-712. Bed meetings have a running order (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), questions page, confirmed as recommended. **Decided by:** Josh.
- **Decision:** "A running order, no timer" (question 55, FR-19).
- **Boundary:** it lists the agenda's own sections in page order. Synthetic data only.

## D-713. Overnight closing times wait (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), questions page, confirmed as recommended. **Decided by:** Josh.
- **Decision:** "Not yet. Wait for real hours" for pharmacy and transport (question 56, R2-5-07).
- **Boundary:** nothing is built. The hours in the app are invented. Synthetic data only.

## D-714. The bed meeting menu is a button (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), questions page, confirmed as recommended. **Decided by:** Josh.
- **Decision:** "Yes" (question 57, REG-261).
- **Boundary:** replaces Josh's 5 November choice to keep the arrow. It shows only for desks that may open the agenda. Synthetic data only.

## D-715. A ward that did not load is "unknown" (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), questions page, confirmed as recommended. **Decided by:** Josh.
- **Decision:** "Yes, build it now" (question 58, BL-23).
- **Boundary:** replaces the wait in D-125 item 4. Totals say how many wards they leave out, and never show 0 for a ward that did not load. Synthetic data only.

## D-716. Unreviewed overrides carry past 7 am (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), questions page, confirmed as recommended. **Decided by:** Josh.
- **Decision:** "Yes, until someone reviews them" (question 59, R2-24-1).
- **Boundary:** changes D-338 item 3 for unreviewed overrides only. The "Overrides reviewed" tick needs at least one that was reviewed and none waiting. Synthetic data only.

## D-717. No note box for the next shift (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), questions page, confirmed as recommended. **Decided by:** Josh.
- **Decision:** "Not now. Say that notes are kept outside BedChart" (question 60, FE-38).
- **Boundary:** one line beside the site sign-off. No typed text is stored. Synthetic data only.

## D-718. Overdue call backs open by themselves on Handover (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), questions page, confirmed as recommended. **Decided by:** Josh.
- **Decision:** "Yes. It stays shut when nothing is overdue" (question 107, REG-107).
- **Boundary:** changes Josh's 8 November note. As already built under D-499, an overdue ward reply opens the same list. Synthetic data only.

## D-719. Two overdue figures stay on Discharges (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), questions page, confirmed as recommended. **Decided by:** Josh.
- **Decision:** "No. Keep both, with the note that now explains the difference" (question 109, REG-57).
- **Boundary:** no figure changes. The note was built under D-499. Synthetic data only.

## D-720. One word for each state (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), questions page, confirmed as recommended. **Decided by:** Josh.
- **Decision:** "Held-up reason" everywhere, and "Waiting" in place of "Queued" (question 111, REG-253).
- **Boundary:** words only. The lists of reasons, stored values and counts are unchanged. "Queued action" for a save not sent yet is a different thing and stays. Synthetic data only.

## D-721. The age of a bed count, wherever it appears (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), questions page, confirmed as recommended. **Decided by:** Josh.
- **Decision:** "Yes, once you have seen a picture" (question 114, BL-32).
- **Picture approved:** 26 December 2026, 10:15 pm AWST (14:15 UTC), decision card: "Yes, build it".
- **Built:** every ward card on Capacity says how old its bed count is, first in its note line ("Count 6 min old"), and the table says it under Ready. A count over an hour old keeps its amber mark and offers Ask, to the coordinator and the site bed manager only. Once asked, it reads "Asked 10:42 am".
- **Boundary:** Capacity only. The one-hour limit is unchanged (D-63). Synthetic data only.

## D-722. Places other than beds stay off Capacity for now (26 December 2026)

- **Date:** 26 December 2026, 10:15 pm AWST (14:15 UTC), decision card after seeing a picture. **Decided by:** Josh.
- **Decision:** "Not yet" to emergency centre chairs, Hospital in the Home and step-up places on Capacity (FR-13).
- **Why:** nobody records these numbers in BedChart today, and an out-of-date place is worse than none.
- **Boundary:** nothing built. Revisit when each service names who keeps its places current.

## D-730. Transport desk answers: wording, diversions, escorts, double-booked crews (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), answers to questions 61 to 65 and 110 on the questions page, "As recommended". **Decided by:** Josh.
- **Decision:**
  1. "Mark en route" becomes "On the way to collect" everywhere that step shows. "Check in" on arrival stays as it is (D-482).
  2. After a diversion the job, the list and the copied handover say "Diverted", and a person can record the new destination, or "Destination not recorded" shows. The new hospital is not alerted by the app.
  3. "No escort" shows only when the booking says none. Otherwise it says "Escort not recorded".
  4. When one crew is booked on two journeys that overlap, the app warns and never stops the booking.
  5. "Arrived today" on Transport starts again at 7 am, like the other "today" figures (D-338 item 3).
- **Why:** testers read "en route" as the patient having left, nobody could see where a diverted person was heading, and "none" is not the same as "not recorded".
- **Boundary:** no crew or escort name is recorded anywhere, so item 4 compares the transport provider and CAD number only. An escort booked twice cannot be found.

## D-731. Planned returns home start from the ward that has the patient (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), answer to question 66 on the questions page, "As recommended". **Decided by:** Josh.
- **Decision:** a planned return home starts from the ward that has the patient, not an ED: the officer's pick-up place, the answers and the sending steps all follow that ward, and the person is never counted as an ED wait. The Out of area list shows the home service's answer on the row. A review day that has passed shows in the coordinator's Alerts.
- **Why:** staff cannot reach the page yet, so this is the safe time to fix it.
- **Boundary:** the page still lists nobody until travel times are checked (D-193).

## D-732. Ward to ward transfers get the normal steps (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), answer to question 67 on the questions page, "As recommended". **Decided by:** Josh.
- **Decision:** an accepted ward to ward transfer has the normal steps: pull the bed, book transport, leave, arrive. When the sending ward records that the patient left for another psychiatric ward, the pulled bed stays pulled and the receiving ward is told they are on the way. This changes D-335 for a transfer with a bed pulled. Leaving for anywhere else still closes the transfer and frees the bed.
- **Why:** the receiving ward was told the patient was not coming, and the bed could be given away while they were on the road.
- **Boundary:** a transfer with no bed pulled still closes when the patient leaves (D-335). Coordinator oversight is unchanged (D-30, D-334). The pull now runs the same staffing checks as any other pull, and asks for a reason when one can answer the refusal. No Mental Health Act form is chosen or required for a transfer; that needs its own ruling.
- **Patient link:** Josh allowed the transfer step to match the sending ward's referral to that ward's own patient record (decision card, 26 December 2026, 10:40 pm AWST). Nobody is shown where else a person has been.

## D-733. A late check-in shows the crew's time and the ward's time (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), answer to question 68 on the questions page, "As recommended". **Decided by:** Josh.
- **Decision:** when the crew recorded an earlier arrival, the check-in box shows both times and the ward chooses which one counts. The stay starts from the chosen time and both are kept.
- **Why:** the stay started from the late check-in, so its length was wrong.
- **Boundary:** the builder set the box to ask only when the times differ by more than 5 minutes, a screen setting and not a clinical value. The record keeps which desk confirmed, not a person's name. A time typed after a recorded outage still comes first (D-339 item 3).

## D-734. Weekly and forecast figures: compare fairly and say what is missing (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), answers to questions 79 to 83 and 85 on the questions page, "As recommended". **Decided by:** Josh.
- **Decision:**
  1. While a week is unfinished, last week shows as a full week with no "up" or "down".
  2. Weekly names a longest step only when at least four of the five steps have times.
  3. Bed searches that ended without a bed are counted each week, by reason.
  4. The forecast is scored for each bed type separately, says whether it runs high or low, and shows the hours between its two readings.
  5. A discharge date moved on or after its own day is not counted as kept, and the number moved is shown.
  6. No charts over time for the five key measures yet. Decide after the pilot measures are settled.
- **Why:** a part week, two timed steps or one combined forecast score can each read as something they are not.
- **Boundary:** the shared forecast history holds totals only, so earlier days, and days read on another computer, say they are not scored by bed type. The builder set "runs high or low" to need three scored days and more than half of them one way.

## D-735. Repeated declines are counted with their reasons, without blame (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), answer to question 84 on the questions page, "As recommended". **Decided by:** Josh.
- **Decision:** Handover says "3 declines today" with the reasons beside it, in place of "Worth raising with the ward". Governance shows the reasons on the same line as the count.
- **Why:** the old words could read as blame when there were good reasons.

## D-736. Practice surge days include ward and transport work (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), answer to question 86 on the questions page, "As recommended". **Decided by:** Josh.
- **Decision:** the two surge practice days gain unanswered ward requests and late transport jobs, with invented data only.
- **Why:** those two desks were not tested by them.
- **Boundary:** the ordinary day is unchanged. No form end times are generated.

## D-755. The sign-in page says opening a record is logged (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), R2-29-05, question 8 on the questions page. **Decided by:** Josh, "As recommended", confirmed "Done" in the project chat.
- **Decision:** the signed-in site's sign-in page carries one plain line saying that opening a patient's record is logged.
- **Why:** staff should know at the start, not find out later.
- **Boundary:** synthetic data only; partly replaces D-311 item 38 and 39's "invisible" for that one line. Lists, prints and copies are still logged without a notice.

## D-756. "Recorded by" on Discharges is by role only (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), R2-29-04, question 9 on the questions page. **Decided by:** Josh, "As recommended", confirmed "Done" in the project chat.
- **Decision:** keep the tally of who recorded each hold-up by role, with no ward name.
- **Why:** with the ward name it became a count for one manager.
- **Boundary:** synthetic data only; no staff name or ward is shown or worked out.

## D-757. A ward is told when a request was withdrawn (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), R2-11-4, question 10 on the questions page. **Decided by:** Josh, "As recommended", confirmed "Done" in the project chat.
- **Decision:** a ward that accepts a request already withdrawn or closed reads "This request was withdrawn or closed. Nothing was saved."
- **Why:** it was told it had no access, which was wrong.
- **Boundary:** synthetic data only; only a ward that was asked reads it. It names no patient or desk, and every other refusal is unchanged. A request another ward took first keeps the earlier words.

## D-758. "Lower Great Southern" and "Albany" stay two teams (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), REG-181, question 11 on the questions page. **Decided by:** Josh, "As recommended", confirmed "Done" in the project chat.
- **Decision:** keep the two community team names apart until Josh confirms they are one team.
- **Why:** joining two real teams by mistake would misdirect referrals.
- **Boundary:** synthetic data only; open question for Josh. A test fails if they are joined.

## D-759. Teams with no contact say so (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), REG-176, question 12 on the questions page. **Decided by:** Josh, "As recommended", confirmed "Done" in the project chat.
- **Decision:** say "No contact is held for this team" until Josh supplies a contact.
- **Why:** a phone number is never guessed.
- **Boundary:** synthetic data only; no contact was added.

## D-760. Four country emergency departments join the lists (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), REG-185, question 13 on the questions page. **Decided by:** Josh, "As recommended", confirmed "Done" in the project chat.
- **Decision:** add Albany, Bunbury, Broome and Geraldton emergency departments.
- **Why:** all ten listed were in Perth.
- **Boundary:** synthetic data only; no phone number, road time or patient was invented. A return transfer from a country ward now starts from that site's own emergency department.

## D-761. The desk picker is sorted by name (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), REG-213, question 14 on the questions page. **Decided by:** Josh, "As recommended", confirmed "Done" in the project chat.
- **Decision:** sort community teams by name and keep near-identical names, such as "Gascoyne H.S." and "Gascoyne HS", separate until Josh confirms.
- **Why:** joining them wrongly would misdirect referrals.
- **Boundary:** synthetic data only; ordering and the count's words only. No names are joined.

## D-762. Weekend and holiday hours read "not confirmed" (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), R2-24-2, question 15 on the questions page. **Decided by:** Josh, "As recommended", confirmed "Done" in the project chat.
- **Decision:** office and community lines on On-call say their weekend or public holiday hours are not confirmed until Josh sends the list.
- **Why:** the hours in the app are invented and took no account of the day.
- **Boundary:** synthetic data only; round-the-clock lines and overnight on-call lines keep their hours.

## D-763. The bed panel shows the recorded reason for a held-up discharge (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), FE-40, question 99 on the questions page. **Decided by:** Josh, "As recommended", confirmed "Done" in the project chat.
- **Decision:** show the reason held on the clinically ready record, to read only.
- **Why:** the panel said nothing was holding the person up.
- **Boundary:** synthetic data only; nothing stored changes.

## D-764. Discharges shows every kind of hold-up reason (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), PJ-11, question 100 on the questions page. **Decided by:** Josh, "As recommended", confirmed "Done" in the project chat.
- **Decision:** show the hold-up, long-stay and ready-delay reasons, as the listed reason only.
- **Why:** eleven of 19 reasons never appeared there.
- **Boundary:** synthetic data only; no typed words, owner or chase-by date. The coordinator, ward and site bed manager see the added reasons. Capacity, Statistics and the bed meeting keep their D-191 count of blockers, so their held-up figure can be lower than Discharges.

## D-765. Overdue discharges on the shift brief carry the bed number (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), REG-307, question 101 on the questions page. **Decided by:** Josh, "As recommended", confirmed "Done" in the project chat.
- **Decision:** add the bed number to each overdue line.
- **Why:** two people could read almost the same.
- **Boundary:** synthetic data only; still no name, and only on the overdue list.

## D-766. Every notice says which patient it is about (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), PJ-20, question 102 on the questions page. **Decided by:** Josh, "As recommended", confirmed "Done" in the project chat.
- **Decision:** look the patient up when the notice is opened, and show the UMRN only on a desk that can already see that patient.
- **Why:** some said "UMRN not recorded" or named nobody.
- **Boundary:** synthetic data only; the identity is never stored in the notice. Any other desk reads "patient not shown to this desk". Activity names the role that withdrew an acceptance.

## D-767. Community teams can set a reminder on a referral (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), REG-182, question 103 on the questions page. **Decided by:** Josh, "As recommended", confirmed "Done" in the project chat.
- **Decision:** "Remind me" offers Referral to community desks, by reference and never by name.
- **Why:** they could pick only a ward, bed or movement.
- **Boundary:** synthetic data only; only the team's own referrals. The reminder stays on the device. Because D-39 keeps record numbers off screens, the reference is the app's link code.

## D-768. The statewide bed coordinator is the night contact for access (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), R2-52-02 and R2-52-03, question 16 on the questions page. **Decided by:** Josh, "As recommended", confirmed "Done" in the project chat.
- **Decision:** staff who need access, or need someone's access ended, at any hour are told to ring the statewide bed coordinator.
- **Why:** the page named nobody.
- **Boundary:** synthetic data only; names the role, with no phone number. Who may give or end access is unchanged, and no alert is sent.

## D-769. A session that ends says how many saves were lost (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), BL-24, question 105 on the questions page. **Decided by:** Josh, "As recommended", confirmed "Done" in the project chat.
- **Decision:** say how many waiting saves were lost, as a number only.
- **Why:** work could be lost without anyone being told.
- **Boundary:** synthetic data only; no patient detail. A change already sent is mentioned but never counted as lost. This adds the number to D-125 item 3.

## D-770. The signed-in site drops its "Demo" labels (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), REG-172, question 104 on the questions page. **Decided by:** Josh, "As recommended", confirmed "Done" in the project chat.
- **Decision:** the signed-in site says "Synthetic data only, not approved for clinical use", and hides the Demo tool where it is switched off.
- **Why:** it called itself a demo beside "Real Perth time".
- **Boundary:** synthetic data only; the public demo is unchanged.

## D-771. "TBC" and "unknown" are not record numbers (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), REG-45, question 106 on the questions page. **Decided by:** Josh, "As recommended", confirmed "Done" in the project chat.
- **Decision:** refuse placeholder words as a UMRN when a patient is added.
- **Why:** they were accepted, and the later "add the UMRN" step already refused them.
- **Boundary:** synthetic data only; no format is enforced, and "Not allocated yet, add it later" (D-441 item 5) still works.

## D-772. A read-only sign-in for a ward's TV, switched off (26 December 2026)

- **Date:** 26 December 2026, 6:46 pm AWST (10:46 UTC), rest-pilot-8 on the pictures page. **Decided by:** Josh, with the 256 pictures he confirmed.
- **Decision:** build the approved ward TV sign-in: one ward's board, read only, belonging to the ward and not a person. It has no 15-minute lock or 12-hour limit; people keep both.
- **Why:** a wall TV should not run on a person's own account.
- **Boundary:** synthetic data only; partly replaces D-84 item 2. It is off until Josh turns it on and an account is made, each needing his separate yes. The TV reads only the fields the ward's wall view shows, and every change is refused. Names stay in full (D-83); the privacy officer's review before real data (D-68, D-84) still stands.

## D-780. The live branch gets its last protection after the 27 December release (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), question 87 (BL-01) on the questions page, "As recommended". **Decided by:** Josh.
- **Decision:**
  1. Protect `live` on GitHub so that only the release process can move it.
  2. Do it with a release-only key, after the 6 am release on 27 December 2026 is confirmed live, then prove it with one real release (Josh, 26 December 2026, 8:20 pm AWST, 12:20 UTC: "Ok I approve", to that recommendation in the project chat).
- **Status (26 December 2026):** not switched on. `live` already cannot be deleted or force-pushed (ruleset "Live protections"). The remaining rule, "Restrict updates", would stop the 6 am release: the release uses GitHub Actions' own identity, and GitHub does not let a personal repository exempt that identity (D-121 status, rechecked 26 December). Item 2 is the way round that. No setting was changed.
- **Boundary:** `live` still moves only by the daily release, "release now" or the guarded rollback.

## D-781. The invented test patients are already off the live site (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), question 88 (BL-15) on the questions page, "As recommended". **Decided by:** Josh.
- **Decision:** archive the invented ZZTEST patients on the live site. Archive, never delete.
- **Status (26 December 2026):** nothing was left to archive. A read-only check found no ZZTEST patient in either hosted workspace. A demo scenario loaded by a coordinator account on 19 December 2026, 4:29 pm AWST (08:29 UTC, audit row 691) replaced the shared board and took them off it. The board held 30 of them just before that, not six. Their history stays in the audit trail. This check made no live write.
- **Boundary:** synthetic data only.

## D-782. Supabase AI and data-sharing options are turned off by Josh (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), question 89 (BL-05) on the questions page, "As recommended". **Decided by:** Josh.
- **Decision:** turn off the Supabase organisation's AI and data-sharing options. Josh does this himself, and it is done before anyone real is near the app. This is H2 in [PROVIDER-ACCOUNT-HARDENING.md](governance/PROVIDER-ACCOUNT-HARDENING.md) and Q391.
- **Boundary:** no agent changes this setting.

## D-783. Restore, shift-long sign-in and two-person tests run once the builds are live (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), question 90 (BL-07, BL-04, BL-21) on the questions page, "As recommended". **Decided by:** Josh.
- **Decision:** run the backup restore, the shift-long sign-in and the two-person tests once the 26 December builds are live. The restore needs Josh's computer connected.
- **Boundary:** the restore goes into a throwaway local copy, never over the live database. The other two use synthetic data and test accounts. No spending is approved.

## D-784. Server error reports wait for a pilot (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), question 91 (BL-06) on the questions page, "As recommended". **Decided by:** Josh.
- **Decision:** leave the choice of where server error reports go until a pilot is planned.
- **Why:** it needs an account choice, and nothing is lost meanwhile.

## D-785. Older decisions with no source are kept (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), question 92 (BL-11) on the questions page, "As recommended". **Decided by:** Josh.
- **Decision:** keep D-28, D-30, D-31, D-32, D-33 and D-35, still marked "Source unverified". This closes the keep or strike pass from the 9 November 2026 audit (D-107). D-34 was settled separately in the 26 December clinical sitting, and its entry is updated by the change that builds that answer.
- **Why:** removing them could undo working rules.
- **Boundary:** keeping them does not supply the missing source. Parts already replaced stay replaced.

## D-786. The lost list of seven settings is dropped (26 December 2026)

- **Date:** 26 December 2026, 8:05 pm AWST (12:05 UTC), question 93 (BL-13) on the questions page, "As recommended". **Decided by:** Josh.
- **Decision:** drop the list of seven setting changes that D-447 left waiting on Josh. Only one was ever written down ("Require review from Code Owners"), and it stays off as it is now.
- **Boundary:** no repository, Supabase or Railway setting changes. A setting worth changing later is put to Josh afresh.

## D-787. The live-site safety checks wait until before a pilot (26 December 2026)

- **Date:** 26 December 2026, 8:46 to 8:47 pm AWST (12:46 to 12:47 UTC), in the thread "Run the approved live-site jobs". **Decided by:** Josh: "ok but supabase is temporary so it is not important", "should i defer this", then "I just want the site activity done". Read as: finish the site first, and defer these checks.
- **Decision:** put off the release-only key and live lock (D-780), Supabase's AI and data-sharing options (D-782), and the backup restore, shift-long sign-in and two-person tests (D-783). They come back before a pilot, and before any real patient information goes in. The restore, sign-in and data-sharing checks are done on whichever database and sign-in are permanent.
- **Why:** the app holds invented patients only, and Supabase is temporary.
- **Boundary:** Supabase stays the current provider (D-55), synthetic data only. `live` still cannot be deleted or force-pushed. No setting was changed.

D-788 is reserved for the live-site thread, noted in PR #1867. D-789 is reserved for the live-site thread, noted in PR #1867.

## D-790. A ward's bed pull tells the coordinator and the patient's ED (26 December 2026)

- **Date:** 26 December 2026, 10:32 pm AWST (14:32 UTC), item 1 (FR-21) of the five in the project chat (list `cmsg_014y46YtirVLJ8coHHtK5Jdp8WwwWN2QhJq1ffHtnK4r3d`). **Decided by:** Josh: "all as recommended" (message `cmsg_014y46YtirVLJ8coHHtK5JdpQghNFfekKsjBzmuk4XjbYT`).
- **Decision:** when a ward pulls a bed, the coordinator and the emergency department holding the patient each get a notice.
- **Applied:** `PULL_PATIENT` raises `bed_pulled_coordinator` and `bed_pulled_ed` (`ward-flow-placement-events.ts`), in Activity and Alerts. The notice names the ward and the UMRN, never the patient's name or a record number.
- **Boundary:** read as a ward's own pull. A pull the coordinator makes sends nothing. A patient who came from a ward or a community team has no ED to tell, so only the coordinator is told.

## D-791. EDs see the transport crew's time on their main list (26 December 2026)

- **Date:** 26 December 2026, 10:32 pm AWST (14:32 UTC), item 2 (FR-20) of the five in the project chat (list `cmsg_014y46YtirVLJ8coHHtK5Jdp8WwwWN2QhJq1ffHtnK4r3d`). **Decided by:** Josh: "all as recommended" (message `cmsg_014y46YtirVLJ8coHHtK5JdpQghNFfekKsjBzmuk4XjbYT`).
- **Decision:** an ED sees the crew's time on its main list, not only on the patient page.
- **Applied:** My ED board, on a computer and a phone, shows the arrival time in the one phrase every desk uses (D-221), "Booking estimate 10:20 am" (`ed-referral-status.ts`). It is the time the booker was given for reaching the ward. A later ward ETA replaces it.
- **Boundary:** no pick-up time is recorded anywhere, so none is shown. A cancelled or stopped job, or a diversion, shows no time.

## D-792. A ward does not see long waits it was not asked about (26 December 2026)

- **Date:** 26 December 2026, 10:32 pm AWST (14:32 UTC), item 3 (FR-23) of the five in the project chat (list `cmsg_014y46YtirVLJ8coHHtK5Jdp8WwwWN2QhJq1ffHtnK4r3d`). **Decided by:** Josh: "all as recommended" (message `cmsg_014y46YtirVLJ8coHHtK5JdpQghNFfekKsjBzmuk4XjbYT`).
- **Decision:** a ward with a free bed is not shown patients who have waited a long time and whom it has not been asked about. The app stays as it is.

## D-793. A ward's count leaves out answers on patients hidden from it (26 December 2026)

- **Date:** 26 December 2026, 10:32 pm AWST (14:32 UTC), item 4 (N-29) of the five in the project chat (list `cmsg_014y46YtirVLJ8coHHtK5Jdp8WwwWN2QhJq1ffHtnK4r3d`). **Decided by:** Josh: "all as recommended" (message `cmsg_014y46YtirVLJ8coHHtK5JdpQghNFfekKsjBzmuk4XjbYT`).
- **Decision:** a ward's count of its answers leaves out patients that privacy rules hide from it. The app stays as it is.

## D-794. Help lines follow what the app does now (26 December 2026)

- **Date:** 26 December 2026, 10:32 pm AWST (14:32 UTC), item 5 (RR-28) of the five in the project chat (list `cmsg_014y46YtirVLJ8coHHtK5Jdp8WwwWN2QhJq1ffHtnK4r3d`). **Decided by:** Josh: "all as recommended" (message `cmsg_014y46YtirVLJ8coHHtK5JdpQghNFfekKsjBzmuk4XjbYT`).
- **Decision:** correct Help lines and desk guides that no longer match the app.
- **Applied:** who answers a referral (the ward, or the bed coordinator for any ward); Withdraw referral works only before a ward accepts; offline changes are lost if the tab is closed; the `/` and `G` keys; Night view, gone since D-375; a site bed manager can ask its own wards; and old button names in the desk guides and pilot quick starts.
- **Boundary:** wording only. D-72 calls the call button "Log a call"; the app and Help say "Record a call". Josh settled it the same night: "Record a call" stays (D-607).

## D-795. Four reworded count labels are kept (26 December 2026)

- **Date:** 26 December 2026, 10:44 pm AWST (14:44 UTC), in the project chat. **Decided by:** Josh: "I approve all your recommendations" (message `cmsg_014y46YtirVLJ8coHHtK5JdpVQybwM2QMbq91RqM8sPtDH`), answering the four labels in message `cmsg_014y46YtirVLJ8coHHtK5JdpJbqr11Xq9d4ZJBDiK8vgZ9`.
- **Decision (N-38):** keep the four reworded labels: "No ward asked, over 2 h"; "3 beds being made ready"; "2 of 9 declined by every ward asked"; "Releases held up by tomorrow". The numbers are examples.
- **Why:** the old labels did not say what was being counted.
- **Boundary:** wording only. The occupancy bands (N-33) stay with the clinical sign-off.

D-796 is reserved for other threads, noted in PR #1880. D-797 is reserved for other threads, noted in PR #1880. D-798 is reserved for other threads, noted in PR #1880. D-799 is reserved for other threads, noted in PR #1880.

## D-800. Tiny tidy-ups are built first and shown afterwards (31 December 2026)

- **Date:** 31 December 2026, 5:45 pm AWST (09:45 UTC), in the project chat. **Decided by:** Josh: "Yes i approve" (message `cmsg_01BqEhuU4eRDyJKeeUKpga8zG6NyZbXE227oV3X8nHdkEy`), answering "May tiny tidy-ups skip the mock-up?" (message `cmsg_01BqEhuU4eRDyJKeeUKpga8zD4EjNPT51Yg6dYxzHXdySn`).
- **Decision:** cut-off text, uneven edges, small tap areas and lighter unit text may be built without a mock-up. Josh sees before and after pictures afterwards, and any he dislikes are undone.
- **Built under it (leftovers PR):** NEW-26, NEW-44, F14, A-44 A-4, D-4 D-27, LE-02.
- **Boundary:** new layouts and anything clinical still get a mock-up first (project design rule 3).

## D-801. Copying an approved pattern to another screen needs no mock-up (31 December 2026)

- **Date:** 31 December 2026, 5:55 pm AWST (09:55 UTC), in the project chat. **Decided by:** Josh: "Yes sure" (message `cmsg_01BqEhuU4eRDyJKeeUKpga8zMkggw5nQGDKpzBF1yRDACF`), answering message `cmsg_01BqEhuU4eRDyJKeeUKpga8zF8sGeTwZN4SKPecKpJNDFo`.
- **Decision:** a non-clinical fix that only copies something already approved on another screen may be built without a mock-up, with before and after pictures shown afterwards. Example: the Shortlist's "limiting intake" note added to the New referral ward list (R2-1-5).
- **Boundary:** non-clinical items only.

## D-802. The approved second-batch pictures are built (31 December 2026)

- **Date:** 31 December 2026, 7:18 pm AWST (11:18 UTC), in the project chat. **Decided by:** Josh: "I approve every mockup you made" and "I approve all visual changes", then "Please go ahead and implement and fix everything now for me".
- **Decision:** build the seven pictured changes from the recommendations page: LE-10 (no "Waits, oldest first" line on ED cards), LE-08 (the coordinator Referrals top shows an overdue wait once), A-46 (the same foot notice on every page), B-53 (the Ready beds chart drops its own 0 to 100% axis to match the others), F50 (the weekly report title names the week, said once), REG-244 (the Tools area label is plain text) and N-08 (an ED arrival with no recorded time is its own group, left out of under-8 h and the wait bars, and the chart says "1 with no arrival time, not plotted").
- **Note on D-499 item 9:** the sort is unchanged; the person with no arrival time still comes after everyone under 8 h, now under their own heading, as pictured.
- **Boundary:** REG-175 stays as question 108 ruled (D-692) until Josh answers; FE-20 waits for a picture.

## D-803. Leftover fixes built on the recommended answer (31 December 2026)

- **Date:** 31 December 2026, 7:18 pm AWST (11:18 UTC), in the project chat. **Decided by:** Josh: "Please go ahead and implement and fix everything now for me", taken as yes to the recommendations page (no layout change).
- **Decision:** R2-10-10 "Pulled, not arrived" reads oldest pull first; RR-16 "Their bed is held for them" is shown only where a hold is recorded (leave beds); N-42 fixed labels use one time-length style ("2 h 15 min"), with compact chart scales left as they are; R2-7-17 every check-in dialog with an open check asks "crew time or now" when they differ; R2-24-5 the community desk switcher shows the desk's own referrals-to-answer figure; NEW-42 the Governance Overrides figure counts only events that recorded an override, so the hero matches the register, and a ward's override register includes the sample overrides; RR-31 26 more status rows now say which later ruling changed them.
- **Boundary:** non-clinical. FE-06 (record who was chased and when) needs a new event, so it waits for Josh.

## D-804. A community team sending its own referral is not asked for a location (31 December 2026)

- **Date:** 31 December 2026, 7:48 pm AWST (11:48 UTC), in the project chat. **Decided by:** Josh: "Yes to all recommendations except for 13" (message `cmsg_01BqEhuU4eRDyJKeeUKpga8z7P8ZkM1EojSmWSAnuiZjvD`), item 15 of the coordinator's list.
- **Decision (REG-175):** a community team raising its own referral is shown as the sender and is not asked for a referring location. This replaces the location part of question 108 (D-692).
- **Applied:** a location is recorded only where the records already hold one. A journey for a community referral may start without one; transport then shows the team's name as where to collect from.
- **Open:** no team has a recorded home site. A list for Josh to fill in is in the project files (community-team-home-sites.md).

## D-805. Transport may type the actual set-off time (31 December 2026)

- **Date:** 31 December 2026, 8:01 pm AWST (12:01 UTC), in the project chat. **Decided by:** Josh: "yes approve" (message `cmsg_01BqEhuU4eRDyJKeeUKpga8zDEWV8SdBkyxbchnwhtQWLU`), approving the FE-20 picture.
- **Decision (FE-20):** the transport officer's job panel has an optional "Actual set-off time" box when no outage is recorded. Blank records now. A typed time is kept as typed, and a time before the crew accepted is refused.
- **Boundary:** the list-row quick button still records now.

## D-806. Automatic checks run at once, rule tests first, sweep in 16 parts (31 December 2026)

- **Date:** 31 December 2026, 10:05 pm AWST (14:05 UTC), in thread "Speed up the automatic checks". **Decided by:** Josh, choosing "Yes, all three" on the decision card `cmsg_01BqEhuU4eRDyJKeeUKpga8zGuSQg5YBRVTMzRqhKo1FJH`, after asking for all checks to run in parallel and much faster (message `cmsg_01BqEhuU4eRDyJKeeUKpga8zTUKpgWRhYyfSBYw1JJoJ9D`).
- **Decision:** (A) a "Ward Flow quick rule tests" job runs the cheap rule, ratchet, baseline and contract unit tests (`scripts/ward-ci-public/rule-tests.json`) beside the static checks, drafts included, as an early warning; the unit shards still run them. (B) The unit shards, browser journeys and release gate no longer wait for the static checks or production build. This replaces "cheap first" (4 November 2026). Ward Flow required still needs every in-scope job, so no check is dropped. (C) The legal-figure dueAt sweep runs as 16 files (one code group and one pass each) instead of 8 two-pass files; the same cases run.
- **Boundary:** no check is removed or loosened; only the order and the split change.

## D-807. Chase record, fewer repeated numbers and own-ward forms kept (31 December 2026)

- **Date:** 31 December 2026. Pictures approved 18:01 UTC (2:01 am AWST, 1 January), project chat: "I approve everything here", replying to the before and after page https://claude.ai/artifact/SE9fRbnLUnqy7A6U759Xf4. Own-ward forms chosen on a decision card, 17:45 UTC: "Yes, keep own-ward forms". **Decided by:** Josh.
- **Decision:**
  1. FE-06: "Chase blocker" records that a hold-up was chased (new event RECORD_HOLD_UP_CHASED), shows "Chase recorded for <name>" with Undo, and adds "chased <time>" to the existing hold-up line. Changes D-803's "waits for Josh" for FE-06.
  2. SA-19: four numbers shown twice on one screen are shown once (Waiting banner duration, Transport repeats, Ward arrivals repeat, Statistics bed total), as pictured.
  3. R2-24-7: starting ward cover keeps half-typed forms; ending cover wipes only forms for the ward no longer covered, and any form whose record does not name its ward (a new legal form or a referral), so nothing from the covered ward can stay by mistake. Nothing new is stored. Sign-out or any other change of person or role still wipes all. Built in its own PR and held: it takes every limited phone screen about 1 KB over its size limit, which waits for Josh.
- **Boundary:** no clinical value, colour or alert rule changes. FR-07 (second confirm screen) stays as it is. Real community team details are not added.
- **Built in:** items 1 and 2 in the follow-up after PR #1886; item 3 in its own PR, held.

## D-808. No bed recorded when none is ready, phone limits for own-ward forms, and a safety test exemption (1 January 2027)

- **Date:** 31 December 2026, 23:58 UTC (7:58 am AWST, 1 January 2027), three decision cards in the project chat. **Decided by:** Josh.
- **Decision:**
  1. MR-21 ("Yes, record no bed"): when a patient with no bed pulled for them is checked in and no bed is ready, no bed number is recorded. They show as arrived and waiting for a bed ("On the ward without a bed · No bed recorded" on the Bed board) until the ward places them. Bed counts are unchanged and still include them. This replaces the part of D-210 (H10) that put such a stay in the lowest free bed by number. When a bed is ready, the ward still chooses it. A bed already held for that person, and still free, is still used, including on a ward that has closed since (a closure keeps existing holds).
  2. R2-24-7 ("Yes, raise the limits"): the phone page-size limits, and their ceilings, rise to exactly what the hosted build measures for this PR merged with main on the nine screens over their limits (0.9 to 1.1 KB each, 1.1% to 3.5% in total since 31 December afternoon, inside the card's 1.5 KB and D-564's 5%). The hosted build measured main alone (`299b94c9b`) as already over these limits and slightly larger than this PR merged with it, so the extra came in on main (most likely PR #1890), not from own-ward forms; the card's yes covers the rise either way.
  3. Safety test ("Yes, update the test"): the protected engine safety test's closed-ward rule allows "Recorded in error, still here" (CORRECT_DEPARTURE) to put the same stay back on the same ward after that ward has closed, as it already allows Undo. The app does not change; a new test proves the ward stays closed and the bed figures return to their values before the departure.
- **Boundary:** no clinical value, colour or alert rule changes.
- **Built in:** PR #1892, with D-807 item 3.

## D-809. A full ward's yes makes no Pull the bed job, and the bed meeting says when a bed type could be short (1 January 2027)

- **Date:** 1 January 2027. R2-7-16 chosen on a decision card, 14:23 UTC (10:23 pm AWST): "Yes, stop creating it". Both pictures approved on the decision card `cmsg_014y46YtirVLJ8coHHtK5JdpH9k7ERJpMStjAok14TwGgH`, 14:57 UTC (10:57 pm AWST): "Build both as pictured", on the before and after page https://claude.ai/artifact/5RmGDNn4p58pyVhLib9R5p. **Decided by:** Josh.
- **Decision:**
  1. R2-7-16: when a ward with no bed ready says yes, no "Pull the bed" job is made. On Home (with its side panel), Alerts and the tasks panel the person sits in their own list, "Accepted, waiting for a bed", with no pull button. "No bed ready" is the same figure the pull itself is refused on. When that ward has a bed ready, they move back to "Accepted, bed not pulled" and the job appears. A person with a bed already kept for them keeps their job.
  2. Bed meeting: when no bed type's middle figure is short but a range runs from short to spare (D-710), "Tightest bed type" names the one that could be shortest and gives its range, instead of "No bed type is short tomorrow".
- **Boundary:** a full ward can still be asked and can still say yes (D-328). Accepted people stay in every count (D-420) and send no new alert. The patient page, Movements and the Referrals board keep their own pull step unchanged. No clinical value, colour or alert rule changes.

## D-810. Nine phone page limits rise for the accepted waiting list and community referral times (2 January 2027)

- **Date:** 1 January 2027, 17:14 UTC (1:14 am AWST, 2 January), decision card `cmsg_014y46YtirVLJ8coHHtK5JdpGGJcmab4FDDpRYb1NRdUeD`: "Yes, raise the limits". **Decided by:** Josh.
- **Decision:** the phone page-size limits and their ceilings rise on nine screens: Home by 2.3 KB, Referrals by 1.4 KB and the other seven by 0.3 to 0.5 KB. Each new limit is the size the hosted build measured with D-809 (PR #1895) and D-566 (PR #1897) in, plus 0.1 to 0.2 KB.
- **Why:** the limits had no spare room left, and no safe trim was found. Every rise stays inside D-564's 5% per screen. The ceiling file is a guard file, so it needed Josh's own yes.
- **Boundary:** no other limit changes, and no screen, clinical value or rule changes. The limits can be lowered again later.
- **Built in:** the page-size follow-up to PR #1895.

## D-811. Everyday fixes from the 2 January audit (2 January 2027)

- **Date:** 2 January 2027, 12:59 UTC (8:59 pm AWST), decision card `cmsg_014y46YtirVLJ8coHHtK5JdpYNi8gYY2WLcSLjGefK1mwZ`: "Fix all, as recommended", on the 63 faults and nine recommended answers in https://claude.ai/artifact/VWfcNMZBKg1o8dKxtmP85w. **Decided by:** Josh.
- **Decision:** the 50 everyday faults are fixed and go live once every check passes. Two of them settle a question:
  1. Question D (fault 8), extending D-76 item 2: the coordinator can ask more wards for any bed referral every asked ward declined, whoever sent it, with the earlier declines shown. D-76's other limits stand.
  2. Question I (fault 48): opening the ward's bed panel or a triage page is written to the access log, as opening the patient page is.
- **Also built, needing no new decision:** a signed triage goes only to desks that may see the person's full record (fault 1); people brought back to the ED stay counted, findable and on Legal forms (faults 5 and 6); accepted people with no bed yet count in "Coming in" on the ward TV and shift brief, as D-546 item 2 says (fault 30); a move to another ward is not counted as a discharge, as D-550 says (fault 51).
- **Boundary:** the 13 clinical-facing faults (2, 4, 7, 9, 10, 12 to 18 and 52) are not in this change. They wait in one held PR for Josh's clinical sign-off. No clinical value, time limit, colour or alert rule changes here.

## D-812. Everyday leftovers from the 2 January audit (3 January 2027)

- **Date:** 2 January 2027, 17:20 UTC (1:20 am AWST, 3 January), project chat, `cmsg_014y46YtirVLJ8coHHtK5JdpWZEwyqGSyD6scGPVBYnLxo`: "Finish and fix everything here". Built on the recommended answers to the leftovers listed on D-568's sign-off page. **Decided by:** Josh.
- **Decision:**
  1. The ward step of the referral form marks a ward that has already declined this person's current bed request, with the time ("Declined 10:17 am"). It blocks nothing: the ward can still be asked. A ward's "no bed yet" is a wait, not a decline, and is not marked. A ward asked again since is not marked. It reads the open journey and the one referral that journey names, never the person's other referrals (FD-23, D-19), so a referral with no open journey yet shows no mark.
  2. Someone diverted back to the ED reads "Diverted, pulled bed to be released" in the Movements time bands and on the phone panel, not "Moving". The bed stays pulled until someone releases it.
  3. A desk covering more than one ward reads "your wards" in Alerts.
  4. On the ED clinical TV, "Not recorded" in the Bay column no longer runs into the Legal column (a tidy-up under D-800).
- **Boundary:** a community team is never told which ward declined (D-657), so it sees no mark. No clinical value, time limit, colour or alert rule changes. The clinical-facing leftovers wait for Josh's separate sign-off.
