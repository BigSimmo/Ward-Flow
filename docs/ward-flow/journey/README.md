# Ward journey: current command models and selective route

_Updated 2026-11-03 — model every current command, review route semantics and detect source drift; Documentation owns._

**Audience:** engineers and reviewers tracing Ward Flow behaviour. Current implementation, tests
and owner decisions establish behaviour. The route illustrates the central patient path; it does
not draw every possible ordering of commands or certify a clinical workflow.

The **Current events** tab accounts for every current `EVENT_ROLE` key. **Diagram-reviewed**
entries have reviewed route/action notes. **Modelled** entries add before/after diagrams with
payload, scope, guards, effects and relevant existing test references. The former 74 catalogue-only
gaps now have these models. A before/after record update does not necessarily advance a patient
stage. Event-level roles do not establish authenticated place scope. Source review and test
references are separate from executed tests or end-to-end acceptance.

## Read it

```sh
node docs/ward-flow/journey/serve.mjs
```

Open the printed loopback URL. The reader is `ward-journey-explorer.html`; no backend, credentials
or provider calls are needed. Source paths refer to the recorded local checkout; publication of that revision is not verified. The source-contract
fingerprint identifies extracted event identities, roles, source-reference paths/lines and notice
kinds. It does not certify handler bodies or historical prose. Provenance also reports uncommitted
inputs; it is distinct from the wrapper’s broader input-race fingerprint.

## Verify and refresh safely

```sh
node docs/ward-flow/journey/verify.mjs --check
node docs/ward-flow/journey/verify.mjs --prove
node docs/ward-flow/journey/verify.mjs --write
```

These commands need plain Node, no installed packages. They run the build in a temporary tree.
`--check` compares five reader outputs without writing the checkout. `--prove` runs mutation
proofs only in that temporary tree. `--write` adopts reader outputs only after the full build
succeeds and confirms the original input fingerprint is unchanged. Do not run the older direct
`build.mjs --prove` command in a working checkout: those probes deliberately modify their inputs.

The checked reader outputs are vocabulary, route layout, explorer HTML, BPMN and the flat
inventory. Build-time/revision provenance is reported separately from content drift. Dated
`WHAT-CHANGED.md`, `map-snapshot.json` and `refusal-coverage.json` are retained historical evidence,
not regeneration gates. No new coverage execution is implied; missing/mismatched coverage is
shown as unknown. The current event catalogue is not a count of separately supported staff jobs.

## Sources and maintenance

- `source-contracts.mjs` discovers the unique exported `EVENT_ROLE` and `NoticeKind` declarations.
  Missing/ambiguous declarations and incomplete parses refuse; declaration moves are discovered.
- `actions.json`, `machines.json` and `rebuild-map.mjs` contain the selective route, state machines,
  gates, resource notes and gap descriptions. The source comparison covered all 97 original actions,
  eleven machines, route nodes, gate rows and resource ledgers. Selected refusal examples are not
  an exhaustive list of refusals or proof that a screen can reach every branch.
- `event-dispositions.json` now contains the additional command models. Every model requires payload,
  scope, guards, effects, before/after notes, existing test paths and reviewed source references.
  A new event must have diagram action notes or a complete command model; no blanket exclusion or
  catalogue-only placeholder clears the check. Obsolete and duplicate entries refuse.
- Each action's `review`, each command model's `sources`, and the diagram's `review` record source
  SHA256 digests. A cited source-file edit refuses generation until someone compares the changed
  behaviour and updates the notes and review record. Whole-file digests are deliberately conservative:
  an unrelated change in a cited file can also require review. Generation never refreshes these
  digests automatically. A matching digest proves file identity, not that a reviewer was correct.
- `explorer-template.html` renders the route and current models. `MAP-INVENTORY.md` records the
  models, references and their digests in a text form reviewers can diff.

When a source change trips the check, inspect the changed handler, payload, access boundary and
relevant tests. Correct the affected notes, then record the reviewed source's digest (for example,
`sha256sum src/components/ward-management/ward-flow-placement-events.ts`) in the corresponding
review records. Do not bulk-refresh digests to silence the gate. For a new command, add its real
transition or record effects and evidence; event names alone are insufficient. Run `--write`,
`--check` and `--prove` after the settled owned change. CI runs the check, while the mutation proofs
are an explicit local command. Provider state, backup/restore and physical-device acceptance remain
separate checks. The guide below is retained historical evidence rather than current instructions.

Source digest re-reviewed for D-567 (2 January 2027). Baseline was `origin/main` at `1d4f5221b`. One cited file changed: `use-ward-referral-drawer-state.ts`, where the sent receipt now reads its due time from the shared reply rules. No command, payload, role or engine refusal changed. Its one citation moved by line diff and took the new digest.

Source digests re-reviewed for D-566 (1 January 2027). Baseline was `origin/main` at `0c5f65ed0`; the old digest of each stale citation was first checked equal to the baseline file. Three cited files changed: `use-ward-referral-drawer-state.ts`, `referral-match.tsx` and `shortlist-panel.tsx`. They only pass the community reply limit and team hours into the due and overdue words on screen. No command, payload, role or engine refusal changed. None of the 7 citations sat on a changed line; all 7 moved by line diff and took the new digest.

Source digests re-reviewed for D-809 (1 January 2027). Baseline was `origin/main` at `2c856e4f6`. Four cited files changed: `shortlist-panel.tsx`, `ward-tasks-drawer.tsx`, `alerts-screen.tsx` and `ward-derivations.ts`. The change only decides which list an accepted person sits in on screen: with no bed ready they wait in "Accepted, waiting for a bed" with no pull button. No command, payload, role or engine refusal changed. None of the 12 citations sat on a changed line; 11 moved by line diff, and all 12 took the new digest.

Source digests re-reviewed for MR-21 and D-808 (1 January 2027). Baseline was `origin/main` at `299b94c9b`. `ward-flow-transport-events.ts` changed in one place: an arrival with no pulled stay and no ready bed records no bed number (it had taken the lowest free number). One comment line above it was reworded. No citation sat on a changed line; 39 citations moved by line diff and took the new digest. The `PATIENT_ARRIVED` note in `actions.json` was corrected to match. After review, a bed held for the person and still free is still used at check-in, even on a ward closed since (four lines added near line 845); 39 citations moved again by line diff and took the new digest, none on a changed line.

Source digests re-reviewed for the merge of `origin/main` (PR #1867 and later) into the held clinical update (PR #1868), 31 December 2026. Each citation's old digest was matched to the file version it named (either side of the merge or the base `5459055`), then its line was mapped through a line diff to the merged file. 949 of 1185 citations were stale: 928 only moved or needed a new digest, and 21 sat on lines that had changed and were re-pointed by hand. One of those, the cockpit's "this ward did not book the job" line under `CANCEL_TRANSPORT`, was removed because the screen now hides the control instead. The notice list is thirty-one kinds after the merge, and the `RECORD_DIVERSION` note now covers changing a recorded destination. This re-points citations and combines both sides' notes; the descriptions were not each re-read against the merged code, and it is not a running-app check or clinical sign-off. Refusal line numbers in `actions.json` carry no digest and were not re-pointed.

Source digests re-reviewed for the first set of audit fixes (PR #1863, D-496, 26 December 2026). Baseline was `origin/main` at `973f50eb0`; the old digest of each of the 359 stale citations was first checked equal to the baseline file, then every cited line was mapped through a line diff. No citation sat on a changed line, so only line numbers and digests moved. The behaviour changes were read in the diff and the notes for END_LEAVE_BED, RAISE_REFERRAL, CONFIRM_CAPACITY and HOLD_REFERRAL_BED corrected.

Source digests re-reviewed for the ward page load change (23 December 2026). Baseline was `origin/main` at `bc4abbdeb`; the old digest of each stale citation was first checked equal to the baseline file. `ward/ward-screen.tsx` changed two import lines only, one for one: `WardBedMoveReasonForm` now comes from `ward-on-demand.tsx`, which loads it when the browser is idle. No dispatch, payload, role, guard or cited line changed.

Source digests re-reviewed for the BedChart review fixes (PR #1851, 20 December 2026). Baseline was `origin/main` at `88a2b90`; the old digest of each stale citation was first checked equal to the baseline file. `patients/patient-now-screen.tsx` only gained a `REFER_TO_UNITS` gate on the Withdraw referral row (lines 1127 to 1131), so its citations at 583 to 964 and line 1 did not move and the citation at 1642 moved to 1646 with its line unchanged. `ward-bed-hold.ts` only gained `pullLapsedBeforeBooking` after line 163; its citation at 157 did not move. No cited dispatch, payload, role or guard changed.

Source digests re-reviewed for the held leave fix (PR #1852, 20 December 2026). Baseline was `origin/main` at `88a2b90`; the old digest was first checked equal to the baseline file. `ward-model-leave.ts` only gained `leaveReturnPassed` and `onOrderLeaveReturnPassed` after line 96; its one citation (line 1, the machine's model source) did not move and no cited state or guard changed.

Source digests re-reviewed for the merge of `origin/main` (PR #1847, say-once and look fixes) into PR #1849 (D-490, 19 December 2026). 72 stale citations; the old digest of each was first checked equal to the PR #1849 head or the `origin/main` file, then every cited line was mapped through a line diff to the merged file. No citation sat on a changed line, so only line numbers and digests moved; each side's own behaviour changes were reviewed in its own PR and both are kept.

Source digests re-reviewed for the shared-helper move (D-490, 19 December 2026; Josh approved the refresh). Baseline was `f8054f9b5`; the old digest of every stale citation was first checked equal to the baseline file, then every cited line was mapped through a line diff. Pure moves and re-exports: `ward-expected-bed-time.ts`, `ward-referral-contact.ts` and `ward-interim-plan.ts` hold the moved helpers with identical bodies (`interimPlanOf` inlines the same step-3 find that `lastEscalationCall` did). `referral-owner-and-calls-model.ts`, `ed-screen-referred.tsx`, `ward-flow-loop-check-events.ts`, `ward-loop-checks.ts` and `escalation-calls.ts` only lost or re-imported them, and `ward-model.ts` swapped a type-only import. In `movement-loop-checks.tsx` the bed-time picker is now a `ListPicker` and the error line a `StateLine`; the dispatch and payload are unchanged. The `RECORD_EXPECTED_BED_TIME` check line now cites `expectedBedTimeAllowed` in `ward-expected-bed-time.ts`. No cited line sat on a changed line otherwise.

Source digests re-reviewed for the 18 December 2026 items 1-69 build (21 stale citations in 6 files: `ward/ward-screen.tsx`, `officer/officer-screen.tsx`, `tools/ward-tool-feed.tsx`, `governance-registers.tsx`, `ward/ward-drawer-discharge-date.tsx` and `out-of-area/out-of-area-board.tsx`). Baseline was `origin/main` at `40fb11b`; the old digest of every stale citation was first checked equal to the baseline file, then every cited line was mapped through a line diff of each file. No citation sat on a changed line; 3 only moved (`ward-screen.tsx` `RELEASE_PULL` 1841 to 1847, `governance-registers.tsx` 621 to 624, `ward-drawer-discharge-date.tsx` 87 to 88) and the other 18 kept their line number. No dispatch, payload, role or guard changed in any cited handler. Items 3, 62 and 27 were reverted, so `ward-flow-provider.tsx` is unchanged against `origin/main` (net) and its citations are not stale. In `ward-drawer-discharge-date.tsx` the Later date button uses `aria-disabled`, the picked day chip is hidden while the stepper shows, and a quick pick hides the stepper again; the cited line (88) did not move and the dispatch, payload and guards are unchanged.

- `ward-drawer-discharge-date.tsx` (item 7): Today, Tomorrow and +2 days replace the day stepper, with a Later date button that reveals the stepper from day 3. `UPDATE_EXPECTED_DISCHARGE` is dispatched with the same payload and guards. Its control note says so.
- `ward-screen.tsx` (item 1): the hero step opens the Referrals tab when any referral waits; `referralsWaiting` is computed earlier in the component. The cited dispatch lines are untouched.
- Wording and layout only: `officer-screen.tsx` (item 8, the blocked step button carries its own reason), `ward-tool-feed.tsx` (an icon on the empty state), `governance-registers.tsx` (items 5, 20 and 21, the access admin's request count, no empty hero band and no captured events card; the `REVIEW_AUDIT_EVENT` dispatch is unchanged), `out-of-area-board.tsx` (the empty line now uses the shared empty state).

Source digests re-reviewed for the friction fixes 141 to 200 (18 December 2026, about 75 stale events). Baseline was `origin/main`; the old digest of every stale citation was first checked equal to the baseline file, then every cited line was mapped through a line diff. None sat on a changed line (the cited text is identical at its new line), so each `line` only moved. Route-semantics changes noted: `RELEASE_PULL` and `CANCEL_TRANSPORT` are one-tap reasons beside Extend pull with an Undo (`UNDO_RELEASE_STEP`); `PATIENT_ARRIVED` is reached by Check in, then Record check-in (D-441); `END_LEAVE_BED` is also raised by the bed drawer's Record return (item 161); `UNDO_BED_STEP` also takes back stay steps and `MARK_WEEKEND_DISCHARGE_REVIEWED` a single tick; `PULL_PATIENT` from Coming and going never pre-chooses the bed; the `PATIENT_COLLECTED` identity refusal no longer names the UMRN. Everything else is wording or layout only.

Source digests re-reviewed for the bug-hunt fixes CARE-7 and CARE-8 (D-410, 7 December 2026; Josh approved the refresh). Baseline was `origin/main` at `fd0b28a22`; the old digest of every stale citation was first checked equal to the baseline file, then every cited line was mapped through a line diff. `out-of-area/out-of-area-board.tsx` (CARE-8: the empty-state headings no longer claim every return is planned while some records are unchecked). Only heading text changed (CARE-7 ended up outside reviewed files: the blocker editor no longer shows its own second toast); no dispatch, payload, role or guard changed, and no cited line sat on a changed line.

Source digests re-reviewed for the 5 December 2026 build merge (the 22d, K8, 42a, C13, C15 and 5 December audit items, about 60 cited files). Baseline was `origin/main`; the old digest of every stale citation was first checked equal to the baseline file, then every cited line was mapped through a line diff of each file. Three citations sat on a changed line (all `BOOK_TRANSPORT`) and were re-pointed by hand; the rest only moved. Almost all the stale reviews come from one insertion in `ward-flow-event-roles.ts` and one in `ward-flow-reducer.ts`, which shift every later cited line.

- New event `MARK_STAY_ESCALATED` (22d, Josh, 4 December): the ward, coordinator or bed manager records that a stay past the 72 hour point was escalated to the Bed manager, Executive or Coordinator, once per expected date. It appends to `stayEscalations` only and changes no date, bed or plan. Its command model is in `event-dispositions.json`.
- `ward-flow-transport-events.ts`, `ward-flow-events.ts`, `ward-bed-hold.ts`, `ed-blocked-reasons.ts`, `patient-transit-operations.tsx`, `patient-status-card.tsx`, `officer-needs-transport.tsx`: `BOOK_TRANSPORT` no longer refuses a pull past its time limit outright. It is accepted when it carries `bedStillHeldConfirmed` (the form's tick, "I have checked with the receiving ward that the bed is still held"); without it the booking is still refused with the new wording. Nothing releases the pull on its own (D-336). The `BOOK_TRANSPORT` notes and refusal, and the `EXTEND_PULL` guard note, say so.
- `ward-flow-placement-events.ts`: `PULL_PATIENT` refuses a pull time before the journey was opened or the ward accepted it (MECH-11). A new refusal is added to its notes; `EXTEND_PULL` and the other placement events are unchanged.
- `ward-flow-bed-events.ts`, `ward-board-clinically-ready.tsx`: `SET_CLINICALLY_READY` checks the chase-by day against today only when it differs from the saved day. `SET_BED_PREPARATION` records `readyAt` the first time a vacated bed is marked ready and clears it when the mark goes back. Both notes say so.
- `ward-restrictive-practice.ts`, `ward-flow-restrictive-practice-events.ts`: restrictive practice entries get a boundary tolerance at 24 hours (a time within it may carry the late reason or not), and `RECORD_RESTRICTIVE_PRACTICE_END` records `endRecordedAt` so a saved late end is checked for its reason. Incidents keep their strict one day window. The start and end models say so.
- `ward-undo.ts`, `ward-flow-undo-events.ts`: an Undo drops a notice nobody has read, but a notice already read stays, marked "Withdrawn:", and the Undo toast says a phone alert already sent cannot be recalled. The effects of `UNDO_REFERRAL_DECISION` and the step Undo events say so.
- `ward-flow-referral-answer-events.ts`, `use-ward-referral-drawer-state.ts`: `RECEIVE_REFERRAL` with no risk answer is refused with a clearer sentence, and the drawer passes its unsent-draft state. No guard, role or payload changed.
- `ward-flow-provider.tsx`, `ward-demo-panel.tsx`: Tools, Demo, Reset on a device's own demo also runs the provider's clear-down (`clearDemoDeviceState`); the `RESET_SCENARIO` event is unchanged. The `RESET_SCENARIO` control note says so.
- `upload-forms-modal.tsx`, `officer-forms-pack.tsx`: a chosen file is checked (empty, over 2 MB, type read from its first bytes) and can be previewed; the pack's Referral or order slot also accepts Forms 3B and 6A. `UPLOAD_PATIENT_FORM` itself is unchanged and stores metadata only. Its control note says so.
- Wording and layout only, no dispatch, payload, role or guard changed: refusals shown on screens now read in staff words through `refusalReasonText` (`ed-screen.tsx`, `legal-forms-screen.tsx`, `arrival-time-modal.tsx`, `ward-answer-view.tsx`, `ward-tool-feed.tsx`); the discharge board's recorded-goal counts (`discharge-board.tsx`); the new-referral link in `ward-screen.tsx` drops its category parameter; the ED undo, clock, inbox, handover and other cited events whose files only moved lines.

Source digests re-reviewed for the twelve approved screen changes and the Ready to move rename (D-352, 4 December 2026, 18 cited files; Josh approved the sign-off). Baseline was `main` at `09f5f2cfa`; every cited line was mapped through a line diff of each file, and none sat on a changed line.

- `ward-flow-transport-events.ts`, `ward-flow-events.ts`: `BOOK_TRANSPORT` may carry an escort type (nurse, security, nurse and security, or police), only with an escort; any other type is refused. Its notes say so.
- `ward-flow-record-stay-events.ts`, `ward-flow-storage-validation.ts`, `ward-model-leave.ts`: `RECORD_LEAVE_BED` may carry an advisory carer-told tick, stored on the leave bed and never refusing. Its notes say so.
- `ward-flow-referral-answer-events.ts`: a repeated submission id on `RECEIVE_REFERRAL` is still refused, now in staff words. `ward-flow-placement-events.ts`: the no Ready bed refusal names the Ready count only. No guard changed.
- The other eleven files (ED row menu and blocked reasons, shortlist, movement drawer and cockpit, officer screen, patient pages, transit panel, transport exception dialog, bed hold extension) change wording for the Ready to move rename (including the movement drawer's stepper label), the Find a bed preset, or screen layout. No dispatch, payload, role or guard changed.

Source digests re-reviewed for the clinical practice fixes (D-333, 3 December 2026, 5 cited files). Baseline was `main` at `fcd29629e`; every cited line, and every refusal's source line, was mapped through a line diff of each file, and a citation on a changed line would have been flagged (none was).

- `ward-flow-bed-events.ts`, `ward-flow-storage-validation.ts`: `SET_CLINICALLY_READY` may carry a delay owner from `DELAY_OWNERS` and a chase-by day of today or later, and refuses an unlisted owner or an earlier day. The event's notes and two new refusals are added; the other guards are unchanged.
- `ward-derivations.ts`, `ward-board-clinically-ready.tsx`: derivation and screen only. No dispatch, role or guard changed.
- `ward-inbox-reducer.ts` (review fix): the one "All wards full" row (`ALL_WARDS_FULL_INBOX_ID`) counts as waiting, not act now, and `ACKNOWLEDGE_INBOX_ITEM`, ownership and snooze accept it while any open journey has no ward accepted. The per-person no-eligible-bed rows and every other inbox guard are unchanged.

Source digests re-reviewed for the D-332 follow-up (3 December 2026), after main was merged in: `patients/patient-now-screen.tsx`, `referrals/use-ward-referral-drawer-state.ts`, `ward-flow-bed-events.ts`, `ward-flow-event-roles.ts`, `ward-flow-events.ts`, `ward-flow-record-legal-events.ts`, `ward-flow-reducer.ts` and `ward-inbox-reducer.ts`. New: the `CHANGE_LEAVE_RETURN_TIME` event (ward and coordinator, keeps the earlier return time on the leave bed), a typed CTO end time, the inbox snooze counting a missing legal status as on an order, and the referral send waiting for a risk answer. In `patient-now-screen.tsx` the leave, ED, return and discharge saves now share one helper, so each of its eight cited lines was re-pointed at that action's own dispatch line. No other dispatch, payload, role or guard changed.

Source digests re-reviewed again for two D-332 review fixes (3 December 2026): `ward-flow-record-legal-events.ts`, `ward-flow-storage-validation.ts`, `ward-patients.ts`, `ward-legal-order-rules.ts` and `movements/movement-workflow-actions.tsx`. An ended community treatment order now keeps its typed end time when the next order is recorded, and a same-code continuation with no end time now says the earlier end time will no longer be shown. Cited lines were mapped by a line diff and none sat on a changed line.

Source digests re-reviewed a third time for the D-332 CI fixes (3 December 2026): in `patients/patient-now-screen.tsx` each stay change now calls `dispatch` with its own literal event type inside the shared helper, so every cited line was re-pointed at its `type:` line; `ward/ward-pull-then-arrive.tsx` reads the risks from the ward's own inbox entry only. No event, payload, role or guard changed.

Source review for the reservation reload repair (JOSA-755, 18 December 2026). Compared reducer revisions at `39de974ee` and `7242be118`. The shared release helper now marks a numbered-bed capacity disagreement when a stage-only reservation has no admission row. The storage validator accepts that marker only without an admission ID and retains the count bounds. The repair preserves bed counts and command permissions. All 65 event and action citations still point to the same reducer text one line later. The three state-machine citations also match their previous source text. The ED deterioration model cites the new marker and the synthetic reload regression test.

Source digest re-reviewed for the ED deterioration bed fix (D-332, 3 December 2026): `ward-flow-reducer.ts`. Releasing a seeded stage-only hold (no reservation row) no longer raises the Ready figure past the empty bed numbers; it records the disagreement for re-confirmation instead, and on an all-locked ward the released bed counts as locked. Cited lines were mapped by a line diff and none sat on a changed line.

Source digests re-reviewed for the mental health safety audit (D-332, 3 December 2026, 5 cited files). Baseline was `main` at `e75c8338b`; every cited line was mapped through a line diff of each file, and a citation on a changed line would have been flagged (none was).

- `movement-workflow-actions.tsx`, `legal-forms-sheets.tsx`: a continuation or new form that replaces an end time in force now says so beside the form. It never blocks, and no dispatch, payload or role changed.
- `ward-screen.tsx`, `ward-eligibility.ts`: the pull sheet takes the whole unit and the specialling gate is exported. No dispatch, role or guard changed.
- `community-screen.tsx`: lines moved only.

Source digests re-reviewed for the audit remediation PR (3 December 2026, 6 cited files). Baseline was `main` at `e75c8338b`; every cited line was mapped through a line diff of each file, and a citation on a changed line would have been flagged (none was).

- Reviewed again on 3 December against the 19 October access ruling. A new journey for an accepted ED or ambulance referral requires coverage of both the sending ED and the accepting ward. The ward placement form and shared pull form explain who can start it when either place is outside the desk. Community journeys have no sending ED. Reopening a linked journey still uses its existing pull checks. The release action and ED arrival recording rule are unchanged.
- Reviewed the source references for the shared command access check. The same record and meeting-subject checks now also identify stale-save candidates in the backend. The authorised targets and refusal order are unchanged.
- `ward-flow-bed-events.ts`: `EVALUATE_LEAVE_BED_WARNINGS` returns the same state when it warns nobody. What it records and sends is unchanged.
- `ward-flow-protected-record-events.ts`: a comment only (seeded governance entries are reviewable in demo mode only).
- `ward-flow-reducer.ts`: the demo overlays moved to `ward-seed-demo-overlays.ts`, which skips them in a live shared build. No event, role or guard changed.
- `community-screen.tsx`: a shared workspace shows no demo UMRN and no Midland demo count. No dispatch, payload or role changed.

Source digests re-reviewed for D-334 to D-337 (3 December 2026, data engine audit fixes, 5 cited files, 328 citations). Baseline was `main` at `ed6e7d5f`; every cited line was mapped through a line diff of each file, and a citation on a changed line would have been flagged (none was). Re-run after merging `main` at `30be6d0d` and again at `dd3f149a` (338 citations each time, none flagged).

- `ward-flow-events.ts`, `ward-flow-event-roles.ts`, `ward-flow-referral-answer-events.ts`: a new coordinator-only `WITHDRAW_REFERRAL_ACCEPTANCE` (D-334) is added beside the existing cases; no cited event's handler, payload or roles changed.
- `ward-flow-record-stay-events.ts`: `RECORD_LEAVING` now also closes an open ward-to-ward transfer referral for the departing stay (D-335); its note above says so. No other cited event changed.
- `ward-flow-protected-record-events.ts` (and a second pass on `ward-flow-record-stay-events.ts`, 41 citations, baseline `20d5eb3a`): `RECORD_PATIENT_DISCHARGE` closes the same open transfer, and only ward arms close; a community follow-up arm stays (review finding, 3 December 2026). Its note above says so.
- `ward-flow-reducer.ts`: the shared bed release gives a seeded hold on a ward of one bed kind back as that kind (an all-locked ward no longer gains a free open bed). No route, role or place rule changed.

Source digests re-reviewed for D-328 (2 December 2026, full wards accept and wait for a bed, 8 cited files). Baseline was `main` at `ce5452fb6`; every cited line was mapped through a line diff of each file, and a citation on a changed line would have been flagged (none was).

- `ward-flow-referral-answer-events.ts`, `ward-flow-reducer.ts`, `ward-eligibility.ts`: `ACCEPT_REFERRAL` with no bed number and `ACCEPT_IN_PRINCIPLE` set the bed-count checks aside when the only bed failure is no ready bed or no locked bed free. `HOLD_REFERRAL_BED` and `PULL_PATIENT` still check every gate. No role or place rule changed.
- `ward-flow-referral-send-events.ts`, `ward-flow-referral-ask-events.ts`: `REFER_TO_UNITS` and `ASK_MORE_WARDS` may ask a ward that fits with no bed now. A closed ward is still refused.
- `referrals/referral-match.tsx`, `coordinator/shortlist-panel.tsx`, `patients/patient-transit-operations.tsx`: such a ward is choosable and reads "waits for a bed". No other dispatch changed.

Source digests re-reviewed for item 2c (1 December 2026, D-322 2c). Baseline was this branch after #1751; cited lines were mapped through a line diff of each file, and a citation on a changed line would have been flagged (none was).

- `ward-flow-referral-send-events.ts`: `RAISE_REFERRAL` now writes `edArrivalNotRecorded` when a request is raised at an ED with no arrival typed and none recorded on a continued acceptance. `RECORD_ED_ARRIVAL_TIME` clears it, keeps no raise time as an arrival, takes an Undo guard (`expectedArrivedAt`) and, for the Undo of an added time, `restoreNotRecorded`. No role, place rule or other event changed.
- `ward-flow-events.ts`, `ward-model.ts`, `ward-flow-storage-validation.ts`: the two optional Undo fields and the stored flag. Additive.
- ED screens, handover, movements, delays, statistics, reports and search: every ED wait now reads the shared helpers, so a flagged row reads "ED arrival time not recorded" and is never past a wait limit. No dispatch changed; the row menu's item reads "Add ED arrival time" until a time is recorded.

Source digests re-reviewed for items 28 and 2 (1 December 2026, D-322, 11 cited files). Baseline was `main` at `fb3be21e0` (and the mock-up branch for the new citations); every cited line was mapped through a line diff of each file, and a citation on a changed line would have been flagged (none was).

- `ward-flow-events.ts`, `ward-flow-event-roles.ts`, `ward-flow-reducer.ts`, `ward-permit-place-rules.ts`: the new `RECORD_ED_ARRIVAL_TIME` event, its roles (ED and coordinator), its reducer case and its own-ED place rule, plus the optional `edArrivedAt` on `RAISE_REFERRAL`. Additive; no other event's payload, role or guard changed. Its command model is in `event-dispositions.json`.
- `ward-flow-referral-send-events.ts`: `RAISE_REFERRAL` takes a typed ED arrival (refused when not from an ED or in the future), records `requestedAt` and the first `edArrivalHistory` entry, and its referred stage change is stamped at the send, not the ED arrival. The continued-acceptance arrival rule of #1749 is unchanged when no arrival is typed. `edArrivalNotRecorded` is still not written (step 2c).
- `ward-flow-referral-answer-events.ts`: `RECEIVE_REFERRAL` accepts a ward arm marked `coordinatorToPlace` only from ED or community, only with no ward named and only while no ward matches; a ward cannot answer that arm until the coordinator places it. The `RECEIVE_REFERRAL` and ward-answer notes say so.
- `ward-model.ts`, `ward-flow-storage-validation.ts`: the optional `requestedAt`, `edArrivalHistory` and `coordinatorToPlace` fields and their stored shapes. Additive.
- `ed/ed-screen.tsx`, `ed/ed-screen-row-menu.tsx`, `referrals/use-ward-referral-drawer-state.ts`: the ED form's arrival box, the row menu's "Change ED arrival time" and the referral form's send to the bed coordinator. No other dispatch changed.

Source digests re-reviewed for the r10 build (28 November 2026, simplification audit four, 46 cited files):

- Each cited dispatch was compared against `origin/main`. Nothing changed an event name, a payload field, a role or a guard. Cited lines moved with the edits, and each was mapped through a line-by-line diff of the file and checked by its surrounding code, except where noted below.
- `release-pulled-bed-sheet.tsx` (new): the one "Release pulled bed" sheet now holds the `RELEASE_PULL`, `RELEASE_HELD_BED` and `RELEASE_DIVERTED_BED` dispatches (lines 88, 90 and 91). Alerts, the movement workspace, the ward's arrivals and the ED list open it in place of the reason box in the alert drawer and the separate confirm dialogs. The reason is chosen once (or stated, for a stopped or diverted move), the button names the patient, and the toast's Undo (`UNDO_RELEASE_STEP`, which now also covers `RELEASE_DIVERTED_BED` in `ward-undo.ts`) brings the bed back. The three events' screen notes and cited sources say so.
- `movements/movement-drawer.tsx`: the urgent flag is now a "Flag urgent" menu headed "Flag urgent because" (with a toast Undo) and "Remove" when flagged, and the phone sheet's More menu offers the same; the two dispatches are typed once in `flagUrgent` and `clearUrgentFlag` (lines 89 and 93). The `FLAG_MOVEMENT_URGENT` and `CLEAR_MOVEMENT_URGENT_FLAG` control notes were corrected.
- `ed/ed-lists-desktop.tsx`: the medical clearance and arrival dispatches are unchanged; the clearance section now shows "Record medically cleared" and "Record not medically cleared" as two buttons (lines 224 and 423).
- `ward/ward-screen.tsx` and `board/ward-board.tsx`: `RECORD_LEAVING` carries `awaitingTransport` only when the box is ticked, as its notes already said.
- Toast and placeholder wording only (Undo toasts now read "Undone: ..."), layout, lazy loading, prop changes and removed lanes or hero text: `alerts/alerts-screen.tsx` (the Lanes view and the Forecast and Reminders filters are gone; Release opens the sheet), `officer/*`, `legal-forms/*`, `patients/*`, `referrals/*`, `capacity/*`, `discharges/*`, `settings/settings-screen.tsx` and the other files listed in `actions.json`. `shell/ward-facade.ts` now sends the bed board to the ward's Grid view; the state-machine anchors for it, `add-patient.tsx`, `legal-forms-*`, `patient-now-screen.tsx` and `ward-undo.ts` were re-recorded with no behaviour change.

Source digests re-reviewed after the r10 build's lint splits, drawer moves, phone-size lazy loading and dead-code removal (28 November 2026, eight cited files, 40 event citations). Baseline for the previous digests was commit `e70c181ca`; each file was compared with the working tree and every cited line was mapped through a line diff and checked against the code on that line.

- No dispatch, payload field, role or guard changed. `ward/ward-screen.tsx` (import of `EarlyMenu` in place of `Menu` for the "More ward actions" menu, one line added near the top: cited lines +1), `movements/movement-workspace-cockpit.tsx` (import swap only), `ward/ward-arrivals-corridor.tsx` and `ed/ed-screen-referred.tsx` (import swap only), `patients/patient-now-screen.tsx` (type import moved; no line moved) and `out-of-area/out-of-area-board.tsx` (one prop passed to the phone view; no cited line moved) were re-recorded with their lines checked.
- `release-pulled-bed-sheet-lazy.tsx` (new): the movement workspace, the ward's arrivals and the ED referred list now import the "Release pulled bed" sheet through this wrapper. It loads the sheet when the browser is idle or the sheet first opens, and changes no event or payload. It is now cited for `RELEASE_PULL`, `RELEASE_HELD_BED` and `RELEASE_DIVERTED_BED` beside `release-pulled-bed-sheet.tsx`, and the three screen notes say so.
- `ed/ed-lists-desktop.tsx`: the unused desktop `EdListsCard` (and its list switch) was removed; the Awaiting review, Expected and Forms tables that carry `RECORD_MEDICAL_CLEARANCE` and `RECORD_ARRIVED_IN_DEPARTMENT` are unchanged, so those two citations moved up by 31 lines (224 to 193, 423 to 392). The ED page reaches the tables through My list.
- `legal-forms/legal-forms-screen.tsx`: the phone's primary button reads "Record next form" when the next step is only the generic "Next form to record" label (a specific title such as "Record Form 3" stays). Label only, with no change to `RECORD_LEGAL_FORM_WRITTEN`, `RECORD_LEGAL_FORM_RECEIVED` or `RECORD_LEGAL_FORM_EXPIRY`; the expiry citation moved down five lines (1371 to 1376).
- `machines.json` anchors for `legal-forms-screen.tsx` and `patient-now-screen.tsx` were re-recorded; no state machine changed.

Source digests re-reviewed for D-276 (22 November 2026):

- `ward/ward-screen.tsx`: the checks card's folded one-line summary is built beside the Checking line, and six unused hero inputs were removed. No dispatch, payload, role or cited line changed.
- `settings/settings-screen.tsx`: the rules filter switch renders once on a phone (it showed twice). No dispatch, role or cited line changed.

Source digests re-reviewed for D-275 (22 November 2026):

- `ward-flow-reducer.ts`: `CLEAR_EXPECT_FLAG` now also clears the flag the wait raised by itself (`expectReviewDue` in `ward-expect-review.ts`), storing it with `automatic: true` and moving an earlier cleared flag to the history. Its notes and refusal row say so. Every other event is unchanged; one import and the longer case moved later citations down by one to twenty lines.
- `movements/movement-workflow-actions.tsx`: the one expectation button sends `CLEAR_EXPECT_FLAG` whenever a flag shows, hand-raised or automatic, and a status line shows the flag. Other dispatches, payloads and roles are unchanged; cited lines moved.
- `ed/ed-screen-row-facts.tsx`: a display-only line shows the flag on the ED row. No dispatch changed; cited lines moved.
- `patients/patient-status-card.tsx`: the placement modes' head line adds the flag (display only). No dispatch, gate or role changed; cited lines moved.
- `ward-model.ts`: an optional `automatic` field on the stored expect flag and its history. No stage or transition changed.

Source digests re-reviewed for D-226 to D-228 (14 November 2026):

- `ward-flow-record-legal-events.ts` and `ward-flow-events.ts`: `RECORD_LEGAL_FORM_WRITTEN`, `RECORD_LEGAL_FORM_CODE` and `RECORD_LEGAL_FORM_CONTINUATION` now refuse a 3C, 5B, 6C or 6D after a Form 3E unless the coordinator sends a listed `after3EReason` (D-226). Their "needs" notes and refusals say so. Other events in these files are unchanged; cited lines moved.
- `legal-forms/legal-forms-sheets.tsx`, `legal-forms/legal-forms-screen.tsx` and `movements/movement-workflow-actions.tsx`: the refusal line and the coordinator's reason choice; the reason is sent with the same events. Dispatches and roles are unchanged.
- `patients/patient-transit-operations.tsx`: Ask wards row grouping only ("No bed now", "Locked"; D-227, D-228). No dispatch changed.

<details>
<summary>Historical guide — September/October claims and original build instructions</summary>

<!-- docs-script-refs:historical-start -->

# The ward journey — the map of what Ward Flow can actually do

🔴 **This is the master tool for mapping Ward Flow's flow and behaviour** (owner instruction,
18 September 2026). New behaviour goes on here. "What can happen at this point?" is answered from
here, not from a screen and not from memory.

**Open [`ward-journey-explorer.html`](ward-journey-explorer.html) to read it.** Serve it rather
than opening it as a bare file — like every other drawing in `docs/ward-flow/`, it builds itself
in JavaScript:

```bash
node docs/ward-flow/journey/serve.mjs
```

## What it is

One page with seven tabs: the route map, state machines, bed decision gates, accepted actions,
closed word lists, refusal coverage and recorded gaps.

The vocabulary is extracted from `src/components/ward-management/`. The route wording and action
descriptions are curated in `rebuild-map.mjs`, `actions.json` and `machines.json`; builders check
structure and event coverage, but a reviewer must still compare prose and controls with the engine
and rendered screens. The coverage tab is historical until a fresh full coverage run is available.

## Re-running it

```bash
npm run ward:journey
```

No dependencies, plain Node. It runs seven steps in order and stops at the first that refuses.

| Step                   | What it does                                                                    |
| ---------------------- | ------------------------------------------------------------------------------- |
| `extract-vocab.mjs`    | reads every exported word list straight out of the engine → `vocabularies.json` |
| `rebuild-map.mjs`      | lays the route map out from its edge specification → `stages.json`              |
| `build-explorer.mjs`   | builds the page, and checks every claim on it → `ward-journey-explorer.html`    |
| `build-bpmn.mjs`       | emits the pathway as BPMN 2.0 for Camunda Modeler / bpmn.io                     |
| `make-inventory.mjs`   | writes `MAP-INVENTORY.md`, a flat list a reviewer can diff against source       |
| `refusal-coverage.mjs` | says which refusals no test ever reaches → `refusal-coverage.json`              |
| `what-changed.mjs`     | reports what moved since the last run → `WHAT-CHANGED.md`                       |

`actions.json` and `machines.json` are the **hand-curated** inputs — what each event does, refuses
and demands. They are the only things here written by a person, and the build refuses if any of
them names a box that does not exist.

## 🔴 Every check here can refuse, and refusing is the point

This tooling makes a claim — _this is everything the ward journey can do_. A drawing that quietly
omits something is worse than no drawing, because somebody will trust it. So the builders check
their own output and **exit non-zero rather than write a file that is wrong**.

`rebuild-map.mjs` refuses if two boxes overlap, or if a line runs behind a box it does not join.
`build-explorer.mjs` refuses if an action is modelled nowhere, if a line is not the colour of the
box it leads to, if a box is neither continued nor terminated, if a filter controls nothing, if a
colour has no sentence saying what it means, or if a lane on the map is not named in the legend.

**A check nobody has seen fail is a check nobody has seen**, so each one is proved against a
deliberately broken input:

```bash
npm run ward:journey:prove
```

Each proof breaks an input, checks the build refuses _and names the offender_, then restores it.
They must not run beside a normal build.

## ⚠️ The trap this tooling keeps falling into

**A rule stated in a comment but implemented as a list.** Three separate rules here — which boxes
get a terminating bar, which lines route around a box, which colour a line takes — each started as
a hand-written list of ids under a comment claiming it was one rule. Every one of them was wrong
the next time a box was added, and two of them were only caught because a later check refused.

If you add behaviour here: derive it from the node list, and run the derivation **after** the node
list is complete. A list that happens to be right today is the defect, not the fix.

## Adding behaviour

1. Add the box and its links to `rebuild-map.mjs` — position is `{x, y, w, h}`, routing is
   computed, so do not hand-draw a path.
2. Add or extend the action in `actions.json`, pointing `nodes` at the box.
3. Run `npm run ward:journey`. Read what it refuses; it names the box, line or action.
4. Say in the box's own text what the engine actually does, in the words a clinician uses. A box
   that states a behaviour more confidently than the source supports is the failure mode here —
   check the reducer case before you write the sentence, and cite it in the commit.

## What it deliberately does not do

It changes no behaviour. It is a drawing and a set of checks. Where the engine has a gap — a
stretch with no record at all, a screen whose buttons dispatch nothing — the map **states the
absence** rather than leaving a blank or filling it in with something plausible.

Every person, ward and figure named anywhere in it is invented.

<!-- docs-script-refs:historical-end -->

</details>

## Pre-demo audit fixes — 19 Nov 2026 (`claude/project-thread-wnvwn2`, D-269)

The source digests for `board/ward-board-detail-panel.tsx`, `coordinator/shortlist-panel.tsx`, `discharges/discharge-detail-panes.tsx`, `patients/patient-transit-operations.tsx`, `referrals/arrival-time-modal.tsx`, `settings/settings-screen.tsx`, `ward-patient-care-plan-reducer.ts` and `ward/ward-screen.tsx` were re-reviewed. The edits are typed-time hints, error words and phone keyboards (every time box now takes am/pm, D-254); the Destination and placement panel's heading, hold-up words and confirmation line; the Settings search no longer offering Cover where its card does not show; and the ward header's capacity age without seconds. No event dispatch, role, guard or effect changed. The care plan reducer still checks the same 24-hour clock text; only its refusal sentence changed. Cited lines were moved down where lines were added above them (one in `ward-screen.tsx`, up to 22 in `patient-transit-operations.tsx`, three in `settings-screen.tsx`, two in `arrival-time-modal.tsx`).

## Movement page script trim — 18 Nov 2026 (`fix/red-main-budget-engine`)

The source digest for `patients/patient-now-screen.tsx` was re-reviewed. The edit loads the archive panel and the medical clearance dialog lazily (as the page's tabs already are) to bring the movement page back under its phone script budget. No dispatch, payload or role changed. Cited lines moved down 15 lines with the added loaders.

## Six demo fixes — 18 Nov 2026 (`claude/project-thread-is87vo`, D-263)

The source digests for `ed/ed-screen.tsx`, `alerts/alerts-screen.tsx`, `patients/patient-now-screen.tsx` and `ward/ward-screen-overlays.tsx` were re-reviewed. The edits are a toast's words (no transport needed Undo), on-screen wording (Forecast to Expected), a confirm before the uncited `RECORD_ABSENT_WITHOUT_LEAVE` dispatch, and the bed close reason passed into the uncited `SET_BED_CLOSED` dispatch with the toast's reason choices removed. Every cited dispatch, its payload and role is unchanged. Cited lines moved with the added code: in `patient-now-screen.tsx` by 6 or 17 lines, in `ward-screen-overlays.tsx` by 14 or 15 lines.

## BedChart rename — 16 Nov 2026 (`claude/project-thread-wrpgfx`)

The source digests for every reviewed screen were re-reviewed after the rename to BedChart (D-250): the edits change only on-screen text ("Ward Flow" to "BedChart") and route strings (`/ward-flow` to `/bedchart`). Every event dispatch, role, line count and cited line is unchanged.

## Close tap area — 16 Nov 2026 (`claude/project-thread-f0ffc4`)

The source digest for `hub/hub-screen.tsx` was re-reviewed after a class-only edit: the At a glance close became a kit icon-only button for its 48px phone tap area. The `REQUEST_CAPACITY_REFRESH` dispatch, its role and the cited line 725 are unchanged.

## Label review — 6 Nov 2026 (`fix/pr2-speed-keyboard`)

Source digests for `ward-screen.tsx`, `officer-screen.tsx`, `discharge-board.tsx` and `out-of-area-board.tsx` were re-reviewed after accessible-name and spacing edits only (axe 4.14 label content, front-end fix PR 2). Event dispatches, roles and the cited lines are unchanged; the `CLEAR_BED_RELEASE_BLOCK` citation in `discharge-board.tsx` moved from line 1411 to 1408.

## Follow-up honesty — 5 Nov 2026 (`fix/wf-followup`)

Source digests for Alerts UI were re-reviewed after wording-only edits; event handlers and roles are unchanged.

**WF-15 / WF-40 / WF-13 (access + Alerts chrome)**

- Closed and wrong-role redirects share the tab title `Not part of your role — Ward Flow` (unknown ≈ forbidden); OwnHomeRedirect says the page is not part of the role before opening home.
- Access admin Alerts empty copy names Access admin (not Executive) and says alerts are not part of that role.
- Quiet-ward Alerts empty copy says "Nothing in the network queue" and points nurses to My ward instead of "Nothing needs you".

**WF-16 / WF-45 / WF-28 (Capacity, Statistics, On-call, footer — Worker 2)**

- Capacity hero chip: **Beds freeing today** (was "Discharges due today"); forecast note distinguishes that figure from next-24h discharges; mismatch axis **Spare that fit**.
- Statistics Wards: occupancy column **In use %** with Occupied caption; Statistics Teams: **"teams that have someone in a bed"** / **"No team patients..."** empty copy.
- On-call: site bed manager scoped to own site with **"{site} + statewide"** meta.
- Shell footer: **Demo board clock · scenario set on {demo day}**.

These are display-label honesty fixes. They do not change EVENT_ROLE handlers or journey graph edges.

## Source review — 8 Nov 2026 (documentation history move)

Source digests for `ward-change-reasons.ts`, `ward-flow-referral-answer-events.ts` and `ward-model-referral-parts.ts` were re-reviewed after comment-only edits: five comments now cite `docs/history/` paths for moved decision files. No code, event handler, role or cited line changed.

## Source review — 8 Nov 2026 (repo review fixes, PR #1523)

Source digests for `ward-flow-reducer.ts`, `ward-flow-placement-events.ts`, `ward-flow-transport-events.ts`, `ward-derivations.ts` and `movement-workflow-actions.tsx` were re-reviewed after these edits: a departure from a locked bed now caps free locked beds at the ward's locked beds; `PULL_PATIENT` resolves the patient once (referral, then movement, then event) for both the already-in-a-bed check and the new stay; arrival lateness ignores closed movements. Event names, roles, guards described in the notes and graph edges are unchanged.

## Source review — 9 Nov 2026 (D-80 item 17, PR #1543)

Source digests were re-reviewed after the coordinator's "on behalf of the ward" reason, file by file:

- `ward-flow-protected-record-events.ts`: `OPEN_DISCHARGE_RECORD` now refuses a coordinator's opening without a reason from the closed `ON_BEHALF_REASONS` list, and refuses a reason sent by any other desk (`invalid-payload`). The `OPEN_DISCHARGE_RECORD` notes, its refusal row and its screen note were corrected. One import line moved later citations down by one to five lines; `REVIEW_AUDIT_EVENT`, `UNDO_AUDIT_REVIEW`, `RECORD_PATIENT_DISCHARGE`, `RECORD_ADMISSION_CARE` and `RECORD_ADMISSION_FOLLOW_UP` behaviour is unchanged.
- `ward-flow-events.ts`: `OPEN_DISCHARGE_RECORD` gains an optional `onBehalfReason` field, plus one type import. Every other event's payload is unchanged; its 36 citations moved by one to three lines.
- `ward-flow-storage-validation.ts`: a stored `OPEN_DISCHARGE_RECORD` audit row is refused when its `onBehalfReason` is off the list. The cited locked-bed invariant moved from line 455 to 456, unchanged.
- `ward-flow-provider.tsx`: `openDischargeRecord` takes the optional reason and passes it on the dispatch; an import replaced a blank line. The cited dispatch lines for `RECORD_LEAVING`, `ADVANCE_CLOCK`, `RESET_SCENARIO`, `RECORD_PATIENT_DISCHARGE` and `OPEN_DISCHARGE_RECORD` did not move.
- `discharge-board.tsx` and `capacity-ward-drawer.tsx`: a coordinator's record opening now waits for the reason picker (loaded lazily from `on-behalf-reason-form-lazy.tsx`) before dispatching. `CLEAR_BED_RELEASE_BLOCK` (line 489 to 490) and `REQUEST_CAPACITY_REFRESH` (line 248 to 258) are unchanged in role, payload and guard.

`handover/handover-page.tsx` (two blank lines removed) is not a cited source.

After review (9 Nov 2026), `capacity-ward-drawer.tsx` catches a failed record opening after the reason is given and shows the same "record is unavailable" line as the Discharges board. `REQUEST_CAPACITY_REFRESH` moved from line 258 to 263, unchanged in role, payload and guard.

After `main` was merged into PR #1543 (9 Nov 2026), `ward-flow-events.ts` holds both sides' edits. From `main`, `ADD_PATIENT` accepts the optional admin detail fields (`Partial<Record<AdminDetailField, string>>`, with one type import widened). From this PR, `OPEN_DISCHARGE_RECORD` has its optional `onBehalfReason`. Neither edit adds or removes lines on the other side, so all 37 citations (36 command models and the state-machine review) keep this PR's line numbers, and `main`'s line numbers map to the same lines. Only the digest was re-recorded. No other cited source differs from its recorded digest after the merge.

## Source review — 9 Nov 2026 (search, export and training tools, PR #1559)

Source digests were re-reviewed after review fixes, file by file:

- `ward-flow-provider.tsx`: training mode (feature 47) gives the tab a private synthetic world; a training reset now clears only the in-memory referral draft, so the real world's stored drafts survive. `RECORD_LEAVING` (1215 to 1218), `RESET_SCENARIO` (1131 to 1133), `RECORD_PATIENT_DISCHARGE` (1234 to 1237) and `OPEN_DISCHARGE_RECORD` (1263 to 1265) moved down; role, payload and guard are unchanged. The `ADVANCE_CLOCK` citation (line 440) is unchanged.
- `use-ward-minute-tick.ts`: the minute tick starts only while the tab is visible. It only re-renders; it dispatches nothing, and `ADVANCE_CLOCK` is unchanged.
- `ward-global-search.tsx`: My views (feature 45) rows pass the same access gate as other rows. The demo `ADVANCE_CLOCK` dispatch on line 1275 is unchanged.
- `discharge-board.tsx`: an Export button (feature 44) sits in the list header and is disabled when the list is empty. `CLEAR_BED_RELEASE_BLOCK` moved from line 533 to 539, unchanged in role, payload and guard.

The G-then-letter go-to keys (`shell/ward-goto-shortcuts.ts`) navigate through `navigateWithDirtyGuard`, so the unsaved-work guard still applies to that path. They dispatch no event.

## Source review — 10 Nov 2026 (care plans and safety flags, PR #1578, D-104)

Source digests were re-reviewed file by file before being re-recorded:

- `ward-flow-events.ts`, `ward-flow-event-roles.ts`: four new events (`RECORD_CARE_PLAN`, `RECORD_TRIBUNAL_HEARING`, `RECORD_TRIBUNAL_OUTCOME`, `SET_CULTURAL_SUPPORT_REQUEST`) and their roles were added. No existing event's payload or role changed; cited lines below the additions moved down only.
- `ward-flow-reducer.ts`: the four new events route to `reducePatientCarePlanEvent` from the default branch. No existing case changed.
- `ward-flow-record-events.ts`: `RECORD_ESCALATION` now also appends to `Movement.escalations` (seeded from the older single `escalation` when the list is empty). Its guards, role and the `escalation` field every existing reader uses are unchanged. The `RECORD_ESCALATION` action note says so and its `reviewedOn` is 10 Nov 2026.
- `ward-movements.ts`: seed data only (a second synthetic escalation on one journey).
- `patients/add-patient.tsx`: the duplicate check's tier order, wording and input rule moved to shared helpers in `ward-patients.ts` with the same behaviour. `ADD_PATIENT`'s dispatch, role and payload are unchanged.

The other command models citing these files had only their digests re-recorded, because none of their handlers, guards, roles or payloads changed.

## Source review — 10 Nov 2026 (clinical display answers, D-122)

Source digests were re-reviewed file by file before being re-recorded:

- `ward-flow-bed-events.ts`: one import was added (line 21), so every cited line after it moved down by one. `EVALUATE_LEAVE_BED_WARNINGS` now words its notice from the signed leave bed value ("24 hours or more", the check being at or over the line). Its guard, role, payload and the warning time are unchanged.
- `coordinator/shortlist-panel.tsx`: comment-only edits (the override comment cites D-122, not D-86; the three-ward cap comment cites D-122). The edits replace comment lines one for one, so no cited line moved.
- `ward/ward-answer-view.tsx`: the hero ring's at-risk word tests the whole percent shown (D-109, extended by D-122). No dispatch, role or cited line changed.

## Source review — 10 Nov 2026 (final master audit fixes, PR #1594, D-128)

Source digests were re-reviewed after these edits, and every cited line was re-mapped against `main` line by line (no citation sat on a changed line):

- `ward-flow-record-events.ts` and `ed/ed-medical-placement-controls.tsx`: `RECORD_MOVEMENT_MEDICAL_CLEARANCE` now carries `actingPlaceId`, and an ED is refused unless it names itself as the journey's origin ED (M2). The coordinator sends none. Its needs note and a new refusal row were added.
- `ward-flow-record-legal-events.ts`, `ward-flow-events.ts` and `movements/movement-workflow-actions.tsx`: `RECORD_LEGAL_FORM_CONTINUATION` takes an optional `actingUnitId`; on a ward desk only the accepted ward may record it (D-128 item 1). Coordinator, ED and community behaviour is unchanged. Its needs note and a new refusal row were added.
- `ward-access-state.ts` and `ward-flow-reducer.ts`: a ward caller that names no acting ward or movement place is now refused rather than allowed (M4, M113), and the shared server's place check covers the continuation. The existing notes already say the acting ward is required for ward callers, so no note changed. Other events' roles, payloads and graph edges are unchanged.
- `patients/patient-now-screen.tsx`, `patients/patient-transit-operations.tsx` and `referrals/referral-match.tsx`: dispatches now pass the acting ward or ED. Event names, roles and guards are unchanged.

After `main` was merged in (10 Nov 2026), this PR's ruling became D-128 because main had used D-124. The comment-only renumbering in `ward-access-state.ts`, `ward-flow-events.ts`, `ward-flow-record-legal-events.ts` and `ward-flow-reducer.ts` changed no line, so only their digests were re-recorded. Citations in files only `main` changed keep `main`'s reviewed lines and digests.

## Source review — 10 Nov 2026 (master audit fix batches, D-129)

Source digests were re-reviewed file by file before being re-recorded:

- `ward-flow-referral-answer-events.ts`: `RECEIVE_REFERRAL` now also refuses a typed referrer phone that is not a phone number (audit M39, `referrerPhoneError`); a blank one is still accepted. Its `needs` note says so and its `reviewedOn` is 10 Nov 2026. One import line changed; no cited line moved.
- `referrals/use-ward-referral-drawer-state.ts`: the drawer's Send check calls `referralContactSendError` (the same limits plus the phone check). The `RECEIVE_REFERRAL` dispatch line did not move.
- `ward-undo.ts`: `CONFIRM_BED_RELEASE` is now an undoable step, filed against its bed release (`release:<releaseId>`), so a Ward Decisions sign-off can be taken back by `UNDO_RELEASE_STEP` (M37). The `UNDO_RELEASE_STEP` model and the `CONFIRM_BED_RELEASE` `changes` note say so. Later citations moved down by two to nine lines; no other undo kind changed.
- `ward/ward-screen.tsx`: the sign-off now builds its short Undo (`ward-sign-off-undo.ts`) from the outcome; one import line added. The dispatches cited for twelve events moved down by one to three lines, unchanged in role, payload and guard.
- `ward-tasks-drawer.tsx`: Acknowledge visible sends one `ACKNOWLEDGE_INBOX_ITEM` per row and names each alert (M13). The event, its role and payload are unchanged; `RECORD_ESCALATION` moved from line 671 to 672.
- `governance-registers.tsx`: Governance's review list also shows each cover given (M58); `REVIEW_AUDIT_EVENT` moved from line 543 to 546, unchanged.

After `main` (D-121 to D-127) was merged into this branch (10 Nov 2026), `ward/ward-screen.tsx` and `ward-tasks-drawer.tsx` hold both sides' edits. Each cited line was found again by its text, unchanged in role, payload and guard: the twelve `ward-screen.tsx` citations moved down by three to seven lines, and `RECORD_ESCALATION` in `ward-tasks-drawer.tsx` moved to line 673 (one comment line added beside the D-125 sign-out wait). Only lines and digests were re-recorded. This thread's rulings were then renumbered D-129 and D-130, a comment-only change in the cited files, so those digests (in `actions.json`, `event-dispositions.json` and `machines.json`) were re-recorded with no line moved.

Live audit fixes (#1626, 11 Nov 2026): source digests for three files were re-reviewed. Each cited line was found again by its text, and its role, payload and guard are unchanged.

- `community/community-screen.tsx`: the signed-in shared workspace no longer shows the Midland demo team (item 6), and a team contact there is not kept in the browser. The `ACCEPT_REFERRAL`, `DECLINE_REFERRAL` and `MARK_NOTICE_READ` dispatches each moved down seven lines.
- `officer/officer-screen.tsx`: the handover copy toast says "1 open job" (item 25), which adds one import line. The four transport events each moved down one line.
- `ward/ward-screen-overlays.tsx`: closing a bed offers an optional reason on its toast (D-148). `SET_BED_CLOSED` is unchanged. Choosing a reason undoes the close and sends it again with that reason. `RECORD_AWAY_AT_EMERGENCY_DEPARTMENT`, `RECORD_RETURNED_FROM_EMERGENCY_DEPARTMENT`, `SET_BED_PREPARATION` and the discharge-barrier dispatch each moved down twelve lines.
- `ward-global-search.tsx`, `tools/ward-demo-panel.tsx`: `ADVANCE_CLOCK` is unchanged, but D-150 hides its controls in shared mode, because the signed-in site runs on real Perth time. The action's screen note says so. `RESET_SCENARIO` and `SET_SCENARIO` are unchanged.
- `ward-patient-archive.ts`, `ward-patient-archive-reducer.ts`: D-149 changed `ARCHIVE_PATIENT`'s guard. A withdrawn or cancelled front-door referral, audit rows and expired Undo records no longer block, and the withdrawn referral is unlinked from the archived record. The command model's before, guards, effects and the `patientArchiveProblem` citation (line 44 to 54) are updated.
- `ward-patient-archive.ts` (review round, 11 Nov 2026): an Undo record now blocks archive through the last minute of the Undo window (`<=`), matching `undoWindowRefusal`, which still allows Undo at exactly that minute. One character changed; no cited line moved and the model's prose ("inside the Undo window") stands, so only the digest was re-recorded.
- `ward-patient-archive.ts` (independent review, 11 Nov 2026): an Undo record stamped after the board's time, which D-150's one-off clock step back can leave, no longer blocks archive, matching `undoWindowRefusal`, which refuses such an Undo. Only the Undo-window filter below the cited lines changed; no cited line moved, so only the digest was re-recorded.
- `ward-patient-archive-reducer.ts` (CodeRabbit review, 11 Nov 2026): archive now drops any Undo record still naming the archived record. Such a record is past the Undo window or stamped after the board's time, so it cannot be used now, but a future-stamped one would become usable once the clock reached it and could bring back a step naming a record that has left the lists. The model gains one effect line; the cited line did not move.
- `ward/ward-screen-overlays.tsx` (merge with main #1608, 11 Nov 2026): the four citations moved down with this PR's toast-choice lines, and `ward-bed-closure-reason.ts` moved to the ward root so the screen-to-screen import count stays at 564. Only an import path changed after that, and the toast's reasoned close now keeps the first close's review time (PR #1626 review), two lines above the citations; the lines and digest were re-recorded.

## Source review — 10 Nov 2026 (Batch 4 outages and pilot control, PR #1603, D-135)

Source digests were re-reviewed file by file against `main` before being re-recorded. Only additive Batch 4 edits were found:

- `ward-flow-event-roles.ts`, `ward-flow-events.ts`: three new events (`SET_SITE_FEATURE_SWITCH`, `RECORD_DOWNTIME_PACK_PRINTED`, `RECORD_OUTAGE_WINDOW`) and their roles were added. No existing event's payload or role changed; cited lines below the additions moved down only.
- `ward-flow-reducer.ts`: one type import, the `PilotControlState` records joined to `WardFlowState`, and the three new events routed to `reducePilotControlEvent`. No existing case changed; later citations moved down by one to six lines.
- `ward-access-state.ts`: the three new records are scoped (switches and outage windows to every desk, print times to the desks of the wards printed for). No existing field rule changed; every citation moved down by seven to ten lines.
- `ward-flow-storage-validation.ts`: the three stored records are checked on restore. The cited locked-bed invariant moved from line 460 to 461, unchanged.

Each cited line was found again by its text. The three new events have command models in `event-dispositions.json`; no screen dispatches `SET_SITE_FEATURE_SWITCH` or `RECORD_OUTAGE_WINDOW` yet (screens wait for the Batch 4 design review, D-74).

After review the same day, `ward-site-feature-switches.ts` and `ward-outage-catch-up.ts` made three helpers private (`isSiteProtectedFeature`, `SiteProtectedFeature`, `wardOwnConfirmationAt`) for the unused-export check. Only the `export` keyword changed; behaviour and cited lines are the same, so only their digests were re-recorded.

## Source review — 11 Nov 2026 (Batch 4 screens, PR #1603, D-142)

Source digests were re-reviewed against the Batch 4 command review (`573c7ff77`) before being re-recorded:

- `ward-flow-event-roles.ts`: the `SET_SITE_FEATURE_SWITCH` comment now cites D-142. The edit replaces comment lines one for one, so no role changed and no cited line moved; only digests were re-recorded for every event citing this file.
- `ward-site-feature-switches.ts`: by D-142 (Josh, 11 Nov 2026, amending D-80 for this one action) `mayChangeSiteFeatures` admits the statewide access admin as well as the statewide coordinator. The access admin sends the switch under the coordinator role (`SITE_FEATURE_SWITCH_ROLE`), and the record's `by` names `admin` when the shared server's `deskCommand` sets `byAccessAdmin` from the desk's membership. `reduceSiteFeatureSwitch` moved from line 91 to 102; its guards are unchanged.
- Screens now dispatch the new events: `SET_SITE_FEATURE_SWITCH` from Features at this site on the access admin's Access tab, and `RECORD_OUTAGE_WINDOW` from the coordinator's Record an outage form on the downtime pack. The ward catch-up card, outage bed tags, Home's catch-up card, the old packs band and the ward's pack printed line read the records. The `SET_SITE_FEATURE_SWITCH`, `RECORD_OUTAGE_WINDOW` and `RECORD_DOWNTIME_PACK_PRINTED` models say so and cite the new screen tests.

The same day, the print time record moved from `reports/downtime-pack-prints.ts` to the ward root as `ward-downtime-pack-prints.ts`, so the coordinator and ward screens read it without a screen-to-screen import (the import map guard). The file's text is unchanged, so its cited line and digest stand; only the path changed. `ward-flow-pilot-control-events.ts` and `ward-outage-catch-up.ts` changed one import line each, so no cited line moved and only their digests were re-recorded.

## Source review — 11 Nov 2026 (main merged into the repository review, PR #1623, D-145)

After `main` (with #1624's screen figures hook, D-146) was merged into this branch, `ward/ward-screen.tsx` holds both sides' edits: this PR's reasons on three hook rule switch-offs and `main`'s move of the bed, occupancy and roster figures into `use-ward-screen-figures.ts`. Each of the twelve cited lines was found again by its text, unchanged in role, payload and guard; each now sits three lines above its place on `main`, and only the line numbers and digest were re-recorded.

## Source review — 13 Nov 2026 (patient screen redesign, PR #1644, D-165)

The source digest for `patients/patient-now-screen.tsx` was re-reviewed after the patient screen redesign. The edits are layout only: Triage and risk, Carer call back, meeting actions due and Care and safety are now passed to the Now panel as props instead of being drawn under it; "Record added in error" is passed to the Details tab; History is given the clock for "Where the hours went"; and one `useCallback` dependency list names the save's `pending` flag instead of the whole save. No event dispatch, role, payload or guard changed. The seven actions citing this file (`BOOK_TRANSPORT`, `RECORD_AWAY_AT_EMERGENCY_DEPARTMENT`, `RECORD_RETURNED_FROM_EMERGENCY_DEPARTMENT`, `RECORD_LEAVE_BED`, `END_LEAVE_BED`, `UPDATE_EXPECTED_DISCHARGE`, `RECORD_MOVEMENT_MEDICAL_CLEARANCE`) and the state-machine review keep their notes. Six citations sit above the first moved line and keep their line numbers; the `RECORD_MOVEMENT_MEDICAL_CLEARANCE` citation (the clearance dialog's `error` prop) moved from line 1433 to 1445.

The same day, after hosted checks, "Where the hours went" was changed to load on History from the Now tab's existing lazy file (`patient-journey-extras.tsx`), so `patient-now-screen.tsx` gained one `next/dynamic` declaration (four lines near line 97) and passes History the hours part as a node (four more lines near line 1305). Again no event dispatch, role, payload or guard changed. Each cited line was found again by its text: `BOOK_TRANSPORT` moved from 520 to 524, `END_LEAVE_BED` from 631 to 635, `RECORD_LEAVE_BED` from 688 to 692, `RECORD_AWAY_AT_EMERGENCY_DEPARTMENT` from 725 to 729, `RECORD_RETURNED_FROM_EMERGENCY_DEPARTMENT` from 742 to 746, `UPDATE_EXPECTED_DISCHARGE` from 759 to 763 and `RECORD_MOVEMENT_MEDICAL_CLEARANCE` from 1445 to 1453. The state-machine review still cites line 1.

A review round on PR #1644 then pointed out that six of these citations landed on a closing bracket, a comment or a blank line: they had been carried forward by their text from places that no longer named the event. Each now cites the line that names its event in the dispatch: `END_LEAVE_BED` 643, `RECORD_LEAVE_BED` 701, `RECORD_AWAY_AT_EMERGENCY_DEPARTMENT` 722, `RECORD_RETURNED_FROM_EMERGENCY_DEPARTMENT` 739, `UPDATE_EXPECTED_DISCHARGE` 755 and `RECORD_MOVEMENT_MEDICAL_CLEARANCE` 1459. `BOOK_TRANSPORT` stays on 524, its gate check. The file and its digest are unchanged.

## Source review — 13 Nov 2026 (fix round, PR B, PR #1657)

Source digests were re-reviewed file by file against `main` (`92630b1e3`) before being re-recorded. Every cited line was mapped from `main` to this branch line by line; no citation sits on a changed line.

Behaviour changed in three models, and their notes now say so:

- `staffing/staff-requests.ts`: `REQUEST_WARD_STAFF` now refuses a This-shift choice whose chosen shift has already ended however late the save arrives (#1633, #1636), where before a save more than five minutes late was quietly moved to the new shift. Its payload and guard notes say so; `tests/ward-staff-requests.test.ts` covers it. `CLOSE_WARD_STAFF_REQUEST` is unchanged and moved from line 200 to 210.
- `capacity/planned-admissions-reducer.ts`: `CONVERT_PLANNED_ADMISSION` now gives the new stay a Not recorded observation level instead of General (root-cause fix 3.5). The effect note says so and cites `tests/ward-fix-C2-home-day-obs.test.ts`. No guard changed; the state-machine citation moved from line 619 to 621.
- `ward-observation.ts`: the Not recorded level is added, and `isObservation` accepts it so restored saves and app-made stays load. `RECORD_OBSERVATION_LEVEL` validates with `isObservation`, so its guard no longer refuses a payload naming Not recorded; no screen offers it. The guard note says so. `journeyObservationWins`, cited by `PATIENT_ARRIVED`, `RECORD_OBSERVATION_LEVEL` and the state machines, is unchanged and moved from line 48 to 60. After review the same day, `OBSERVATION_NOT_RECORDED` and `RecordedObservationLevel` were made private for the unused-export check (only the `export` keyword changed).

Unrelated edits only, so lines and digests were re-recorded:

- `ward-flow-record-events.ts`: the two "examination was revoked" notices now say "made no order" (D-170 item 3), plus one comment line. No guard, role or payload changed; citations below line 680 moved down by one.
- `ward-change-reasons.ts` and `ward-derivations.ts`: the stop-transport reason and the held-bed notice now say "made no order", and `examinationBedHeldNotice` names a community treatment order. The cited first lines are unchanged.
- `ward-downtime-pack-prints.ts`: one payload comment, and two count helpers added below the cited reducer. `RECORD_DOWNTIME_PACK_PRINTED` is still sent only once the person says the pack printed.
- Screens, display or wording only, with dispatches unchanged: `ed/ed-lists-desktop.tsx`, `ed/ed-screen-row-forms.tsx`, `ed/ed-screen-row-menu.tsx`, `ward-tasks-drawer.tsx` and `ward/ward-arrivals-corridor.tsx` (the current legal position); `ed/ed-screen.tsx` ("Open patient" opens the patient page); `hub/hub-screen.tsx` and `ward/ward-answer-view.tsx` (named holds in Ready, and "Passes bed checks"); `patients/patient-now-screen.tsx` (open referral and planned admission in the status); `settings/settings-screen.tsx` (a refused rules file shows its reason beside Load); `officer/officer-forms-pack.tsx` (an empty file says so; the button's gate already refused it); `legal-forms/legal-forms-sheets.tsx` (focus starts on the heading); `coordinator/shortlist-panel.tsx` (one import and the next-form wording); `movements/movement-drawer.tsx` and `movements/movement-workspace-cockpit.tsx` (comment, examination outcome words and the held-bed notice; no line moved).

The `WITHDRAW_WARD_REQUEST` citation in `coordinator/shortlist-panel.tsx` sat on a blank line on `main`; it now cites the dispatch that names the event, line 895.

Source digests re-reviewed for D-208 (14 November 2026):

- `ward-inbox-reducer.ts` and `ward-inbox-events.ts`: `ACKNOWLEDGE_INBOX_ITEM` now saves one acknowledgement per role for each time a row appears; a repeat by the same role is accepted and saves nothing. Its "changes" note says so. The other inbox events are unchanged; their cited lines moved down by 15 (reducer) or 1 (events).
- `ed/ed-lists-desktop.tsx`, `ed/ed-screen.tsx` and `ed/ed-screen-row-facts.tsx`: display only. The bay now reads "Bay not recorded" instead of a number made up from the record's id. Dispatches, roles and guards are unchanged; two `ed-lists-desktop.tsx` citations moved up one line.

## Source review — 14 Nov 2026 (a History line for every save, D-222)

Source digests were re-reviewed file by file. Each cited line was found again by its text and the lines and digests were re-recorded:

- `ward-flow-reducer.ts`: the reducer boundary now writes one History line for every save except the five excluded events (`ward-audit-categories.ts`). A raise-and-pull (`RAISE_REFERRAL` with `pullBed`) writes one line for the tap; the raise and pull inside it write none. Its `changes` note says so. No case, role, payload or guard changed; later citations moved down by seven to thirteen lines.
- `ward-flow-provider.tsx`: every local change now carries the session desk (`stampDesk`, `ward-desk-stamp.ts`), and its role becomes the role that desk records under, as the signed-in server's `deskCommand` already does. A coordinator's step on a ward page is recorded as the coordinator, for that ward; `PATIENT_ARRIVED` as the officer and `MARK_NOTICE_READ` keep the typed role. The command roles in `EVENT_ROLE` are unchanged. No cited line moved.
- `ward-access-state.ts`: a desk other than the coordinator now also sees accepted History lines about records it can see, without before and after facts; refusals stay with the coordinator. No field rule for any command changed; citations moved down by eleven to sixteen lines.
- `ward-flow-protected-record-events.ts`: `REVIEW_AUDIT_EVENT` refuses a History line (`missing-or-inaccessible`), so the line every save writes never reaches the Review list. Its `needs` note says so. Citations moved down by seven or eight lines; no other handler changed.
- `governance-registers.tsx`: the Review list leaves out History lines (`isReviewableEvent`). The `REVIEW_AUDIT_EVENT` dispatch did not move.

After `build/history` was merged into the phase 2 integration branch (14 Nov 2026), each cited line in the files both sides changed was found again by its text and only lines and digests were re-recorded. `deskCommand` now asks `stampedRole` (built on `recordedRole`) for every desk, so the server and the demo's routing point record the same role.

After the late-arrival main line (without the held server sweep) was merged into the phase 2 integration branch (14 Nov 2026), the late side's command models were kept with this branch's notes added back. Each cited line was found again by its text, except five `ward-access-state.ts` citations (`RECORD_LEGAL_FORM_CODE`, `EXTEND_BROADCAST_ALERT`, `ADD_BROADCAST_ALERT_UNITS`, `RAISE_PULL_NOW`, `RECORD_SUPPORT_NOTIFICATION`), whose place checks moved to the shared place-rule table; they now cite its one call (`placeRefusal`), as this branch already did.

`GatedAction` moved from the kit to `shell/gated-action.tsx` (the kit imports no ward code), so `ward/ward-drawer-discharge-date.tsx` changed one import path only. No dispatch, role or cited line changed; only its digest was re-recorded.

The source digests for `ed/ed-screen.tsx`, `alerts/alerts-screen.tsx`, `patients/patient-now-screen.tsx` and `ward/ward-screen-overlays.tsx` were re-reviewed when PR #1704 took in main's D-263 changes (18 November 2026). Both sides' edits were already reviewed on their own branches; the merge changes no cited dispatch, payload or role. Cited lines were moved by a line-by-line diff map from the PR's version to the merged file, and each was checked to still point at the same code.

The source digests for `ward/ward-screen.tsx` and `settings/settings-screen.tsx` were re-reviewed for the nine UX review layout changes (D-270, PR #1723, 20 November 2026). In `ward-screen.tsx` the ward hero's Checking band moves into the page's checks card (Obs not recorded, the sample-mix label and the outage pack time) and the hero's fine-print prop goes; every cited line moved down two lines with two added imports. In `settings-screen.tsx` the Changed from default switch moves from the tab row into the Rules tab; the cited `SET_CONFIGURATION` line moved with it. No dispatch, payload, role, guard or effect changed. Each cited line was mapped by a line-by-line diff from `main` and checked to still point at the same code.

Source digests re-reviewed after the lint split and look-fix pass (5 December 2026): `ward-flow-bed-events.ts` (prettier reflow of one `readyAt` line, so later cited lines moved up by one), `ward-flow-stay-escalation-events.ts` (the record type is no longer exported), `ed/ed-blocked-reasons.ts` (the unused `_now` parameter of `bookTransportBlockedReason` was removed) and `discharges/discharge-board.tsx` (the goal note moved into `discharge-goal-note.tsx`, so cited lines moved up by one). Behaviour, payloads, roles and guards are unchanged. The handover and Postgres splits touch no cited file.

Source digests re-reviewed for the leftover audit fixes (PR #1792, 5 December 2026). Citations were re-anchored by a line diff against the reviewed revision, so each still points at the same code. Two reviewed behaviours changed in wording or timing only: `alerts/alerts-screen.tsx` `DISPATCH_BROADCAST_ALERT` now sends `dispatchedByName` "State bed desk" (was "State Mental Health Bed Desk Coordinator", L18-7); and `ward-inbox-reducer.ts` `inboxOccurrenceSince` now dates "Multiple destinations declined" rows from the refusal that reached the cap (L17-7), so a snooze, acknowledgement or ownership on that row applies from that time. No dispatch type, role or guard changed in `ward-derivations.ts`, `ward-flow-provider.tsx`, `ward-global-search.tsx`, `board/ward-board-detail-panel.tsx`, `coordinator/shortlist-panel.tsx`, `legal-forms/legal-forms-sheets.tsx` or `patients/patient-status-card.tsx` (wording, a forensic pathway note and the search hint).

Source digests re-reviewed after Day/Overnight leave was merged into PR #1792 (D-366, 5 December 2026). Citations were re-anchored by a line diff against the reviewed revision. One reviewed behaviour gained a field: `ward-flow-record-stay-events.ts` `RECORD_LEAVE_BED` now keeps an optional `span` ("day" or "overnight") on the leave record when the event carries one; no role, guard or dispatch type changed. `board/ward-board.tsx` and `patients/patient-now-screen.tsx` only pass the span through or shift cited lines.

Source digests re-reviewed after the weekly report reminder module moved from `alerts/` to the ward-management root (PR #1792, 6 December 2026, layer rule: no new screen-to-screen import). `alerts/alerts-screen.tsx` changed one import path only; no reviewed behaviour changed.

## Source review — 26 Dec 2026 (cards 17, 18, 19 and 25)

Citations were re-anchored by a line diff against the reviewed revision, so each still points at the same code, and the digests were re-recorded. Reviewed behaviour changed as follows:

- New commands `CORRECT_PATIENT_IDENTITY`, `CORRECT_DEPARTURE` and `RECORD_OUTAGE_ENTRIES` have models in `event-dispositions.json`.
- `ward-flow-transport-events.ts`: `TRANSPORT_ACCEPTED`, `TRANSPORT_EN_ROUTE` and `PATIENT_COLLECTED` take an optional `happenedAt`, accepted only inside a recorded outage and in step order. Without it they behave as before.
- `ward-outage-catch-up.ts`: a ward is caught up only once it has confirmed its beds and answered all four paper checks. The beds' own tags still clear on the confirm alone.
- `ward-access-state.ts`: `outageEntries` goes to the desks that see the ward. No existing field rule changed.
- Screens that save over a colleague's entry show it first and the button reads Replace. The commands they send are unchanged.

## Source review — 2 Jan 2027 (D-567, smaller first load)

Four rules in `ward-access-state.ts` that the browser shares with the server copy moved unchanged to `ward-access-desk-records.ts`, so a page no longer loads the whole server copy. Citations were re-anchored by a line diff and the digests re-recorded. No reviewed behaviour changed.
