# Regulatory classification: is Ward Flow a medical device?

_Created 2026-11-10, updated 2026-12-04 (audit 15, D-347) and 2026-12-05 (triage suggestions removed, D-351) - audit item M62 (source A42), real-data gate (D-111 item 8, audit item 42); drafted on branch `claude/project-thread-bnphlk` (from `main` `29352cd0`); Documentation owns._

**Status:** the drafter's reasoning, for a qualified regulatory adviser to test. **It is not a
regulatory opinion.** A written view from a qualified adviser costs money, so it needs Josh's
spending approval with a hard cap before anyone is engaged. No adviser has been asked.

**Done when:** the adviser's written view is filed beside this page and the
[Clinical Safety Case section 2.4](CLINICAL-SAFETY-CASE.md#24-regulatory-status-for-a-regulatory-adviser-to-confirm)
is updated to match it.

**Update, 4 December 2026 (audit 15, D-347):** the exclusion items and the TGA guidance were
checked against the TGA's published pages. The TGA republished its guidance on excluded software
on 16 March 2026. Section 2 now names the two exclusion items and the rule that every feature
must meet them. Other references are still from memory, and the adviser must confirm each one,
including item numbers and any amendments.

## 1. The intended purpose being assessed

From [Clinical Safety Case section 2.1](CLINICAL-SAFETY-CASE.md#21-intended-purpose): a shared,
current view of mental health bed capacity, ED waits, referrals, ward answers, transport and typed
Mental Health Act form details, **so that people decide placements**. The signed intended purpose
statement (D-87) replaces this once signed; the adviser should assess that statement.

It deliberately does not score risk or acuity, suggest or rank wards, re-sort the ED queue,
calculate Mental Health Act periods or expiry, release beds automatically, or email patient
details ([section 2.3](CLINICAL-SAFETY-CASE.md#23-out-of-scope-what-ward-flow-deliberately-does-not-do)).
`tests/ward-never-build-drift-guard.test.ts` and `tests/ward-ruling-guardrails.test.ts` guard
common forms of drift.

## 2. Drafter's reasoning

1. **Definition.** Under the Therapeutic Goods Act 1989, software is a medical device when its
   manufacturer intends it to be used for a therapeutic purpose such as diagnosis, prevention,
   monitoring, prediction, prognosis, treatment or alleviation of disease (section 41BD, to
   confirm). Intended purpose is judged from labelling, instructions, claims and how the product
   is presented, not only from what the code can do.
2. **Software exclusions.** Since 2021 the Therapeutic Goods (Excluded Goods) Determination 2018
   excludes some software. Two items matter here (checked 4 December 2026 against the TGA
   guidance republished 16 March 2026):
   - **item 14G**, software "for the administration or management of health processes or
     facilities". The guidance names hospital bed management, admissions, schedules and
     workflow. It does not apply to software intended to manage individual patient care;
   - **item 14J**, clinical workflow software that tells a user what work to do, but not what
     decisions to make.

   The guidance says **every feature** of a product must meet the exclusion criteria. One
   feature that falls outside them can bring the product inside the device definition. Its
   "not excluded" example is admissions software that gives recommendations or suggestions.

3. **Ward Flow against the exclusions.** Bed capacity, waits, referrals, transport and ward
   answers are administration of a health facility (14G). Showing each desk the referrals, answers and
   transport steps waiting on it is clinical workflow (14J). Typed form details are shown as typed, not
   calculated (D-70, D-93). People make every placement decision. On this reading most of Ward
   Flow fits the exclusions. The triage form's suggestion chips ("Suggested from mental state",
   "Suggested from risk flags") and its urgency and follow-up hints were close to the TGA's
   "recommendations and suggestions" example, so Josh had them removed on 5 December 2026
   (D-351). The clinician picks every risk, problem, urgency and follow-up from fixed lists.
4. **Not relying on the clinical decision support exemption.** If any part were found to support a
   clinical recommendation, the clinical decision support software exemption (Therapeutic Goods
   (Medical Devices) Regulations 2002, Schedule 4, to confirm) could apply, but it brings duties
   (notifying the TGA, reporting adverse events). The design aim is to stay outside the device
   definition, not to rely on that exemption.

## 3. What would change the answer

Any of these could make Ward Flow, or a part of it, a medical device. Each is already on the
never-build list or guarded, but the adviser should confirm the list is complete:

| Change                                                    | Why it matters                          | Guard today                                     |
| --------------------------------------------------------- | --------------------------------------- | ----------------------------------------------- |
| A risk, acuity or priority score                          | Predicts or ranks a clinical state      | Never-build rule; drift guard test              |
| Suggesting, ranking or pre-selecting a ward for a patient | Recommends a clinical placement         | D-71 items 2 and 6; ruling guard tests          |
| Calculating Mental Health Act periods or expiry           | Calculates a legal and clinical outcome | D-93; ruling guard tests                        |
| Re-ordering the ED queue by anything but wait order       | Triage-like prioritisation              | D-71 item 3, D-32                               |
| Alerts that tell staff what clinical action to take       | Could be treatment-directing            | Fixed alert text only                           |
| Suggesting a risk, problem, urgency or follow-up          | Recommends a clinical answer            | D-351; drift guard test                         |
| Marketing or training material claiming clinical benefit  | Intended purpose includes claims        | **No guard.** Review all wording before a pilot |

## 4. Questions for the adviser

1. **First question:** with its suggestions removed (D-351), does the triage form, with its
   urgency tiers, see-by time and safety plan builder, still count as decision support, or
   as managing individual patient care outside item 14G?
2. Does the signed intended purpose statement fall within item 14G or 14J?
3. Do the typed legal form times, shown as typed with no countdown (D-93), change that?
4. Do "Distance only, not suitability" road times (D-71 item 6) or the neutral fit line (D-110)
   count as decision support?
5. If a health service runs Ward Flow, who is the manufacturer for TGA purposes?
6. Is anything in section 3 missing?

## 5. Record

| Item                             | Who | Date | Where filed |
| -------------------------------- | --- | ---- | ----------- |
| Spending approval and cap (Josh) |     |      |             |
| Adviser engaged                  |     |      |             |
| Written view received            |     |      |             |
| Clinical Safety Case 2.4 updated |     |      |             |
