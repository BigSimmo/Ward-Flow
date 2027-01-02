# Current event catalogue, command models and route inventory

The route is selective. Its action notes and the additional command models have source review evidence; source digests detect later edits. This does not establish runtime or clinical acceptance.

## 233 CURRENT ENGINE EVENTS
Source-contract SHA256: 7f645ed9b0ffcd45ed851600e8ea46a741ff641f0ba4dcd6b6c632cb3c07e590
- RECORD_ADMISSION_CARE — diagram-reviewed; event roles: ward, coordinator, community
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:20
  Event/dispatch reference: src/components/ward-management/ward-flow-protected-record-events.ts:227
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1475
- RECORD_ADMISSION_FOLLOW_UP — diagram-reviewed; event roles: ward, coordinator
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:21
  Event/dispatch reference: src/components/ward-management/ward-flow-protected-record-events.ts:227
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1474
- RECORD_PATIENT_DISCHARGE — diagram-reviewed; event roles: ward, coordinator
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:22
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1473
- UPDATE_EXPECTED_DISCHARGE — diagram-reviewed; event roles: ward, coordinator
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:23
  Event/dispatch reference: src/components/ward-management/ward-flow-bed-events.ts:276
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1708
- OPEN_DISCHARGE_RECORD — diagram-reviewed; event roles: coordinator, ward, community, bed_manager
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:25
  Event/dispatch reference: src/components/ward-management/ward-flow-protected-record-events.ts:192
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1470
- REVIEW_AUDIT_EVENT — diagram-reviewed; event roles: coordinator
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:26
  Event/dispatch reference: src/components/ward-management/ward-flow-protected-record-events.ts:143
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1471
- RAISE_REFERRAL — diagram-reviewed; event roles: ed, community, ward, coordinator
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:37
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1468
  Event/dispatch reference: src/components/ward-management/ward-flow-referral-send-events.ts:116
- RECORD_EXAMINATION — diagram-reviewed; event roles: ed, coordinator
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:38
  Event/dispatch reference: src/components/ward-management/ward-flow-correction-events.ts:170
  Event/dispatch reference: src/components/ward-management/ward-flow-record-events.ts:588
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1817
- CORRECT_EXAMINATION — modelled; event roles: ed, coordinator
  Source-reviewed command model: Corrected outcome or time saved, the old entry kept in examinationCorrections.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:41
  Event/dispatch reference: src/components/ward-management/ward-flow-correction-events.ts:46
  Event/dispatch reference: src/components/ward-management/ward-flow-record-events.ts:1471
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1818
  Subject: One recorded psychiatric examination
  Before: A journey with a recorded examination matching what the screen showed
  After: Corrected outcome or time saved, the old entry kept in examinationCorrections
  Scope: Only the desk that recorded the entry, or the coordinator; an entry whose desk was never kept is the coordinator's only. Shared authenticated command scope additionally checks the permitted place and stored record; EVENT_ROLE alone is not place authority.
  payload: movementId; expectedAt and expectedOutcome; outcome; at; optional examined; reason from ENTRY_CORRECTION_REASONS
  payload: role and now
  guards: Refuse an unlisted reason, no change, a future time, or an entry that has since changed
  effects: An open search ends when the corrected outcome ends it
  effects: A closed journey, a released bed and a cancelled job stay as they are; nothing is reopened
  tests: tests/ward-record-corrections.test.ts
  Reviewed source: src/components/ward-management/ward-flow-correction-events.ts:49; SHA256 da81f8a03b196815ba2182262dccd993bd3cc15c560fcd52f89ee004774e7b8c
  Reviewed source: src/components/ward-management/ward-flow-record-events.ts:99; SHA256 a2327293ec9adb4e289860cfef109270e8e69df2896910fdbbdb4432049379d0
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:41; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
- RECORD_AFTER_EXAMINATION — modelled; event roles: ed, coordinator
  Source-reviewed command model: Going ahead as voluntary, or not going ahead, saved on the examination that made no treatment order.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:43
  Event/dispatch reference: src/components/ward-management/ward-flow-after-examination-events.ts:22
  Event/dispatch reference: src/components/ward-management/ward-flow-record-events.ts:1473
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1819
  Subject: One recorded psychiatric examination that made no treatment order
  Before: An open journey whose examination outcome is no treatment order made
  After: The decision, its time and the desk that chose it saved on the examination
  Scope: The ED and the coordinator. Shared authenticated command scope additionally checks the permitted place and stored record; EVENT_ROLE alone is not place authority.
  payload: movementId; decision from AFTER_EXAMINATION_DECISIONS
  payload: role and now
  guards: Refuse a closed journey, an unlisted decision, another outcome, or the decision already recorded
  guards: Refuse not going ahead while a bed is still pulled; a person releases the bed
  effects: Going ahead as voluntary keeps the search, bed and transport, lifts the examination hold, and tells a ward holding a bed
  effects: Not going ahead ends the search and tells the accepting ward, the wards asked and the transport officer
  effects: Changes no legal form, form time or legal status
  tests: tests/ward-after-examination-decision.test.ts
  Reviewed source: src/components/ward-management/ward-flow-after-examination-events.ts:97; SHA256 ea8fad58772f7ffc2d602b2af6bba09e2bf532b018d632d9a7323952f870969b
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:43; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
  Reviewed source: src/components/ward-management/ward-after-examination.ts:6; SHA256 dd5745442808e1a96ccf8d93fdcdd8aeccb87db63d45473f19257a7ffa90fc9b
- CORRECT_RESTRICTIVE_PRACTICE — modelled; event roles: ward, coordinator
  Source-reviewed command model: Corrected practice or times saved, the old ones kept in corrections.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:44
  Event/dispatch reference: src/components/ward-management/ward-flow-correction-events.ts:61
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1914
  Event/dispatch reference: src/components/ward-management/ward-flow-restrictive-practice-events.ts:52
  Subject: One seclusion or restraint entry
  Before: An entry on the ward's record matching what the screen showed
  After: Corrected practice or times saved, the old ones kept in corrections
  Scope: Only the desk that recorded the entry, or the coordinator; an entry whose desk was never kept is the coordinator's only. Shared authenticated command scope additionally checks the permitted place and stored record; EVENT_ROLE alone is not place authority.
  payload: unitId; episodeId; expectedStartedAt and expectedEndedAt; practice; startedAt; endedAt only for a finished entry; reason
  payload: actingUnitId for ward; role and now
  guards: Refuse an unlisted reason, no change, a future time, or an end before the start
  guards: A recorded end is never removed and an entry in use is never ended here
  effects: Changes that entry only; no stay, bed or legal record moves
  tests: tests/ward-record-corrections.test.ts
  Reviewed source: src/components/ward-management/ward-flow-correction-events.ts:64; SHA256 da81f8a03b196815ba2182262dccd993bd3cc15c560fcd52f89ee004774e7b8c
  Reviewed source: src/components/ward-management/ward-flow-restrictive-practice-events.ts:37; SHA256 d852dc5b63c4ca25bd3fdcf57ee7f6fbb42a52b40036c35093570ed3b2a5deb0
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:44; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
- CORRECT_WARD_INCIDENT — modelled; event roles: ward, coordinator
  Source-reviewed command model: Corrected category or time saved, the old ones kept in corrections.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:45
  Event/dispatch reference: src/components/ward-management/ward-flow-correction-events.ts:77
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1915
  Event/dispatch reference: src/components/ward-management/ward-flow-restrictive-practice-events.ts:52
  Subject: One operational ward incident
  Before: An incident on the ward's record matching what the screen showed
  After: Corrected category or time saved, the old ones kept in corrections
  Scope: Only the desk that recorded the entry, or the coordinator; an entry whose desk was never kept is the coordinator's only. Shared authenticated command scope additionally checks the permitted place and stored record; EVENT_ROLE alone is not place authority.
  payload: unitId; incidentId; expectedAt; category from WARD_INCIDENT_CATEGORY_IDS; at; reason
  payload: actingUnitId for ward; role and now
  guards: Refuse an unlisted reason, no change or a future time
  effects: Changes that incident only
  tests: tests/ward-record-corrections.test.ts
  Reviewed source: src/components/ward-management/ward-flow-correction-events.ts:80; SHA256 da81f8a03b196815ba2182262dccd993bd3cc15c560fcd52f89ee004774e7b8c
  Reviewed source: src/components/ward-management/ward-flow-restrictive-practice-events.ts:38; SHA256 d852dc5b63c4ca25bd3fdcf57ee7f6fbb42a52b40036c35093570ed3b2a5deb0
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:45; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
- RECORD_PLACE_WISH — modelled; event roles: ed, community, ward, coordinator
  Source-reviewed command model: The chosen wish saved, every earlier answer kept.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:47
  Event/dispatch reference: src/components/ward-management/ward-flow-record-events.ts:1461
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1820
  Subject: Where the person, or their family, want them to be
  Before: A patient record, with or without an earlier answer
  After: The chosen wish saved, every earlier answer kept
  Scope: ED, community, ward or coordinator. Shared authenticated command scope additionally checks the permitted place and stored record; EVENT_ROLE alone is not place authority.
  payload: patientId; side from PLACE_WISH_SIDES; choice from PLACE_WISHES
  payload: role and now; no typed text
  guards: Refuse an unlisted side or choice, or the answer already recorded
  effects: Guides staff only; nothing sorts, blocks or matches a bed on it
  tests: tests/ward-record-corrections.test.ts
  Reviewed source: src/components/ward-management/ward-place-wishes.ts:19; SHA256 b773e336912702c470c6133693cd2fecbc50e174d55906cec6e13ad07ac9e17d
  Reviewed source: src/components/ward-management/ward-flow-record-events.ts:101; SHA256 a2327293ec9adb4e289860cfef109270e8e69df2896910fdbbdb4432049379d0
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:47; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
- RECORD_MEDICAL_CLEARANCE — diagram-reviewed; event roles: ed, coordinator
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:48
  Event/dispatch reference: src/components/ward-management/ward-flow-record-events.ts:200
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1808
- RECORD_ARRIVED_IN_DEPARTMENT — diagram-reviewed; event roles: ed, coordinator
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:52
  Event/dispatch reference: src/components/ward-management/ward-flow-record-events.ts:249
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1809
- RECORD_ED_ARRIVAL_TIME — modelled; event roles: ed, coordinator
  Source-reviewed command model: the open ED bed request's ED clock start moves to the corrected arrival, and the earlier time stays in its history.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:54
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1805
  Event/dispatch reference: src/components/ward-management/ward-flow-referral-send-events.ts:1435
  Subject: An open bed request raised at an emergency department
  Before: openedAt is the ED clock start (the typed arrival, or the raise time); edArrivalHistory holds any earlier typed times
  After: openedAt equals the new arrival; edArrivalHistory gains one entry {at, by, arrivedAt}; requestedAt keeps when the request was made
  Scope: ED or coordinator in EVENT_ROLE (item 2, D-296, question 6). An ED desk acts only for its own department (actingPlaceId and the ed-arrival-origin-ed place rule); the coordinator only inside its scope through the shared record-reference check.
  payload: movementId and arrivedAt (a past instant); actingPlaceId for an ED desk; role and now
  guards: Movement exists and started at an ED; it is not closed
  guards: An ED desk acting for another department is refused
  guards: arrivedAt is finite, not after now and not after the request was made (requestMadeAt)
  guards: The same value as now recorded is no change
  effects: Updates only openedAt, requestedAt and edArrivalHistory; stageChanges, referredAt and acceptedAt do not move
  tests: tests/ward-ed-arrival-time.test.ts
  tests: tests/ward-ed-arrival-correction.dom.test.tsx
  Reviewed source: src/components/ward-management/ward-flow-referral-send-events.ts:1435; SHA256 8b81d688061090540d2986c004145a5b9c38237545ff3c7bf9b95bca0c5d1fda
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:54; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
  Reviewed source: src/components/ward-management/ward-permit-place-rules.ts:323; SHA256 fb2db25faff22c7bbad8c297f0ebdd486a6ba72e8455b2983c395afbb50e9cfa
- RECORD_TRANSPORT_NEED — diagram-reviewed; event roles: ed, ward, community, coordinator
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:63
  Event/dispatch reference: src/components/ward-management/ward-flow-record-events.ts:263
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1810
- RECORD_LEGAL_FORM_RECEIVED — diagram-reviewed; event roles: ed, ward, community, coordinator
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:70
  Event/dispatch reference: src/components/ward-management/ward-flow-record-events.ts:466
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1423
- CORRECT_LEGAL_FORM_RECEIPT — diagram-reviewed; event roles: ed, ward, community, coordinator
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:76
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1796
  Event/dispatch reference: src/components/ward-management/ward-flow-referral-send-events.ts:536
- RECORD_LEGAL_FORM_EXPIRY — diagram-reviewed; event roles: ed, coordinator, ward
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:86
  Event/dispatch reference: src/components/ward-management/ward-flow-record-events.ts:1478
  Event/dispatch reference: src/components/ward-management/ward-flow-record-legal-events.ts:68
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1814
- RECORD_MOVEMENT_GENDER — diagram-reviewed; event roles: ed, coordinator
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:91
  Event/dispatch reference: src/components/ward-management/ward-flow-record-events.ts:517
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1815
- RECORD_NO_REFERRAL — diagram-reviewed; event roles: ed, coordinator
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:92
  Event/dispatch reference: src/components/ward-management/ward-flow-record-events.ts:329
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1811
- RECORD_ED_OUTCOME — diagram-reviewed; event roles: ed, coordinator
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:95
  Event/dispatch reference: src/components/ward-management/ward-flow-record-events.ts:360
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1812
- REFER_TO_UNITS — diagram-reviewed; event roles: coordinator
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:96
  Event/dispatch reference: src/components/ward-management/ward-flow-overridable-events.ts:24
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1798
  Event/dispatch reference: src/components/ward-management/ward-flow-referral-send-events.ts:789
- ACCEPT_IN_PRINCIPLE — diagram-reviewed; event roles: ward, coordinator
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:97
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:971
  Event/dispatch reference: src/components/ward-management/ward-flow-referral-answer-events.ts:140
- PULL_PATIENT — diagram-reviewed; event roles: ward, coordinator
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:101
  Event/dispatch reference: src/components/ward-management/ward-flow-placement-events.ts:123
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:765
- DECLINE — diagram-reviewed; event roles: ward, coordinator
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:102
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1857
  Event/dispatch reference: src/components/ward-management/ward-flow-referral-answer-events.ts:298
- HANDOVER_READY — diagram-reviewed; event roles: ed, ward, community, coordinator
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:106
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1957
  Event/dispatch reference: src/components/ward-management/ward-flow-transport-events.ts:130
- TRANSPORT_ACCEPTED — diagram-reviewed; event roles: officer, coordinator
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:107
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1958
  Event/dispatch reference: src/components/ward-management/ward-flow-transport-events.ts:196
- TRANSPORT_EN_ROUTE — diagram-reviewed; event roles: officer, coordinator
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:108
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1959
  Event/dispatch reference: src/components/ward-management/ward-flow-transport-events.ts:255
- PATIENT_COLLECTED — diagram-reviewed; event roles: officer, coordinator
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:109
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1960
  Event/dispatch reference: src/components/ward-management/ward-flow-transport-events.ts:314
  Event/dispatch reference: src/components/ward-management/ward-transport-collection-events.ts:13
- PATIENT_ARRIVED — diagram-reviewed; event roles: officer, ward, coordinator
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:110
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1502
  Event/dispatch reference: src/components/ward-management/ward-flow-transport-events.ts:420
  Event/dispatch reference: src/components/ward-management/ward-transport-collection-events.ts:31
- CONFIRM_CAPACITY — diagram-reviewed; event roles: ward, bed_manager, coordinator
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:112
  Event/dispatch reference: src/components/ward-management/ward-flow-bed-events.ts:370
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1710
- RECORD_WARD_INTAKE_CONSTRAINTS — diagram-reviewed; event roles: ward, coordinator
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:115
  Event/dispatch reference: src/components/ward-management/ward-flow-record-events.ts:773
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1828
- SET_INTAKE_WINDOW — modelled; event roles: ward, coordinator
  Source-reviewed command model: sets or clears one ward's intake hours for tonight; information only.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:117
  Event/dispatch reference: src/components/ward-management/ward-flow-intake-window-events.ts:15
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1899
  Subject: One ward's intake window for tonight (Unit.intakeWindow)
  Before: Ward has no intake window, or has one
  After: intake sets from, to, at and by; intake null removes the window
  Scope: Ward for itself (actingUnitId must equal unitId) or coordinator. EVENT_ROLE alone is not place authority.
  payload: unitId; actingUnitId; intake {from, to} as whole-minute instants, or null to clear
  payload: role and now
  guards: A ward acting for another ward is refused; unknown unit refused
  guards: Clearing needs an existing window; start within today's intake day; end after start and within a day
  effects: Information only: moves no counts, blocks no referral and ranks no ward
  effects: Shown on Capacity's Tonight's intake windows card and the ward's own control
  tests: tests/ward-intake-window.test.ts
  Reviewed source: src/components/ward-management/ward-flow-intake-window-events.ts:23; SHA256 684c43bea941ad6f148ed493ee263dc60d9d21199df62f32203403047e6b91de
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:117; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
  Reviewed source: src/components/ward-management/ward-flow-events.ts:685; SHA256 a38e527f5bfac64781728fd90f6ef392003f01f33942ab71cd12b80663caf8a1
- RECORD_ESCALATION — diagram-reviewed; event roles: coordinator
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:118
  Event/dispatch reference: src/components/ward-management/ward-flow-record-events.ts:1114
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1835
- ADVANCE_CLOCK — diagram-reviewed; event roles: demo
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:119
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1766
- RESET_SCENARIO — diagram-reviewed; event roles: demo
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:120
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1494
- SET_SCENARIO — diagram-reviewed; event roles: demo
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:121
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1494
- SET_CONFIGURATION — diagram-reviewed; event roles: coordinator
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:123
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1777
- CHANGE_URGENCY — diagram-reviewed; event roles: coordinator, ed, ward, community
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:126
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1803
  Event/dispatch reference: src/components/ward-management/ward-flow-referral-send-events.ts:1337
- CHANGE_LEGAL_STATUS — diagram-reviewed; event roles: coordinator, ed, ward, community
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:127
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1804
  Event/dispatch reference: src/components/ward-management/ward-flow-referral-send-events.ts:1388
- RELEASE_PULL — diagram-reviewed; event roles: coordinator, ward
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:128
  Event/dispatch reference: src/components/ward-management/ward-flow-placement-events.ts:572
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1951
- EXTEND_PULL — modelled; event roles: coordinator, ward
  Reviewed command model (feature 11, 9 Nov 2026): the ward or coordinator adds a fixed amount to a pulled bed's Pull time limit.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:130
  Event/dispatch reference: src/components/ward-management/ward-flow-placement-events.ts:529
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1950
  Subject: One open movement whose bed is pulled now
  Before: A pulled bed with its Pull time limit
  After: The same pulled bed with a later Pull time limit and one more pullExtensions entry
  Scope: coordinator and ward in the role table; a ward acts only for the unit holding the bed (claim, not proof).
  payload: movementId; minutes (60, 120 or 240 from PULL_HOLD_EXTENSION_MINUTES); actingUnitId for a ward caller; now; role.
  guards: The movement is open and the patient has not been collected. It needs a recorded pull time limit. At handover-ready it also needs no live transport booking and a bed hold at the accepted ward. When the linked admission is visible, it must still be the matching pulled admission. Older and desk-scoped records with no admission in view use the movement stage as evidence of the hold.
  guards: minutes is on the fixed list.
  guards: The new limit stays within PULL_HOLD_MAX_TOTAL_MINUTES (12 hours) of the pull; a lapsed limit is extended from now. When none of the fixed amounts fits under the cap, no extension is offered. A booking after the limit has passed needs the person to confirm the bed is still held (BOOK_TRANSPORT bedStillHeldConfirmed, 5 Dec 2026); an extension is not required first.
  effects: Moves Movement.pullExpiresAt later and appends { at, by, minutes } to Movement.pullExtensions; no bed count, stage or notice changes. PULL_PATIENT clears the list on a new pull. For a handover-ready movement without a booking, a successful renewal can make a later booking possible while the stage stays handover-ready.
  tests: tests/ward-extend-pull.test.ts
  Reviewed source: src/components/ward-management/ward-flow-placement-events.ts:541; SHA256 175ef6fa3f723273668d089067dbac5ba9dd0983119d515eeb92e1c3829d8af5
  Reviewed source: src/components/ward-management/ward-bed-hold-extension.ts:54; SHA256 ed2f411b68cdeb7df28f0b75e72095e42775581bdb3df45289350b13a88b7fc4
- BOOK_TRANSPORT — diagram-reviewed; event roles: ed, ward, community, coordinator
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:167
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1962
  Event/dispatch reference: src/components/ward-management/ward-flow-transport-events.ts:962
- CANCEL_TRANSPORT — diagram-reviewed; event roles: coordinator, ed, ward, community
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:189
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1963
  Event/dispatch reference: src/components/ward-management/ward-flow-transport-events.ts:1166
- STOP_TRANSPORT — diagram-reviewed; event roles: coordinator, ed
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:199
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1964
  Event/dispatch reference: src/components/ward-management/ward-flow-transport-events.ts:1364
- RECORD_TRANSPORT_CAD — modelled; event roles: ed, ward, community, coordinator, officer
  Source-reviewed command model: Same job carrying a trimmed CAD number and cadAdded time/role.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:202
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1967
  Event/dispatch reference: src/components/ward-management/ward-flow-transport-events.ts:1504
  Event/dispatch reference: src/components/ward-management/ward-transport-collection-events.ts:58
  Subject: A movementâ€™s current transport job
  Before: Live, unarrived, uncancelled transport with no nonblank CAD number
  After: Same job carrying a trimmed CAD number and cadAdded time/role
  Scope: ED, ward, community, coordinator or officer in EVENT_ROLE. Ward acts only for the sending stay/ward; shared scope also restricts ED to origin ED and community to the sending team. Shared authenticated command scope additionally checks the permitted place and stored record; EVENT_ROLE alone is not place authority.
  payload: movementId; cadNumber is required text, trimmed after validation
  payload: actingUnitId required in practice for ward callers; role and now
  guards: Existing open movement and live job; no existing nonblank CAD number
  guards: Reject blank or placeholder CAD values; wardâ€™s actingUnitId must identify the sending ward
  effects: Updates only movement.transport.cadNumber and cadAdded; does not dispatch, accept or advance the job
  tests: tests/ward-transport-cad-to-follow.test.ts
  Reviewed source: src/components/ward-management/ward-flow-transport-events.ts:1332; SHA256 78f53afac560cbc73d560026242937a91db52ea7efbbd95991ce8784c2762f18
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:203; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
  Reviewed source: src/components/ward-management/ward-transport-collection-events.ts:52; SHA256 9553bae7f839f0112b9e5475634f463e4d3f612398404f332d492e518021869f
  Reviewed source: src/components/ward-management/ward-access-state.ts:660; SHA256 a43d3cea4461a7cd1c68b17d4ad4a4b06dac34740b2864ff0833d4a5d4d2f1f5
- AMEND_TRANSPORT_BOOKING — modelled; event roles: ed, ward, community, coordinator, officer
  Reviewed command model: FLOW-15 (D-441 item 4) corrects a booked transport's provider, CAD number and ETA in place (provider added by item 155, Josh 19 Dec 2026) before collection, keeping each change on the job.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:204
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1969
  Event/dispatch reference: src/components/ward-management/ward-flow-transport-events.ts:1542
  Event/dispatch reference: src/components/ward-management/ward-transport-collection-events.ts:74
  Subject: A movement's current live transport job, before collection
  Before: Live, uncancelled, unarrived, uncollected job on an open movement
  After: Same job with the corrected provider, cadNumber and/or estimatedAt, and one more amendments entry { at, by, previousProvider?, provider?, previousCadNumber?, cadNumber?, previousEstimatedAt?, estimatedAt? }
  Scope: ED, ward, community, coordinator or officer in EVENT_ROLE, as RECORD_TRANSPORT_CAD. Ward acts only for the sending stay/ward; the transport-sender place rule applies in shared scope. EVENT_ROLE alone is not place authority.
  payload: movementId; optional provider (one of the bookable providers); optional cadNumber (typed, trimmed, placeholder rule as BOOK_TRANSPORT); optional estimatedAt (finite instant); actingUnitId for ward callers; role and now
  guards: Existing open movement with a live job that is not cancelled, arrived or collected
  guards: A CAD change needs a job that already has a CAD number (a to-follow job uses RECORD_TRANSPORT_CAD) and passes cadNumberProblem
  guards: estimatedAt must be finite
  guards: At least one value must actually change
  guards: A ward's actingUnitId must identify the sending ward
  guards: A provider change must name a bookable provider
  effects: Updates only movement.transport.provider, cadNumber, estimatedAt and amendments; escort, legal status, stage, bed and booking time are unchanged
  tests: tests/ward-flow15-amend-transport-booking.test.ts
  tests: tests/ward-patient-transport-section.dom.test.tsx
  tests: tests/ward-event-permissions.test.ts
  Reviewed source: src/components/ward-management/ward-transport-collection-events.ts:73; SHA256 9553bae7f839f0112b9e5475634f463e4d3f612398404f332d492e518021869f
  Reviewed source: src/components/ward-management/ward-transport-amend-reducer.ts:16; SHA256 f8a0fbcd18405fa96525460d6f55869d4884cb0f2883ff2105b2a3c7acc80fb8
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:204; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
  Reviewed source: src/components/ward-management/ward-flow-reducer.ts:1968; SHA256 f2b68868ffebad1e491df08fe3920a7e6d5d08936c0d5cb89fa6fd7e5a92907d
- RELEASE_HELD_BED — diagram-reviewed; event roles: coordinator, ward, ed
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:206
  Event/dispatch reference: src/components/ward-management/ward-flow-placement-events.ts:745
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1952
- RECORD_DIVERSION — diagram-reviewed; event roles: officer, coordinator
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:208
  Event/dispatch reference: src/components/ward-management/ward-flow-record-events.ts:1162
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1836
- RECORD_FOUND_AFTER_TRANSPORT — modelled; event roles: ed, coordinator, officer
  Source-reviewed command model: The place a person was found after their trip stopped or was diverted is kept on that transport.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:210
  Event/dispatch reference: src/components/ward-management/ward-flow-record-events.ts:1141
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1837
  Subject: One person whose trip was stopped or diverted, with its journey ended and nobody having recorded where they are
  Before: Transport stopped for any reason, or diverted and its bed released; no found place recorded; not back at the sending ED, and a ward transfer only once the person had left the sending ward
  After: transport.found keeps the place, the time and the desk
  Scope: ED, transport officer or coordinator. Shared authenticated command scope additionally checks the permitted place and stored record; EVENT_ROLE alone is not place authority.
  payload: movementId; place from FOUND_PLACES
  payload: role and now; no typed text
  guards: Refuse a movement that is not listed as a stopped or diverted trip
  guards: Refuse a place that is not on the list
  effects: The person leaves Waiting's "Stays until someone closes it" list
  effects: Nothing reopens: the closed movement, its bed and its transport stop are unchanged
  tests: tests/helpers/ward-legal-figure-sweep.ts
  tests: tests/helpers/ward-engine-fuzz.ts
  tests: tests/ward-event-permissions.test.ts
  tests: tests/fixtures/permission-ak-a.ts
  tests: tests/ward-history.test.ts
  tests: tests/ward-sitting-still-listed.test.ts
  tests: tests/ward-referral-model.test.ts
  Reviewed source: src/components/ward-management/ward-flow-record-events.ts:1141; SHA256 a2327293ec9adb4e289860cfef109270e8e69df2896910fdbbdb4432049379d0
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:210; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
  Reviewed source: src/components/ward-management/ward-flow-events.ts:1338; SHA256 a38e527f5bfac64781728fd90f6ef392003f01f33942ab71cd12b80663caf8a1
  Reviewed source: src/components/ward-management/delays/waiting-stays-card.tsx:155; SHA256 3ffa259dc988509f3865fbcab085bced801ce0d9c622ef60e06747c27bc9e00f
- RELEASE_DIVERTED_BED — diagram-reviewed; event roles: coordinator, ward, ed
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:212
  Event/dispatch reference: src/components/ward-management/ward-flow-placement-events.ts:828
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1953
- REFER_TO_COMMUNITY_TEAM — diagram-reviewed; event roles: ed, coordinator
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:213
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1797
  Event/dispatch reference: src/components/ward-management/ward-flow-referral-send-events.ts:592
- RECORD_LEFT_DEPARTMENT — diagram-reviewed; event roles: ed, coordinator
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:214
  Event/dispatch reference: src/components/ward-management/ward-flow-record-events.ts:566
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1816
- RECORD_CREW_TIMES — modelled; event roles: ed, coordinator
  Reviewed command model (item 9, D-93): records a police or ambulance crew's typed times on an ED arrival; nothing is filled in or worked out.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:216
  Event/dispatch reference: src/components/ward-management/ward-flow-record-events.ts:1488
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1850
  Subject: One ED-origin movement whose arrivalMode is police or ambulance
  Before: crewArrivedAt, crewHandedOverAt and crewReleasedAt absent, or some already typed
  After: Each typed time is set on the movement; a time left out keeps what was recorded
  Scope: ED or coordinator (EVENT_ROLE); shared command scope checks the movement.
  payload: movementId; optional crewArrivedAt, crewHandedOverAt and crewReleasedAt (typed clock times)
  payload: role and now
  guards: Movement must exist, have come through an emergency department and have arrivalMode police or ambulance
  guards: A finite current time; at least one time; each typed time finite, not later than now and within the last 24 hours
  guards: The recorded set must run in order: arrived, handed over, released
  effects: Sets only the typed times; never clears, fills in or derives a time
  effects: Does not change the stage, beds, queue order or any legal figure; no target, countdown or overdue state
  tests: tests/ward-crew-times.test.ts
  tests: tests/ward-ed-crew-times.dom.test.tsx
  tests: tests/ward-event-permissions.test.ts
  Reviewed source: src/components/ward-management/ward-crew-handover.ts:141; SHA256 99f3af0538ead9221e26bf3cf3a8de202a8603d03791871b2b882b4c1344ee25
  Reviewed source: src/components/ward-management/ward-flow-record-events.ts:1499; SHA256 a2327293ec9adb4e289860cfef109270e8e69df2896910fdbbdb4432049379d0
  Reviewed source: src/components/ward-management/ward-flow-reducer.ts:1846; SHA256 f2b68868ffebad1e491df08fe3920a7e6d5d08936c0d5cb89fa6fd7e5a92907d
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:215; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
- RECORD_ARRIVAL_MODE — modelled; event roles: ed, coordinator
  Reviewed command model (D-141, 11 Nov 2026): marks an ED arrival "Brought by: Police" or "Ambulance" so its crew times can be typed; a fixed two-value choice, no typed text.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:218
  Event/dispatch reference: src/components/ward-management/ward-flow-record-events.ts:1491
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1851
  Subject: One ED-origin movement
  Before: arrivalMode absent, self, or the other crew mode
  After: Movement.arrivalMode = police or ambulance; recorded crew times are kept
  Scope: ED or coordinator (EVENT_ROLE); shared command scope checks the movement.
  payload: movementId; arrivalMode (police or ambulance)
  payload: role and now
  guards: Movement must exist and have come through an emergency department
  guards: arrivalMode must be police or ambulance
  guards: The same mode again changes nothing
  effects: Sets only arrivalMode; the record then offers the crew's three typed times (RECORD_CREW_TIMES)
  effects: Does not change the stage, beds, queue order, crew times or any legal figure
  tests: tests/ward-crew-times.test.ts
  tests: tests/ward-ed-crew-times.dom.test.tsx
  tests: tests/ward-event-permissions.test.ts
  Reviewed source: src/components/ward-management/ward-crew-handover.ts:166; SHA256 99f3af0538ead9221e26bf3cf3a8de202a8603d03791871b2b882b4c1344ee25
  Reviewed source: src/components/ward-management/ward-flow-record-events.ts:1498; SHA256 a2327293ec9adb4e289860cfef109270e8e69df2896910fdbbdb4432049379d0
  Reviewed source: src/components/ward-management/ward-flow-reducer.ts:1847; SHA256 f2b68868ffebad1e491df08fe3920a7e6d5d08936c0d5cb89fa6fd7e5a92907d
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:217; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
- FLAG_BED_RELEASE — diagram-reviewed; event roles: ward, bed_manager, coordinator
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:221
  Event/dispatch reference: src/components/ward-management/ward-flow-bed-events.ts:448
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1711
- CONFIRM_BED_RELEASE — diagram-reviewed; event roles: ward, bed_manager, coordinator
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:222
  Event/dispatch reference: src/components/ward-management/ward-flow-bed-events.ts:546
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1712
- REVERT_BED_RELEASE — diagram-reviewed; event roles: ward, bed_manager, coordinator
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:226
  Event/dispatch reference: src/components/ward-management/ward-flow-bed-events.ts:585
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1713
- BLOCK_BED_RELEASE — diagram-reviewed; event roles: ward, bed_manager, coordinator
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:227
  Event/dispatch reference: src/components/ward-management/ward-flow-bed-events.ts:629
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1714
- CLEAR_BED_RELEASE_BLOCK — diagram-reviewed; event roles: ward, bed_manager, coordinator
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:228
  Event/dispatch reference: src/components/ward-management/ward-flow-bed-events.ts:669
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1715
- SET_BED_PREPARATION — diagram-reviewed; event roles: ward, bed_manager, coordinator
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:229
  Event/dispatch reference: src/components/ward-management/ward-flow-bed-events.ts:708
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1716
- RECORD_LEAVE_BED — diagram-reviewed; event roles: ward, coordinator
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:230
  Event/dispatch reference: src/components/ward-management/ward-flow-record-events.ts:1451
  Event/dispatch reference: src/components/ward-management/ward-flow-record-stay-events.ts:454
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1829
- END_LEAVE_BED — diagram-reviewed; event roles: ward, coordinator
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:231
  Event/dispatch reference: src/components/ward-management/ward-flow-bed-events.ts:746
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1717
- CHANGE_LEAVE_RETURN_TIME — modelled; event roles: ward, coordinator
  Source-reviewed command model: Leave bed carries the newly typed return time, with the time it replaces kept in earlierReturns.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:233
  Event/dispatch reference: src/components/ward-management/ward-flow-bed-events.ts:782
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1718
  Subject: A held leave-bed record for a patient on leave
  Before: Leave bed with a recorded expected return and no absence recorded
  After: Leave bed carries the new typed expectedReturn; the earlier time, when and by whom are kept in earlierReturns
  Scope: Ward or coordinator in EVENT_ROLE; the acting unit must own the leave bed. Shared authenticated command scope additionally checks the permitted place and stored record; EVENT_ROLE alone is not place authority.
  payload: leaveBedId; expectedReturn is a typed time; actingUnitId must match the leave bed's ward; role and now
  payload: optional returnTimeNotKnown
  guards: Leave bed must exist and belong to the acting ward
  guards: Reject a person recorded absent; their return is recorded instead
  guards: Reject a time that is not later than now, or one that changes neither the time nor whether it is known
  effects: Replaces expectedReturn on the leave bed and appends the earlier time to earlierReturns
  effects: Never blocks placement and changes no bed occupancy (D-332 item 12)
  effects: Marks or clears "return time not known"; the earlier entry keeps whether its time was known
  tests: tests/ward-d332-legal-leave.test.ts
  Reviewed source: src/components/ward-management/ward-flow-bed-events.ts:802; SHA256 c974191cff8b8ddb7a2ff5ff82cd7994d392bec78bccedf2abbc5261dbd5a0df
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:231; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
  Reviewed source: src/components/ward-management/ward-flow-events.ts:1548; SHA256 a38e527f5bfac64781728fd90f6ef392003f01f33942ab71cd12b80663caf8a1
  Reviewed source: src/components/ward-management/patients/patient-now-screen.tsx:860; SHA256 82f5d04a3db6f0c6acd5899d15c09ea340bb6a06a2212e257e9c133badd1af81
- RECORD_LEAVE_AUTHORITY — modelled; event roles: ward, coordinator
  Source-reviewed command model: Leave bed records that the psychiatrist's authority was added after the leave was recorded (clinical sitting 26 Dec 2026, Q23).
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:235
  Event/dispatch reference: src/components/ward-management/ward-flow-bed-events.ts:828
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1719
  Subject: A held leave-bed record for a patient on leave
  Before: Leave bed with no psychiatrist's authority recorded
  After: Leave bed has psychiatristAuthorised true, with when and by whom it was added kept in authorityAdded
  Scope: Ward or coordinator in EVENT_ROLE; the acting unit must own the leave bed. Shared authenticated command scope additionally checks the permitted place and stored record; EVENT_ROLE alone is not place authority.
  payload: leaveBedId; actingUnitId must match the leave bed's ward; role and now
  guards: Leave bed must exist and belong to the acting ward
  guards: Reject when the authority is already recorded
  effects: Marks the authority as recorded and stamps who added it and when
  effects: Never a gate: the leave stands with or without it, and no bed occupancy changes
  tests: tests/ward-leave-seclusion-stop.test.ts
  Reviewed source: src/components/ward-management/ward-flow-bed-events.ts:848; SHA256 c974191cff8b8ddb7a2ff5ff82cd7994d392bec78bccedf2abbc5261dbd5a0df
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:235; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
  Reviewed source: src/components/ward-management/ward-flow-events.ts:1565; SHA256 a38e527f5bfac64781728fd90f6ef392003f01f33942ab71cd12b80663caf8a1
  Reviewed source: src/components/ward-management/patients/patient-now-screen.tsx:877; SHA256 82f5d04a3db6f0c6acd5899d15c09ea340bb6a06a2212e257e9c133badd1af81
- RECORD_ABSENT_WITHOUT_LEAVE — modelled; event roles: ward, coordinator
  Source-reviewed command model: Leave-bed record carries absentWithoutLeave {since,steps:[]}; stay remains occupied.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:239
  Event/dispatch reference: src/components/ward-management/ward-flow-record-events.ts:1452
  Event/dispatch reference: src/components/ward-management/ward-flow-record-stay-events.ts:531
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1830
  Subject: An occupied admission and its held leave-bed record
  Before: Occupied stay, not away at ED, with no recorded absence
  After: Leave-bed record carries absentWithoutLeave {since,steps:[]}; stay remains occupied
  Scope: Ward or coordinator; every caller supplies the admission ward claim. Shared authenticated command scope additionally checks the permitted place and stored record; EVENT_ROLE alone is not place authority.
  payload: admissionId; actingUnitId must match the stayâ€™s ward; role and now
  payload: optional happenedAt, with a listed late reason when more than 24 hours ago
  guards: Stay must exist and be occupied
  guards: Reject another ward, existing absence, or a stay recorded away at an ED
  guards: An earlier start cannot be in the future, before the current leave, or, with no leave, before arrival or the end of the last leave
  effects: Updates an existing leave-bed record or creates one with expectedReturn=now; preserves existing leave details
  effects: Keeps the admission and bed occupancy; return is recorded separately through END_LEAVE_BED
  effects: The record is the same for every legal status; screens word a voluntary person as "Not back from leave" (D-561)
  tests: tests/ward-absence-and-cto.test.ts
  tests: tests/ward-away-from-ward-exclusive.test.ts
  Reviewed source: src/components/ward-management/ward-flow-record-stay-events.ts:543; SHA256 94ff83987705df7aae21521e7560d0e406cb8aeafec62889e18c0f0e2131ac2e
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:239; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
  Reviewed source: src/components/ward-management/ward-flow-events.ts:1522; SHA256 a38e527f5bfac64781728fd90f6ef392003f01f33942ab71cd12b80663caf8a1
  Reviewed source: src/components/ward-management/ward-access-state.ts:660; SHA256 a43d3cea4461a7cd1c68b17d4ad4a4b06dac34740b2864ff0833d4a5d4d2f1f5
- RECORD_ABSENCE_STEP — modelled; event roles: ward, coordinator
  Source-reviewed command model: Same absence with one timed step appended.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:240
  Event/dispatch reference: src/components/ward-management/ward-flow-record-events.ts:1453
  Event/dispatch reference: src/components/ward-management/ward-flow-record-stay-events.ts:600
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1831
  Subject: An existing absence without leave
  Before: Absence has no record of this listed missing-person step
  After: Same absence with one timed step appended
  Scope: Ward or coordinator; actingUnitId must equal the absence recordâ€™s unit. Shared authenticated command scope additionally checks the permitted place and stored record; EVENT_ROLE alone is not place authority.
  payload: admissionId; actingUnitId; step from ABSENCE_STEPS; role and now
  guards: An absence record must exist for the admission
  guards: Step must be listed, not already recorded, and not earlier than absence.since
  guards: Return order made is refused for a voluntary stay (movement, else converted booking, else patient record) that neither the stay nor the patient record shows as involuntary (A3-13; screens hide it via absenceStepsFor)
  effects: Appends {step,at} to absentWithoutLeave.steps; does not end absence, release a bed or contact anyone
  tests: tests/ward-absence-and-cto.test.ts
  Reviewed source: src/components/ward-management/ward-flow-record-stay-events.ts:618; SHA256 94ff83987705df7aae21521e7560d0e406cb8aeafec62889e18c0f0e2131ac2e
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:240; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
  Reviewed source: src/components/ward-management/ward-flow-events.ts:1541; SHA256 a38e527f5bfac64781728fd90f6ef392003f01f33942ab71cd12b80663caf8a1
  Reviewed source: src/components/ward-management/ward-access-state.ts:660; SHA256 a43d3cea4461a7cd1c68b17d4ad4a4b06dac34740b2864ff0833d4a5d4d2f1f5
- RECORD_COMMUNITY_TREATMENT_ORDER — modelled; event roles: community, coordinator
  Source-reviewed command model: Form 5A recorded with time and desk label; any ended order retained in earlier history.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:241
  Event/dispatch reference: src/components/ward-management/ward-flow-record-events.ts:1479
  Event/dispatch reference: src/components/ward-management/ward-flow-record-legal-events.ts:187
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1832
  Subject: A patientâ€™s recorded community treatment order
  Before: Patient exists with no current order, no occupied stay and no open non-arrived placement
  After: Form 5A recorded with time and desk label; any ended order retained in earlier history
  Scope: Community or coordinator. Shared authenticated command scope additionally checks the permitted place and stored record; EVENT_ROLE alone is not place authority.
  payload: patientId; role and now; no user-supplied lapse time
  guards: Reject missing patient or a current order without endedAt
  guards: Reject an occupied admission or open movement whose stage is not arrived; waitlisted/pulled stays alone do not block
  effects: Writes patient.communityTreatmentOrder; moves prior ended order and its earlier history into earlier
  effects: No automatic expiry, placement, legal-status change or bed move
  effects: The step can be taken back by UNDO_PATIENT_RECORD within the Undo window, filed against the patient record.
  tests: tests/ward-absence-and-cto.test.ts
  Reviewed source: src/components/ward-management/ward-flow-record-legal-events.ts:187; SHA256 b22b5b821b225e6ac7607957aa8f81a01843357b04503c10259468722a5dd0f6
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:241; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
  Reviewed source: src/components/ward-management/ward-flow-events.ts:1583; SHA256 a38e527f5bfac64781728fd90f6ef392003f01f33942ab71cd12b80663caf8a1
  Reviewed source: src/components/ward-management/ward-access-state.ts:660; SHA256 a43d3cea4461a7cd1c68b17d4ad4a4b06dac34740b2864ff0833d4a5d4d2f1f5
- END_COMMUNITY_TREATMENT_ORDER — modelled; event roles: community, coordinator
  Source-reviewed command model: Same order retained with endedAt=now.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:242
  Event/dispatch reference: src/components/ward-management/ward-flow-bed-events.ts:855
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1720
  Subject: A patientâ€™s current community treatment order
  Before: Order exists and has no endedAt
  After: Same order retained with endedAt=now
  Scope: Community or coordinator. Shared authenticated command scope additionally checks the permitted place and stored record; EVENT_ROLE alone is not place authority.
  payload: patientId; role and now
  guards: Patient and an unended order must exist; repeat ending is refused
  effects: Adds endedAt; retains the order and earlier history; no timer or automatic end
  effects: The step can be taken back by UNDO_PATIENT_RECORD within the Undo window, filed against the patient record.
  tests: tests/ward-absence-and-cto.test.ts
  Reviewed source: src/components/ward-management/ward-flow-bed-events.ts:747; SHA256 c974191cff8b8ddb7a2ff5ff82cd7994d392bec78bccedf2abbc5261dbd5a0df
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:242; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
  Reviewed source: src/components/ward-management/ward-flow-events.ts:1592; SHA256 a38e527f5bfac64781728fd90f6ef392003f01f33942ab71cd12b80663caf8a1
  Reviewed source: src/components/ward-management/ward-access-state.ts:660; SHA256 a43d3cea4461a7cd1c68b17d4ad4a4b06dac34740b2864ff0833d4a5d4d2f1f5
- RECORD_LEAVING — diagram-reviewed; event roles: ward, coordinator
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:246
  Event/dispatch reference: src/components/ward-management/ward-flow-record-events.ts:1445
  Event/dispatch reference: src/components/ward-management/ward-flow-record-stay-events.ts:171
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1500
- MARK_TRANSPORT_COLLECTED — modelled; event roles: ward, coordinator
  Source-reviewed command model: ends a departed person's wait for transport; no bed figure moves.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:248
  Event/dispatch reference: src/components/ward-management/ward-flow-record-events.ts:1446
  Event/dispatch reference: src/components/ward-management/ward-flow-record-stay-events.ts:298
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1822
  Subject: One departed admission's waitingForTransport mark
  Before: Admission departed with waitingForTransport (left the ward, transport still to come)
  After: waitingForTransport removed; the person leaves the Waiting for transport list
  Scope: Ward or coordinator; actingUnitId must equal the admission's unit. EVENT_ROLE alone is not place authority.
  payload: admissionId; actingUnitId
  payload: role and finite now
  guards: Non-finite time refused
  guards: Unknown admission, another unit's admission, or an admission not waiting for transport refused
  effects: Clears the wait only: the bed was already freed when they left the ward (D-115 Ready count unchanged)
  tests: tests/ward-left-ward-transport.test.ts
  Reviewed source: src/components/ward-management/ward-flow-record-stay-events.ts:310; SHA256 94ff83987705df7aae21521e7560d0e406cb8aeafec62889e18c0f0e2131ac2e
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:247; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
  Reviewed source: src/components/ward-management/ward-left-ward.ts:29; SHA256 06b44211dd8fbf768cc91043eca383eb954cd3d89fe1f03fa7db11a2567be54a
- CLOSE_TRANSFER_ARRIVAL_CHECK — modelled; event roles: ward, coordinator
  Source-reviewed command model: a person clears a ward transfer with no arrival recorded; no bed figure moves.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:249
  Event/dispatch reference: src/components/ward-management/ward-flow-record-events.ts:1447
  Event/dispatch reference: src/components/ward-management/ward-flow-record-stay-events.ts:334
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1823
  Subject: One departed admission's transferArrival mark
  Before: Named admission departed to another psychiatric ward, with no arrival recorded
  After: transferArrival closed with a time and a role; the row leaves Recorded after 7 days as others do
  Scope: Ward or coordinator; actingUnitId must equal the admission's unit. EVENT_ROLE alone is not place authority.
  payload: admissionId; actingUnitId
  payload: role and finite now
  guards: Non-finite time refused
  guards: Unknown admission, another unit's admission, or an admission with no missing arrival refused
  effects: Clears the reminder only: no arrival, bed or movement is recorded
  tests: tests/ward-discharge-still-open.dom.test.tsx
  Reviewed source: src/components/ward-management/ward-flow-record-stay-events.ts:346; SHA256 94ff83987705df7aae21521e7560d0e406cb8aeafec62889e18c0f0e2131ac2e
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:249; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
  Reviewed source: src/components/ward-management/ward-discharge-still-open.ts:30; SHA256 61f622551e82b067c6c5f0411e1248429c16a7291cb3eaad92b16e4b908b4482
- CORRECT_DEPARTURE — modelled; event roles: ward, coordinator
  Source-reviewed command model (Card 17, R2-14-7): a departure recorded in error is reversed while the bed has not been given to someone else.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:251
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1705
  Event/dispatch reference: src/components/ward-management/ward-flow-undo-events.ts:462
  Subject: One departed stay and its ward
  Before: Admission.state is departed with a leaving time; the bed is still free
  After: The stay is occupied again in the same bed, and Admission.departureCorrections keeps the earlier leaving time with the role and time of the correction
  Scope: The ward they left, or the coordinator, in EVENT_ROLE
  payload: admissionId; actingUnitId
  payload: role and now
  guards: Finite time; the stay exists, belongs to the acting ward and is departed
  guards: The person is not in, or pulled to, another bed
  guards: The bed has not been given to someone else
  effects: Takes one bed back out of the empty and Ready counts and restores the sex mix
  effects: Puts the discharge release back to the stage it held before the departure
  effects: Does not put back leave, a hold-up or discharge criteria that ended with the departure
  tests: tests/ward-record-corrections.test.ts
  tests: tests/ward-record-corrections.dom.test.tsx
  tests: tests/ward-event-permissions.test.ts
  Reviewed source: src/components/ward-management/discharges/departure-correction.tsx:32; SHA256 4c94724509edeac51de30782a58caf3cff1f5c21da0efea5bdcc95c9d36e630e
  Reviewed source: src/components/ward-management/ward-corrections.ts:50; SHA256 ec439261da8e36eb4d93b4d384745e50659d695d00caee0b0e55268200df25bb
  Reviewed source: src/components/ward-management/ward-departure-correction-reducer.ts:18; SHA256 d2bd2625b4f9bc3c3b77423da90bb7c333e4dd6eb04463e9cb0339a9488b81b6
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:251; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
  Reviewed source: src/components/ward-management/ward-flow-undo-events.ts:462; SHA256 ac5640faacb1d3da5f21614ca04cb59e9e9c777e1612aa3decfaea2edb45ad3c
- RECORD_AWAY_AT_EMERGENCY_DEPARTMENT — diagram-reviewed; event roles: ward, coordinator
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:263
  Event/dispatch reference: src/components/ward-management/ward-flow-record-events.ts:1448
  Event/dispatch reference: src/components/ward-management/ward-flow-record-stay-events.ts:367
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1825
- RECORD_RETURNED_FROM_EMERGENCY_DEPARTMENT — diagram-reviewed; event roles: ward, coordinator
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:264
  Event/dispatch reference: src/components/ward-management/ward-flow-record-events.ts:1449
  Event/dispatch reference: src/components/ward-management/ward-flow-record-stay-events.ts:403
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1826
- RECORD_STAY_DISCHARGE_BLOCKER — modelled; event roles: ward, bed_manager, coordinator
  Source-reviewed command model: Stay blockReason and linked nondischarged releases carry the chosen blocker.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:267
  Event/dispatch reference: src/components/ward-management/ward-flow-record-events.ts:1450
  Event/dispatch reference: src/components/ward-management/ward-flow-record-stay-events.ts:423
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1827
  Subject: An occupied admission and its pending bed releases
  Before: Occupied stay with no blocker or another recorded blocker
  After: Stay blockReason and linked nondischarged releases carry the chosen blocker
  Scope: Ward, site bed manager or coordinator; actingUnitId must equal admission.unitId. Shared authenticated command scope additionally checks the permitted place and stored record; EVENT_ROLE alone is not place authority.
  payload: admissionId; actingUnitId; blocker from BED_RELEASE_BLOCKERS; role and now
  guards: Admission must exist, be occupied and match actingUnitId
  guards: blocker must be a nonempty member of BED_RELEASE_BLOCKERS
  effects: Replaces admission.blockReason
  effects: For all linked releases not discharged, updates blocker, blockedBy, blockerRecordedAt and confirmedAt; moves no capacity figure or bed state
  tests: tests/ward-stay-discharge-blocker.test.ts
  Reviewed source: src/components/ward-management/ward-flow-record-stay-events.ts:435; SHA256 94ff83987705df7aae21521e7560d0e406cb8aeafec62889e18c0f0e2131ac2e
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:267; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
  Reviewed source: src/components/ward-management/ward-flow-events.ts:2069; SHA256 a38e527f5bfac64781728fd90f6ef392003f01f33942ab71cd12b80663caf8a1
  Reviewed source: src/components/ward-management/ward-access-state.ts:660; SHA256 a43d3cea4461a7cd1c68b17d4ad4a4b06dac34740b2864ff0833d4a5d4d2f1f5
- CLEAR_STAY_DISCHARGE_BLOCKER — modelled; event roles: ward, bed_manager, coordinator
  Source-reviewed command model: Admission blockReason=null; clearance retained on matching pending release or admission.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:268
  Event/dispatch reference: src/components/ward-management/ward-flow-bed-events.ts:315
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1709
  Subject: An admissionâ€™s current discharge blocker
  Before: Admission carries a non-null blockReason
  After: Admission blockReason=null; clearance retained on matching pending release or admission
  Scope: Ward, site bed manager or coordinator; actingUnitId must equal admission.unitId. Shared authenticated command scope additionally checks the permitted place and stored record; EVENT_ROLE alone is not place authority.
  payload: admissionId; actingUnitId; optional reason from DISCHARGE_DELAY_CLEAR_REASONS; role and now
  guards: Admission and a current blocker must exist
  guards: If reason supplied it must be listed; no default reason is invented
  effects: Clears the stay blocker
  effects: If a same-ward nondischarged release has the same blocker, clears its blocker/blockedBy and appends clearance history there; otherwise appends stayBlockClearances
  effects: Does not release the bed or change admission state
  tests: tests/ward-stay-discharge-blocker.test.ts
  Reviewed source: src/components/ward-management/ward-flow-bed-events.ts:284; SHA256 c974191cff8b8ddb7a2ff5ff82cd7994d392bec78bccedf2abbc5261dbd5a0df
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:268; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
  Reviewed source: src/components/ward-management/ward-flow-events.ts:2086; SHA256 a38e527f5bfac64781728fd90f6ef392003f01f33942ab71cd12b80663caf8a1
  Reviewed source: src/components/ward-management/ward-access-state.ts:660; SHA256 a43d3cea4461a7cd1c68b17d4ad4a4b06dac34740b2864ff0833d4a5d4d2f1f5
- RECORD_OBSERVATION_LEVEL — modelled; event roles: ed, ward, coordinator
  Source-reviewed command model: Named target and any agreeing linked open counterpart carry the new observation and append from/to history.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:271
  Event/dispatch reference: src/components/ward-management/ward-flow-observation-events.ts:33
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1854
  Subject: An open movement or occupied admission and its agreeing live counterpart
  Before: Target has its recorded observation and retained change-count token
  After: Named target and any agreeing linked open counterpart carry the new observation and append from/to history
  Scope: EVENT_ROLE applies. Ward movement updates require its accepted ward; admission target requires its ward claim and refuses ED callers. Shared authenticated command scope additionally checks the permitted place and stored record; EVENT_ROLE alone is not place authority.
  payload: target is {kind:movement,movementId,actingUnitId?} or {kind:admission,admissionId,actingUnitId}
  payload: observation is a valid Observation; expected editing token required once the target has prior changes; role and now
  guards: Valid observation; target exists; movement open or admission bed occupied. Since root-cause fix 3.5 (13 Nov 2026) isObservation also admits the Not recorded level, so this guard does not refuse a payload naming it; no screen offers it, as the pickers list OBSERVATION_LEVELS only
  guards: New value must differ; token must match and linked records must agree; missing token refused after first recorded change
  guards: Seeded links without matching observations stay unlinked rather than silently overwriting the other record
  guards: Accepted edits require a safe retained sequence allocator below Number.MAX_SAFE_INTEGER; exhaustion refuses before writing.
  guards: Accepted observation sequence is reducer-generated from retained movement/admission history, independent of the audit counter; restore permits missing legacy metadata or positive safe integers and refuses zero, fractions and unsafe values.
  effects: Updates observation and appends {at,sequence,from,to} on each linked record
  effects: No new placement or capacity allocation; staffing eligibility remains a separate pull check
  effects: Accepted observation history entries also carry sequence=max(all retained movement/admission observation sequences,0)+1; an agreeing linked counterpart receives that same edit sequence. PATIENT_ARRIVED uses retained accepted order before legacy minute timestamps. Genuinely unordered legacy ties retain the previous fallback; no historical order is invented.
  effects: An accepted edit marks its audit decision accepted with no reason code.
  tests: tests/ward-observation-levels.test.ts
  tests: tests/ward-observation-expected-token.test.ts
  tests: tests/ward-audit-s2-observation-join.test.ts
  tests: tests/ward-consolidated-domain-20261104.test.ts
  tests: tests/ward-fix-C2-home-day-obs.test.ts
  Reviewed source: src/components/ward-management/ward-flow-observation-events.ts:33; SHA256 7e10fb51b2f76135bdfacbcd7643473e686dd0eb797e9e7906e427cdf26563cd
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:271; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
  Reviewed source: src/components/ward-management/ward-flow-observation-events.ts:33; SHA256 7e10fb51b2f76135bdfacbcd7643473e686dd0eb797e9e7906e427cdf26563cd
  Reviewed source: src/components/ward-management/ward-access-state.ts:660; SHA256 a43d3cea4461a7cd1c68b17d4ad4a4b06dac34740b2864ff0833d4a5d4d2f1f5
  Reviewed source: src/components/ward-management/ward-observation.ts:65; SHA256 c657c1f7e09c916aaff569e5bd7fcbc98ec9a051fd1b63372b5bf971368cc9ba
- RECORD_MOVEMENT_BLOCKER — diagram-reviewed; event roles: ed, community, ward, coordinator, officer
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:311
  Event/dispatch reference: src/components/ward-management/ward-flow-record-events.ts:719
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1824
- CLEAR_MOVEMENT_BLOCKER — diagram-reviewed; event roles: ed, community, ward, coordinator, officer
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:318
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:2088
- FLAG_MOVEMENT_TURNAROUND_PRIORITY — modelled; event roles: coordinator
  Source-reviewed command model: Same movement carries {unitId,flaggedAt,source}; no bed is promised.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:339
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1992
  Subject: A waiting movementâ€™s receiving-unit preference
  Before: Waiting unplaced movement with an open suitable ward request and current turnaround source
  After: Same movement carries {unitId,flaggedAt,source}; no bed is promised
  Scope: Coordinator only, within its shared authorised scope. Shared authenticated command scope additionally checks the permitted place and stored record; EVENT_ROLE alone is not place authority.
  payload: movementId; unitId; optional source cld or departure; finite now; role
  guards: Unit and target must exist; current source must be CLD-ready occupied criteria with feature enabled, or confirmed unblocked departure on an occupied stay
  guards: Clinical/legal gates must pass (allocation/freshness and the helperâ€™s locked-bed security exception are separate); open request must match selected unit
  guards: Movement must be open, not arrived and unaccepted
  guards: Same unit/source preference already recorded is refused
  effects: Sets turnaroundPriority only; does not hold capacity, discharge anybody, accept a request or advance stage
  effects: Selectors later hide a preference whose original readiness source no longer qualifies
  tests: tests/ward-cld-turnaround-priority.test.ts
  Reviewed source: src/components/ward-management/ward-flow-reducer.ts:1986; SHA256 f2b68868ffebad1e491df08fe3920a7e6d5d08936c0d5cb89fa6fd7e5a92907d
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:339; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
  Reviewed source: src/components/ward-management/ward-flow-events.ts:786; SHA256 a38e527f5bfac64781728fd90f6ef392003f01f33942ab71cd12b80663caf8a1
  Reviewed source: src/components/ward-management/ward-turnaround-priority.ts:68; SHA256 1c84c815a81e2324119bde5fc3d072c8833d0f8e7b58ea7cdcdce3825707260b
  Reviewed source: src/components/ward-management/ward-access-state.ts:660; SHA256 a43d3cea4461a7cd1c68b17d4ad4a4b06dac34740b2864ff0833d4a5d4d2f1f5
- FLAG_REFERRAL_TURNAROUND_PRIORITY — modelled; event roles: coordinator
  Source-reviewed command model: Same referral carries {unitId,flaggedAt,source}; no bed is promised.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:340
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1993
  Subject: A waiting referralâ€™s receiving-unit preference
  Before: Waiting unplaced referral with an open suitable ward request and current turnaround source
  After: Same referral carries {unitId,flaggedAt,source}; no bed is promised
  Scope: Coordinator only, within its shared authorised scope. Shared authenticated command scope additionally checks the permitted place and stored record; EVENT_ROLE alone is not place authority.
  payload: referralId; unitId; optional source cld or departure; finite now; role
  guards: Unit and target must exist; current source must be CLD-ready occupied criteria with feature enabled, or confirmed unblocked departure on an occupied stay
  guards: Clinical/legal gates must pass (allocation/freshness, the referral path's locked_bed_free capacity check (H9, D-210) and the helperâ€™s locked-bed security exception are separate); open request must match selected unit
  guards: Referral must still be queued with an unwithdrawn ward request; no linked movement may exist
  guards: Same unit/source preference already recorded is refused
  effects: Sets turnaroundPriority only; does not hold capacity, discharge anybody, accept a request or advance stage
  effects: Selectors later hide a preference whose original readiness source no longer qualifies
  tests: tests/ward-cld-turnaround-priority.test.ts
  Reviewed source: src/components/ward-management/ward-flow-reducer.ts:1987; SHA256 f2b68868ffebad1e491df08fe3920a7e6d5d08936c0d5cb89fa6fd7e5a92907d
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:340; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
  Reviewed source: src/components/ward-management/ward-flow-events.ts:795; SHA256 a38e527f5bfac64781728fd90f6ef392003f01f33942ab71cd12b80663caf8a1
  Reviewed source: src/components/ward-management/ward-turnaround-priority.ts:68; SHA256 1c84c815a81e2324119bde5fc3d072c8833d0f8e7b58ea7cdcdce3825707260b
  Reviewed source: src/components/ward-management/ward-access-state.ts:660; SHA256 a43d3cea4461a7cd1c68b17d4ad4a4b06dac34740b2864ff0833d4a5d4d2f1f5
- MARK_REFERRAL_OPENED — modelled; event roles: ward, coordinator
  Source-reviewed command model: Same copy has openedAt=now; answer state unchanged.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:343
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1866
  Event/dispatch reference: src/components/ward-management/ward-flow-referral-followup-events.ts:17
  Subject: One addressed wardâ€™s copy of a referral
  Before: Ward copy exists without openedAt
  After: Same copy has openedAt=now; answer state unchanged
  Scope: Ward or coordinator; actingUnitId must equal unitId even for the coordinator. Named copy preferred, otherwise an unnamed ward copy. Shared authenticated command scope additionally checks the permitted place and stored record; EVENT_ROLE alone is not place authority.
  payload: referralId; unitId; actingUnitId; role and now
  guards: Referral and an applicable ward copy must exist
  guards: Reject mismatched actingUnitId and a copy already stamped opened
  effects: Stamps openedAt once; does not answer, stop the decision clock or alter decidedAt
  tests: tests/ward-referral-followup.test.ts
  Reviewed source: src/components/ward-management/ward-flow-referral-followup-events.ts:102; SHA256 a7980fe9e58a4d1fcc774d48dfeb4e2673b66d0624fef24d00fae7b1fcf32039
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:343; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
  Reviewed source: src/components/ward-management/ward-flow-events.ts:812; SHA256 a38e527f5bfac64781728fd90f6ef392003f01f33942ab71cd12b80663caf8a1
  Reviewed source: src/components/ward-management/ward-access-state.ts:660; SHA256 a43d3cea4461a7cd1c68b17d4ad4a4b06dac34740b2864ff0833d4a5d4d2f1f5
- REQUEST_REFERRAL_INFORMATION — modelled; event roles: ward, coordinator
  Source-reviewed command model: New listed needs appended; existing open needs retained without duplication.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:344
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1867
  Event/dispatch reference: src/components/ward-management/ward-flow-referral-followup-events.ts:118
  Subject: One awaiting ward copyâ€™s information checklist
  Before: Ward copy queued and unwithdrawn
  After: New listed needs appended; existing open needs retained without duplication
  Scope: Ward for its own copy or coordinator; named copy preferred over unnamed. Shared authenticated command scope additionally checks the permitted place and stored record; EVENT_ROLE alone is not place authority.
  payload: referralId; unitId; needs is a nonempty list from REFERRAL_INFORMATION_NEEDS
  payload: actingUnitId optional in type but required for wardâ€™s own-unit check; role and now
  guards: Applicable ward copy must still await answer
  guards: Every need must be listed; at least one deduplicated need must not already be open
  effects: Appends {need,at,by} to informationNeeds; met historical needs can be requested again
  effects: No referral decision or decision-clock change
  tests: tests/ward-referral-followup.test.ts
  Reviewed source: src/components/ward-management/ward-flow-referral-followup-events.ts:118; SHA256 a7980fe9e58a4d1fcc774d48dfeb4e2673b66d0624fef24d00fae7b1fcf32039
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:344; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
  Reviewed source: src/components/ward-management/ward-flow-events.ts:825; SHA256 a38e527f5bfac64781728fd90f6ef392003f01f33942ab71cd12b80663caf8a1
  Reviewed source: src/components/ward-management/ward-access-state.ts:660; SHA256 a43d3cea4461a7cd1c68b17d4ad4a4b06dac34740b2864ff0833d4a5d4d2f1f5
- MARK_REFERRAL_INFORMATION_MET — modelled; event roles: ed, community, ward, coordinator
  Source-reviewed command model: Selected open request(s) stamped metAt and metBy; checklist history retained.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:346
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1868
  Event/dispatch reference: src/components/ward-management/ward-flow-referral-followup-events.ts:55
  Subject: One information category requested by one or all current requesting wards
  Before: At least one requested listed need remains unmet on a queued, unwithdrawn ward copy
  After: Selected open request(s) stamped metAt and metBy; checklist history retained
  Scope: Sending ED/community/ward desk or coordinator. Ward requires referral.source=psychiatric_ward; shared boundary verifies the stored sender rather than destination ward identity. Shared authenticated command scope additionally checks the permitted place and stored record; EVENT_ROLE alone is not place authority.
  payload: referralId; need from REFERRAL_INFORMATION_NEED_IDS
  payload: Exactly one target shape: wardUnitId string, or allRequestingWards:true; role and now
  guards: Reject invalid/ambiguous target or off-list need
  guards: Named target requires awaiting copy and an unmet need; all-target needs at least one current matching request
  effects: Named target stamps its first unmet matching entry; all-target stamps matching unmet entries on every awaiting ward copy
  effects: Does not answer any ward or stop its decision clock
  tests: tests/ward-referral-followup.test.ts
  tests: tests/ward-sender-information-supplied.test.ts
  Reviewed source: src/components/ward-management/ward-flow-referral-followup-events.ts:148; SHA256 a7980fe9e58a4d1fcc774d48dfeb4e2673b66d0624fef24d00fae7b1fcf32039
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:346; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
  Reviewed source: src/components/ward-management/ward-flow-events.ts:836; SHA256 a38e527f5bfac64781728fd90f6ef392003f01f33942ab71cd12b80663caf8a1
  Reviewed source: src/components/ward-management/ward-access-state.ts:660; SHA256 a43d3cea4461a7cd1c68b17d4ad4a4b06dac34740b2864ff0833d4a5d4d2f1f5
- ASSIGN_REFERRAL — modelled; event roles: coordinator, ed, community
  Source-reviewed command model: ownerHistory appended; its last owner is the current chasing desk.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:349
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1874
  Event/dispatch reference: src/components/ward-management/ward-flow-referral-owner-events.ts:21
  Subject: The desk chasing a front-door referral
  Before: Referral not accepted or fully withdrawn; owner desk differs or is absent
  After: ownerHistory appended; its last owner is the current chasing desk
  Scope: Coordinator may assign any listed owner desk; ED/community may take only for their own role. Not a lock on other permitted actions. Shared authenticated command scope additionally checks the permitted place and stored record; EVENT_ROLE alone is not place authority.
  payload: referralId; owner from REFERRAL_OWNER_DESKS; role and finite now
  guards: Referral must exist and not be accepted or fully withdrawn; the follow-up helper does not require a queued arm
  guards: Owner must be listed; reject another deskâ€™s self-assignment and same current owner
  effects: Appends {owner,at,by}; destinations, answers and decision clock unchanged
  tests: tests/ward-referral-owner-and-calls.test.ts
  tests: tests/ward-referral-owner-and-calls-scope.test.ts
  Reviewed source: src/components/ward-management/ward-flow-referral-owner-events.ts:44; SHA256 13b724abff93f6ec86c6b232d9ea7f00e66609f8297122508a7976198f8ce19e
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:349; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
  Reviewed source: src/components/ward-management/ward-flow-events.ts:860; SHA256 a38e527f5bfac64781728fd90f6ef392003f01f33942ab71cd12b80663caf8a1
  Reviewed source: src/components/ward-management/ward-access-state.ts:660; SHA256 a43d3cea4461a7cd1c68b17d4ad4a4b06dac34740b2864ff0833d4a5d4d2f1f5
  Reviewed source: src/components/ward-management/referrals/referral-owner-and-calls-model.ts:33; SHA256 77374fa6832895328c25ba25e4a386083eaf5c04472e6702996edf2abc8457cd
- LOG_REFERRAL_CONTACT — modelled; event roles: coordinator, ed, community
  Source-reviewed command model: New checked contact/outcome entry appended.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:350
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1875
  Event/dispatch reference: src/components/ward-management/ward-flow-referral-owner-events.ts:67
  Subject: A front-door referralâ€™s call log
  Before: Referral not accepted or fully withdrawn, with prior contact history or none
  After: New checked contact/outcome entry appended
  Scope: Coordinator, ED or community, subject to record/place scope; contact names the called place, not acting authority. Shared authenticated command scope additionally checks the permitted place and stored record; EVENT_ROLE alone is not place authority.
  payload: referralId; contact is psychiatric_ward/unitId, community_team/teamId, or referrer
  payload: outcome from REFERRAL_CONTACT_OUTCOMES; role and finite now
  guards: Referral must exist and not be accepted or fully withdrawn; the follow-up helper does not require a queued arm
  guards: Contact kind and outcome must be listed; named ward/team must exist
  effects: Appends checked {contact,outcome,at,by}; drops unrecognised contact fields
  effects: A logged call does not decide referral or pause its decision clock
  tests: tests/ward-referral-owner-and-calls.test.ts
  Reviewed source: src/components/ward-management/ward-flow-referral-owner-events.ts:67; SHA256 13b724abff93f6ec86c6b232d9ea7f00e66609f8297122508a7976198f8ce19e
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:350; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
  Reviewed source: src/components/ward-management/ward-flow-events.ts:875; SHA256 a38e527f5bfac64781728fd90f6ef392003f01f33942ab71cd12b80663caf8a1
  Reviewed source: src/components/ward-management/ward-access-state.ts:660; SHA256 a43d3cea4461a7cd1c68b17d4ad4a4b06dac34740b2864ff0833d4a5d4d2f1f5
  Reviewed source: src/components/ward-management/referrals/referral-owner-and-calls-model.ts:33; SHA256 77374fa6832895328c25ba25e4a386083eaf5c04472e6702996edf2abc8457cd
- RECORD_REFERRAL_COMMITMENT — modelled; event roles: coordinator, ward
  Source-reviewed command model: Checked step/promise/callback entry appended without answering referral.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:352
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1882
  Event/dispatch reference: src/components/ward-management/ward-flow-referral-commitment-events.ts:24
  Subject: One awaiting ward copyâ€™s response commitment
  Before: Open referral awaiting this ward, commitment absent or not resolved
  After: Checked step/promise/callback entry appended without answering referral
  Scope: Coordinator records any listed step/callback; ward only its own acknowledged/promised step. Shared authenticated command scope additionally checks the permitted place and stored record; EVENT_ROLE alone is not place authority.
  payload: referralId; unitId; actingUnitId for ward; role and finite now
  payload: step and/or nextCallbackAt required; promisedFor required only with step=promised
  payload: promisedFor and nextCallbackAt must be finite and at or after now
  guards: Known ward and addressed, queued, unwithdrawn copy on open referral
  guards: Listed steps move forward; repeated response_requested and promised allowed; resolved blocks further entries
  guards: Ward cannot make callback-only entry; promise time refused on other steps
  effects: Appends commitment with unitId, at and desk label; keeps earlier entries
  effects: Does not change state, decidedAt, clocks or automatically call anyone
  tests: tests/ward-referral-commitments.test.ts
  Reviewed source: src/components/ward-management/ward-flow-referral-commitment-events.ts:24; SHA256 a304422664462b4413fa82c9ae19d0425aef260d8ccf65239ca708d722b08994
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:352; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
  Reviewed source: src/components/ward-management/ward-flow-events.ts:892; SHA256 a38e527f5bfac64781728fd90f6ef392003f01f33942ab71cd12b80663caf8a1
  Reviewed source: src/components/ward-management/ward-access-state.ts:660; SHA256 a43d3cea4461a7cd1c68b17d4ad4a4b06dac34740b2864ff0833d4a5d4d2f1f5
  Reviewed source: src/components/ward-management/referrals/referral-owner-and-calls-model.ts:33; SHA256 77374fa6832895328c25ba25e4a386083eaf5c04472e6702996edf2abc8457cd
  Reviewed source: src/components/ward-management/referrals/referral-commitments-model.ts:73; SHA256 b8ad888efb64576aa225df86d86b58d9e31306fda7791fe9815a00a4c6c82325
- ASK_MORE_WARDS — modelled; event roles: coordinator
  Source-reviewed command model: Additional named wards queued, preserving existing destinations.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:353
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1888
  Event/dispatch reference: src/components/ward-management/ward-flow-referral-ask-events.ts:26
  Subject: An open community referralâ€™s addressed wards
  Before: Open community referral has named ward request(s) with reusable bed requirements
  After: Additional named wards queued, preserving existing destinations
  Scope: Coordinator only; no automatic ranking or suggestion. Shared authenticated command scope additionally checks the permitted place and stored record; EVENT_ROLE alone is not place authority.
  payload: referralId; nonempty distinct unitIds named by coordinator; role and now
  guards: Referral must be community source and not closed/withdrawn
  guards: Existing ward request must name a ward; any unnamed ward arm blocks expansion
  guards: Each new unit must exist, not have been asked before, be open and fit now by the shared fit classifier against the shared Ready; a ward whose only failing check is an old bed count may still be asked, as asking is how the count is checked (H7, H8, D-210); a ward that fits but has no ready bed may also be asked, and can accept and wait for a bed (D-328)
  guards: Awaiting existing wards plus additions must stay within parallelReferralCap
  effects: Copies original ward bed requirements into each new queued arm; stamps referredAt and addedBy
  effects: Does not answer existing arms, create a movement or reserve a bed
  tests: tests/ward-referral-ask-more-wards.test.ts
  Reviewed source: src/components/ward-management/ward-flow-referral-ask-events.ts:29; SHA256 8fd3904abe3f4a5e414629d562d60f039491df8080fc5a03e872e83fc7fb0384
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:353; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
  Reviewed source: src/components/ward-management/ward-flow-referral-ask-events.ts:29; SHA256 8fd3904abe3f4a5e414629d562d60f039491df8080fc5a03e872e83fc7fb0384
  Reviewed source: src/components/ward-management/ward-access-state.ts:660; SHA256 a43d3cea4461a7cd1c68b17d4ad4a4b06dac34740b2864ff0833d4a5d4d2f1f5
  Reviewed source: src/components/ward-management/referrals/referral-owner-and-calls-model.ts:33; SHA256 77374fa6832895328c25ba25e4a386083eaf5c04472e6702996edf2abc8457cd
- CLOSE_WARD_TO_ADMISSIONS — modelled; event roles: ward, bed_manager, coordinator
  Source-reviewed command model: isClosed=true with admissionsClosure reason/time/desk and optional expected reopening.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:356
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1895
  Event/dispatch reference: src/components/ward-management/ward-flow-ward-closure-events.ts:17
  Subject: A wardâ€™s admissions closure
  Before: Known ward open to admissions
  After: isClosed=true with admissionsClosure reason/time/desk and optional expected reopening
  Scope: Ward for itself, site bed manager or coordinator within authorised scope. Shared authenticated command scope additionally checks the permitted place and stored record; EVENT_ROLE alone is not place authority.
  payload: unitId; reason from WARD_CLOSURE_REASONS; optional until
  payload: actingUnitId for ward; role and now
  guards: Ward must exist and not already be closed
  guards: Listed reason; supplied until later than now and no farther than largest WARD_REOPEN_AFTER_HOURS choice
  effects: Writes closure record; existing holds/acceptances and bed figures remain
  effects: Eligibility/shortlists refuse new admissions; until is a prompt, never automatic reopening
  tests: tests/ward-closure.test.ts
  Reviewed source: src/components/ward-management/ward-flow-ward-closure-events.ts:44; SHA256 32828639e3f512c956aa669c5fae2e459f163e1beea41c6f6945e65dbe1edf4c
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:356; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
  Reviewed source: src/components/ward-management/ward-flow-events.ts:911; SHA256 a38e527f5bfac64781728fd90f6ef392003f01f33942ab71cd12b80663caf8a1
  Reviewed source: src/components/ward-management/ward-access-state.ts:660; SHA256 a43d3cea4461a7cd1c68b17d4ad4a4b06dac34740b2864ff0833d4a5d4d2f1f5
- REOPEN_WARD_TO_ADMISSIONS — modelled; event roles: ward, bed_manager, coordinator
  Source-reviewed command model: isClosed=false; admissionsClosure removed.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:357
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1896
  Event/dispatch reference: src/components/ward-management/ward-flow-ward-closure-events.ts:72
  Subject: A wardâ€™s admissions closure
  Before: Known ward marked closed
  After: isClosed=false; admissionsClosure removed
  Scope: Ward for itself, site bed manager or coordinator within authorised scope. Shared authenticated command scope additionally checks the permitted place and stored record; EVENT_ROLE alone is not place authority.
  payload: unitId; actingUnitId for ward; role and now
  guards: Ward must exist and be closed
  effects: Removes closure record rather than advancing any waiting move; changes no bed count
  effects: Reopening is a personâ€™s action; old closure-linked review/transition records are no longer current
  tests: tests/ward-closure.test.ts
  tests: tests/ward-loop-checks.test.ts
  Reviewed source: src/components/ward-management/ward-flow-ward-closure-events.ts:72; SHA256 32828639e3f512c956aa669c5fae2e459f163e1beea41c6f6945e65dbe1edf4c
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:357; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
  Reviewed source: src/components/ward-management/ward-flow-events.ts:920; SHA256 a38e527f5bfac64781728fd90f6ef392003f01f33942ab71cd12b80663caf8a1
  Reviewed source: src/components/ward-management/ward-access-state.ts:660; SHA256 a43d3cea4461a7cd1c68b17d4ad4a4b06dac34740b2864ff0833d4a5d4d2f1f5
- SET_BED_CLOSED — modelled; event roles: ward, bed_manager, coordinator
  Source-reviewed command model: closed=true appends a mark; closed=false stamps active mark reopenedAt.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:359
  Event/dispatch reference: src/components/ward-management/ward-flow-bed-closure-events.ts:25
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1902
  Subject: One exact numbered bedâ€™s closure mark
  Before: Empty offerable bed is open, or numbered bed has active closed mark
  After: closed=true appends a mark, or writes a listed reason onto an active mark that has none; closed=false stamps active mark reopenedAt
  Scope: Ward, site bed manager or coordinator; actingUnitId must equal unitId. Shared authenticated command scope additionally checks the permitted place and stored record; EVENT_ROLE alone is not place authority.
  payload: unitId; actingUnitId; integer bedNumber within 1..unit.beds; closed boolean
  payload: Optional listed reason and optional review time (later than now, at most 48 hours) when closing; neither when reopening; role and now
  guards: Closing rejects already-closed (except a first listed reason, with no review time, on a mark without one), occupied/replayed seat, pulled/held bed, or no Ready capacity
  guards: Reopening requires an active mark and refuses any supplied reason
  effects: Records exact numbered mark and retains reopening history; does not rewrite allocatable confirmation
  effects: Derived Ready excludes active closed marks and recovers after reopen; existing stay seating retained
  tests: tests/ward-bed-closed-mark.test.ts
  tests: tests/ward-bed-closed-mark-kinds.test.ts
  Reviewed source: src/components/ward-management/ward-flow-bed-closure-events.ts:60; SHA256 8b7203876b57b04fe113963ee641b263d4e1315cf0fa2caa7cacd13a280badf7
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:358; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
  Reviewed source: src/components/ward-management/ward-flow-events.ts:928; SHA256 a38e527f5bfac64781728fd90f6ef392003f01f33942ab71cd12b80663caf8a1
  Reviewed source: src/components/ward-management/ward-access-state.ts:648; SHA256 a43d3cea4461a7cd1c68b17d4ad4a4b06dac34740b2864ff0833d4a5d4d2f1f5
- RECORD_BED_MEETING_ACTION — modelled; event roles: coordinator
  Source-reviewed command model: meetingActions appended with chosen task, owner and due time.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:364
  Event/dispatch reference: src/components/ward-management/ward-flow-bed-meeting-events.ts:30
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1939
  Subject: A movement or admissionâ€™s agreed meeting task
  Before: Subject exists and has no open action of this kind
  After: meetingActions appended with chosen task, owner and due time
  Scope: Coordinator chair only; owner names a role, not a person. Shared authenticated command scope additionally checks the permitted place and stored record; EVENT_ROLE alone is not place authority.
  payload: subject {kind:movement|admission,id}; action from BED_MEETING_ACTION_KINDS
  payload: owner from BED_MEETING_ACTION_OWNERS; known unitId required for ward owner; dueAt later than now; role and now
  guards: Subject exists; action/owner listed; ward owner must name known ward
  guards: Reject a blank or infinite dueAt (audit L7, D-210), a dueAt not later than now, or an existing open same-kind action
  effects: Appends task with recordedAt; does not change patient stage, occupancy or placement
  effects: No automatic execution when due
  effects: Before a new occurrence reuses its stable meeting inbox id, append returned snooze and released ownership boundaries where prior histories exist. Even a same-minute replacement starts without the preceding occurrence owner/snooze; histories are retained and the new occurrence may be claimed/snoozed again.
  tests: tests/ward-bed-meeting-actions.test.ts
  tests: tests/ward-consolidated-meeting-counts-20261104.test.ts
  Reviewed source: src/components/ward-management/ward-flow-bed-meeting-events.ts:61; SHA256 df9a4ee6dfb9ba4a078a8fab5a75f45675df8df49e448f407eb9297be0052534
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:364; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
  Reviewed source: src/components/ward-management/ward-flow-events.ts:946; SHA256 a38e527f5bfac64781728fd90f6ef392003f01f33942ab71cd12b80663caf8a1
  Reviewed source: src/components/ward-management/ward-access-state.ts:660; SHA256 a43d3cea4461a7cd1c68b17d4ad4a4b06dac34740b2864ff0833d4a5d4d2f1f5
- COMPLETE_BED_MEETING_ACTION — modelled; event roles: coordinator, ward, ed, community
  Source-reviewed command model: Same action stamped doneAt and doneBy.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:365
  Event/dispatch reference: src/components/ward-management/ward-flow-bed-meeting-events.ts:108
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1940
  Subject: An open task on a movement or admission
  Before: Chosen subject carries an open action of this kind
  After: Same action stamped doneAt and doneBy
  Scope: Coordinator or owning ward/ED/community role; ward must match ownerUnitId. Site bed manager denied by EVENT_ROLE. Shared authenticated command scope additionally checks the permitted place and stored record; EVENT_ROLE alone is not place authority.
  payload: subject {kind:movement|admission,id}; listed action; actingUnitId for ward owner; role and now
  guards: Subject and open listed action must exist
  guards: Caller must be coordinator or correct owning role/place
  effects: Retains task and stamps completion; does not enact the action or change subjectâ€™s stage
  tests: tests/ward-bed-meeting-actions.test.ts
  tests: tests/ward-bed-manager-actions.test.ts
  tests: tests/ward-consolidated-meeting-counts-20261104.test.ts
  Reviewed source: src/components/ward-management/ward-flow-bed-meeting-events.ts:108; SHA256 df9a4ee6dfb9ba4a078a8fab5a75f45675df8df49e448f407eb9297be0052534
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:365; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
  Reviewed source: src/components/ward-management/ward-flow-events.ts:961; SHA256 a38e527f5bfac64781728fd90f6ef392003f01f33942ab71cd12b80663caf8a1
  Reviewed source: src/components/ward-management/ward-access-state.ts:660; SHA256 a43d3cea4461a7cd1c68b17d4ad4a4b06dac34740b2864ff0833d4a5d4d2f1f5
- RECORD_RESTRICTIVE_PRACTICE_START — modelled; event roles: ward, coordinator
  Source-reviewed command model: New episode with typed start and recording metadata appended.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:369
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1909
  Event/dispatch reference: src/components/ward-management/ward-flow-restrictive-practice-events.ts:69
  Subject: A wardâ€™s operational restrictive-practice episodes
  Before: Occupied stay on this ward with no open same-practice episode
  After: New episode with typed start and recording metadata appended
  Scope: Ward for itself or coordinator; site bed manager cannot record episodes. Shared authenticated command scope additionally checks the permitted place and stored record; EVENT_ROLE alone is not place authority.
  payload: unitId; admissionId; practice from RESTRICTIVE_PRACTICE_IDS; startedAt
  payload: actingUnitId for ward, role, now and a finite start time. For an entry over 24 hours old, supply the late-post-downtime reason; a time within the boundary tolerance of exactly 24 hours (LATE_ENTRY_BOUNDARY_TOLERANCE_MINUTES) may carry the reason or not, so a device and a server that disagree by minutes still agree (D-345).
  guards: Known ward, occupied admission belonging to it, listed practice
  guards: Reject invalid typed time and duplicate open practice for same stay
  effects: Appends the episode with its generated id, event and recording times and recording desk. A late start retains its reason on the episode and in the audit.
  effects: No legal limit or order computed; no occupancy change; separate departure guards require open episodes ended
  tests: tests/ward-restrictive-practice.test.ts
  tests: tests/ward-audit-s3-restrictive-practice-departure.test.ts
  Reviewed source: src/components/ward-management/ward-flow-restrictive-practice-events.ts:72; SHA256 d852dc5b63c4ca25bd3fdcf57ee7f6fbb42a52b40036c35093570ed3b2a5deb0
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:369; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
  Reviewed source: src/components/ward-management/restrictive-practice/ward-restrictive-practice.ts:187; SHA256 8a2eede41725fa079dcbd8d018d7e683cac94db841149ae60aeac6d1b1c1f2e6
  Reviewed source: src/components/ward-management/ward-access-state.ts:660; SHA256 a43d3cea4461a7cd1c68b17d4ad4a4b06dac34740b2864ff0833d4a5d4d2f1f5
- RECORD_RESTRICTIVE_PRACTICE_END — modelled; event roles: ward, coordinator
  Source-reviewed command model: Same episode stamped with typed endedAt.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:370
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1910
  Event/dispatch reference: src/components/ward-management/ward-flow-restrictive-practice-events.ts:111
  Subject: One wardâ€™s open restrictive-practice episode
  Before: Episode exists without endedAt
  After: Same episode stamped with typed endedAt
  Scope: Ward for itself or coordinator; site bed manager cannot end episodes. Shared authenticated command scope additionally checks the permitted place and stored record; EVENT_ROLE alone is not place authority.
  payload: unitId; episodeId; endedAt; actingUnitId for ward; role and now
  payload: Finite end at or after the start and at or before now. For an end over 24 hours old, supply the late-post-downtime reason; the same boundary tolerance as the start applies, and a current end carries no reason.
  guards: Known ward and open episode
  guards: Reject invalid/before-start typed time or already-ended episode; current admission occupancy is not required
  effects: Sets endedAt and retains start metadata. A late end records its reason and entry time on the episode and tags the audit. Every end also records endRecordedAt (the time it was entered), so a saved late end can be checked for its reason as the start is (5 Dec 2026 audit).
  effects: No patient transfer, bed move or legal decision performed
  tests: tests/ward-restrictive-practice.test.ts
  Reviewed source: src/components/ward-management/ward-flow-restrictive-practice-events.ts:148; SHA256 d852dc5b63c4ca25bd3fdcf57ee7f6fbb42a52b40036c35093570ed3b2a5deb0
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:370; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
  Reviewed source: src/components/ward-management/restrictive-practice/ward-restrictive-practice.ts:199; SHA256 8a2eede41725fa079dcbd8d018d7e683cac94db841149ae60aeac6d1b1c1f2e6
  Reviewed source: src/components/ward-management/ward-access-state.ts:660; SHA256 a43d3cea4461a7cd1c68b17d4ad4a4b06dac34740b2864ff0833d4a5d4d2f1f5
- RECORD_RESTRICTIVE_PRACTICE_FOLLOW_UP — modelled; event roles: ward, coordinator
  Reviewed command model: marks or clears one follow-up task on an ended restrictive-practice episode.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:372
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1911
  Event/dispatch reference: src/components/ward-management/ward-flow-restrictive-practice-events.ts:144
  Subject: One restrictive-practice episode on a ward
  Before: Episode ended, with its follow-up tasks marked so far
  After: The chosen follow-up task marked done or cleared
  Scope: ward or coordinator in the role table; authenticated reference scope applies.
  payload: unitId; episodeId; task from RESTRICTIVE_PRACTICE_FOLLOW_UP_TASKS; done (boolean); now; role.
  guards: The episode exists on the ward.
  guards: The episode has an end time recorded.
  guards: task is a listed follow-up task and done is a boolean.
  effects: Sets or removes the task in the episode's followUp; an empty followUp is removed.
  tests: tests/ward-legal-form-gap-items.test.ts
  Reviewed source: src/components/ward-management/ward-flow-reducer.ts:1907; SHA256 f2b68868ffebad1e491df08fe3920a7e6d5d08936c0d5cb89fa6fd7e5a92907d
  Reviewed source: src/components/ward-management/ward-flow-restrictive-practice-events.ts:189; SHA256 d852dc5b63c4ca25bd3fdcf57ee7f6fbb42a52b40036c35093570ed3b2a5deb0
- RECORD_WARD_INCIDENT — modelled; event roles: ward, coordinator
  Source-reviewed command model: New category/time incident appended.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:373
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1912
  Event/dispatch reference: src/components/ward-management/ward-flow-restrictive-practice-events.ts:166
  Subject: A wardâ€™s operational incident list
  Before: Known ward with existing or empty incident history
  After: New category/time incident appended
  Scope: Ward for itself or coordinator; site bed manager cannot record incidents. Shared authenticated command scope additionally checks the permitted place and stored record; EVENT_ROLE alone is not place authority.
  payload: unitId; category from WARD_INCIDENT_CATEGORY_IDS; at finite within last24h and not future
  payload: actingUnitId for ward; role and now; no patient id or narrative
  guards: Known ward, listed category and valid typed time
  effects: Appends ward incident id/category/at/recordedAt/recordedBy
  effects: No patient, bed, stay or legal record changes; detailed incident report remains outside this app
  tests: tests/ward-restrictive-practice.test.ts
  Reviewed source: src/components/ward-management/ward-flow-restrictive-practice-events.ts:196; SHA256 d852dc5b63c4ca25bd3fdcf57ee7f6fbb42a52b40036c35093570ed3b2a5deb0
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:373; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
  Reviewed source: src/components/ward-management/restrictive-practice/ward-restrictive-practice.ts:213; SHA256 8a2eede41725fa079dcbd8d018d7e683cac94db841149ae60aeac6d1b1c1f2e6
  Reviewed source: src/components/ward-management/ward-access-state.ts:660; SHA256 a43d3cea4461a7cd1c68b17d4ad4a4b06dac34740b2864ff0833d4a5d4d2f1f5
- SET_SECLUSION_ROOM_STATUS — modelled; event roles: ward, bed_manager, coordinator
  Source-reviewed command model: seclusionRoom replaced with status, time and desk label.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:374
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1913
  Event/dispatch reference: src/components/ward-management/ward-flow-restrictive-practice-events.ts:187
  Subject: A wardâ€™s recorded seclusion-room availability
  Before: Room status absent or different
  After: seclusionRoom replaced with status, time and desk label
  Scope: Ward for itself, site bed manager or coordinator within authorised scope. Shared authenticated command scope additionally checks the permitted place and stored record; EVENT_ROLE alone is not place authority.
  payload: unitId; status from SECLUSION_ROOM_STATUS_IDS; actingUnitId for ward; role and now
  guards: Known ward; listed status; repeat identical status refused
  effects: Writes only Unit.restrictivePractice.seclusionRoom
  effects: Does not start/end an episode or alter beds; selectors show an open seclusion episode as in use over the recorded availability
  tests: tests/ward-restrictive-practice.test.ts
  Reviewed source: src/components/ward-management/ward-flow-restrictive-practice-events.ts:202; SHA256 d852dc5b63c4ca25bd3fdcf57ee7f6fbb42a52b40036c35093570ed3b2a5deb0
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:374; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
  Reviewed source: src/components/ward-management/restrictive-practice/ward-restrictive-practice.ts:237; SHA256 8a2eede41725fa079dcbd8d018d7e683cac94db841149ae60aeac6d1b1c1f2e6
  Reviewed source: src/components/ward-management/ward-access-state.ts:660; SHA256 a43d3cea4461a7cd1c68b17d4ad4a4b06dac34740b2864ff0833d4a5d4d2f1f5
- MARK_CANCELLED_MOVE_CHECK — modelled; event roles: coordinator, ward
  Source-reviewed command model: Selected itemâ€™s mark replaced with addressed/not_applicable and time/desk.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:378
  Event/dispatch reference: src/components/ward-management/ward-flow-loop-check-events.ts:59
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1926
  Subject: A cancelled moveâ€™s follow-up checklist
  Before: Move is cancelled, with prior mark or no mark for selected item
  After: Selected itemâ€™s mark replaced with addressed/not_applicable and time/desk
  Scope: Coordinator or ward that accepted this move. Shared authenticated command scope additionally checks the permitted place and stored record; EVENT_ROLE alone is not place authority.
  payload: movementId; item from CANCELLED_MOVE_CHECK_ITEMS; mark from CANCELLED_MOVE_CHECK_MARKS
  payload: actingUnitId for ward; role and now
  guards: Movement exists and is cancelled; item/mark listed
  guards: Cannot mark pulled_bed addressed while cancelled move still holds a bed
  effects: Keeps one current mark per item; does not release beds, cancel transport or change movement stage
  tests: tests/ward-loop-checks.test.ts
  Reviewed source: src/components/ward-management/ward-flow-loop-check-events.ts:59; SHA256 9e425d5e726dd7751d5d2d6a8fae02f8aee1164d9961bd80a2f52d66b6707ad5
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:378; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
  Reviewed source: src/components/ward-management/loop-checks/ward-loop-checks.ts:225; SHA256 747f8ffc01d30ff411e86acda22c98d1023fa22109d5118dc8fe799dbee00856
  Reviewed source: src/components/ward-management/ward-access-state.ts:660; SHA256 a43d3cea4461a7cd1c68b17d4ad4a4b06dac34740b2864ff0833d4a5d4d2f1f5
- RECORD_ACCEPTANCE_CONDITION — modelled; event roles: coordinator, ward
  Source-reviewed command model: New condition appended tied to acceptedUnitId and acceptedAt.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:379
  Event/dispatch reference: src/components/ward-management/ward-flow-loop-check-events.ts:80
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1927
  Subject: A standing acceptanceâ€™s operational conditions
  Before: Open accepted move without this current condition
  After: New condition appended tied to acceptedUnitId and acceptedAt
  Scope: Coordinator or the accepting ward. Shared authenticated command scope additionally checks the permitted place and stored record; EVENT_ROLE alone is not place authority.
  payload: movementId; condition from ACCEPTANCE_CONDITION_KINDS; agreedWith from its list
  payload: readyAt required only for bed_after_time: later than now and within largest ACCEPTANCE_BED_AFTER_HOURS choice
  payload: actingUnitId for ward; role and now
  guards: Movement must exist, be open and accepted
  guards: Reject duplicate current condition, off-list values, missing/out-of-range bed-after time or time on another condition
  effects: Appends condition and agreement provenance; does not hold a bed, change stage or modify eligibility
  effects: Times prompt review; no automatic condition completion
  tests: tests/ward-loop-checks.test.ts
  Reviewed source: src/components/ward-management/ward-flow-loop-check-events.ts:80; SHA256 9e425d5e726dd7751d5d2d6a8fae02f8aee1164d9961bd80a2f52d66b6707ad5
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:379; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
  Reviewed source: src/components/ward-management/loop-checks/ward-loop-checks.ts:239; SHA256 747f8ffc01d30ff411e86acda22c98d1023fa22109d5118dc8fe799dbee00856
  Reviewed source: src/components/ward-management/ward-access-state.ts:660; SHA256 a43d3cea4461a7cd1c68b17d4ad4a4b06dac34740b2864ff0833d4a5d4d2f1f5
- RECORD_EXPECTED_BED_TIME — modelled; event roles: coordinator, ward
  Reviewed command model (item 119, D-490, 19 Dec 2026): the accepting ward's "Bed from about 2 pm" on a standing acceptance; a whole clock hour the ward picks, never worked out by the app.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:381
  Event/dispatch reference: src/components/ward-management/ward-flow-loop-check-events.ts:140
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1929
  Subject: A standing acceptance on one open bed request
  Before: No expected bed time, or an earlier one
  After: Movement.expectedBedTime = { at, saidAt, unitId (accepting ward), acceptedAt, by }; a later one replaces it
  Scope: Coordinator or the accepting ward only (EVENT_ROLE plus the acting-ward check). The access scope strips the time from any other ward's copy of the record.
  payload: movementId; at (a whole clock hour from now's hour up to EXPECTED_BED_TIME_CHOICE_HOURS ahead)
  payload: actingUnitId for ward; role and now
  guards: Movement must exist, be open and accepted
  guards: A ward must be acting as the ward that accepted
  guards: at must be a listed whole hour (refused: Choose the bed time from the listed hours)
  effects: Stores the said time with who said it and when, tied to the accepting ward and acceptance
  effects: Changes no stage, bed, hold, colour or queue order; no time is inferred or suggested
  tests: tests/ward-new-records-18-dec.dom.test.tsx
  tests: tests/ward-event-permissions.test.ts
  Reviewed source: src/components/ward-management/ward-flow-loop-check-events.ts:140; SHA256 9e425d5e726dd7751d5d2d6a8fae02f8aee1164d9961bd80a2f52d66b6707ad5
  Reviewed source: src/components/ward-management/ward-expected-bed-time.ts:47; SHA256 6c3c1f6fc966e3d6684b8a7f93c3e9a3cfae0dfc6dbfdb759599116628672e23
  Reviewed source: src/components/ward-management/ward-flow-reducer.ts:1928; SHA256 f2b68868ffebad1e491df08fe3920a7e6d5d08936c0d5cb89fa6fd7e5a92907d
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:381; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
  Reviewed source: src/components/ward-management/loop-checks/movement-loop-checks.tsx:407; SHA256 261829cbfa8b454b0d07423791d2747c64413a5ecbc963fbd218e57a943a1d34
  Reviewed source: src/components/ward-management/ward-access-scope.ts:236; SHA256 79bf4cfd2fee8df0972afc559775799834a67c7dfc40aaa0739f659ea6defc9b
- RECORD_REFERRED_BY — modelled; event roles: ed, coordinator
  Reviewed command model (item 116, D-490, 19 Dec 2026): marks who referred an ED arrival, picked beside "Brought by"; a fixed choice from REFERRED_BY_KINDS, no typed text.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:383
  Event/dispatch reference: src/components/ward-management/ward-flow-record-events.ts:1494
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1852
  Subject: One ED-origin movement
  Before: referredBy absent or another choice from the list
  After: Movement.referredBy = the chosen REFERRED_BY_KINDS value; a later different choice corrects it
  Scope: ED or coordinator (EVENT_ROLE); a ward desk never sees the control. Shared command scope checks the movement.
  payload: movementId; referredBy from REFERRED_BY_KINDS
  payload: role and now
  guards: Movement must exist and have come through an emergency department
  guards: referredBy must be on the Referred by list
  guards: The same choice again changes nothing
  effects: Sets only referredBy on the movement
  effects: Does not change the stage, beds, queue order, arrival mode, crew times or any legal figure; suggests and ranks nothing
  tests: tests/ward-new-records-18-dec.dom.test.tsx
  tests: tests/ward-referral-model.test.ts
  tests: tests/ward-event-permissions.test.ts
  Reviewed source: src/components/ward-management/ward-crew-handover.ts:182; SHA256 99f3af0538ead9221e26bf3cf3a8de202a8603d03791871b2b882b4c1344ee25
  Reviewed source: src/components/ward-management/ward-flow-record-events.ts:1498; SHA256 a2327293ec9adb4e289860cfef109270e8e69df2896910fdbbdb4432049379d0
  Reviewed source: src/components/ward-management/ward-flow-reducer.ts:1851; SHA256 f2b68868ffebad1e491df08fe3920a7e6d5d08936c0d5cb89fa6fd7e5a92907d
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:383; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
  Reviewed source: src/components/ward-management/ed/ed-brought-by.tsx:109; SHA256 4de0aafbf88fc001584e8c245612191b738adc8264c8f49b153fc1991d2f0f60
- MARK_ACCEPTANCE_CONDITION_MET — modelled; event roles: coordinator, ward
  Source-reviewed command model: Condition retained with met {at,by}.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:384
  Event/dispatch reference: src/components/ward-management/ward-flow-loop-check-events.ts:81
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1928
  Subject: A current acceptanceâ€™s unmet condition
  Before: Open accepted move has this current condition not met
  After: Condition retained with met {at,by}
  Scope: Coordinator or the accepting ward. Shared authenticated command scope additionally checks the permitted place and stored record; EVENT_ROLE alone is not place authority.
  payload: movementId; listed condition; actingUnitId for ward; role and now
  guards: Movement open and accepted; selected current condition exists and is not already met
  effects: Stamps met on that exact condition; leaves stage, placement, capacity and acceptance unchanged
  tests: tests/ward-loop-checks.test.ts
  Reviewed source: src/components/ward-management/ward-flow-loop-check-events.ts:81; SHA256 9e425d5e726dd7751d5d2d6a8fae02f8aee1164d9961bd80a2f52d66b6707ad5
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:384; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
  Reviewed source: src/components/ward-management/loop-checks/ward-loop-checks.ts:262; SHA256 747f8ffc01d30ff411e86acda22c98d1023fa22109d5118dc8fe799dbee00856
  Reviewed source: src/components/ward-management/ward-access-state.ts:660; SHA256 a43d3cea4461a7cd1c68b17d4ad4a4b06dac34740b2864ff0833d4a5d4d2f1f5
- RECORD_RESTRICTION_REVIEW — modelled; event roles: ward, bed_manager, coordinator
  Source-reviewed command model: One current review for restriction recorded/replaced.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:385
  Event/dispatch reference: src/components/ward-management/ward-flow-loop-check-events.ts:165
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1930
  Subject: A wardâ€™s active restriction review reminder
  Before: Restriction currently active, with prior review or none
  After: One current review for restriction recorded/replaced
  Scope: Ward for itself, site bed manager or coordinator within authorised scope. Shared authenticated command scope additionally checks the permitted place and stored record; EVENT_ROLE alone is not place authority.
  payload: unitId; restriction from WARD_RESTRICTION_KINDS; reviewer from RESTRICTION_REVIEWER_ROLES
  payload: expectedAt later than now and within largest RESTRICTION_REVIEW_AFTER_HOURS choice; actingUnitId for ward; role and now
  guards: Ward exists and named restriction is currently active; listed restriction/reviewer
  guards: Review time must be later than now and bounded by listed choices
  effects: Replaces review for same restriction, preserving others; closure review captures closure.startedAt
  effects: Does not lift restriction or reopen ward when time passes
  tests: tests/ward-loop-checks.test.ts
  Reviewed source: src/components/ward-management/ward-flow-loop-check-events.ts:165; SHA256 9e425d5e726dd7751d5d2d6a8fae02f8aee1164d9961bd80a2f52d66b6707ad5
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:385; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
  Reviewed source: src/components/ward-management/loop-checks/ward-loop-checks.ts:274; SHA256 747f8ffc01d30ff411e86acda22c98d1023fa22109d5118dc8fe799dbee00856
  Reviewed source: src/components/ward-management/ward-access-state.ts:660; SHA256 a43d3cea4461a7cd1c68b17d4ad4a4b06dac34740b2864ff0833d4a5d4d2f1f5
- MARK_CLOSURE_TRANSITION_ITEM — modelled; event roles: ward, bed_manager, coordinator
  Source-reviewed command model: Closure transitionMarks appended with current derived item and recording metadata.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:386
  Event/dispatch reference: src/components/ward-management/ward-flow-loop-check-events.ts:195
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1931
  Subject: A closed wardâ€™s current handover checklist
  Before: Ward has admissionsClosure and selected still-pointing record is unmarked
  After: Closure transitionMarks appended with current derived item and recording metadata
  Scope: Ward for itself, site bed manager or coordinator within authorised scope. Shared authenticated command scope additionally checks the permitted place and stored record; EVENT_ROLE alone is not place authority.
  payload: unitId; item from CLOSURE_TRANSITION_ITEM_KINDS; actingUnitId for ward; role and now
  payload: Record id: referralId for referral, plannedAdmissionId for booked_arrival, movementId for other listed item kinds
  guards: Ward must exist, be closed and carry admissionsClosure
  guards: Item must still point at the ward according to closureTransitionItems and must not already be marked
  effects: Appends derived item with at/by to current closure; does not move, cancel, reassign or release the underlying record
  tests: tests/ward-loop-checks.test.ts
  Reviewed source: src/components/ward-management/ward-flow-loop-check-events.ts:195; SHA256 9e425d5e726dd7751d5d2d6a8fae02f8aee1164d9961bd80a2f52d66b6707ad5
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:386; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
  Reviewed source: src/components/ward-management/loop-checks/ward-loop-checks.ts:288; SHA256 747f8ffc01d30ff411e86acda22c98d1023fa22109d5118dc8fe799dbee00856
  Reviewed source: src/components/ward-management/ward-access-state.ts:660; SHA256 a43d3cea4461a7cd1c68b17d4ad4a4b06dac34740b2864ff0833d4a5d4d2f1f5
- FLAG_MOVEMENT_URGENT — diagram-reviewed; event roles: coordinator, ed
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:387
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:2045
- CLEAR_MOVEMENT_URGENT_FLAG — diagram-reviewed; event roles: coordinator, ed
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:388
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:2069
- WITHDRAW_REFERRAL — diagram-reviewed; event roles: ed, community, ward, coordinator
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:408
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1799
  Event/dispatch reference: src/components/ward-management/ward-flow-referral-send-events.ts:1006
- REQUEST_CAPACITY_REFRESH — diagram-reviewed; event roles: coordinator, bed_manager
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:412
  Event/dispatch reference: src/components/ward-management/ward-flow-bed-events.ts:870
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1721
- RECEIVE_REFERRAL — diagram-reviewed; event roles: community, ed, ward, coordinator
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:427
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1858
  Event/dispatch reference: src/components/ward-management/ward-flow-referral-answer-events.ts:425
- ADD_PATIENT — diagram-reviewed; event roles: ed, community, ward, coordinator
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:431
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1732
  Event/dispatch reference: src/components/ward-management/ward-patient-registration-reducer.ts:44
- RECORD_PATIENT_UMRN — modelled; event roles: ed, community, ward, coordinator
  Reviewed command model: FLOW-17 (D-441 item 5) fills a UMRN that was added as to allocate later, from the person's record.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:433
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1735
  Event/dispatch reference: src/components/ward-management/ward-patient-umrn-events.ts:10
  Subject: One person record whose UMRN is blank (added with umrnToAllocate)
  Before: Patient.umrn is blank
  After: Patient.umrn holds the trimmed typed UMRN
  Scope: ED, community, ward or coordinator in EVENT_ROLE, the desks that add a person. Shared authenticated scope must still permit the record.
  payload: patientId; umrn (typed, trimmed); role and now
  guards: Patient exists
  guards: Its UMRN is blank: a recorded UMRN is never changed here
  guards: The typed UMRN is not blank
  guards: No other record holds the same UMRN (sameRecordNumber)
  effects: Sets Patient.umrn only; no movement, referral, stay or bed changes
  tests: tests/ward-flow17-umrn-to-allocate.test.ts
  tests: tests/ward-add-patient.dom.test.tsx
  tests: tests/ward-event-permissions.test.ts
  Reviewed source: src/components/ward-management/ward-patient-umrn-events.ts:9; SHA256 a65f4a2d6cb02d0922c5bce5e08912410afb79d019771f1321867caa34c887f4
  Reviewed source: src/components/ward-management/ward-patient-registration-reducer.ts:151; SHA256 7bd63aea9dcc0e1dbd778bca9bcfbc52dfb0f490f637d55c4d28f1fd947f03ff
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:433; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
  Reviewed source: src/components/ward-management/ward-flow-reducer.ts:1734; SHA256 f2b68868ffebad1e491df08fe3920a7e6d5d08936c0d5cb89fa6fd7e5a92907d
- CORRECT_PATIENT_IDENTITY — modelled; event roles: ed, community, ward, coordinator
  Source-reviewed command model (Card 17, R2-14-6): the recording desk or the coordinator corrects a UMRN, name or date of birth, and the earlier entry stays.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:436
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1736
  Event/dispatch reference: src/components/ward-management/ward-patient-registration-reducer.ts:164
  Subject: One person record
  Before: The person is on file; at least one of UMRN, name or date of birth differs
  After: The corrected details are on the record and Patient.identityCorrections gains the earlier values with the role and time
  Scope: ED, community, ward or coordinator in EVENT_ROLE; away from the coordinator only the desk that recorded the person, checked against the record and by the correct-identity-recording-desk place rule
  payload: patientId; umrn, givenName, familyName and dateOfBirth (typed, trimmed); registrationScope away from the coordinator
  payload: role and now
  guards: Patient exists and the desk recorded them, or it is the coordinator
  guards: A recorded UMRN is never blanked, a placeholder is refused, and no other record holds the same UMRN
  guards: Names are not blank; a changed date of birth is real, not before 1900 and not after today
  guards: Something changed
  effects: Changes the four identity fields only; no movement, referral, stay or bed changes
  effects: History says Identity details corrected, never the typed words
  tests: tests/ward-record-corrections.test.ts
  tests: tests/ward-record-corrections.dom.test.tsx
  tests: tests/ward-event-permissions.test.ts
  Reviewed source: src/components/ward-management/patients/patient-identity-correction.tsx:42; SHA256 f552c08594ad4ebadb5d63eb26ab2ed06bddf190602358b86f4f4683f97d2a37
  Reviewed source: src/components/ward-management/ward-corrections.ts:34; SHA256 ec439261da8e36eb4d93b4d384745e50659d695d00caee0b0e55268200df25bb
  Reviewed source: src/components/ward-management/ward-patient-registration-reducer.ts:186; SHA256 7bd63aea9dcc0e1dbd778bca9bcfbc52dfb0f490f637d55c4d28f1fd947f03ff
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:436; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
  Reviewed source: src/components/ward-management/ward-flow-reducer.ts:1732; SHA256 f2b68868ffebad1e491df08fe3920a7e6d5d08936c0d5cb89fa6fd7e5a92907d
- ARCHIVE_PATIENT — modelled; event roles: coordinator
  Source-reviewed command model: Patient removed from active patients list (withdrawn-only referrals unlinked, D-149); audit event and sequence retained.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:438
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1738
  Event/dispatch reference: src/components/ward-management/ward-patient-archive-reducer.ts:10
  Subject: An erroneous standalone patient registration
  Before: Patient has only registration fields, and nothing else names it except withdrawn or cancelled front-door referrals, audit rows, or Undo records older than the Undo window (D-149)
  After: Patient removed from active patients list; audit event and sequence retained
  Scope: Coordinator only, with shared record scope applied. Shared authenticated command scope additionally checks the permitted place and stored record; EVENT_ROLE alone is not place authority.
  payload: patientId; reason from PATIENT_ARCHIVE_REASONS (duplicate, test, wrong_person); role and now
  guards: Patient must exist; listed archive reason
  guards: Registration facts include the optional typed details (preferred name, address, GP, catchment team, interpreter language, Indigenous status, and the ADMIN_DETAIL_FIELDS administrative details); refuse any non-registration fact, any open or answered referral, or any other state reference. D-149 (Josh, 11 Nov 2026): a front-door referral whose every destination was withdrawn by the referrer or cancelled does not block, audit rows do not block, and an Undo record blocks only while it is inside the Undo window (measured from the event's now). Each refusal names its reason, and the coordinator's card shows it instead of hiding
  effects: Filters patient from patients; keeps sequence so id is not reused
  effects: D-149: a withdrawn or cancelled referral that named the record stays in the referrals list with its patientId removed, so the stored workspace still validates
  effects: D-149 review: an Undo record still naming the record (past the Undo window, or stamped after the board's time) is dropped, so it cannot become usable later and bring back a step naming an archived record
  effects: Reducer audit wrapper retains the archive event/reason; no care record is removed
  effects: The step can be taken back by UNDO_PATIENT_RECORD within the Undo window.
  tests: tests/ward-patient-archive.test.ts
  Reviewed source: src/components/ward-management/ward-patient-archive-reducer.ts:10; SHA256 d62abeda9f9da15c550d60692fddf854fe29ece3c2db0bc472ab46c01886a930
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:433; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
  Reviewed source: src/components/ward-management/ward-patient-archive.ts:32; SHA256 d40d71f8feda88a0f38f660e323dea11562cf0d469a04db4197be1dd175719e8
  Reviewed source: src/components/ward-management/ward-patient-archive.ts:54; SHA256 d40d71f8feda88a0f38f660e323dea11562cf0d469a04db4197be1dd175719e8
  Reviewed source: src/components/ward-management/ward-access-state.ts:660; SHA256 a43d3cea4461a7cd1c68b17d4ad4a4b06dac34740b2864ff0833d4a5d4d2f1f5
- ACCEPT_REFERRAL — diagram-reviewed; event roles: ward, coordinator, ed, community
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:468
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:954
  Event/dispatch reference: src/components/ward-management/ward-flow-referral-answer-events.ts:842
- HOLD_REFERRAL_BED — modelled; event roles: ward, coordinator
  Source-reviewed command model: Same arm carries chosen heldBedNumber.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:469
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1860
  Event/dispatch reference: src/components/ward-management/ward-flow-referral-answer-events.ts:802
  Subject: An accepted ward armâ€™s exact numbered bed hold
  Before: Current accepted, unwithdrawn ward arm without started bed journey; old numbered hold may exist
  After: Same arm carries chosen heldBedNumber
  Scope: Ward for its own beds or coordinator; shared place/record boundary also applies. Shared authenticated command scope additionally checks the permitted place and stored record; EVENT_ROLE alone is not place authority.
  payload: referralId; unitId; actingUnitId; bedNumber; role and now; overrideReason and numConsulted are optional and answer a refused transfer pull (PJ-02)
  guards: Known referral and currently accepted arm for unit; no linked movement or pulled/occupied/departed referral stay
  guards: Ward open; numbered bed valid, free, unheld and of required kind
  guards: Recheck current suitability using only override already recorded at acceptance against the shared Ready, with this referral's own held bed left out (H7, D-210)
  effects: Sets/reassigns arm.heldBedNumber; retains acceptance author/time and referral state
  effects: Does not mint movement/admission or overwrite allocatable confirmation; hold is considered by bed availability checks
  effects: The ward bed board sends it alone only for referrals whose journey cannot start in one step (GP, crisis service, another hospital); ED, ambulance and community referrals pull through RAISE_REFERRAL with pullBedNumber (P-611)
  tests: tests/ward-review-engine-regressions.test.ts
  tests: tests/ward-override-surfaces.test.ts
  Reviewed source: src/components/ward-management/ward-flow-referral-answer-events.ts:777; SHA256 d5cc0b811a548b4e1935df1024ff69675e91f1633ec936635a14e93b2c65e2ad
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:469; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
  Reviewed source: src/components/ward-management/ward-flow-events.ts:1741; SHA256 a38e527f5bfac64781728fd90f6ef392003f01f33942ab71cd12b80663caf8a1
  Reviewed source: src/components/ward-management/ward-access-state.ts:660; SHA256 a43d3cea4461a7cd1c68b17d4ad4a4b06dac34740b2864ff0833d4a5d4d2f1f5
- RELEASE_REFERRAL_BED — modelled; event roles: ward, coordinator
  Source-reviewed command model: the accepted arm lets go of its numbered bed; the acceptance stands.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:471
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1861
  Event/dispatch reference: src/components/ward-management/ward-flow-referral-answer-events.ts:882
  Subject: An accepted ward arm's numbered bed hold
  Before: Current accepted ward arm for the unit holding a numbered bed, with no open bed journey raised from the referral
  After: Same arm, still accepted, without heldBedNumber, so the bed is offered again
  Scope: Ward for its own beds or coordinator; shared place/record boundary also applies. Offered on the Referrals board to the coordinator when the person is pulled into, or occupies, a bed on another journey (M11, owner question 8: flag and offer, never block).
  payload: referralId; unitId; optional actingUnitId; role and now
  guards: Known referral; a ward acts only as the unit named
  guards: No open movement raised from the referral (release that journey's bed instead)
  guards: An accepted psychiatric ward arm at the unit holds a numbered bed
  effects: Removes arm.heldBedNumber; keeps the acceptance, its author and time, and the referral state
  effects: Mints no movement or admission; the coordinator's bed_held_elsewhere Home row leaves once the bed is released
  tests: tests/ward-mca-held-bed-elsewhere.test.ts
  Reviewed source: src/components/ward-management/ward-flow-referral-answer-events.ts:912; SHA256 d5cc0b811a548b4e1935df1024ff69675e91f1633ec936635a14e93b2c65e2ad
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:467; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
  Reviewed source: src/components/ward-management/ward-flow-events.ts:1783; SHA256 a38e527f5bfac64781728fd90f6ef392003f01f33942ab71cd12b80663caf8a1
  Reviewed source: src/components/ward-management/ward-flow-reducer.ts:1857; SHA256 f2b68868ffebad1e491df08fe3920a7e6d5d08936c0d5cb89fa6fd7e5a92907d
- DECLINE_REFERRAL — diagram-reviewed; event roles: ward, coordinator, ed, community
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:482
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1862
  Event/dispatch reference: src/components/ward-management/ward-flow-referral-answer-events.ts:1340
- RECORD_LOCAL_BED_SOUGHT — diagram-reviewed; event roles: coordinator
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:488
  Event/dispatch reference: src/components/ward-management/ward-flow-record-events.ts:1094
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1834
- RECORD_REFERRER_WITHDRAWAL — diagram-reviewed; event roles: coordinator, community, ed, ward
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:520
  Event/dispatch reference: src/components/ward-management/ward-flow-record-events.ts:807
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1833
- ADD_REFERRAL_CORRECTION — diagram-reviewed; event roles: community, ed, ward, coordinator
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:527
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1801
  Event/dispatch reference: src/components/ward-management/ward-flow-referral-send-events.ts:1274
- RAISE_REFERRAL_URGENCY — modelled; event roles: community, coordinator
  Source-reviewed command model: A waiting referral carries a more urgent level, with the earlier level kept.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:529
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1802
  Event/dispatch reference: src/components/ward-management/ward-flow-referral-send-events.ts:1328
  Subject: One referral still waiting for an answer
  Before: At least one destination waiting and no ward or ED acceptance
  After: The referral carries the higher urgency; the level before, time, desk and reason are kept in urgencyRaises
  Scope: The community team that sent the referral, or the coordinator. Shared authenticated command scope additionally checks the permitted place and stored record; EVENT_ROLE alone is not place authority.
  payload: referralId; urgency; optional reason from URGENCY_CHANGE_REASONS; optional actingPlaceId
  payload: role and now
  guards: Refuse a community team that did not send it
  guards: Refuse once a ward or ED has accepted, or when nothing is waiting
  guards: Refuse a level that is not more urgent, or an unlisted reason
  effects: Urgency only goes up; with no reason chosen the entry says none was given
  effects: No answer, bed or movement changes
  tests: tests/helpers/ward-legal-figure-sweep.ts
  tests: tests/helpers/ward-engine-fuzz.ts
  tests: tests/ward-sitting-fe19-raise-urgency.dom.test.tsx
  tests: tests/ward-event-permissions.test.ts
  tests: tests/ward-bed-manager-actions.test.ts
  tests: tests/ward-history.test.ts
  tests: tests/ward-referral-producers.test.ts
  tests: tests/ward-referral-model.test.ts
  Reviewed source: src/components/ward-management/ward-flow-referral-send-events.ts:1328; SHA256 8b81d688061090540d2986c004145a5b9c38237545ff3c7bf9b95bca0c5d1fda
  Reviewed source: src/components/ward-management/ward-referral-urgency-raise.ts:37; SHA256 6af87922bbdeb698bf94625408321a7f015e77799740a11d87ff931ab3337b5a
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:529; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
  Reviewed source: src/components/ward-management/movements/waiting-urgency-raise.tsx:45; SHA256 ef8892e55f5b2010c823094b3e6d4e4d6859ebd276f8e7c23b88766c1b5c7526
- STEP_BACK_STAGE — diagram-reviewed; event roles: coordinator
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:536
  Event/dispatch reference: src/components/ward-management/ward-flow-placement-events.ts:889
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1954
- WITHDRAW_ACCEPTANCE — diagram-reviewed; event roles: coordinator
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:537
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1863
  Event/dispatch reference: src/components/ward-management/ward-flow-referral-answer-events.ts:1528
- WITHDRAW_REFERRAL_ACCEPTANCE — modelled; event roles: coordinator
  Source-reviewed command model (D-334): the coordinator takes back a ward's yes on a referral that has no bed journey, after the Undo window.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:538
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1864
  Event/dispatch reference: src/components/ward-management/ward-flow-referral-answer-events.ts:1515
  Subject: An accepted psychiatric ward arm on a referral with no open bed journey
  Before: Referral with an accepted, not withdrawn, psychiatric ward arm; no open movement raised from it; nobody pulled into or occupying a bed for it
  After: The arm is queued again (accepted fields and any numbered bed hold cleared, referredAt stamped now), so the referral waits for an answer and another ward can accept
  Scope: Coordinator only; shared place/record boundary also applies. Offered on the Referrals board's decided row (icon button, dialog asks the reason) once the 5-minute Undo has run out.
  payload: referralId; reason from STEP_BACK_REASONS; role and now
  guards: Known referral and a listed step-back reason
  guards: An accepted psychiatric ward arm that is not withdrawn
  guards: No open movement raised from the referral (withdraw the acceptance on that journey instead)
  guards: No pulled or occupied stay for the referral
  effects: Replaces the arm with a queued arm; a held bed number is released with it
  effects: Notices: acceptance_withdrawn_ward to the accepting ward, acceptance_withdrawn_referrer to the sending ward or the referrer
  effects: Mints no movement or admission
  tests: tests/ward-referral-acceptance-withdraw.test.ts
  Reviewed source: src/components/ward-management/ward-flow-referral-answer-events.ts:1545; SHA256 d5cc0b811a548b4e1935df1024ff69675e91f1633ec936635a14e93b2c65e2ad
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:532; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
  Reviewed source: src/components/ward-management/ward-flow-events.ts:2265; SHA256 a38e527f5bfac64781728fd90f6ef392003f01f33942ab71cd12b80663caf8a1
  Reviewed source: src/components/ward-management/ward-flow-reducer.ts:1860; SHA256 f2b68868ffebad1e491df08fe3920a7e6d5d08936c0d5cb89fa6fd7e5a92907d
- WITHDRAW_WARD_REQUEST — diagram-reviewed; event roles: coordinator
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:541
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1800
  Event/dispatch reference: src/components/ward-management/ward-flow-referral-send-events.ts:1219
- MARK_NOTICE_READ — diagram-reviewed; event roles: coordinator, ed, ward, officer, community, bed_manager
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:551
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:2128
  Event/dispatch reference: src/components/ward-management/ward-inbox-reducer.ts:567
- ACKNOWLEDGE_INBOX_ITEM — diagram-reviewed; event roles: coordinator
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:572
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:2129
  Event/dispatch reference: src/components/ward-management/ward-inbox-events.ts:42
  Event/dispatch reference: src/components/ward-management/ward-inbox-reducer.ts:589
- COMPLETE_INBOX_ITEM — diagram-reviewed; event roles: coordinator
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:573
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:2130
  Event/dispatch reference: src/components/ward-management/ward-inbox-events.ts:74
  Event/dispatch reference: src/components/ward-management/ward-inbox-reducer.ts:648
- REOPEN_INBOX_ITEM — diagram-reviewed; event roles: coordinator
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:574
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:2131
  Event/dispatch reference: src/components/ward-management/ward-inbox-events.ts:102
  Event/dispatch reference: src/components/ward-management/ward-inbox-reducer.ts:683
- TAKE_INBOX_ITEM_OWNERSHIP — modelled; event roles: coordinator
  Source-reviewed command model: Ownership history appended; current owner is acting roleâ€™s label.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:576
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:2132
  Event/dispatch reference: src/components/ward-management/ward-inbox-events.ts:114
  Event/dispatch reference: src/components/ward-management/ward-inbox-reducer.ts:701
  Subject: A coordinator inbox row and its occurrence-specific history
  Before: Real current inbox row not already owned by this desk
  After: Ownership history appended; current owner is acting roleâ€™s label
  Scope: Coordinator role only; shared authenticated scope must also permit the rowâ€™s subject. Shared authenticated command scope additionally checks the permitted place and stored record; EVENT_ROLE alone is not place authority. Scoped state projection retains this metadata for permitted meeting-action subjects by parsing the encoded subject id; metadata for other subjects stays excluded.
  payload: inboxItemId trimmed before lookup; role and now
  guards: Row must exist; same current owner for this occurrence refused
  effects: Appends {at,by} to inboxOwnership; underlying row/fact and its visibility unchanged
  effects: For no-reply rows the occurrence check uses the selected wait and the earlier reminder threshold. The local board or shared server supplies the team calendar anchor so earlier ownership and snoozes do not carry over.
  tests: tests/ward-inbox-snooze.test.ts
  tests: tests/ward-consolidated-census-20261104.test.ts
  Reviewed source: src/components/ward-management/ward-inbox-reducer.ts:719; SHA256 1a75fc003153c78669d1fb1d555b2dbf1a1a38361516c781068c33d93ab78561
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:573; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
  Reviewed source: src/components/ward-management/ward-inbox-events.ts:114; SHA256 87eb5770cfc95685c424e5626d06b9a0d3644c125052a98f0fe7ddd16d340748
  Reviewed source: src/components/ward-management/ward-access-state.ts:660; SHA256 a43d3cea4461a7cd1c68b17d4ad4a4b06dac34740b2864ff0833d4a5d4d2f1f5
  Reviewed source: src/components/ward-management/ward-inbox-snooze.ts:87; SHA256 4920bab6295caed33f272373bbc2b78728178cc1678073857fdd83e1b6e92b68
- RELEASE_INBOX_ITEM_OWNERSHIP — modelled; event roles: coordinator
  Source-reviewed command model: Ownership history appended with kind=released; ownership relinquished.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:577
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:2133
  Event/dispatch reference: src/components/ward-management/ward-inbox-events.ts:125
  Event/dispatch reference: src/components/ward-management/ward-inbox-reducer.ts:721
  Subject: A coordinator inbox row and its occurrence-specific history
  Before: Ownership historyâ€™s current entry belongs to acting role, applying a current-row start when available
  After: Ownership history appended with kind=released; ownership relinquished
  Scope: Coordinator role only; shared authenticated scope must also permit the rowâ€™s subject. Shared authenticated command scope additionally checks the permitted place and stored record; EVENT_ROLE alone is not place authority. Scoped state projection retains this metadata for permitted meeting-action subjects by parsing the encoded subject id; metadata for other subjects stays excluded.
  payload: inboxItemId trimmed before lookup; role and now
  guards: A blank or non-text inboxItemId is refused before any history is read
  guards: Current owner must match acting role after filtering entries older than the rowâ€™s current occurrence, if a start is available; this branch does not independently require row existence
  effects: Appends released history entry; does not delete prior ownership, resolve fact or hide row
  effects: For no-reply rows the occurrence check uses the selected wait and the earlier reminder threshold. The local board or shared server supplies the team calendar anchor so earlier ownership and snoozes do not carry over.
  tests: tests/ward-inbox-snooze.test.ts
  tests: tests/ward-alerts-release-ownership.dom.test.tsx
  tests: tests/ward-consolidated-census-20261104.test.ts
  Reviewed source: src/components/ward-management/ward-inbox-reducer.ts:739; SHA256 1a75fc003153c78669d1fb1d555b2dbf1a1a38361516c781068c33d93ab78561
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:574; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
  Reviewed source: src/components/ward-management/ward-inbox-events.ts:125; SHA256 87eb5770cfc95685c424e5626d06b9a0d3644c125052a98f0fe7ddd16d340748
  Reviewed source: src/components/ward-management/ward-access-state.ts:660; SHA256 a43d3cea4461a7cd1c68b17d4ad4a4b06dac34740b2864ff0833d4a5d4d2f1f5
  Reviewed source: src/components/ward-management/ward-inbox-snooze.ts:87; SHA256 4920bab6295caed33f272373bbc2b78728178cc1678073857fdd83e1b6e92b68
- SNOOZE_INBOX_ITEM — modelled; event roles: coordinator
  Source-reviewed command model: Latest snoozed entry hides row until chosen return time while fact remains.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:578
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:2134
  Event/dispatch reference: src/components/ward-management/ward-inbox-events.ts:138
  Event/dispatch reference: src/components/ward-management/ward-inbox-reducer.ts:737
  Subject: A coordinator inbox row and its occurrence-specific history
  Before: Real current inbox row visible or previously snoozed
  After: Latest snoozed entry hides row until chosen return time while fact remains
  Scope: Coordinator role only; shared authenticated scope must also permit the rowâ€™s subject. Shared authenticated command scope additionally checks the permitted place and stored record; EVENT_ROLE alone is not place authority. Scoped state projection retains this metadata for permitted meeting-action subjects by parsing the encoded subject id; metadata for other subjects stays excluded.
  payload: inboxItemId; reason from SNOOZE_REASON_IDS; finite until after now; role and now
  guards: Real row and listed reason
  guards: until within SNOOZE_MAX_MINUTES (currently24h); act-now row limited by RED_ROW_SNOOZE_CAP_MINUTES (currently60min); silent-ward and leave-bed reminder rows limited to the end of the shift (H-36, D-375)
  effects: Appends {kind:snoozed,at,by,until,reason}; no mutation of underlying patient/unit fact
  effects: Current-occurrence selectors return row when until passes or a newer occurrence starts
  tests: tests/ward-inbox-snooze.test.ts
  tests: tests/ward-consolidated-census-20261104.test.ts
  Reviewed source: src/components/ward-management/ward-inbox-reducer.ts:755; SHA256 1a75fc003153c78669d1fb1d555b2dbf1a1a38361516c781068c33d93ab78561
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:575; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
  Reviewed source: src/components/ward-management/ward-inbox-events.ts:138; SHA256 87eb5770cfc95685c424e5626d06b9a0d3644c125052a98f0fe7ddd16d340748
  Reviewed source: src/components/ward-management/ward-access-state.ts:660; SHA256 a43d3cea4461a7cd1c68b17d4ad4a4b06dac34740b2864ff0833d4a5d4d2f1f5
  Reviewed source: src/components/ward-management/ward-inbox-snooze.ts:87; SHA256 4920bab6295caed33f272373bbc2b78728178cc1678073857fdd83e1b6e92b68
- UNSNOOZE_INBOX_ITEM — modelled; event roles: coordinator
  Source-reviewed command model: Snooze history appended with kind=returned; active snooze ends now.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:579
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:2135
  Event/dispatch reference: src/components/ward-management/ward-inbox-events.ts:147
  Event/dispatch reference: src/components/ward-management/ward-inbox-reducer.ts:780
  Subject: A coordinator inbox row and its occurrence-specific history
  Before: History has an active snooze, applying a current-row start when available
  After: Snooze history appended with kind=returned; active snooze ends now
  Scope: Coordinator role only; shared authenticated scope must also permit the rowâ€™s subject. Shared authenticated command scope additionally checks the permitted place and stored record; EVENT_ROLE alone is not place authority. Scoped state projection retains this metadata for permitted meeting-action subjects by parsing the encoded subject id; metadata for other subjects stays excluded.
  payload: inboxItemId trimmed before lookup; role and now
  guards: A blank or non-text inboxItemId is refused before any history is read
  guards: Active snooze must exist after occurrence filtering; expired or older-occurrence entry refused; this branch does not independently require row existence
  effects: Appends returned entry, retaining earlier history; an underlying row, if still present, returns to the active list without resolving its fact
  effects: For no-reply rows the occurrence check uses the selected wait and the earlier reminder threshold. The local board or shared server supplies the team calendar anchor so earlier ownership and snoozes do not carry over.
  tests: tests/ward-inbox-snooze.test.ts
  tests: tests/ward-consolidated-census-20261104.test.ts
  Reviewed source: src/components/ward-management/ward-inbox-reducer.ts:798; SHA256 1a75fc003153c78669d1fb1d555b2dbf1a1a38361516c781068c33d93ab78561
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:576; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
  Reviewed source: src/components/ward-management/ward-inbox-events.ts:147; SHA256 87eb5770cfc95685c424e5626d06b9a0d3644c125052a98f0fe7ddd16d340748
  Reviewed source: src/components/ward-management/ward-access-state.ts:660; SHA256 a43d3cea4461a7cd1c68b17d4ad4a4b06dac34740b2864ff0833d4a5d4d2f1f5
  Reviewed source: src/components/ward-management/ward-inbox-snooze.ts:87; SHA256 4920bab6295caed33f272373bbc2b78728178cc1678073857fdd83e1b6e92b68
- SET_ARRIVAL_DETAILS — diagram-reviewed; event roles: coordinator, ed, ward, community
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:580
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1965
  Event/dispatch reference: src/components/ward-management/ward-flow-transport-events.ts:1545
- SET_STEP_DOWN_CANDIDATE — diagram-reviewed; event roles: ward, coordinator
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:581
  Event/dispatch reference: src/components/ward-management/ward-flow-bed-events.ts:890
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1722
- RECORD_WARD_DIAGNOSIS — modelled; event roles: ward, coordinator
  Reviewed command model: Latest ward diagnosis block with recording time and desk.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:583
  Event/dispatch reference: src/components/ward-management/ward-flow-diagnosis-events.ts:14
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:2323
  Subject: One current admission
  Before: No ward diagnosis, or a different ward diagnosis block
  After: Latest ward diagnosis block with recording time and desk
  Scope: ward or coordinator. A ward must name the admission's own unit; authenticated scoped access must also permit the admission.
  payload: admissionId; block from TentativeDiagnosisBlock; now and role; actingUnitId when acting as ward.
  guards: Admission exists and is not departed.
  guards: Block is listed and differs from the current ward block.
  effects: Replaces admission.wardDiagnosis only; does not overwrite the referrer's tentativeDiagnosis or move a bed.
  tests: tests/ward-ward-diagnosis.test.ts
  Reviewed source: src/components/ward-management/ward-flow-diagnosis-events.ts:29; SHA256 c0c3188726823be6157098eb593cf59300372f9328512b293328cd76d8a16e4a
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:580; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
  Reviewed source: src/components/ward-management/ward-access-state.ts:660; SHA256 a43d3cea4461a7cd1c68b17d4ad4a4b06dac34740b2864ff0833d4a5d4d2f1f5
- MARK_WEEKEND_DISCHARGE_REVIEWED — modelled; event roles: ward, coordinator
  Reviewed command model: Weekend discharge review tick with weekend, time and desk.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:585
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:2325
  Event/dispatch reference: src/components/ward-management/ward-flow-weekend-review-events.ts:15
  Subject: One current inpatient admission
  Before: No review tick for this weekend
  After: Weekend discharge review tick with weekend, time and desk
  Scope: ward or coordinator. A ward must name the admission's own unit; authenticated scoped access must also permit the admission.
  payload: admissionId; weekendStart instant; now and role; actingUnitId when acting as ward.
  guards: Admission exists and is pulled or occupied.
  guards: Weekend is within a week of now and not already ticked.
  effects: Appends to admission.weekendDischargeReviews only; changes no date, bed or plan.
  effects: Can be taken back from its toast with UNDO_BED_STEP within the Undo window (item 93, 18 Dec 2026, D-470).
  tests: tests/ward-weekend-discharge-review.test.ts
  Reviewed source: src/components/ward-management/ward-flow-weekend-review-events.ts:23; SHA256 1360db583261541d85f5978b485e46777413053f2ab988012b22b8aac4280ab2
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:584; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
  Reviewed source: src/components/ward-management/ward-access-state.ts:660; SHA256 a43d3cea4461a7cd1c68b17d4ad4a4b06dac34740b2864ff0833d4a5d4d2f1f5
- MARK_STAY_ESCALATED — modelled; event roles: ward, coordinator, bed_manager
  Reviewed command model: Delayed discharge escalation tick with role, time and desk, once per expected date.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:587
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:2326
  Event/dispatch reference: src/components/ward-management/ward-flow-stay-escalation-events.ts:20
  Subject: One current inpatient admission past the 72 hour escalation point
  Before: No escalation recorded for the current expected discharge date
  After: Escalation record with time, recording role and the role escalated to (Bed manager, Executive or Coordinator)
  Scope: ward, coordinator or bed manager. A ward must name the admission's own unit; authenticated scoped access must also permit the admission. Escalating to the Executive is recorded by one of those three roles; the Executive records nothing here.
  payload: admissionId; escalatedTo from STAY_ESCALATION_TARGETS (bed_manager, executive, coordinator); now and role; actingUnitId when acting as ward.
  guards: Admission exists, is occupied (a current inpatient stay, not only pulled) and has a finite expected discharge date.
  guards: escalatedTo is one of the three listed roles.
  guards: now is later than the expected discharge date plus the signed escalation point (delayedDischargeEscalation, currently 72 hours).
  guards: No escalation already recorded after the current expected date: one mark per expected date, and a new date starts afresh.
  effects: Appends { at, by, to } to admission.stayEscalations only. Earlier marks stay as history.
  effects: The 72 hour point stays display only: no date, bed or plan changes, nobody is notified and the mark is never required. Josh approved it on 4 December 2026 (22d).
  effects: Can be taken back from its toast with UNDO_BED_STEP within the Undo window (item 93, 18 Dec 2026, D-470).
  tests: tests/ward-top25-long-stay-summary.dom.test.tsx
  tests: tests/ward-event-permissions.test.ts
  Reviewed source: src/components/ward-management/ward-flow-stay-escalation-events.ts:20; SHA256 c2c86df932ad8a167e10e9293b1399be7e9db0154b3f9bc45d854d5a164b5988
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:583; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
  Reviewed source: src/components/ward-management/ward-flow-reducer.ts:2320; SHA256 f2b68868ffebad1e491df08fe3920a7e6d5d08936c0d5cb89fa6fd7e5a92907d
- RECORD_CHIEF_PSYCHIATRIST_NOTIFIED — modelled; event roles: ward, coordinator
  Source-reviewed command model: records the typed time the Chief Psychiatrist was told a person under 18 is on an adult ward; information only (item 4, held).
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:589
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:2327
  Event/dispatch reference: src/components/ward-management/ward-flow-under-18-events.ts:14
  Subject: One current stay's chiefPsychiatristNotice
  Before: Pulled or occupied stay with or without an earlier notice record
  After: chiefPsychiatristNotice {notifiedAt, at, by} replaces any earlier one
  Scope: Ward for its own stay, or coordinator. EVENT_ROLE alone is not place authority.
  payload: admissionId; actingUnitId; notifiedAt (typed, never pre-filled, D-93)
  payload: role and now
  guards: Unknown admission, another ward's stay, or a stay that is not current refused
  guards: Non-finite times, or a notified time later than now, refused
  effects: Quietens the under 18 on an adult ward notice; computes no deadline and blocks no bed offer
  effects: A transfer starts the receiving stay without it
  tests: tests/ward-item4-under-18-adult-ward.dom.test.tsx
  Reviewed source: src/components/ward-management/ward-flow-under-18-events.ts:22; SHA256 040429c9d51419da086ae64aae4b653e5b0251d906ebde5a79fa77c66f33500d
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:586; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
- SET_DISCHARGE_BARRIER — diagram-reviewed; event roles: ward, coordinator
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:590
  Event/dispatch reference: src/components/ward-management/ward-flow-bed-events.ts:913
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1723
- SET_CLINICALLY_READY — diagram-reviewed; event roles: ward, coordinator
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:592
  Event/dispatch reference: src/components/ward-management/ward-flow-bed-events.ts:982
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1724
- SET_HOLD_UP_CHASE — modelled; event roles: ward, bed_manager, coordinator
  Source-reviewed command model: the admission carries who chases its hold-up and the day to chase it by.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:594
  Event/dispatch reference: src/components/ward-management/ward-flow-bed-events.ts:1049
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1725
  Subject: An occupied admission with a recorded hold-up
  Before: A recorded hold-up, with or without an owner and chase-by day
  After: delayedDischargeOwner and delayedDischargeChaseBy hold the new choices, or null
  Scope: Ward, site bed manager or coordinator in EVENT_ROLE; actingUnitId must equal admission.unitId. Shared authenticated command scope additionally checks the permitted place and stored record; EVENT_ROLE alone is not place authority.
  payload: admissionId; actingUnitId; owner from DELAY_OWNERS or null; chaseBy day or null; role and now
  guards: Admission must exist, be occupied and have a recorded hold-up
  guards: Owner must be a listed role, never a name
  guards: A changed chase-by day must be today or later
  effects: Sets or clears the owner and chase-by day (D-708)
  effects: Never changes the hold-up, the bed or a count
  tests: tests/ward-hold-up-chase.test.ts
  Reviewed source: src/components/ward-management/ward-flow-bed-events.ts:1068; SHA256 c974191cff8b8ddb7a2ff5ff82cd7994d392bec78bccedf2abbc5261dbd5a0df
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:594; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
  Reviewed source: src/components/ward-management/ward-delayed-discharge.ts:45; SHA256 215302d38ed369aa9b30112ea7653a858517c954e36728aa71f3d7eb01ff98b7
  Reviewed source: src/components/ward-management/ward/ward-screen-overlays.tsx:341; SHA256 0fb12da1d04ae422a1833ddb49177d91835aa5eacb50a7c5090340754f081921
  Reviewed source: src/components/ward-management/board/ward-board-blocker-dialog.tsx:108; SHA256 ac8f5c71b8b2cb9c2c9f5f78fbdf90bf55f7a2a7668d8c4be759e2aadc9d1d91
- RECORD_HOLD_UP_CHASED — modelled; event roles: ward, bed_manager, coordinator
  Source-reviewed command model: the admission carries when its recorded hold-up was last chased.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:595
  Event/dispatch reference: src/components/ward-management/ward-flow-bed-events.ts:1085
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1726
  Subject: An occupied admission with a recorded hold-up
  Before: A recorded hold-up, with or without an owner and chase-by day
  After: delayedDischargeChasedAt holds the time of this chase
  Scope: Ward, site bed manager or coordinator in EVENT_ROLE; actingUnitId must equal admission.unitId. Shared authenticated command scope additionally checks the permitted place and stored record; EVENT_ROLE alone is not place authority.
  payload: admissionId; actingUnitId; role and now
  guards: Admission must exist, be occupied and have a recorded hold-up
  guards: The time must be a valid instant
  effects: Records when the hold-up was chased (FE-06); a new owner or a cleared hold-up drops it
  effects: Never changes the hold-up, its owner, the chase-by day, the bed or a count
  tests: tests/ward-hold-up-chase.test.ts
  Reviewed source: src/components/ward-management/ward-flow-bed-events.ts:1057; SHA256 c974191cff8b8ddb7a2ff5ff82cd7994d392bec78bccedf2abbc5261dbd5a0df
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:580; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
  Reviewed source: src/components/ward-management/ward-delayed-discharge.ts:58; SHA256 215302d38ed369aa9b30112ea7653a858517c954e36728aa71f3d7eb01ff98b7
  Reviewed source: src/components/ward-management/ward/ward-screen-overlays.tsx:313; SHA256 0fb12da1d04ae422a1833ddb49177d91835aa5eacb50a7c5090340754f081921
  Reviewed source: src/components/ward-management/board/ward-board-blocker-dialog.tsx:108; SHA256 ac8f5c71b8b2cb9c2c9f5f78fbdf90bf55f7a2a7668d8c4be759e2aadc9d1d91
- SET_DISCHARGE_CRITERIA — modelled; event roles: ward, coordinator
  Reviewed command model: Criteria set/reviewed, cleared, or one stored criterion ticked/unticked.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:596
  Event/dispatch reference: src/components/ward-management/ward-flow-bed-events.ts:1105
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1727
  Subject: An occupied admission's criteria-led discharge record
  Before: Unset, current, paused or lapsed criteria
  After: Criteria set/reviewed, cleared, or one stored criterion ticked/unticked
  Scope: ward or coordinator, with ward actingUnitId equal to the stay's unit and authenticated admission scope.
  payload: admissionId; criteria string[] or null; met string[]; setByTreatingPsychiatrist boolean; optional patientSpecific string[] or tick {criterion,met}; actingUnitId for ward; finite now.
  guards: Admission must be occupied and time finite.
  guards: For setting or ticking criteria, only recorded voluntary patients are eligible; involuntary, CTO and unknown legal status refuse. criteria:null clears before this eligibility check.
  guards: Setting/changing the list needs the treating-psychiatrist flag; an ordinary tick keeps the stored list and refuses a lapsed review. Clearing with criteria:null does not require that flag.
  guards: Listed criteria must be unique and valid; patient-specific items obey count/length/trim bounds; ticks must name stored criteria.
  effects: Writes admission.dischargeCriteria; review resets its validity time and review-bound/lapsed ticks, while retained applicable ticks persist.
  effects: No departure, bed release or clinical eligibility decision is performed; typed patient-specific payloads follow the typed-text persistence boundary.
  tests: tests/ward-criteria-led-discharge.test.ts
  Reviewed source: src/components/ward-management/ward-flow-bed-events.ts:938; SHA256 c974191cff8b8ddb7a2ff5ff82cd7994d392bec78bccedf2abbc5261dbd5a0df
  Reviewed source: src/components/ward-management/ward-discharge-criteria.ts:270; SHA256 61d0fbc46e495568898db3b80dfbedf331d5be51530f4722468d0b175765e9a5
  Reviewed source: src/components/ward-management/ward-flow-events.ts:2345; SHA256 a38e527f5bfac64781728fd90f6ef392003f01f33942ab71cd12b80663caf8a1
  Reviewed source: src/components/ward-management/ward-access-state.ts:660; SHA256 a43d3cea4461a7cd1c68b17d4ad4a4b06dac34740b2864ff0833d4a5d4d2f1f5
- RECORD_ED_MEDICAL_DETERIORATION — modelled; event roles: ed, coordinator
  Reviewed command model: placement_requested, medically uncleared and explicitly paused; acceptance and reservation removed.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:597
  Event/dispatch reference: src/components/ward-management/ward-flow-record-events.ts:1264
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1838
  Subject: An accepted originating-ED movement before collection
  Before: Accepted/pulled pre-transfer placement with optional live transport
  After: placement_requested, medically uncleared and explicitly paused; acceptance and reservation removed
  Scope: ed or coordinator; actingPlaceId must equal movement.originEdId even for coordinator. A source-admission transfer cannot use this path; authenticated movement/place scope also applies.
  payload: movementId; actingPlaceId naming the originating ED; finite now not before movement.openedAt; role.
  guards: Movement exists, has an accepted psychiatric destination and is not closed, moving or already collected.
  guards: An unrecovered deterioration already recorded refuses; any held admission must be a consistent pulled reservation.
  effects: Releases pulled bed/admission and matching referral bed hold; clears acceptance, pull timer, admission linkage and ward request lists.
  effects: When a stage-only reservation release would overstate numbered-bed capacity, preserves bed counts and saves the disagreement for reconfirmation.
  effects: Cancels live transport, records withdrawal/release/cancellation unwind history, false medical clearance and deterioration stamp.
  effects: Copies negative clearance to the identity-matching referral and appends an acceptance-withdrawn notice to the former ward. A later re-clearance does not reallocate a bed.
  tests: tests/ward-medical-deterioration-ui.dom.test.tsx
  tests: tests/ward-reservation-release-capacity.test.ts
  tests: tests/ward-domain-audit-remediation.test.ts
  Reviewed source: src/components/ward-management/ward-flow-reducer.ts:1137; SHA256 f2b68868ffebad1e491df08fe3920a7e6d5d08936c0d5cb89fa6fd7e5a92907d
  Reviewed source: src/components/ward-management/ward-flow-record-events.ts:1276; SHA256 a2327293ec9adb4e289860cfef109270e8e69df2896910fdbbdb4432049379d0
  Reviewed source: src/components/ward-management/ward-flow-events.ts:2365; SHA256 a38e527f5bfac64781728fd90f6ef392003f01f33942ab71cd12b80663caf8a1
  Reviewed source: src/components/ward-management/ward-access-state.ts:660; SHA256 a43d3cea4461a7cd1c68b17d4ad4a4b06dac34740b2864ff0833d4a5d4d2f1f5
- RECORD_MOVEMENT_MEDICAL_CLEARANCE — diagram-reviewed; event roles: ed, coordinator
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:598
  Event/dispatch reference: src/components/ward-management/ward-flow-record-events.ts:1373
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1839
- UPLOAD_PATIENT_FORM — diagram-reviewed; event roles: coordinator, ed, ward, community, officer
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:599
  Event/dispatch reference: src/components/ward-management/ward-flow-bed-events.ts:1123
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1728
- RECORD_ORDER_SIGHTED — modelled; event roles: ed, ward, officer
  Reviewed command model: H-31 records who sighted the latest uploaded transport or transfer order, with name or initials, role and time (D-392).
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:603
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1972
  Event/dispatch reference: src/components/ward-management/ward-transport-collection-events.ts:95
  Subject: One movement's latest uploaded transport or transfer order
  Before: The uploaded order has no sighting recorded
  After: The uploaded order carries sighted { role, name, at }; a later replacement upload is a new order and starts unsighted
  Scope: ED, ward or transport officer (role level, D-392). The engine has no desk scope for sighting; authenticated scoped access must still permit the movement.
  payload: movementId; formId of the latest uploaded order; name or initials (trimmed, 1 to ORDER_SIGHTING_NAME_MAX characters); now and role.
  guards: Movement exists.
  guards: now is a finite instant.
  guards: formId names the movement's latest uploaded order (uploadedTransportOrder).
  guards: That order is not already sighted: once per order.
  guards: The typed name is not empty and within the limit.
  effects: Sets sighted on that one uploaded form only. No other movement field changes.
  effects: Whether the order check passes is unchanged: an uploaded order still passes and reads "Uploaded, not sighted" until sighted (D-392 item 3).
  tests: tests/ward-h31-order-sighted.test.ts
  tests: tests/ward-h31-order-sighted.dom.test.tsx
  tests: tests/ward-event-permissions.test.ts
  Reviewed source: src/components/ward-management/ward-transport-collection-events.ts:73; SHA256 9553bae7f839f0112b9e5475634f463e4d3f612398404f332d492e518021869f
  Reviewed source: src/components/ward-management/ward-order-sighted-reducer.ts:15; SHA256 466b57135eb922aaa99f7901c8ffd6b3452fec5218a4a98910c1ee7418e5fc5c
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:597; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
  Reviewed source: src/components/ward-management/ward-flow-reducer.ts:1966; SHA256 f2b68868ffebad1e491df08fe3920a7e6d5d08936c0d5cb89fa6fd7e5a92907d
- RECORD_LEGAL_FORM_WRITTEN — diagram-reviewed; event roles: ed, coordinator, ward
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:605
  Event/dispatch reference: src/components/ward-management/ward-flow-record-events.ts:1480
  Event/dispatch reference: src/components/ward-management/ward-flow-record-legal-events.ts:351
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1840
- RECORD_LEGAL_FORM_CODE — modelled; event roles: ed, coordinator, ward
  Reviewed command model: Chosen form code without an invented written time.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:607
  Event/dispatch reference: src/components/ward-management/ward-flow-record-events.ts:1481
  Event/dispatch reference: src/components/ward-management/ward-flow-record-legal-events.ts:350
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1841
  Subject: A movement's current legal-form record
  Before: Current form, or no form recorded
  After: Chosen form code without an invented written time
  Scope: ed, coordinator or ward. Ward requires an admitted stay in its own scoped unit; ED cannot amend a closed movement. An admitted ward/coordinator may record a later form despite arrival closure.
  payload: movementId; recognised formCode; now; role. No writtenAt, region, ageBand or paperExpiresAt is carried by this command.
  guards: Movement exists; ward has an admitted stay.
  guards: Form code is recognised, differs from the current code, and is not 3C after 3D.
  guards: A closed record refuses except admitted non-ED recording.
  effects: Replaces legalForm code/kind with its retained form history, removes formedAt, prior paper expiry/receipt for a different form and legacy legalClock.
  effects: Does not calculate legal expiry or default the written time. Undo is part of UNDO_LEGAL_FORM_RECORD.
  effects: A new form code also clears the typed receipt mark and any paper details typed for the old form.
  tests: tests/ward-ed-handover-events.test.ts
  Reviewed source: src/components/ward-management/ward-flow-record-legal-events.ts:350; SHA256 b22b5b821b225e6ac7607957aa8f81a01843357b04503c10259468722a5dd0f6
  Reviewed source: src/components/ward-management/ward-flow-events.ts:2399; SHA256 a38e527f5bfac64781728fd90f6ef392003f01f33942ab71cd12b80663caf8a1
  Reviewed source: src/components/ward-management/ward-undo.ts:74; SHA256 15af75e468ba853a400948a81ef834ce0d32ed61ed7b985175ade5c13c9467de
  Reviewed source: src/components/ward-management/ward-access-state.ts:738; SHA256 a43d3cea4461a7cd1c68b17d4ad4a4b06dac34740b2864ff0833d4a5d4d2f1f5
- RECORD_ED_PRESENTATION — modelled; event roles: ed, coordinator
  Reviewed command model: Canonical fixed-list choices, or field removed for an empty selection.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:609
  Event/dispatch reference: src/components/ward-management/ward-flow-record-events.ts:1482
  Event/dispatch reference: src/components/ward-management/ward-flow-record-legal-events.ts:246
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1842
  Subject: An open movement's ED presentation choices
  Before: Recorded ED presentation list or none
  After: Canonical fixed-list choices, or field removed for an empty selection
  Scope: ed or coordinator, additionally subject to authenticated movement/place scope.
  payload: movementId; presentations array of EdPresentation choices; now; role.
  guards: Movement exists and has no closure.
  guards: presentations must be an array and every item must be in the fixed ED list.
  effects: Filters choices into canonical list order, deduplicating them; empty choice removes edPresentations.
  effects: Does not change movement stage, diagnosis, legal status or capacity. Included in ED-step Undo.
  tests: tests/ward-ed-handover-events.test.ts
  Reviewed source: src/components/ward-management/ward-flow-record-legal-events.ts:246; SHA256 b22b5b821b225e6ac7607957aa8f81a01843357b04503c10259468722a5dd0f6
  Reviewed source: src/components/ward-management/ward-flow-events.ts:2430; SHA256 a38e527f5bfac64781728fd90f6ef392003f01f33942ab71cd12b80663caf8a1
  Reviewed source: src/components/ward-management/ward-undo.ts:96; SHA256 15af75e468ba853a400948a81ef834ce0d32ed61ed7b985175ade5c13c9467de
  Reviewed source: src/components/ward-management/ward-access-state.ts:660; SHA256 a43d3cea4461a7cd1c68b17d4ad4a4b06dac34740b2864ff0833d4a5d4d2f1f5
- RECORD_LEGAL_FORM_DETAILS — modelled; event roles: ed, coordinator, ward
  Reviewed command model: records the written legal form's typed details on the movement's current form.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:611
  Event/dispatch reference: src/components/ward-management/ward-flow-record-events.ts:1483
  Event/dispatch reference: src/components/ward-management/ward-flow-record-legal-events.ts:263
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1843
  Subject: The current legal form on one movement
  Before: Form recorded, details as last typed
  After: Form carries the typed maker, copy given, ending, consent and review-by values
  Scope: ed, coordinator or ward in the role table; a ward only for a person admitted to its own bed.
  payload: movementId; formCode; optional madeBy, copyGiven, endedBy, consent, reviewBy (omitted keeps, null clears); now; role.
  payload: optional earlierFormIndex, with endedBy only, for a form that was replaced
  guards: The movement exists; a closed movement only when admitted and not ED.
  guards: formCode matches the movement's current form.
  guards: Each detail is from its list; reviewBy is a finite time; consent only for a Form 6B.
  guards: A new "Form 3E made" ending is refused: a Form 3E is recorded as a new form that replaces the 3A (D-210 ruling 6). An old record that already has it keeps it when other details are saved.
  guards: For an earlier form: the code must match, the ending must be listed and not "Form 3E made", no other detail may be sent, and it must not already be recorded as ended
  effects: Replaces the form's details with the merged values; other form fields are unchanged.
  effects: An earlier form's ending changes that entry only; the current form is untouched
  tests: tests/ward-legal-form-gap-items.test.ts
  Reviewed source: src/components/ward-management/ward-flow-record-events.ts:125; SHA256 a2327293ec9adb4e289860cfef109270e8e69df2896910fdbbdb4432049379d0
  Reviewed source: src/components/ward-management/ward-flow-record-legal-events.ts:263; SHA256 b22b5b821b225e6ac7607957aa8f81a01843357b04503c10259468722a5dd0f6
- RECORD_COUNTRY_EXTENSION — diagram-reviewed; event roles: ed, coordinator
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:612
  Event/dispatch reference: src/components/ward-management/ward-flow-record-events.ts:1484
  Event/dispatch reference: src/components/ward-management/ward-flow-record-legal-events.ts:491
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1844
- RECORD_LEGAL_FORM_CONTINUATION — diagram-reviewed; event roles: ed, coordinator, ward, community
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:613
  Event/dispatch reference: src/components/ward-management/ward-flow-record-events.ts:1485
  Event/dispatch reference: src/components/ward-management/ward-flow-record-legal-events.ts:524
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1845
- EVALUATE_ARRIVAL_LATENESS — diagram-reviewed; event roles: coordinator, ed, ward
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:614
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1966
  Event/dispatch reference: src/components/ward-management/ward-flow-transport-events.ts:1601
- RELEASE_AND_REOPEN_SEARCH — diagram-reviewed; event roles: coordinator, ward
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:615
  Event/dispatch reference: src/components/ward-management/ward-flow-placement-events.ts:955
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1955
- CLEAR_EXPECT_FLAG — diagram-reviewed; event roles: ward, coordinator, ed, community
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:616
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:2148
- REQUEST_PSYCH_REVIEW — modelled; event roles: ed, coordinator
  Reviewed command model (9 Nov 2026): the emergency department records that a psychiatric review was asked for; a time only, nothing ordered or scored.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:618
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:2180
  Event/dispatch reference: src/components/ward-management/ward-flow-review-ready-events.ts:20
  Subject: One open movement
  Before: No psychReview recorded
  After: psychReview.requestedAt = now
  Scope: ED or coordinator (EVENT_ROLE); shared command scope checks the movement as for other movement commands.
  payload: movementId
  payload: role and now
  guards: Movement must exist and not be closed
  guards: Refused when a review is already asked for
  effects: Writes psychReview.requestedAt only; the ED Awaiting review list keeps its order
  effects: Undone by UNDO_ED_STEP
  tests: tests/ward-psych-review-ready-next.test.ts
  tests: tests/ward-event-permissions.test.ts
  Reviewed source: src/components/ward-management/ward-flow-review-ready-events.ts:68; SHA256 5cca0ed3af64cbb191c326720a629279f0faaaebecee685b026910c203e2668d
  Reviewed source: src/components/ward-management/ward-flow-reducer.ts:2174; SHA256 f2b68868ffebad1e491df08fe3920a7e6d5d08936c0d5cb89fa6fd7e5a92907d
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:614; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
- RECORD_PSYCH_REVIEW_SEEN — modelled; event roles: ed, coordinator
  Reviewed command model (9 Nov 2026): records that the registrar or consultant saw the person for the review asked for; a time only.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:619
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:2181
  Event/dispatch reference: src/components/ward-management/ward-flow-review-ready-events.ts:27
  Subject: One open movement with a review asked for
  Before: psychReview without the named grade seen
  After: psychReview.registrarSeenAt or consultantSeenAt = now
  Scope: ED or coordinator (EVENT_ROLE); shared command scope checks the movement.
  payload: movementId; grade registrar or consultant
  payload: role and now
  guards: Movement must exist and not be closed
  guards: Grade from PSYCH_REVIEW_GRADES
  guards: A review must have been asked for; each grade recorded once
  effects: Writes the seen time only; no examination, placement or order follows
  effects: Undone by UNDO_ED_STEP
  tests: tests/ward-psych-review-ready-next.test.ts
  tests: tests/ward-event-permissions.test.ts
  Reviewed source: src/components/ward-management/ward-flow-review-ready-events.ts:76; SHA256 5cca0ed3af64cbb191c326720a629279f0faaaebecee685b026910c203e2668d
  Reviewed source: src/components/ward-management/ward-flow-reducer.ts:2175; SHA256 f2b68868ffebad1e491df08fe3920a7e6d5d08936c0d5cb89fa6fd7e5a92907d
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:617; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
- RECORD_ESCALATION_CALL — modelled; event roles: ed, coordinator
  Reviewed command model (item 3, D-133): records who was called at an ED wait step and one outcome from a fixed list; a shared record, nothing dials.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:621
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:2179
  Event/dispatch reference: src/components/ward-management/ward-flow-review-ready-events.ts:58
  Subject: One open movement waiting at an ED wait step (D-108)
  Before: escalationCalls without a call for the step, or with an earlier one
  After: escalationCalls holds the latest call for the step: step, roleCalled, outcome, at = now, by = role; at step 3 it may instead record an interim plan (planOwner from INTERIM_PLAN_OWNERS, item 127, D-492)
  Scope: ED or coordinator (EVENT_ROLE); shared command scope checks the movement.
  payload: movementId; step 1 to 4; roleCalled from ESCALATION_CONTACT_ROLES; outcome from ESCALATION_CALL_OUTCOMES; optional planOwner (step 3 only)
  payload: role and now
  guards: Finite time; step 1 to 4; roleCalled must be the step's role (ESCALATION_STEP_ROLE)
  guards: Outcome from the fixed list only; no typed text
  guards: planOwner only at step 3 and only from the fixed list of four owners
  guards: Movement must exist, not be closed and be an ED wait (isEdOriginJourney)
  guards: The step must have been reached by now, timed as the ED board row times it; an earlier step stays recordable
  effects: Replaces the step's latest call on the movement; earlier calls are not kept on the record
  effects: Does not change the step, its hours, the queue order (D-71), beds or any patient stage
  tests: tests/ward-escalation-calls.test.ts
  tests: tests/ward-event-permissions.test.ts
  Reviewed source: src/components/ward-management/escalation/escalation-calls.ts:108; SHA256 adbc8473e48c6f72416a1f025111e9c49bd3d3a4c2e4203c5533427f6e737472
  Reviewed source: src/components/ward-management/ward-flow-review-ready-events.ts:58; SHA256 5cca0ed3af64cbb191c326720a629279f0faaaebecee685b026910c203e2668d
  Reviewed source: src/components/ward-management/ward-flow-reducer.ts:2173; SHA256 f2b68868ffebad1e491df08fe3920a7e6d5d08936c0d5cb89fa6fd7e5a92907d
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:616; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
- MARK_WARD_READY_FOR_NEXT — modelled; event roles: ward, coordinator
  Reviewed command model (9 Nov 2026): a ward says it is ready for its next patient, or cancels that; a fact for the coordinator, who still pulls by hand.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:622
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:2182
  Event/dispatch reference: src/components/ward-management/ward-flow-review-ready-events.ts:35
  Subject: One ward
  Before: readyForNextAt absent (or present, for cancel)
  After: Unit.readyForNextAt = now, or removed on cancel
  Scope: Ward for itself or coordinator (EVENT_ROLE); shared command scope checks the unit.
  payload: unitId; optional cancel
  payload: actingUnitId for ward; role and now
  guards: Ward acts only for itself
  guards: Unit must exist
  guards: Mark refused when closed to admissions or already marked; cancel refused when not marked
  effects: Coordinator Home shows the ward and the first on its wait list as a fact; nothing is pulled
  effects: A PULL_PATIENT into the ward clears the mark
  tests: tests/ward-psych-review-ready-next.test.ts
  tests: tests/ward-event-permissions.test.ts
  Reviewed source: src/components/ward-management/ward-flow-review-ready-events.ts:91; SHA256 5cca0ed3af64cbb191c326720a629279f0faaaebecee685b026910c203e2668d
  Reviewed source: src/components/ward-management/ward-flow-reducer.ts:2176; SHA256 f2b68868ffebad1e491df08fe3920a7e6d5d08936c0d5cb89fa6fd7e5a92907d
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:618; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
- RAISE_EXPECT_FLAG — diagram-reviewed; event roles: ward, coordinator, ed, community
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:623
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:2191
- FLAG_LEGAL_MISMATCH — diagram-reviewed; event roles: ward, coordinator
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:624
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:2213
- EVALUATE_LEAVE_BED_WARNINGS — diagram-reviewed; event roles: ward, coordinator
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:625
  Event/dispatch reference: src/components/ward-management/ward-flow-bed-events.ts:1167
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1729
- CONFIRM_MORNING_ROLLUP — diagram-reviewed; event roles: ward, bed_manager, coordinator
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:626
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:2238
- SEND_WARD_BUZZ — diagram-reviewed; event roles: coordinator, bed_manager
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:627
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:2269
- RECORD_REPATRIATION — diagram-reviewed; event roles: coordinator
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:629
  Event/dispatch reference: src/components/ward-management/ward-flow-record-events.ts:1455
  Event/dispatch reference: src/components/ward-management/ward-flow-record-stay-events.ts:683
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1847
- RECORD_HOME_SERVICE_RETURN — modelled; event roles: coordinator
  Reviewed command model: Fresh requested record, or request with agreed/not_yet_agreed/declined answer.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:631
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:2332
  Subject: One current stay's home-service return discussion
  Before: No request, a request without agreement, or an earlier recorded answer
  After: Fresh requested record, or request with agreed/not_yet_agreed/declined answer
  Scope: coordinator only; authenticated scope must permit the admission. A valid home site need not itself be the current admission site.
  payload: admissionId; step requested|answered; homeHospital required for request; answer required for answered; optional prerequisites from RETURN_PREREQUISITES and finite nextReviewAt; now; role.
  guards: Admission exists and is not departed; optional review date finite.
  guards: Request names a site in the current scenario. Answer requires an existing request and a listed answer.
  guards: Prerequisites are listed; a declined answer cannot carry agreed prerequisites.
  effects: Latest record per stay; fresh request clears earlier answer/prerequisites. Answer retains request and appends answer time/desk, with prerequisites unique in listed order.
  effects: Records a discussion only: does not book transport or a bed, raise a return movement or change the stay.
  tests: tests/ward-home-service-return.test.ts
  Reviewed source: src/components/ward-management/out-of-area/home-service-return.ts:151; SHA256 083af0648961802faf1410f7e8ce3c680e5967ab24b86e26dd613a1e035ec979
  Reviewed source: src/components/ward-management/ward-flow-reducer.ts:2326; SHA256 f2b68868ffebad1e491df08fe3920a7e6d5d08936c0d5cb89fa6fd7e5a92907d
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:625; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
  Reviewed source: src/components/ward-management/ward-access-state.ts:660; SHA256 a43d3cea4461a7cd1c68b17d4ad4a4b06dac34740b2864ff0833d4a5d4d2f1f5
- RECORD_OUT_OF_AREA_REASON — modelled; event roles: coordinator
  Reviewed command model: the coordinator records why a stay is out of area, from a fixed list.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:634
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:2339
  Subject: One current out-of-area stay
  Before: No reason recorded, or a different one
  After: The chosen reason with its time and role
  Scope: coordinator in the role table.
  payload: admissionId; reason (OUT_OF_AREA_REASONS); now; role.
  guards: The stay exists, is in a bed and is out of area.
  guards: The reason is on the list.
  guards: The reason differs from the one recorded.
  effects: Sets outOfAreaReason on the stay; the weekly report splits out of area bed days by it.
  tests: tests/ward-out-of-area-reason.test.ts
  Reviewed source: src/components/ward-management/ward-flow-reducer.ts:2338; SHA256 f2b68868ffebad1e491df08fe3920a7e6d5d08936c0d5cb89fa6fd7e5a92907d
  Reviewed source: src/components/ward-management/out-of-area/out-of-area-reason.ts:46; SHA256 a32c401a8f1949cc6c4ce0f38b98f542a374621a32a309349940d10aecb2d130
- FLAG_RETURN_EARLY — modelled; event roles: coordinator
  Reviewed command model: the coordinator flags an out-of-area stay as ready to return early to a home hospital.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:635
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:2337
  Subject: One current out-of-area stay
  Before: No early-return flag on the stay
  After: An early-return flag naming the home hospital, time and role
  Scope: coordinator in the role table.
  payload: admissionId; homeHospital (listed site code); now; role.
  guards: The stay exists and has not departed.
  guards: homeHospital is a listed site.
  guards: The stay is not already flagged.
  effects: Appends a returnEarlyFlags record; the home ward site, community and officer desks see an alert while the stay is current.
  tests: tests/ward-return-early.test.ts
  Reviewed source: src/components/ward-management/ward-flow-reducer.ts:2331; SHA256 f2b68868ffebad1e491df08fe3920a7e6d5d08936c0d5cb89fa6fd7e5a92907d
  Reviewed source: src/components/ward-management/out-of-area/return-early.ts:70; SHA256 28c9ec25e8d1fc5808db7af91d11f76ce64b235c292fdddfa60d1423ac2eedb3
- RECORD_DIRECTORY_CHECK — modelled; event roles: coordinator, bed_manager, ward, ed, community, officer
  Reviewed command model: Latest {entryId, at, by} check for that identifier.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:637
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:2334
  Subject: An on-call directory entry identifier
  Before: Seeded check metadata or a previously recorded check
  After: Latest {entryId, at, by} check for that identifier
  Scope: coordinator, bed_manager, ward, ed, community or officer. This reducer validates identifier shape, not membership in the seeded directory; authenticated access remains separate.
  payload: entryId matching the 1â€“80 character slug pattern; now; role.
  guards: entryId must be a string matching the directory-entry slug grammar.
  effects: Replaces the latest check for the same identifier while retaining checks for other identifiers; audit records successive checks.
  effects: Does not change the directory's phone/contact data or verify it against an external service.
  tests: tests/ward-on-call-checks.test.ts
  Reviewed source: src/components/ward-management/on-call/on-call-checks.ts:40; SHA256 4c75385ac14339cbc7d98efc18af52257bb6ae185011b80e244fcf21f6d68e9d
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:629; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
  Reviewed source: src/components/ward-management/ward-access-state.ts:660; SHA256 a43d3cea4461a7cd1c68b17d4ad4a4b06dac34740b2864ff0833d4a5d4d2f1f5
  Reviewed source: src/components/ward-management/ward-flow-reducer.ts:2328; SHA256 f2b68868ffebad1e491df08fe3920a7e6d5d08936c0d5cb89fa6fd7e5a92907d
- RECORD_HANDOVER_SIGN_OFF — diagram-reviewed; event roles: coordinator, ward
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:640
  Event/dispatch reference: src/components/ward-management/ward-flow-record-events.ts:1454
  Event/dispatch reference: src/components/ward-management/ward-flow-record-stay-events.ts:656
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1846
- RECORD_SITE_HANDOVER_SIGN_OFF — modelled; event roles: bed_manager, coordinator
  Reviewed command model: Site sign-off with a snapshot of unsigned wards and unanswered bed calls.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:644
  Event/dispatch reference: src/components/ward-management/site-sign-off/site-handover-sign-off-reducer.ts:29
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:2342
  Subject: One site and upcoming shift handover
  Before: No sign-off for this site/shift
  After: Site sign-off with a snapshot of unsigned wards and unanswered bed calls
  Scope: bed_manager for its own site or whole-network coordinator. A service coordinator is refused by authenticated command scope; signing does not sign any ward's sheet.
  payload: siteCode; integer finite shiftAt at a configured shift start; now; role.
  guards: Site has at least one ward.
  guards: shiftAt is the next handover in the one-shift sign-off window.
  guards: Site/shift has not already been signed. Open checks do not block signing.
  effects: Appends siteHandoverSignOffs with at/by/siteCode/shiftAt and reducer-derived unsignedUnitIds/unansweredBedCallIds.
  effects: Leaves ward sign-offs and bed calls open and unchanged. Creates the site-specific step Undo.
  tests: tests/ward-site-handover-sign-off.test.ts
  tests: tests/ward-handover-site-sign-off.dom.test.tsx
  Reviewed source: src/components/ward-management/site-sign-off/site-handover-sign-off-reducer.ts:26; SHA256 001affabd1002edefb18ccdfc7d14f51937fb3a3cc1715502ab62641ed2d8861
  Reviewed source: src/components/ward-management/site-sign-off/site-handover-sign-off.ts:81; SHA256 d08657cf1cbf933b2d29f8b9dbf8c7c7f84882468ea902dad6f37a09dc8aa1a1
  Reviewed source: src/components/ward-management/ward-access-state.ts:691; SHA256 a43d3cea4461a7cd1c68b17d4ad4a4b06dac34740b2864ff0833d4a5d4d2f1f5
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:638; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
- RECORD_TRIAGE_SIGNED — modelled; event roles: ed, community, ward, coordinator
  Reviewed command model (7 Nov 2026): a clinician signs a mental health triage and risk assessment (SMHMR900 and SMHMR905) for one person; closed-list codes only, never typed text.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:648
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:2353
  Subject: One person on this workspace
  Before: No signed triage, or earlier signed triages, on the person
  After: One more signed triage record on the person: time, desk role and closed-list codes
  Scope: ed, community, ward and coordinator in the role table, the same desks as RAISE_REFERRAL; a shared desk is sent a record only with a person it is sent.
  payload: patientId; now; role; urgency (A to G); outcome (listed); legal (listed code); review (listed code); flags (RAMP factor keys marked present); problems and actions (webPSOLIS list codes, in the order chosen); venue and referralType (webPSOLIS list code or null).
  guards: The person exists on this workspace.
  guards: Urgency is one of A to G.
  guards: Outcome, legal status and review are each from their fixed lists.
  guards: Every flag is a RAMP factor key; unknown fields are dropped.
  guards: Problems and actions are arrays of at most 60 codes from their webPSOLIS lists (kept once each, in the order chosen); venue and referral type are null or a code from their list. Typed text is refused.
  effects: Appends a triages record (codes only); the patient record's Now tab lists it. No Undo: it is a signed record. Typed text (assessment, mental state, formulation, plan) stays in the form and is never in the event.
  tests: tests/ward-triage-signed.test.ts
  tests: tests/ward-event-permissions.test.ts
  Reviewed source: src/components/ward-management/ward-flow-reducer.ts:2346; SHA256 f2b68868ffebad1e491df08fe3920a7e6d5d08936c0d5cb89fa6fd7e5a92907d
  Reviewed source: src/components/ward-management/triage/triage-signed-reducer.ts:56; SHA256 3b8f159dbb5d510135bfb978732370e2e85a87ff636a1034357c21d9f113f235
  Reviewed source: src/components/ward-management/ward-access-state.ts:321; SHA256 a43d3cea4461a7cd1c68b17d4ad4a4b06dac34740b2864ff0833d4a5d4d2f1f5
- REQUEST_WARD_STAFF — modelled; event roles: ward, coordinator, bed_manager
  Source-reviewed command model: one open staff request per ward per shift, added or updated in place.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:652
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:2344
  Subject: A ward's staff request for this shift or next shift
  Before: Known ward; no open request for that ward and shift, or one to update
  After: staffRequests holds one open request for the ward and shift with count and ordered reasons, or the event is refused when This shift has already ended
  Scope: Ward, coordinator or site bed manager in EVENT_ROLE; a ward acts only for its own ward (actingUnitId must equal unitId). Executive changes nothing (D-80). Shared authenticated command scope additionally checks the permitted place and stored record; EVENT_ROLE alone is not place authority.
  payload: unitId; shift this or next; count 1, 2, 3 or 4 or more
  payload: reasons: one or more distinct items from STAFF_REQUEST_REASONS; actingUnitId for ward callers; role and now
  payload: optional shiftStartAt: the start of the shift the person chose; kept only when it is that shift's start at now or 5 minutes earlier, otherwise the shift at now is used, except that a This-shift choice naming a shift that has already ended is refused (below)
  guards: Known unit; shift and count from their lists
  guards: Reject empty, duplicate or unlisted reasons, and a ward naming another ward
  guards: Reject a This-shift request whose chosen shift has already ended (D-158), however long after the shift change the save arrives (#1633, #1636): an ended chosen shift is refused before the shift at now could replace it; a Next-shift request that lands just after the shift changes, or a This-shift request with no chosen start, is still kept
  effects: Appends a record, or updates count, reasons and updatedAt on the open one; never names a patient
  effects: Does not change beds, placement, movements or any patient stage
  tests: tests/ward-staff-requests.test.ts
  Reviewed source: src/components/ward-management/ward-flow-reducer.ts:2336; SHA256 f2b68868ffebad1e491df08fe3920a7e6d5d08936c0d5cb89fa6fd7e5a92907d
  Reviewed source: src/components/ward-management/staffing/staff-requests.ts:168; SHA256 923dd466b18d25626d70f013bd046c4c63a35369b13dc732bdb173be61164d4a
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:648; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
- CLOSE_WARD_STAFF_REQUEST — modelled; event roles: ward, coordinator, bed_manager
  Source-reviewed command model: an open staff request closed as arranged, not available or withdrawn.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:653
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:2345
  Subject: An open staff request on a ward
  Before: Request exists on the named ward and is still open
  After: Request carries closedAt, closedBy and outcome
  Scope: Ward, coordinator or site bed manager in EVENT_ROLE; a ward acts only for its own ward (actingUnitId must equal unitId). Executive changes nothing (D-80). Shared authenticated command scope additionally checks the permitted place and stored record; EVENT_ROLE alone is not place authority. A ward may only withdraw; the coordinator or bed manager records any other outcome.
  payload: requestId and unitId; outcome from STAFF_REQUEST_OUTCOMES
  payload: actingUnitId for ward callers; role and now
  guards: Request found on that ward and open; outcome listed
  guards: Reject a ward recording an outcome other than withdrawn
  effects: Closes the one record; open lists and alerts drop it
  effects: Does not change beds, placement, movements or any patient stage
  tests: tests/ward-staff-requests.test.ts
  Reviewed source: src/components/ward-management/ward-flow-reducer.ts:2337; SHA256 f2b68868ffebad1e491df08fe3920a7e6d5d08936c0d5cb89fa6fd7e5a92907d
  Reviewed source: src/components/ward-management/staffing/staff-requests.ts:222; SHA256 923dd466b18d25626d70f013bd046c4c63a35369b13dc732bdb173be61164d4a
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:658; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
- SET_SITE_FEATURE_SWITCH — modelled; event roles: coordinator
  Source-reviewed command model: one listed feature switched off, or back on, at one site (Batch 4 item 20, D-135; access admin by D-142).
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:658
  Event/dispatch reference: src/components/ward-management/ward-flow-pilot-control-events.ts:62
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:2347
  Subject: A site's switched-off features
  Before: A site with wards in this workspace; the listed feature is on there (to switch off) or off there (to switch back on)
  After: siteFeatureSwitches holds one record per site and feature switched off (site code, feature, time, and by: the role, or admin when the access admin switched it); switching back on removes it
  Scope: Coordinator only in EVENT_ROLE. The shared server admits the statewide coordinator and, by D-142 (Josh, 11 Nov 2026, amending D-80 for this one action), the statewide access admin, which sends it under the coordinator role (SITE_FEATURE_SWITCH_ROLE) from Features at this site on its Access tab (mayChangeSiteFeatures via siteFeatureSwitchRefusal). Every other desk, a service coordinator or service admin included, is refused; the executive changes nothing (D-80).
  payload: siteCode; feature from SITE_SWITCHABLE_FEATURES; off true or false
  payload: role and now; byAccessAdmin, which the shared server sets or clears from the desk's membership (deskCommand), never the browser
  guards: Refuse a protected feature by name (SITE_PROTECTED_FEATURES: safety notices, legal times, ruling guards, role access, AWOL bed hold review, ward closure, demo reset) and any feature off the allow-list
  guards: Refuse a missing off/on, a site with no wards, switching off a feature already off and switching on one not off
  effects: Adds or removes the one record; every desk at that site reads the feature as off and no other site changes
  effects: Does not change beds, placement, movements, confirmations or any patient stage; dispatched from the access admin's Features at this site card (settings/site-features-card.tsx, D-142), which offers an undo
  tests: tests/ward-pilot-control.test.ts
  tests: tests/ward-ruling-guardrails.test.ts
  tests: tests/ward-event-permissions.test.ts
  tests: tests/ward-site-features-card.dom.test.tsx
  Reviewed source: src/components/ward-management/ward-flow-pilot-control-events.ts:62; SHA256 286595107873551ac5bde8bd5a8b2d6dddecc98045e7afa33770cf4f55ba3361
  Reviewed source: src/components/ward-management/ward-flow-reducer.ts:2341; SHA256 f2b68868ffebad1e491df08fe3920a7e6d5d08936c0d5cb89fa6fd7e5a92907d
  Reviewed source: src/components/ward-management/ward-site-feature-switches.ts:102; SHA256 efb478281ff75eea1474b4ba92703e87f1bbff1c7ea67a6e150d7927c5c83cae
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:653; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
- RECORD_DOWNTIME_PACK_PRINTED — modelled; event roles: coordinator, bed_manager, ward, ed
  Source-reviewed command model: when each ward's downtime pack was printed or saved as a PDF, never the pack itself (Batch 4 item 24, D-135).
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:660
  Event/dispatch reference: src/components/ward-management/ward-flow-pilot-control-events.ts:64
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:2348
  Subject: Each ward's downtime pack print times
  Before: Every ward named is in this workspace
  After: downtimePackPrints holds one record (ward, time, role) per ward on the pack, keeping the newest 12 per ward
  Scope: Coordinator, site bed manager, ward or ED in EVENT_ROLE; dispatched from the downtime pack's print hook. Shared authenticated command scope additionally requires every named ward to be inside the desk's place; EVENT_ROLE alone is not place authority. Executive and access admin change nothing (D-80).
  payload: unitIds: the wards on the printed pack, ids only, each once
  payload: role and now (the time the print window opened)
  guards: Refuse an empty or repeated ward list
  guards: Refuse a ward not in this workspace; a second print of the same wards in the same minute records nothing new
  effects: Appends print times only; the pack content stays in the tab and leaves only as paper or a saved file (D-18, D-72 item 2); the coordinator's old packs band and the ward screen's pack printed line read the times (D-142)
  effects: A pack is listed as old after PACK_OLD_AFTER_MINUTES (24 hours, D-135); does not change beds, confirmations, movements or any patient stage
  tests: tests/ward-pilot-control.test.ts
  tests: tests/ward-downtime-pack-device-storage.dom.test.tsx
  tests: tests/ward-event-permissions.test.ts
  tests: tests/ward-outage-catch-up-screens.dom.test.tsx
  Reviewed source: src/components/ward-management/ward-flow-pilot-control-events.ts:64; SHA256 286595107873551ac5bde8bd5a8b2d6dddecc98045e7afa33770cf4f55ba3361
  Reviewed source: src/components/ward-management/ward-flow-reducer.ts:2342; SHA256 f2b68868ffebad1e491df08fe3920a7e6d5d08936c0d5cb89fa6fd7e5a92907d
  Reviewed source: src/components/ward-management/ward-downtime-pack-prints.ts:49; SHA256 ccab624e7b53df23c03ff4dd33a63c0ddf9f5c4f2a107fcd2bfe3be914ffde2a
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:655; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
- RECORD_OUTAGE_WINDOW — modelled; event roles: coordinator
  Source-reviewed command model: a coordinator types the outage window, starting the catch-up prompt; nothing is guessed (Batch 4 item 25, D-135).
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:662
  Event/dispatch reference: src/components/ward-management/ward-flow-pilot-control-events.ts:66
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:2349
  Subject: The workspace's recorded outage windows
  Before: Both times typed; the window is not already recorded
  After: outageWindows holds a new OUT-n record (from, to, recordedAt, role); the most recently recorded window is the active one, so a correction replaces the earlier entry; a ward is caught up only once it confirms Beds still correct itself at or after the outage ended and answers all four paper checks (RECORD_OUTAGE_ENTRIES) (CapacityFigure.wardConfirmedAt keeps that confirm when another desk confirms later)
  Scope: Coordinator only in EVENT_ROLE, and on the shared server the statewide coordinator only: the record is network-wide, so commandRefusal refuses a service coordinator (D-142 review follow-up, 11 Nov 2026). The ward confirms with the existing CONFIRM_CAPACITY rather than recording the outage. Executive and access admin change nothing (D-80).
  payload: from and to: whole times typed by the coordinator, never pre-filled
  payload: role and now
  guards: Refuse a missing or non-whole time, an end not after the start and an end later than now
  guards: Refuse a window with the same start and end as one already recorded
  effects: Appends the record only; nothing is read from the device or carried over from before the outage
  effects: Does not change any bed figure, confirmation, stay or movement; dispatched from the coordinator's Record an outage form on the downtime pack (reports/downtime-pack-record-outage.tsx, D-142); each ward's catch-up card, its bed tags and Home's catch-up card then read it
  tests: tests/ward-pilot-control.test.ts
  tests: tests/ward-event-permissions.test.ts
  tests: tests/ward-outage-catch-up-screens.dom.test.tsx
  Reviewed source: src/components/ward-management/ward-flow-pilot-control-events.ts:66; SHA256 286595107873551ac5bde8bd5a8b2d6dddecc98045e7afa33770cf4f55ba3361
  Reviewed source: src/components/ward-management/ward-flow-reducer.ts:2343; SHA256 f2b68868ffebad1e491df08fe3920a7e6d5d08936c0d5cb89fa6fd7e5a92907d
  Reviewed source: src/components/ward-management/ward-outage-catch-up.ts:78; SHA256 a574115ace3c0cc5ab55a159fc45021bc4af8414816939cc466de9be32223564
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:657; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
- RECORD_OUTAGE_ENTRIES — modelled; event roles: ward
  Source-reviewed command model (Card 19, R2-50-02): a ward answers Entered or None for each kind of paper change after an outage; nothing is guessed.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:664
  Event/dispatch reference: src/components/ward-management/ward-flow-pilot-control-events.ts:68
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:2350
  Subject: One ward's answer for admissions, discharges, moves or bed changes
  Before: An outage is recorded
  After: outageEntries holds the newest answer for that ward and item (answer, time, role); it counts only when given at or after the outage ended
  Scope: Ward only in EVENT_ROLE, for its own ward
  payload: unitId and actingUnitId (the same ward); item and answer from fixed lists
  payload: role and now
  guards: Refuse another ward, an unlisted item or answer, and an answer with no outage recorded
  effects: Records the answer only; no bed figure, confirmation, stay or movement changes
  effects: With all four answered and its own Beds still correct, the ward is caught up
  tests: tests/ward-pilot-control.test.ts
  tests: tests/ward-event-permissions.test.ts
  tests: tests/ward-outage-catch-up-screens.dom.test.tsx
  Reviewed source: src/components/ward-management/ward-flow-pilot-control-events.ts:68; SHA256 286595107873551ac5bde8bd5a8b2d6dddecc98045e7afa33770cf4f55ba3361
  Reviewed source: src/components/ward-management/ward-flow-reducer.ts:2346; SHA256 f2b68868ffebad1e491df08fe3920a7e6d5d08936c0d5cb89fa6fd7e5a92907d
  Reviewed source: src/components/ward-management/ward-outage-catch-up.ts:104; SHA256 a574115ace3c0cc5ab55a159fc45021bc4af8414816939cc466de9be32223564
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:663; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
- HAND_OVER_ITEM — modelled; event roles: coordinator, ward, ed, community
  Reviewed command model: a pending hand-over of one open item, owner unchanged.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:668
  Event/dispatch reference: src/components/ward-management/handover-work-events.ts:68
  Event/dispatch reference: src/components/ward-management/handover-work-reducer.ts:121
  Subject: One open item this desk owns: a referral it handles, a bed meeting chase or a carer callback
  Before: The item is open and owned by the sending desk
  After: A pending hand-over to another desk; the item's owner is unchanged until it is accepted
  Scope: coordinator, ward, ed or community. Only the desk that owns the item (a ward names its own ward) may hand it on; record ids are checked by authenticated command scope.
  payload: item (referral id, chase action kind with movement or stay id, or callback id), rebuilt from checked fields; toRole; actingUnitId for a ward; now; role.
  guards: The item names one of the three kinds and is still open.
  guards: The sender is the item's owner.
  guards: The receiving role is one the item's record can be owned by, not its owner now; a ward only as the item's own ward.
  effects: Appends handedItems with a reducer-minted HI-N id, the item, from and to desks and handedAt.
  effects: Changes no owner, referral, chase or callback. A later hand-over of the same item replaces a pending one.
  tests: tests/ward-handover-own-work.test.ts
  tests: tests/ward-event-permissions.test.ts
  Reviewed source: src/components/ward-management/handover-work-reducer.ts:121; SHA256 583cb8205a2515ac501aeeb6ce787256b46cb4d9fb4565b6db3de18e9dd4887e
  Reviewed source: src/components/ward-management/handover-work-model.ts:158; SHA256 047a949304a510069bb3675c5cf292fa4b0dae24dbf098c3e3ecc6b497a3f20e
  Reviewed source: src/components/ward-management/handover-work-events.ts:70; SHA256 822cf66f714f89453b9c377faffdc8906a7544022bf30c895c34c144334b1241
- ACCEPT_HANDED_ITEM — modelled; event roles: coordinator, ward, ed, community
  Reviewed command model: the receiving desk accepts, moving the owner on the item's own record.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:669
  Event/dispatch reference: src/components/ward-management/handover-work-events.ts:80
  Event/dispatch reference: src/components/ward-management/handover-work-reducer.ts:138
  Subject: One pending hand-over
  Before: A pending hand-over whose item is still open and still owned by the sender
  After: The hand-over accepted; the item's owner is the receiving desk on its own record
  Scope: coordinator, ward, ed or community; only the desk named as the receiver.
  payload: handedItemId (HI-N); actingUnitId for a ward; now; role.
  guards: The hand-over exists, is not accepted and is the latest for its item.
  guards: The item is still open and its owner is still the sender, so a lapsed hand-over moves nothing.
  guards: The accepting desk is the named receiver.
  effects: Referral: appends an ownerHistory entry. Chase: moves the open action's owner (and ward). Callback: moves its owner.
  effects: Stamps acceptedAt on the hand-over.
  tests: tests/ward-handover-own-work.test.ts
  tests: tests/ward-event-permissions.test.ts
  Reviewed source: src/components/ward-management/handover-work-reducer.ts:138; SHA256 583cb8205a2515ac501aeeb6ce787256b46cb4d9fb4565b6db3de18e9dd4887e
  Reviewed source: src/components/ward-management/handover-work-model.ts:174; SHA256 047a949304a510069bb3675c5cf292fa4b0dae24dbf098c3e3ecc6b497a3f20e
- RECORD_CARER_CALLBACK — modelled; event roles: ward, coordinator
  Reviewed command model: a carer wants a call back, best after a typed time; no name or number held.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:672
  Event/dispatch reference: src/components/ward-management/handover-work-events.ts:88
  Event/dispatch reference: src/components/ward-management/handover-work-reducer.ts:154
  Subject: One current stay or open bed request
  Before: No open carer callback for this person, or one with an earlier time
  After: One open carer callback with bestAfter, owned by the recording desk
  Scope: ward for its own patients, or the coordinator.
  payload: admissionId or movementId (exactly one); bestAfter instant; actingUnitId for a ward; now; role. No typed text field.
  guards: Exactly one subject, a current stay or an open bed request.
  guards: A ward names the subject's own ward.
  guards: bestAfter is a whole instant from now to the same time tomorrow.
  effects: Appends carerCallbacks with a reducer-minted CB-N id, the subject's ward, times and owner desk; asking again moves an open callback's time.
  tests: tests/ward-handover-own-work.test.ts
  tests: tests/ward-event-permissions.test.ts
  Reviewed source: src/components/ward-management/handover-work-reducer.ts:154; SHA256 583cb8205a2515ac501aeeb6ce787256b46cb4d9fb4565b6db3de18e9dd4887e
  Reviewed source: src/components/ward-management/handover-work-events.ts:90; SHA256 822cf66f714f89453b9c377faffdc8906a7544022bf30c895c34c144334b1241
- MARK_CARER_CALLBACK_MADE — modelled; event roles: ward, coordinator
  Reviewed command model: the call back was made, which clears it from promises due.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:673
  Event/dispatch reference: src/components/ward-management/handover-work-events.ts:99
  Event/dispatch reference: src/components/ward-management/handover-work-reducer.ts:203
  Subject: One open carer callback
  Before: An open carer callback
  After: The callback ticked off with madeAt and madeBy
  Scope: ward for its own patients, or the coordinator.
  payload: callbackId (CB-N); actingUnitId for a ward; now; role.
  guards: The callback exists and is not already made.
  guards: A ward names the callback's own ward.
  effects: Stamps madeAt and madeBy. A pending hand-over of it lapses.
  tests: tests/ward-handover-own-work.test.ts
  tests: tests/ward-event-permissions.test.ts
  Reviewed source: src/components/ward-management/handover-work-reducer.ts:203; SHA256 583cb8205a2515ac501aeeb6ce787256b46cb4d9fb4565b6db3de18e9dd4887e
  Reviewed source: src/components/ward-management/handover-work-model.ts:79; SHA256 047a949304a510069bb3675c5cf292fa4b0dae24dbf098c3e3ecc6b497a3f20e
- RECORD_CLINICAL_CONTACT — diagram-reviewed; event roles: community, coordinator
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:677
  Event/dispatch reference: src/components/ward-management/ward-flow-record-events.ts:1456
  Event/dispatch reference: src/components/ward-management/ward-flow-record-stay-events.ts:886
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1848
- DISPATCH_BROADCAST_ALERT — diagram-reviewed; event roles: coordinator, bed_manager
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:681
  Event/dispatch reference: src/components/ward-management/alerts/ward-broadcast-reducer.ts:67
  Event/dispatch reference: src/components/ward-management/ward-flow-broadcast-events.ts:14
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:2294
- ACKNOWLEDGE_BROADCAST_ALERT — diagram-reviewed; event roles: coordinator, ward, ed, officer, community, bed_manager
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:682
  Event/dispatch reference: src/components/ward-management/alerts/ward-broadcast-reducer.ts:182
  Event/dispatch reference: src/components/ward-management/ward-flow-broadcast-events.ts:37
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:2295
- STAND_DOWN_BROADCAST_ALERT — diagram-reviewed; event roles: coordinator, bed_manager
  Diagram action notes reviewed against the recorded source revision. Source digests detect subsequent edits; this is not runtime acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:683
  Event/dispatch reference: src/components/ward-management/alerts/ward-broadcast-reducer.ts:229
  Event/dispatch reference: src/components/ward-management/ward-flow-broadcast-events.ts:45
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:2296
- EXTEND_BROADCAST_ALERT — modelled; event roles: coordinator, bed_manager
  Reviewed command model: Same active alert with expiry and duration each extended by the fixed default.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:684
  Event/dispatch reference: src/components/ward-management/alerts/ward-broadcast-reducer.ts:259
  Event/dispatch reference: src/components/ward-management/ward-flow-broadcast-events.ts:56
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:2297
  Subject: An active broadcast alert
  Before: Active alert with current expiry/duration
  After: Same active alert with expiry and duration each extended by the fixed default
  Scope: coordinator or bed_manager. A scoped actor must control every recipient of the existing alert, not merely see one recipient.
  payload: alertId; now; role. Added duration is DEFAULT_BROADCAST_EXTENSION_MINUTES, not client text or a client-selected number.
  guards: Alert exists and is active at now; stood-down or expired alerts cannot be revived by extension.
  effects: Adds 30 minutes (current default) to stored durationMinutes and to existing expiresAt; preserves recipients, replies and acknowledgements.
  tests: tests/ward-top25-broadcast-extend.dom.test.tsx
  Reviewed source: src/components/ward-management/alerts/ward-broadcast-reducer.ts:259; SHA256 2eaaefceea0ae9e91f44b4d91cf590a4ac812b79b48bdca3c08487c1348a28e4
  Reviewed source: src/components/ward-management/alerts/ward-broadcast-reducer.ts:492; SHA256 2eaaefceea0ae9e91f44b4d91cf590a4ac812b79b48bdca3c08487c1348a28e4
  Reviewed source: src/components/ward-management/ward-flow-events.ts:2655; SHA256 a38e527f5bfac64781728fd90f6ef392003f01f33942ab71cd12b80663caf8a1
  Reviewed source: src/components/ward-management/ward-access-state.ts:738; SHA256 a43d3cea4461a7cd1c68b17d4ad4a4b06dac34740b2864ff0833d4a5d4d2f1f5
- ADD_BROADCAST_ALERT_UNITS — modelled; event roles: coordinator, bed_manager
  Reviewed command model: Existing recipients plus new unique named desks.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:685
  Event/dispatch reference: src/components/ward-management/alerts/ward-broadcast-reducer.ts:274
  Event/dispatch reference: src/components/ward-management/ward-flow-broadcast-events.ts:66
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:2298
  Subject: An active directive or bed call's recipients
  Before: Existing recipient scope/list
  After: Existing recipients plus new unique named desks
  Scope: coordinator or bed_manager. Authenticated scope must cover the existing alert's full recipient set and every newly added desk.
  payload: alertId; non-empty unitIds array naming real desks; now; role.
  guards: Alert exists and is active; Pull now cannot add recipients.
  guards: Bed calls accept real wards only; directives may also name real ED desks.
  guards: At least one named desk has not already been asked.
  effects: Resolves previous scope into an explicit targetUnitIds list, appends only new ids and recomputes targetScopeLabel.
  effects: Does not reset expiry or clear previous replies/acknowledgements.
  tests: tests/ward-broadcast-add-units.test.ts
  Reviewed source: src/components/ward-management/alerts/ward-broadcast-reducer.ts:274; SHA256 2eaaefceea0ae9e91f44b4d91cf590a4ac812b79b48bdca3c08487c1348a28e4
  Reviewed source: src/components/ward-management/ward-flow-events.ts:2654; SHA256 a38e527f5bfac64781728fd90f6ef392003f01f33942ab71cd12b80663caf8a1
  Reviewed source: src/components/ward-management/ward-access-state.ts:738; SHA256 a43d3cea4461a7cd1c68b17d4ad4a4b06dac34740b2864ff0833d4a5d4d2f1f5
- RAISE_PULL_NOW — modelled; event roles: coordinator
  Reviewed command model: Same movement plus active Pull now addressed to the relevant wards.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:689
  Event/dispatch reference: src/components/ward-management/alerts/ward-broadcast-reducer.ts:324
  Event/dispatch reference: src/components/ward-management/ward-flow-broadcast-events.ts:77
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:2299
  Subject: A waiting movement and a new patient-specific broadcast
  Before: Waiting open movement with wards considering/accepting it, no live Pull now
  After: Same movement plus active Pull now addressed to the relevant wards
  Scope: coordinator only; authenticated scope must permit the movement and every ward selected by pullNowWards.
  payload: movementId; now; role. Recipients, text, severity, deadlines and id are generated from state/constants.
  guards: Movement exists, is open and in PULL_NOW_LIVE_STAGES.
  guards: No currently live still-applicable Pull now exists for this movement.
  guards: At least one real relevant ward can be asked.
  effects: Prepends an active critical pull_now alert, increments broadcastSequence and records answerBy/expiry and movement stage-change count at dispatch.
  effects: Recipients are accepting ward, else real referred wards. Does not itself pull a bed, move the patient or change movement stage.
  effects: The alert reads overdue only once the clock is strictly past answerBy with no asked ward answered (the one clock rule, audit L2); it then raises a pull_now_overdue Act now row until a ward answers, the bed is pulled or the alert is stood down (M2, D-210).
  tests: tests/ward-global-alerts.test.ts
  Reviewed source: src/components/ward-management/alerts/ward-broadcast-reducer.ts:324; SHA256 2eaaefceea0ae9e91f44b4d91cf590a4ac812b79b48bdca3c08487c1348a28e4
  Reviewed source: src/components/ward-management/alerts/ward-broadcast-model.ts:318; SHA256 5892b1aff7c340c5147cb60790b6899f49f6aaf4329a44dfb67e96ce3383a9f3
  Reviewed source: src/components/ward-management/ward-flow-broadcast-events.ts:77; SHA256 eb5292d8e8ace859266688d802ac77799f3524720031f4021c30dece279c9f90
  Reviewed source: src/components/ward-management/ward-access-state.ts:738; SHA256 a43d3cea4461a7cd1c68b17d4ad4a4b06dac34740b2864ff0833d4a5d4d2f1f5
- REPLY_BROADCAST_ALERT — modelled; event roles: ward, bed_manager, coordinator
  Reviewed command model: Reply appended; desk also acknowledged.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:691
  Event/dispatch reference: src/components/ward-management/alerts/ward-broadcast-reducer.ts:379
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:2300
  Subject: One desk's answer to a bed call or Pull now
  Before: Active applicable alert with no answer or a different latest answer for this desk
  After: Reply appended; desk also acknowledged
  Scope: ward, bed_manager or coordinator, with authenticated place/record scope. A bed call accepts wards only; Pull now accepts only its target wards.
  payload: alertId; real unitId; answer from this alert kind's fixed list; optional beds, readyAt or reason as required by answer; now; role.
  guards: Alert exists and is active; Pull now's movement must still be waiting; directives use acknowledgement instead.
  guards: Unit is real and included when recipients are explicit; answer belongs to kind-specific list.
  guards: can_take needs whole beds in 1..BED_CALL_MAX_BEDS; after_discharge/bed_ready_at needs finite future readyAt within the configured horizon; Pull now cannot needs a listed decline reason.
  guards: An identical latest answer is refused.
  effects: Appends reply {unitId,answer,at,role,...conditional detail}; adds desk to acknowledgedUnits once.
  effects: Answers are reported capacity statements, not bed allocation or automatic movement transitions.
  tests: tests/ward-global-alerts.test.ts
  tests: tests/ward-broadcast-audience-bed-call-wards.test.ts
  Reviewed source: src/components/ward-management/alerts/ward-broadcast-reducer.ts:379; SHA256 2eaaefceea0ae9e91f44b4d91cf590a4ac812b79b48bdca3c08487c1348a28e4
  Reviewed source: src/components/ward-management/ward-flow-events.ts:2611; SHA256 a38e527f5bfac64781728fd90f6ef392003f01f33942ab71cd12b80663caf8a1
  Reviewed source: src/components/ward-management/ward-access-state.ts:660; SHA256 a43d3cea4461a7cd1c68b17d4ad4a4b06dac34740b2864ff0833d4a5d4d2f1f5
- BOOK_PLANNED_ADMISSION — modelled; event roles: coordinator, bed_manager, ward
  Reviewed command model: New PA-* record in booked state, holding no bed.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:694
  Event/dispatch reference: src/components/ward-management/capacity/planned-admissions-reducer.ts:89
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:2306
  Subject: A future planned admission
  Before: No booking for this linked patient, or an initials-only booking to create
  After: New PA-* record in booked state, holding no bed
  Scope: coordinator, bed_manager or ward; ward may book its own ward only. Authenticated place/record scope additionally applies.
  payload: Exactly one of patientId or initials; sex; ageBand; reason; unitId; expectedArrivalAt; expectedStayDays; legalStatus; now/role. Optional gender, overrideReason, actingUnitId. Linked patient requires calendarDate for age validation.
  guards: Finite now and arrival, listed reason/legal status/gender and bounded whole expectedStayDays; destination unit exists.
  guards: Arrival must fall within the configured booking window; a newly chosen arrival cannot be in the past.
  guards: Ward caller must name its actingUnitId and all affected wards must be that unit.
  guards: Admission authorisation gate needs a listed override reason when applicable; other placement gates are rechecked on conversion.
  guards: Ward must be open to new admissions. Sex and ageBand are listed.
  guards: Linked patient exists, has no occupied/pulled bed or existing booked planned admission; recorded birth date matches cohort on arrival date. Initials-only requires 1â€“3 letters; the panel names digits and more than three letters separately, while blank initials get the generic "Initials are one to three letters." line; a direct event with neither patient nor initials is rejected by the patient-or-initials guard.
  effects: Appends a booked plan and increments plannedAdmissionSequence; linked gender comes from patient record, never event.
  effects: The same desk repeating an unchanged initials-only booking within two minutes keeps one plan. A different recorded gender creates a distinct plan.
  effects: Stores a required same-ward authorisation override. No bed count or admission changes until conversion; initials invoke the typed-text persistence boundary.
  tests: tests/ward-planned-admissions.test.ts
  tests: tests/ward-audit24-1-planned-booking-authorised.test.ts
  Reviewed source: src/components/ward-management/capacity/planned-admissions-reducer.ts:414; SHA256 1baf5a6d9ed9a4bac8710013099f8889a01a9e6376e40bc15458fce434a3b021
  Reviewed source: src/components/ward-management/capacity/planned-admissions-reducer.ts:352; SHA256 1baf5a6d9ed9a4bac8710013099f8889a01a9e6376e40bc15458fce434a3b021
  Reviewed source: src/components/ward-management/ward-flow-events.ts:2690; SHA256 a38e527f5bfac64781728fd90f6ef392003f01f33942ab71cd12b80663caf8a1
  Reviewed source: src/components/ward-management/ward-access-state.ts:660; SHA256 a43d3cea4461a7cd1c68b17d4ad4a4b06dac34740b2864ff0833d4a5d4d2f1f5
- CHANGE_PLANNED_ADMISSION — modelled; event roles: coordinator, bed_manager, ward
  Reviewed command model: Still booked, with revised fields, changedAt and incremented changeCount.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:695
  Event/dispatch reference: src/components/ward-management/capacity/planned-admissions-reducer.ts:529
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:2311
  Subject: An existing booked planned admission
  Before: booked plan with current ward/date/stay/reason/legal status/gender
  After: Still booked, with revised fields, changedAt and incremented changeCount
  Scope: coordinator, bed_manager or ward; a ward may change neither from nor to another ward. Authenticated record and destination scope also applies.
  payload: plannedAdmissionId; replacement reason/unitId/expectedArrivalAt/expectedStayDays/legalStatus; now/role. Optional gender, overrideReason, actingUnitId; calendarDate when a linked arrival changes calendar day.
  guards: Finite now and arrival, listed reason/legal status/gender and bounded whole expectedStayDays; destination unit exists.
  guards: Arrival must fall within the configured booking window; a newly chosen arrival cannot be in the past.
  guards: Ward caller must name its actingUnitId and all affected wards must be that unit.
  guards: Admission authorisation gate needs a listed override reason when applicable; other placement gates are rechecked on conversion.
  guards: Plan exists and remains booked.
  guards: Changing to a different closed ward refuses; an existing booking at a newly closed ward may remain there.
  guards: An overdue booking may retain its old arrival time while other fields change; moving a linked arrival date must still match its recorded cohort.
  guards: Authorisation override may persist for the same standing ward/gate; moving away drops an irrelevant override.
  effects: Replaces planning fields, records changedAt/count and record-derived linked gender. No bed is held or released.
  tests: tests/ward-planned-admissions.test.ts
  tests: tests/ward-audit24-1-planned-booking-authorised.test.ts
  Reviewed source: src/components/ward-management/capacity/planned-admissions-reducer.ts:524; SHA256 1baf5a6d9ed9a4bac8710013099f8889a01a9e6376e40bc15458fce434a3b021
  Reviewed source: src/components/ward-management/capacity/planned-admissions-reducer.ts:352; SHA256 1baf5a6d9ed9a4bac8710013099f8889a01a9e6376e40bc15458fce434a3b021
  Reviewed source: src/components/ward-management/ward-flow-events.ts:2685; SHA256 a38e527f5bfac64781728fd90f6ef392003f01f33942ab71cd12b80663caf8a1
  Reviewed source: src/components/ward-management/ward-access-state.ts:660; SHA256 a43d3cea4461a7cd1c68b17d4ad4a4b06dac34740b2864ff0833d4a5d4d2f1f5
- CANCEL_PLANNED_ADMISSION — modelled; event roles: coordinator, bed_manager, ward
  Reviewed command model: cancelled with cancel reason and time.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:696
  Event/dispatch reference: src/components/ward-management/capacity/planned-admissions-reducer.ts:612
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:2316
  Subject: One booked planned admission
  Before: booked
  After: cancelled with cancel reason and time
  Scope: coordinator, bed_manager or ward, with own-ward identity for ward and authenticated booking scope.
  payload: plannedAdmissionId; unitId equal to booking's ward; listed cancellation reason; finite now; role; actingUnitId when ward.
  guards: Booking exists and state is booked.
  guards: Reason is listed; unitId matches booking; ward scope matches; now finite.
  effects: Retains the booking record, changing state/cancelledAt/cancelReason.
  effects: No capacity refund occurs because booking held no bed. Cancelled plans no longer count as pending arrivals.
  effects: The step can be taken back by UNDO_RELEASE_STEP within the Undo window, filed against the booking.
  tests: tests/ward-planned-admissions.test.ts
  Reviewed source: src/components/ward-management/capacity/planned-admissions-reducer.ts:607; SHA256 1baf5a6d9ed9a4bac8710013099f8889a01a9e6376e40bc15458fce434a3b021
  Reviewed source: src/components/ward-management/ward-flow-events.ts:2685; SHA256 a38e527f5bfac64781728fd90f6ef392003f01f33942ab71cd12b80663caf8a1
  Reviewed source: src/components/ward-management/ward-access-state.ts:660; SHA256 a43d3cea4461a7cd1c68b17d4ad4a4b06dac34740b2864ff0833d4a5d4d2f1f5
- CONVERT_PLANNED_ADMISSION — modelled; event roles: ward, coordinator
  Reviewed command model: Plan arrived and linked to a new occupied admission.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:697
  Event/dispatch reference: src/components/ward-management/capacity/planned-admissions-reducer.ts:636
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:814
  Subject: A booked plan and its receiving ward
  Before: booked plan, no current linked bed/journey, ready eligible capacity
  After: Plan arrived and linked to a new occupied admission
  Scope: ward or coordinator only; ward must name its own booked ward. Authenticated booking/ward scope additionally applies.
  payload: plannedAdmissionId; unitId equal to booking's ward; finite now; role; actingUnitId for ward. Optional overrideReason from OVERRIDE_REASONS when the ward's bed count is old (D-223).
  guards: Plan exists and is booked; unit matches and is open. Linked patient has neither another held/occupied bed nor an open movement.
  guards: A Ready bed exists (pulledBedAvailability, counting live pulled admissions) and, when beds are pending preparation, more Ready beds than pending ones. Secure request requires a free locked bed. Other journeys' pending numbered reservations at the ward come off Ready and off the free locked and open counts first.
  guards: Current placement eligibility gates pass; only a recorded same-ward authorisation override waives that specific gate, and an overrideReason from OVERRIDE_REASONS waives the bed-count freshness gate alone (PLANNED_ARRIVAL_OVERRIDABLE_GATES, D-223). The gender check and every physical bed fact are never waived; a reason off the list is refused.
  guards: A gender-placement review requirement refuses this shortcut; use referral journey instead.
  effects: Creates an occupied AD-ARR-* admission with recorded patient/sex/gender/planned legal status, without a movement/referral; increments admissionSequence. The new stay's observation level is Not recorded (never written as General; root-cause fix 3.5, 13 Nov 2026) until a person records one. H10 (D-210, 14 Nov 2026): the stay records the lowest free bed number of the kind it takes, or that kind with no number when none is free.
  effects: Decrements ward empty and allocatable counts by one, locked count when used, and increments sex mix.
  effects: Marks plan arrived with convertedAt/admissionId; does not admit merely because its date passed.
  effects: Can be taken back from its toast with UNDO_RELEASE_STEP within the Undo window unless the ward, booking or new stay has changed or another live record names the new stay (item 93, 18 Dec 2026, D-470).
  tests: tests/ward-planned-admissions.test.ts
  tests: tests/ward-planned-arrival-closed-bed.test.ts
  tests: tests/ward-fix-C2-home-day-obs.test.ts
  tests: tests/ward-planned-arrival-stale-count-override.test.ts
  Reviewed source: src/components/ward-management/capacity/planned-admissions-reducer.ts:631; SHA256 1baf5a6d9ed9a4bac8710013099f8889a01a9e6376e40bc15458fce434a3b021
  Reviewed source: src/components/ward-management/ward-flow-events.ts:2716; SHA256 a38e527f5bfac64781728fd90f6ef392003f01f33942ab71cd12b80663caf8a1
  Reviewed source: src/components/ward-management/ward-access-state.ts:660; SHA256 a43d3cea4461a7cd1c68b17d4ad4a4b06dac34740b2864ff0833d4a5d4d2f1f5
- RECORD_SUPPORT_NOTIFICATION — modelled; event roles: ward, coordinator, ed
  Reviewed command model: Another told/not_applicable record appended.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:701
  Event/dispatch reference: src/components/ward-management/ward-flow-record-events.ts:1457
  Event/dispatch reference: src/components/ward-management/ward-flow-record-stay-events.ts:906
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1849
  Subject: One completed involuntary arrival/transfer or discharge, and one support party
  Before: No or earlier checklist Tell record
  After: Another told/not_applicable record appended
  Scope: ward or coordinator. Authenticated arriving movement must belong to its accepted ward scope; admission references and acting place are separately scoped.
  payload: occasion admission|transfer|discharge; party from checklist; outcome told|not_applicable; now/role. Arrival/transfer names movementId only; discharge admissionId only. told needs nonblank bounded who and optional contactedAt<=now; not_applicable needs nonblank bounded reason and forbids who/contactedAt.
  guards: now finite; occasion/party/outcome listed.
  guards: Named subject exists and meets completed involuntary arrival/transfer/discharge eligibility; arrival occasion matches recorded source.
  guards: Conditional text fields obey exclusive shape and length/time rules.
  effects: Appends uniquely numbered SN-* record with subject/occasion/party/desk/time and outcome detail; creates step Undo.
  effects: Advisory recording only: neither calculates legal duties/deadlines nor blocks or advances the journey. Typed who/reason invokes typed-text persistence boundary.
  tests: tests/ward-support-notifications.test.ts
  tests: tests/ward-discharge-support-notification.test.ts
  Reviewed source: src/components/ward-management/ward-flow-record-stay-events.ts:924; SHA256 94ff83987705df7aae21521e7560d0e406cb8aeafec62889e18c0f0e2131ac2e
  Reviewed source: src/components/ward-management/ward-flow-events.ts:2719; SHA256 a38e527f5bfac64781728fd90f6ef392003f01f33942ab71cd12b80663caf8a1
  Reviewed source: src/components/ward-management/ward-access-state.ts:738; SHA256 a43d3cea4461a7cd1c68b17d4ad4a4b06dac34740b2864ff0833d4a5d4d2f1f5
- SEND_RELEASE_SUPPORT_NOTICE — modelled; event roles: ward, coordinator
  Reviewed command model: confirmed release with service marked Sent.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:702
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1917
  Event/dispatch reference: src/components/ward-management/ward-flow-release-notice-events.ts:31
  Subject: One confirmed bed release and a support service
  Before: confirmed release with no Sent record for chosen service
  After: confirmed release with service marked Sent
  Scope: ward or coordinator; actingUnitId must equal the release's ward even for coordinator, and authenticated scope also applies.
  payload: releaseId; service from SUPPORT_SERVICE_TYPES; actingUnitId required and equal to release.unitId; now; role.
  guards: Release exists and remains confirmed.
  guards: Service is listed and has not already been notified.
  guards: Acting unit is the release's own unit.
  effects: Appends {service,at,by} to supportNoticesSent.
  effects: This prototype writes the record; no external pharmacy, transport or cleaning integration is invoked by this handler. No bed/stage change.
  tests: tests/ward-release-notices.test.ts
  Reviewed source: src/components/ward-management/ward-flow-release-notice-events.ts:55; SHA256 81d8ce05491f37320f53e7be9054404ad54c2e7244d4484901eaa5ada8f52536
  Reviewed source: src/components/ward-management/ward-flow-release-notice-events.ts:30; SHA256 81d8ce05491f37320f53e7be9054404ad54c2e7244d4484901eaa5ada8f52536
  Reviewed source: src/components/ward-management/ward-access-state.ts:660; SHA256 a43d3cea4461a7cd1c68b17d4ad4a4b06dac34740b2864ff0833d4a5d4d2f1f5
- RECORD_DISCHARGE_DEPENDENCY — modelled; event roles: ward, coordinator
  Reviewed command model: Latest outstanding/done/not_needed state and owner recorded.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:704
  Event/dispatch reference: src/components/ward-management/discharges/discharge-dependency-events.ts:34
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1920
  Subject: One non-discharged bed release and one logistics kind
  Before: Missing or existing dependency for this kind
  After: Latest outstanding/done/not_needed state and owner recorded
  Scope: ward or coordinator, requiring release's own actingUnitId and authenticated release scope.
  payload: releaseId; actingUnitId equal to release ward; kind/owner/state from closed lists; now; role.
  guards: Release exists and is not discharged.
  guards: Kind, owner and state are listed.
  guards: Repeating the same already-outstanding owner/state refuses; done/not_needed can be reconfirmed.
  effects: Adds or replaces the dependency by kind, recording time and desk label.
  effects: Does not alter release stage, blocker, bed counts, or call an external service.
  tests: tests/ward-discharge-dependencies.test.ts
  Reviewed source: src/components/ward-management/discharges/discharge-dependency-events.ts:60; SHA256 dc256c1d387ba227491f407b6f56c3692ba3478fd4bd96dc95a5bb5b45e7e9dd
  Reviewed source: src/components/ward-management/discharges/discharge-dependency-events.ts:78; SHA256 dc256c1d387ba227491f407b6f56c3692ba3478fd4bd96dc95a5bb5b45e7e9dd
  Reviewed source: src/components/ward-management/ward-access-state.ts:660; SHA256 a43d3cea4461a7cd1c68b17d4ad4a4b06dac34740b2864ff0833d4a5d4d2f1f5
- RECORD_DISCHARGE_PLAN_CHANGE — modelled; event roles: ward, coordinator
  Reviewed command model: One changed fact, with recorded change history where applicable.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:705
  Event/dispatch reference: src/components/ward-management/discharges/discharge-dependency-events.ts:49
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1921
  Subject: One non-discharged bed release's logistics plan
  Before: Current expected time or planned destination
  After: One changed fact, with recorded change history where applicable
  Scope: ward or coordinator, requiring release's own actingUnitId and authenticated release scope.
  payload: releaseId; actingUnitId equal to release ward; exactly one of finite expectedAt or listed leavingDestination; now; role.
  guards: Release exists and is not discharged.
  guards: Exactly one fact is carried and it differs from the current recorded fact.
  guards: Date is finite; destination is in LEAVING_DESTINATIONS.
  effects: Date branch updates BedRelease.expectedAt and appends planChanges; destination branch writes plannedDestination and appends a change only if a prior destination existed.
  effects: Done dependencies relying on a changed fact can be shown as needing recheck by selectors. Handler does not itself cancel logistics, change release stage or bed counts.
  effects: A date change on a release linked to a stay that has not departed also updates that stay's expected discharge date, date-move count and set-by (updateExpectedDischargeDate), and the stay's other pending releases.
  tests: tests/ward-discharge-dependencies.test.ts
  Reviewed source: src/components/ward-management/discharges/discharge-dependency-events.ts:101; SHA256 dc256c1d387ba227491f407b6f56c3692ba3478fd4bd96dc95a5bb5b45e7e9dd
  Reviewed source: src/components/ward-management/discharges/discharge-dependency-events.ts:49; SHA256 dc256c1d387ba227491f407b6f56c3692ba3478fd4bd96dc95a5bb5b45e7e9dd
  Reviewed source: src/components/ward-management/ward-access-state.ts:660; SHA256 a43d3cea4461a7cd1c68b17d4ad4a4b06dac34740b2864ff0833d4a5d4d2f1f5
- RECORD_DISCHARGE_CHECK — modelled; event roles: ward, coordinator
  Reviewed command model: One discharge checklist item recorded as done, not needed or outstanding.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:707
  Event/dispatch reference: src/components/ward-management/discharges/discharge-check-events.ts:37
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:2328
  Subject: One stay with a bed (not waitlisted) and one checklist item
  Before: Item not ticked, or ticked with a different state
  After: One discharge checklist item recorded as done, not needed or outstanding
  Scope: ward or coordinator. A ward must name the admission's own unit.
  payload: admissionId; item and state from closed lists; now and role; actingUnitId when acting as ward.
  guards: Admission exists and is not waitlisted.
  guards: Item and state are listed, and the state differs from the item's current ticked state.
  effects: Sets admission.dischargeChecks[item] with time and desk role.
  effects: Advisory only: never blocks RECORD_LEAVING or RECORD_PATIENT_DISCHARGE and changes no release or bed figure.
  tests: tests/ward-discharge-follow-through.test.ts
  Reviewed source: src/components/ward-management/discharges/discharge-check-events.ts:60; SHA256 584c52430b354fe68ebf1f0504c424400f28a32eb8f081f08ffb27a7016896d1
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:703; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
- RECORD_FOLLOW_UP_REPLY — modelled; event roles: community, coordinator
  Reviewed command model: The community team's follow-up reply recorded, with a listed reason when declined.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:709
  Event/dispatch reference: src/components/ward-management/discharges/discharge-check-events.ts:51
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:2329
  Subject: One stay with a bed (not waitlisted) referred to the acting community team
  Before: No reply, or a different reply or decline reason
  After: The community team's follow-up reply recorded, with a listed reason when declined
  Scope: community or coordinator. A community desk must name a known team the admission's referral named.
  payload: admissionId; reply from awaiting/accepted/declined; declineReason from a closed list only with declined; now and role; actingTeamId when acting as a community team.
  guards: Admission exists and is not waitlisted.
  guards: A community desk names its team, and the stay belongs to that team.
  guards: Reply is listed; a decline carries a listed reason and nothing else does; the same reply is not recorded twice.
  effects: Sets admission.followUpReply with time and desk role; the ward reads it on the discharge board and checklist.
  effects: Does not change the ward's followUp record, the care journey, any release or bed figure.
  tests: tests/ward-discharge-follow-through.test.ts
  Reviewed source: src/components/ward-management/discharges/discharge-check-events.ts:60; SHA256 584c52430b354fe68ebf1f0504c424400f28a32eb8f081f08ffb27a7016896d1
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:705; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
- RECORD_ARRIVAL_CHECK — modelled; event roles: ed, coordinator
  Reviewed command model: Chosen flag set to the opposite recorded boolean.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:710
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1923
  Event/dispatch reference: src/components/ward-management/ward-flow-release-notice-events.ts:47
  Subject: An open movement's pre-transfer checklist flag
  Before: Contraband-search or medication-chart flag false/unrecorded or true
  After: Chosen flag set to the opposite recorded boolean
  Scope: ed or coordinator; authenticated movement/place scope additionally applies.
  payload: movementId; check from ARRIVAL_CHECKS; done boolean; now; role.
  guards: Movement exists and has no closure.
  guards: Check is listed and done is boolean.
  guards: Unrecorded counts as false; trying to record the same effective value refuses.
  effects: Writes contrabandSearchDone or medicationChartDone only. false takes a mistaken tick back.
  effects: Does not itself certify a clinical assessment, create a notice or advance stage.
  tests: tests/ward-release-notices.test.ts
  tests: tests/ward-top25-admission-checklist.dom.test.tsx
  Reviewed source: src/components/ward-management/ward-flow-release-notice-events.ts:102; SHA256 81d8ce05491f37320f53e7be9054404ad54c2e7244d4484901eaa5ada8f52536
  Reviewed source: src/components/ward-management/ward-flow-release-notice-events.ts:46; SHA256 81d8ce05491f37320f53e7be9054404ad54c2e7244d4484901eaa5ada8f52536
  Reviewed source: src/components/ward-management/ward-access-state.ts:660; SHA256 a43d3cea4461a7cd1c68b17d4ad4a4b06dac34740b2864ff0833d4a5d4d2f1f5
- UNDO_REFERRAL_DECISION — modelled; event roles: ward, coordinator, ed, community
  Reviewed command model: Referral restored to its pre-decision snapshot.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:714
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1685
  Event/dispatch reference: src/components/ward-management/ward-flow-undo-events.ts:123
  Subject: The latest accepted/declined decision snapshot on a referral
  Before: Referral exactly as the latest undoable decision left it
  After: Referral restored to its pre-decision snapshot
  Scope: ward, coordinator, ed or community in role table, then original acting role (and ward) or coordinator; authenticated reference scope applies.
  payload: referralId; now; role; optional recordSeq to bind the exact decision; actingUnitId when ward.
  guards: Referral and its decision Undo record exist; supplied recordSeq matches newest record.
  guards: now is not before the decision and is within UNDO_WINDOW_MINUTES (currently five).
  guards: Current referral deeply equals saved after snapshot; original-role/ward check passes.
  guards: An undone ACCEPT_REFERRAL refuses while a movement for the referral is not closed as did_not_proceed, or a stay from it holds a bed.
  effects: Restores full referral before snapshot and consumes the Undo record. Notices created by that decision id/time are removed, except one already read, which stays marked Withdrawn: with its read stamp kept so it adds no unread count.
  effects: Does not remove the audit evidence of the decision or Undo; a later reassessment can make this Undo inapplicable.
  tests: tests/ward-undo-and-bed-board.test.ts
  tests: tests/ward-undo-toast-record-seq.dom.test.tsx
  Reviewed source: src/components/ward-management/ward-flow-undo-events.ts:122; SHA256 ac5640faacb1d3da5f21614ca04cb59e9e9c777e1612aa3decfaea2edb45ad3c
  Reviewed source: src/components/ward-management/ward-flow-reducer.ts:1685; SHA256 f2b68868ffebad1e491df08fe3920a7e6d5d08936c0d5cb89fa6fd7e5a92907d
  Reviewed source: src/components/ward-management/ward-undo.ts:703; SHA256 15af75e468ba853a400948a81ef834ce0d32ed61ed7b985175ade5c13c9467de
  Reviewed source: src/components/ward-management/ward-access-state.ts:660; SHA256 a43d3cea4461a7cd1c68b17d4ad4a4b06dac34740b2864ff0833d4a5d4d2f1f5
- UNDO_AUDIT_REVIEW — modelled; event roles: coordinator
  Reviewed command model: That review removed while audit history remains.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:716
  Event/dispatch reference: src/components/ward-management/ward-flow-protected-record-events.ts:116
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1472
  Subject: One captured-event review in the current world generation
  Before: Latest review on its captured event
  After: That review removed while audit history remains
  Scope: coordinator only, with authenticated review/record scope; role check occurs before protected payload handling.
  payload: reviewId; expectedGeneration matching current worldGeneration; finite now; role.
  guards: expectedGeneration is a safe current counter; review exists uniquely in this generation.
  guards: No later review on that event remains; undo newest first.
  guards: Time is at or after review and within UNDO_WINDOW_MINUTES.
  effects: Removes that review from auditReviews and appends audited Undo; audit review ids are not reused.
  effects: Does not erase the reviewed event or its original review/Undo audit entries.
  tests: tests/ward-undo-and-bed-board.test.ts
  tests: tests/ward-governance.dom.test.tsx
  Reviewed source: src/components/ward-management/ward-flow-protected-record-events.ts:115; SHA256 0d7d556d57a50c4a06cc4ab978c2090c305a63d3cd0a46d63a705e89498ff1f8
  Reviewed source: src/components/ward-management/ward-flow-events.ts:2781; SHA256 a38e527f5bfac64781728fd90f6ef392003f01f33942ab71cd12b80663caf8a1
  Reviewed source: src/components/ward-management/ward-undo.ts:703; SHA256 15af75e468ba853a400948a81ef834ce0d32ed61ed7b985175ade5c13c9467de
  Reviewed source: src/components/ward-management/ward-access-state.ts:660; SHA256 a43d3cea4461a7cd1c68b17d4ad4a4b06dac34740b2864ff0833d4a5d4d2f1f5
- PLACE_IN_BED — modelled; event roles: ward, coordinator
  Reviewed command model: Same stay recorded in the selected numbered bed and matching bed kind.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:718
  Event/dispatch reference: src/components/ward-management/ward-flow-bed-events.ts:145
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1707
  Subject: A current occupied/pulled stay on one ward
  Before: Stay in another numbered bed or with known kind but no number
  After: Same stay recorded in the selected numbered bed and matching bed kind; any discharged release still being made ready for that bed is no longer marked preparing
  Scope: ward or coordinator; ward must name admission's own unit. Authenticated stay/ward scope applies.
  payload: admissionId; integer bedNumber within unit.beds; now/role; actingUnitId for ward; optional listed overrideReason when moving a locked/secure/involuntary stay to an open bed.
  guards: Admission exists and bedIsOccupied; unit exists; new bed differs and is in range, unoccupied and not held by another journey.
  guards: Prior bed kind can be determined safely; resulting locked/free counts are supported.
  guards: Open-bed move that needs an override has a listed reason.
  effects: Updates admission bedNumber/bedKind, adjusts allocatableLocked only for kind changes; total empty/allocatable counts stay unchanged.
  effects: For a linked pulled stay, keeps movement heldBedNumber and accepted referral arm heldBedNumber aligned.
  effects: Captures the exact bed-placement Undo snapshot including prior kind, capacity revision and linked holds.
  tests: tests/ward-undo-and-bed-board.test.ts
  tests: tests/ward-release-pull-undo-guard.test.ts
  Reviewed source: src/components/ward-management/ward-flow-bed-events.ts:145; SHA256 c974191cff8b8ddb7a2ff5ff82cd7994d392bec78bccedf2abbc5261dbd5a0df
  Reviewed source: src/components/ward-management/ward-flow-events.ts:2786; SHA256 a38e527f5bfac64781728fd90f6ef392003f01f33942ab71cd12b80663caf8a1
  Reviewed source: src/components/ward-management/ward-access-state.ts:660; SHA256 a43d3cea4461a7cd1c68b17d4ad4a4b06dac34740b2864ff0833d4a5d4d2f1f5
- UNDO_PLACE_IN_BED — modelled; event roles: ward, coordinator
  Reviewed command model: Prior bed number/kind and associated hold numbers restored.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:719
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1686
  Event/dispatch reference: src/components/ward-management/ward-flow-undo-events.ts:172
  Subject: A stay's latest numbered-bed move
  Before: Stay still in saved destination bed; any changed kind capacity/linked holds unchanged
  After: Prior bed number/kind and associated hold numbers restored
  Scope: ward or coordinator; original acting role/ward or coordinator, plus authenticated stay scope.
  payload: admissionId; now; role; optional recordSeq; actingUnitId when ward.
  guards: Latest move record exists; exact supplied recordSeq, time-window and acting-role checks pass.
  guards: Stay remains current on same unit/in afterBed; changed kind capacity revision/count and linked pulled movement/referral arm still match saved after values.
  guards: Every restored numbered bed remains valid, unoccupied and unheld by another journey.
  effects: Restores bedNumber (or absence), bedKind (or absence), changed free-locked count and linked hold numbers without overwriting unrelated rows.
  effects: Consumes bed-placement Undo; same-kind moves do not overwrite or block on unrelated later capacity changes.
  tests: tests/ward-undo-and-bed-board.test.ts
  tests: tests/ward-release-pull-undo-guard.test.ts
  Reviewed source: src/components/ward-management/ward-flow-undo-events.ts:171; SHA256 ac5640faacb1d3da5f21614ca04cb59e9e9c777e1612aa3decfaea2edb45ad3c
  Reviewed source: src/components/ward-management/ward-flow-events.ts:2808; SHA256 a38e527f5bfac64781728fd90f6ef392003f01f33942ab71cd12b80663caf8a1
  Reviewed source: src/components/ward-management/ward-undo.ts:703; SHA256 15af75e468ba853a400948a81ef834ce0d32ed61ed7b985175ade5c13c9467de
  Reviewed source: src/components/ward-management/ward-access-state.ts:660; SHA256 a43d3cea4461a7cd1c68b17d4ad4a4b06dac34740b2864ff0833d4a5d4d2f1f5
- UNDO_REFER_TO_UNITS — modelled; event roles: coordinator
  Reviewed command model: Movement offer/ward-referral changes reversed.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:722
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1687
  Event/dispatch reference: src/components/ward-management/ward-flow-undo-events.ts:299
  Subject: Latest undoable REFER_TO_UNITS on the named subject
  Before: Saved step record and unchanged post-step state
  After: Movement offer/ward-referral changes reversed
  Scope: coordinator only. Authenticated record/place scope remains required.
  payload: movementId; now; role; optional recordSeq matching the exact newest step.
  guards: A matching newest step Undo record exists for this exact subject/action family; a supplied recordSeq must match.
  guards: now is at/after the step and within UNDO_WINDOW_MINUTES (currently five).
  guards: Every affected row/whole-list patch still matches saved after values (a created notice may have been read, and then stays marked Withdrawn:); changed records refuse rather than overwrite newer work.
  guards: Any restored occupied/pulled bed is rechecked against current linked-patient, bed-number and hold conflicts; a sending-occupied/receiving-pulled transfer hold is allowed; a bed held by the restored stay's own journey (found through its movement, including a seeded stay's) counts as its own, not as a clash.
  guards: The complete proposed inverse must keep every leave attached to an occupied same-ward stay, with only one leave per stay; any restored or changed retained UMRN must have no other current owner. Blank, privacy-placeholder and UMRN not recorded values carry no retained identity claim.
  effects: Applies only saved before/after patches for REFER_TO_UNITS; removes newly created rows, restores removed/changed rows and removes appended entries.
  effects: Consumes that step Undo record; a removed stay loses its bed-placement Undo. Audit history remains; a unit allocatable revision advances instead of being rolled back.
  tests: tests/ward-undo-steps.test.ts
  Reviewed source: src/components/ward-management/ward-flow-undo-events.ts:298; SHA256 ac5640faacb1d3da5f21614ca04cb59e9e9c777e1612aa3decfaea2edb45ad3c
  Reviewed source: src/components/ward-management/ward-undo.ts:74; SHA256 15af75e468ba853a400948a81ef834ce0d32ed61ed7b985175ade5c13c9467de
  Reviewed source: src/components/ward-management/ward-undo.ts:236; SHA256 15af75e468ba853a400948a81ef834ce0d32ed61ed7b985175ade5c13c9467de
  Reviewed source: src/components/ward-management/ward-undo.ts:504; SHA256 15af75e468ba853a400948a81ef834ce0d32ed61ed7b985175ade5c13c9467de
  Reviewed source: src/components/ward-management/ward-access-state.ts:660; SHA256 a43d3cea4461a7cd1c68b17d4ad4a4b06dac34740b2864ff0833d4a5d4d2f1f5
- UNDO_ASK_MORE_WARDS — modelled; event roles: coordinator
  Reviewed command model: only the wards one Ask more wards step added are taken back.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:723
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1688
  Event/dispatch reference: src/components/ward-management/ward-flow-undo-events.ts:300
  Subject: Latest undoable ASK_MORE_WARDS on the named referral
  Before: Saved step record and unchanged post-step state
  After: The wards that step added are removed from the referral
  Scope: coordinator only. Authenticated record/place scope remains required.
  payload: referralId; now; role; optional recordSeq matching the exact newest step.
  guards: A matching newest step Undo record exists for this exact subject/action family; a supplied recordSeq must match.
  guards: now is at/after the step and within UNDO_WINDOW_MINUTES (currently five).
  guards: Every affected row/whole-list patch still matches saved after values (a created notice may have been read, and then stays marked Withdrawn:); changed records refuse rather than overwrite newer work.
  guards: Any restored occupied/pulled bed is rechecked against current linked-patient, bed-number and hold conflicts; a sending-occupied/receiving-pulled transfer hold is allowed; a bed held by the restored stay's own journey (found through its movement, including a seeded stay's) counts as its own, not as a clash.
  guards: The complete proposed inverse must keep every leave attached to an occupied same-ward stay, with only one leave per stay; any restored or changed retained UMRN must have no other current owner. Blank, privacy-placeholder and UMRN not recorded values carry no retained identity claim.
  effects: Applies only saved before/after patches for ASK_MORE_WARDS; removes newly created rows, restores removed/changed rows and removes appended entries.
  effects: Consumes that step Undo record; a removed stay loses its bed-placement Undo. Audit history remains; a unit allocatable revision advances instead of being rolled back.
  tests: tests/ward-referral-ask-more-wards.test.ts
  Reviewed source: src/components/ward-management/ward-flow-undo-events.ts:288; SHA256 ac5640faacb1d3da5f21614ca04cb59e9e9c777e1612aa3decfaea2edb45ad3c
  Reviewed source: src/components/ward-management/ward-undo.ts:74; SHA256 15af75e468ba853a400948a81ef834ce0d32ed61ed7b985175ade5c13c9467de
  Reviewed source: src/components/ward-management/ward-undo.ts:205; SHA256 15af75e468ba853a400948a81ef834ce0d32ed61ed7b985175ade5c13c9467de
  Reviewed source: src/components/ward-management/ward-undo.ts:476; SHA256 15af75e468ba853a400948a81ef834ce0d32ed61ed7b985175ade5c13c9467de
  Reviewed source: src/components/ward-management/ward-access-state.ts:648; SHA256 a43d3cea4461a7cd1c68b17d4ad4a4b06dac34740b2864ff0833d4a5d4d2f1f5
- UNDO_ACCEPT_IN_PRINCIPLE — modelled; event roles: ward, coordinator
  Reviewed command model: Acceptance, held bed/admission and generated notices restored to pre-acceptance.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:724
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1689
  Event/dispatch reference: src/components/ward-management/ward-flow-undo-events.ts:301
  Subject: Latest undoable ACCEPT_IN_PRINCIPLE on the named subject
  Before: Saved step record and unchanged post-step state
  After: Acceptance, held bed/admission and generated notices restored to pre-acceptance
  Scope: ward or coordinator; original ward actingUnitId or coordinator. Authenticated record/place scope remains required.
  payload: movementId; actingUnitId when ward; now; role; optional recordSeq matching the exact newest step.
  guards: A matching newest step Undo record exists for this exact subject/action family; a supplied recordSeq must match.
  guards: now is at/after the step and within UNDO_WINDOW_MINUTES (currently five).
  guards: Every affected row/whole-list patch still matches saved after values (a created notice may have been read, and then stays marked Withdrawn:); changed records refuse rather than overwrite newer work.
  guards: Any restored occupied/pulled bed is rechecked against current linked-patient, bed-number and hold conflicts; a sending-occupied/receiving-pulled transfer hold is allowed; a bed held by the restored stay's own journey (found through its movement, including a seeded stay's) counts as its own, not as a clash.
  guards: The complete proposed inverse must keep every leave attached to an occupied same-ward stay, with only one leave per stay; any restored or changed retained UMRN must have no other current owner. Blank, privacy-placeholder and UMRN not recorded values carry no retained identity claim.
  effects: Applies only saved before/after patches for ACCEPT_IN_PRINCIPLE; removes newly created rows, restores removed/changed rows and removes appended entries.
  effects: Consumes that step Undo record; a removed stay loses its bed-placement Undo. Audit history remains; a unit allocatable revision advances instead of being rolled back.
  tests: tests/ward-undo-steps.test.ts
  Reviewed source: src/components/ward-management/ward-flow-undo-events.ts:298; SHA256 ac5640faacb1d3da5f21614ca04cb59e9e9c777e1612aa3decfaea2edb45ad3c
  Reviewed source: src/components/ward-management/ward-undo.ts:74; SHA256 15af75e468ba853a400948a81ef834ce0d32ed61ed7b985175ade5c13c9467de
  Reviewed source: src/components/ward-management/ward-undo.ts:236; SHA256 15af75e468ba853a400948a81ef834ce0d32ed61ed7b985175ade5c13c9467de
  Reviewed source: src/components/ward-management/ward-undo.ts:504; SHA256 15af75e468ba853a400948a81ef834ce0d32ed61ed7b985175ade5c13c9467de
  Reviewed source: src/components/ward-management/ward-access-state.ts:660; SHA256 a43d3cea4461a7cd1c68b17d4ad4a4b06dac34740b2864ff0833d4a5d4d2f1f5
- UNDO_WARD_DECLINE — modelled; event roles: ward, coordinator
  Reviewed command model: D-271 (2). A ward decline, or the waitlist it records instead, restored to pre-decline.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:725
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1690
  Event/dispatch reference: src/components/ward-management/ward-flow-undo-events.ts:302
  Subject: Latest undoable DECLINE on the named movement
  Before: Saved step record and unchanged post-step state
  After: The ward's live referral, declines, answer history, stage, blocker, waitlist and generated notices restored to pre-decline
  Scope: ward or coordinator; original ward actingUnitId or coordinator. Authenticated record/place scope remains required.
  payload: movementId; actingUnitId when ward; now; role; optional recordSeq matching the exact newest step.
  guards: A matching newest step Undo record exists for this exact subject/action family; a supplied recordSeq must match.
  guards: now is at/after the step and within UNDO_WINDOW_MINUTES (currently five).
  guards: Every affected row/whole-list patch still matches saved after values (a created notice may have been read, and then stays marked Withdrawn:); changed records refuse rather than overwrite newer work.
  guards: The complete proposed inverse must keep every leave attached to an occupied same-ward stay, with only one leave per stay; any restored or changed retained UMRN must have no other current owner. Blank, privacy-placeholder and UMRN not recorded values carry no retained identity claim.
  effects: Applies only saved before/after patches for ACCEPT_IN_PRINCIPLE; removes newly created rows, restores removed/changed rows and removes appended entries.
  effects: Consumes that step Undo record; a removed stay loses its bed-placement Undo. Audit history remains; a unit allocatable revision advances instead of being rolled back.
  tests: tests/ward-undo-steps.test.ts
  Reviewed source: src/components/ward-management/ward-flow-undo-events.ts:298; SHA256 ac5640faacb1d3da5f21614ca04cb59e9e9c777e1612aa3decfaea2edb45ad3c
  Reviewed source: src/components/ward-management/ward-undo.ts:74; SHA256 15af75e468ba853a400948a81ef834ce0d32ed61ed7b985175ade5c13c9467de
  Reviewed source: src/components/ward-management/ward-undo.ts:236; SHA256 15af75e468ba853a400948a81ef834ce0d32ed61ed7b985175ade5c13c9467de
  Reviewed source: src/components/ward-management/ward-undo.ts:504; SHA256 15af75e468ba853a400948a81ef834ce0d32ed61ed7b985175ade5c13c9467de
  Reviewed source: src/components/ward-management/ward-access-state.ts:660; SHA256 a43d3cea4461a7cd1c68b17d4ad4a4b06dac34740b2864ff0833d4a5d4d2f1f5
- UNDO_LEGAL_FORM_RECORD — modelled; event roles: ed, coordinator, ward, community
  Reviewed command model: Newest recorded form/time/receipt/expiry and accompanying changed rows restored.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:726
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1691
  Event/dispatch reference: src/components/ward-management/ward-flow-undo-events.ts:303
  Subject: Latest undoable RECORD_LEGAL_FORM_WRITTEN, RECORD_LEGAL_FORM_CODE, RECORD_LEGAL_FORM_RECEIVED or RECORD_LEGAL_FORM_EXPIRY on the named subject
  Before: Saved step record and unchanged post-step state
  After: Newest recorded form/time/receipt/expiry and accompanying changed rows restored
  Scope: ed, coordinator, ward or community; original acting role or coordinator (role eligibility is not authority over another place). Authenticated record/place scope remains required. A ward must match the original ward captured in the saved Undo record, not merely a ward eligible to view or act on the movement now. Missing legacy ward provenance refuses a ward caller; coordinator handling remains available.
  payload: movementId; now; role; optional recordSeq matching the exact newest step.
  guards: A matching newest step Undo record exists for this exact subject/action family; a supplied recordSeq must match.
  guards: now is at/after the step and within UNDO_WINDOW_MINUTES (currently five).
  guards: Every affected row/whole-list patch still matches saved after values (a created notice may have been read, and then stays marked Withdrawn:); changed records refuse rather than overwrite newer work.
  guards: Any restored occupied/pulled bed is rechecked against current linked-patient, bed-number and hold conflicts; a sending-occupied/receiving-pulled transfer hold is allowed; a bed held by the restored stay's own journey (found through its movement, including a seeded stay's) counts as its own, not as a clash.
  guards: The legitimate legal-form Undo payload omits actingUnitId: reducer role consistency falls back to the saved record.unitId, while shared authenticated scope independently compares that original ward with the caller's scope.
  guards: The original ward is recorded on the source legal-form step even when its legitimate caller omitted actingUnitId: receipt provenance uses the sending stay or ward referral, while other form entries use the receiving stay. Another eligible ward cannot substitute for that original ward; coordinator and original-role rules otherwise remain.
  guards: The complete proposed inverse must keep every leave attached to an occupied same-ward stay, with only one leave per stay; any restored or changed retained UMRN must have no other current owner. Blank, privacy-placeholder and UMRN not recorded values carry no retained identity claim.
  effects: Applies only saved before/after patches for RECORD_LEGAL_FORM_WRITTEN, RECORD_LEGAL_FORM_CODE, RECORD_LEGAL_FORM_RECEIVED or RECORD_LEGAL_FORM_EXPIRY; removes newly created rows, restores removed/changed rows and removes appended entries.
  effects: Consumes that step Undo record; a removed stay loses its bed-placement Undo. Audit history remains; a unit allocatable revision advances instead of being rolled back.
  tests: tests/ward-audit-legal-group.test.ts
  tests: tests/ward-ed-handover-events.test.ts
  tests: tests/ward-consolidated-authority.test.ts
  Reviewed source: src/components/ward-management/ward-flow-undo-events.ts:298; SHA256 ac5640faacb1d3da5f21614ca04cb59e9e9c777e1612aa3decfaea2edb45ad3c
  Reviewed source: src/components/ward-management/ward-undo.ts:74; SHA256 15af75e468ba853a400948a81ef834ce0d32ed61ed7b985175ade5c13c9467de
  Reviewed source: src/components/ward-management/ward-undo.ts:236; SHA256 15af75e468ba853a400948a81ef834ce0d32ed61ed7b985175ade5c13c9467de
  Reviewed source: src/components/ward-management/ward-undo.ts:504; SHA256 15af75e468ba853a400948a81ef834ce0d32ed61ed7b985175ade5c13c9467de
  Reviewed source: src/components/ward-management/ward-access-state.ts:660; SHA256 a43d3cea4461a7cd1c68b17d4ad4a4b06dac34740b2864ff0833d4a5d4d2f1f5
- UNDO_SUPPORT_NOTIFICATION — modelled; event roles: ward, coordinator
  Reviewed command model: Newest Tell record removed from the subject's checklist.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:727
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1692
  Event/dispatch reference: src/components/ward-management/ward-flow-undo-events.ts:304
  Subject: Latest undoable RECORD_SUPPORT_NOTIFICATION on the named subject
  Before: Saved step record and unchanged post-step state
  After: Newest Tell record removed from the subject's checklist
  Scope: ward or coordinator; original acting role or coordinator; arriving movement must remain inside accepted-ward scope. Authenticated record/place scope remains required.
  payload: movementId or admissionId identifying the original Tell subject; now; role; optional recordSeq matching the exact newest step.
  guards: A matching newest step Undo record exists for this exact subject/action family; a supplied recordSeq must match.
  guards: now is at/after the step and within UNDO_WINDOW_MINUTES (currently five).
  guards: Every affected row/whole-list patch still matches saved after values (a created notice may have been read, and then stays marked Withdrawn:); changed records refuse rather than overwrite newer work.
  guards: Any restored occupied/pulled bed is rechecked against current linked-patient, bed-number and hold conflicts; a sending-occupied/receiving-pulled transfer hold is allowed; a bed held by the restored stay's own journey (found through its movement, including a seeded stay's) counts as its own, not as a clash.
  guards: The complete proposed inverse must keep every leave attached to an occupied same-ward stay, with only one leave per stay; any restored or changed retained UMRN must have no other current owner. Blank, privacy-placeholder and UMRN not recorded values carry no retained identity claim.
  effects: Applies only saved before/after patches for RECORD_SUPPORT_NOTIFICATION; removes newly created rows, restores removed/changed rows and removes appended entries.
  effects: Consumes that step Undo record; a removed stay loses its bed-placement Undo. Audit history remains; a unit allocatable revision advances instead of being rolled back.
  tests: tests/ward-undo-steps.test.ts
  tests: tests/ward-support-notifications.test.ts
  Reviewed source: src/components/ward-management/ward-flow-undo-events.ts:298; SHA256 ac5640faacb1d3da5f21614ca04cb59e9e9c777e1612aa3decfaea2edb45ad3c
  Reviewed source: src/components/ward-management/ward-undo.ts:74; SHA256 15af75e468ba853a400948a81ef834ce0d32ed61ed7b985175ade5c13c9467de
  Reviewed source: src/components/ward-management/ward-undo.ts:236; SHA256 15af75e468ba853a400948a81ef834ce0d32ed61ed7b985175ade5c13c9467de
  Reviewed source: src/components/ward-management/ward-undo.ts:504; SHA256 15af75e468ba853a400948a81ef834ce0d32ed61ed7b985175ade5c13c9467de
  Reviewed source: src/components/ward-management/ward-access-state.ts:660; SHA256 a43d3cea4461a7cd1c68b17d4ad4a4b06dac34740b2864ff0833d4a5d4d2f1f5
- UNDO_REPATRIATION — modelled; event roles: coordinator
  Reviewed command model: Return transport record and all generated journey/notice changes restored.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:728
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1693
  Event/dispatch reference: src/components/ward-management/ward-flow-undo-events.ts:305
  Subject: Latest undoable RECORD_REPATRIATION on the named subject
  Before: Saved step record and unchanged post-step state
  After: Return transport record and all generated journey/notice changes restored
  Scope: coordinator only. Authenticated record/place scope remains required.
  payload: admissionId; now; role; optional recordSeq matching the exact newest step.
  guards: A matching newest step Undo record exists for this exact subject/action family; a supplied recordSeq must match.
  guards: now is at/after the step and within UNDO_WINDOW_MINUTES (currently five).
  guards: Every affected row/whole-list patch still matches saved after values (a created notice may have been read, and then stays marked Withdrawn:); changed records refuse rather than overwrite newer work.
  guards: Any restored occupied/pulled bed is rechecked against current linked-patient, bed-number and hold conflicts; a sending-occupied/receiving-pulled transfer hold is allowed; a bed held by the restored stay's own journey (found through its movement, including a seeded stay's) counts as its own, not as a clash.
  guards: The complete proposed inverse must keep every leave attached to an occupied same-ward stay, with only one leave per stay; any restored or changed retained UMRN must have no other current owner. Blank, privacy-placeholder and UMRN not recorded values carry no retained identity claim.
  effects: Applies only saved before/after patches for RECORD_REPATRIATION; removes newly created rows, restores removed/changed rows and removes appended entries.
  effects: Consumes that step Undo record; a removed stay loses its bed-placement Undo. Audit history remains; a unit allocatable revision advances instead of being rolled back.
  tests: tests/ward-out-of-area-repatriation.test.ts
  Reviewed source: src/components/ward-management/ward-flow-undo-events.ts:298; SHA256 ac5640faacb1d3da5f21614ca04cb59e9e9c777e1612aa3decfaea2edb45ad3c
  Reviewed source: src/components/ward-management/ward-undo.ts:74; SHA256 15af75e468ba853a400948a81ef834ce0d32ed61ed7b985175ade5c13c9467de
  Reviewed source: src/components/ward-management/ward-undo.ts:236; SHA256 15af75e468ba853a400948a81ef834ce0d32ed61ed7b985175ade5c13c9467de
  Reviewed source: src/components/ward-management/ward-undo.ts:504; SHA256 15af75e468ba853a400948a81ef834ce0d32ed61ed7b985175ade5c13c9467de
  Reviewed source: src/components/ward-management/ward-access-state.ts:660; SHA256 a43d3cea4461a7cd1c68b17d4ad4a4b06dac34740b2864ff0833d4a5d4d2f1f5
- UNDO_FLAG_RETURN_EARLY — modelled; event roles: coordinator
  Reviewed command model: takes back the newest early-return flag on a stay within the Undo window.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:729
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1694
  Event/dispatch reference: src/components/ward-management/ward-flow-undo-events.ts:306
  Subject: The newest FLAG_RETURN_EARLY on one stay
  Before: Stay flagged early by that step
  After: Stay as it was before the flag
  Scope: coordinator in the role table.
  payload: admissionId; now; role; optional recordSeq.
  guards: A matching Undo record exists for this kind of step on this subject; a supplied recordSeq must match the newest record.
  guards: The undoing role is the role (and ward) that acted, or a coordinator; now is within UNDO_WINDOW_MINUTES.
  guards: The subject has not changed since the step, and restoring it would not put the patient in a second bed or clash with an occupied bed number.
  guards: The complete proposed inverse must keep every leave attached to an occupied same-ward stay, with only one leave per stay; any restored or changed retained UMRN must have no other current owner. Blank, privacy-placeholder and UMRN not recorded values carry no retained identity claim.
  effects: Restores the saved snapshot of the step and consumes the Undo record. Notices that step raised are removed, except one already read, which stays marked Withdrawn: with its read stamp kept so it adds no unread count.
  effects: The audit evidence of the step and of the Undo stays.
  tests: tests/ward-return-early.test.ts
  Reviewed source: src/components/ward-management/ward-flow-reducer.ts:1694; SHA256 f2b68868ffebad1e491df08fe3920a7e6d5d08936c0d5cb89fa6fd7e5a92907d
  Reviewed source: src/components/ward-management/ward-flow-undo-events.ts:304; SHA256 ac5640faacb1d3da5f21614ca04cb59e9e9c777e1612aa3decfaea2edb45ad3c
- UNDO_HANDOVER_SIGN_OFF — modelled; event roles: coordinator, ward
  Reviewed command model: Latest sign-off for that ward or network removed.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:730
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1695
  Event/dispatch reference: src/components/ward-management/ward-flow-undo-events.ts:307
  Subject: Latest undoable RECORD_HANDOVER_SIGN_OFF on the named subject
  Before: Saved step record and unchanged post-step state
  After: Latest sign-off for that ward or network removed
  Scope: coordinator or ward; original acting role/ward or coordinator; a ward must name its own ward. Authenticated record/place scope remains required. Only the statewide coordinator may omit unitId for a whole-network subject; a scoped coordinator must name a ward inside its scope.
  payload: unitId for ward sign-off; omitted names network subject; now; role; optional recordSeq matching the exact newest step.
  guards: A matching newest step Undo record exists for this exact subject/action family; a supplied recordSeq must match.
  guards: now is at/after the step and within UNDO_WINDOW_MINUTES (currently five).
  guards: Every affected row/whole-list patch still matches saved after values (a created notice may have been read, and then stays marked Withdrawn:); changed records refuse rather than overwrite newer work.
  guards: Any restored occupied/pulled bed is rechecked against current linked-patient, bed-number and hold conflicts; a sending-occupied/receiving-pulled transfer hold is allowed; a bed held by the restored stay's own journey (found through its movement, including a seeded stay's) counts as its own, not as a clash.
  guards: Shared scoped callers cannot resolve a missing unitId to the whole-network sign-off; an ordinary in-scope ward target remains allowed.
  guards: The complete proposed inverse must keep every leave attached to an occupied same-ward stay, with only one leave per stay; any restored or changed retained UMRN must have no other current owner. Blank, privacy-placeholder and UMRN not recorded values carry no retained identity claim.
  effects: Applies only saved before/after patches for RECORD_HANDOVER_SIGN_OFF; removes newly created rows, restores removed/changed rows and removes appended entries.
  effects: Consumes that step Undo record; a removed stay loses its bed-placement Undo. Audit history remains; a unit allocatable revision advances instead of being rolled back.
  tests: tests/ward-undo-steps.test.ts
  tests: tests/ward-consolidated-authority.test.ts
  Reviewed source: src/components/ward-management/ward-flow-undo-events.ts:298; SHA256 ac5640faacb1d3da5f21614ca04cb59e9e9c777e1612aa3decfaea2edb45ad3c
  Reviewed source: src/components/ward-management/ward-undo.ts:74; SHA256 15af75e468ba853a400948a81ef834ce0d32ed61ed7b985175ade5c13c9467de
  Reviewed source: src/components/ward-management/ward-undo.ts:236; SHA256 15af75e468ba853a400948a81ef834ce0d32ed61ed7b985175ade5c13c9467de
  Reviewed source: src/components/ward-management/ward-undo.ts:504; SHA256 15af75e468ba853a400948a81ef834ce0d32ed61ed7b985175ade5c13c9467de
  Reviewed source: src/components/ward-management/ward-access-state.ts:660; SHA256 a43d3cea4461a7cd1c68b17d4ad4a4b06dac34740b2864ff0833d4a5d4d2f1f5
- UNDO_SITE_HANDOVER_SIGN_OFF — modelled; event roles: bed_manager
  Reviewed command model: Latest sign-off for that site removed; no ward sign-off changed.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:733
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1696
  Event/dispatch reference: src/components/ward-management/ward-flow-undo-events.ts:308
  Subject: Latest undoable RECORD_SITE_HANDOVER_SIGN_OFF on the named subject
  Before: Saved step record and unchanged post-step state
  After: Latest sign-off for that site removed; no ward sign-off changed
  Scope: bed_manager only for its own site; coordinator is not eligible even if it signed as cover. Authenticated record/place scope remains required.
  payload: siteCode; now; role; optional recordSeq matching the exact newest step.
  guards: A matching newest step Undo record exists for this exact subject/action family; a supplied recordSeq must match.
  guards: now is at/after the step and within UNDO_WINDOW_MINUTES (currently five).
  guards: Every affected row/whole-list patch still matches saved after values (a created notice may have been read, and then stays marked Withdrawn:); changed records refuse rather than overwrite newer work.
  guards: Any restored occupied/pulled bed is rechecked against current linked-patient, bed-number and hold conflicts; a sending-occupied/receiving-pulled transfer hold is allowed; a bed held by the restored stay's own journey (found through its movement, including a seeded stay's) counts as its own, not as a clash.
  guards: The complete proposed inverse must keep every leave attached to an occupied same-ward stay, with only one leave per stay; any restored or changed retained UMRN must have no other current owner. Blank, privacy-placeholder and UMRN not recorded values carry no retained identity claim.
  effects: Applies only saved before/after patches for RECORD_SITE_HANDOVER_SIGN_OFF; removes newly created rows, restores removed/changed rows and removes appended entries.
  effects: Consumes that step Undo record; a removed stay loses its bed-placement Undo. Audit history remains; a unit allocatable revision advances instead of being rolled back.
  tests: tests/ward-undo-steps.test.ts
  tests: tests/ward-site-handover-sign-off.test.ts
  Reviewed source: src/components/ward-management/ward-flow-undo-events.ts:298; SHA256 ac5640faacb1d3da5f21614ca04cb59e9e9c777e1612aa3decfaea2edb45ad3c
  Reviewed source: src/components/ward-management/ward-undo.ts:74; SHA256 15af75e468ba853a400948a81ef834ce0d32ed61ed7b985175ade5c13c9467de
  Reviewed source: src/components/ward-management/ward-undo.ts:236; SHA256 15af75e468ba853a400948a81ef834ce0d32ed61ed7b985175ade5c13c9467de
  Reviewed source: src/components/ward-management/ward-undo.ts:504; SHA256 15af75e468ba853a400948a81ef834ce0d32ed61ed7b985175ade5c13c9467de
  Reviewed source: src/components/ward-management/ward-access-state.ts:660; SHA256 a43d3cea4461a7cd1c68b17d4ad4a4b06dac34740b2864ff0833d4a5d4d2f1f5
  Reviewed source: src/components/ward-management/ward-flow-undo-events.ts:321; SHA256 ac5640faacb1d3da5f21614ca04cb59e9e9c777e1612aa3decfaea2edb45ad3c
- UNDO_ED_STEP — modelled; event roles: ed, ward, community, coordinator
  Reviewed command model: Newest ED board step and all records it changed restored.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:734
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1697
  Event/dispatch reference: src/components/ward-management/ward-flow-undo-events.ts:309
  Subject: Latest undoable RECORD_ARRIVED_IN_DEPARTMENT, RECORD_EXAMINATION, RECORD_MEDICAL_CLEARANCE, RECORD_TRANSPORT_NEED, RECORD_ED_PRESENTATION, HANDOVER_READY, REQUEST_PSYCH_REVIEW, RECORD_PSYCH_REVIEW_SEEN, RECORD_LEFT_DEPARTMENT, RECORD_NO_REFERRAL, WITHDRAW_REFERRAL, RECORD_ESCALATION or RECORD_ED_OUTCOME on the named subject (RECORD_LEFT_DEPARTMENT, RECORD_NO_REFERRAL and WITHDRAW_REFERRAL added in D-330 item 7; RECORD_ED_OUTCOME in item 94, D-471)
  Before: Saved step record and unchanged post-step state
  After: Newest ED board step and all records it changed restored
  Scope: ed, ward, community or coordinator; original acting role or coordinator, and a ward only for the ward the step was filed against (a step recorded as a named ward needs that actingUnitId). Authenticated record/place scope remains required.
  payload: movementId or referralId identifying original subject; now; role; optional recordSeq matching the exact newest step; optional actingUnitId, which a ward names when the step was recorded as a named ward (its own transport need, F-101).
  guards: A matching newest step Undo record exists for this exact subject/action family; a supplied recordSeq must match.
  guards: now is at/after the step and within UNDO_WINDOW_MINUTES (currently five).
  guards: Every affected row/whole-list patch still matches saved after values (a created notice may have been read, and then stays marked Withdrawn:); changed records refuse rather than overwrite newer work.
  guards: Any restored occupied/pulled bed is rechecked against current linked-patient, bed-number and hold conflicts; a sending-occupied/receiving-pulled transfer hold is allowed; a bed held by the restored stay's own journey (found through its movement, including a seeded stay's) counts as its own, not as a clash.
  guards: The complete proposed inverse must keep every leave attached to an occupied same-ward stay, with only one leave per stay; any restored or changed retained UMRN must have no other current owner. Blank, privacy-placeholder and UMRN not recorded values carry no retained identity claim.
  guards: Item 94 review fix (19 Dec 2026): a journey the Undo would reopen (RECORD_ED_OUTCOME or WITHDRAW_REFERRAL closed it) is refused ("This has changed since, so it cannot be undone") when another open journey (not closed, not arrived) now names the same patient, by RAISE_REFERRAL's one-open-request rule (item 32); a journey with no patient on file is never a duplicate. tests/ward-ed-outcome-undo.test.ts.
  effects: Applies only saved before/after patches for RECORD_ARRIVED_IN_DEPARTMENT, RECORD_EXAMINATION, RECORD_MEDICAL_CLEARANCE, RECORD_TRANSPORT_NEED, RECORD_ED_PRESENTATION, HANDOVER_READY, REQUEST_PSYCH_REVIEW, RECORD_PSYCH_REVIEW_SEEN, RECORD_LEFT_DEPARTMENT, RECORD_NO_REFERRAL, WITHDRAW_REFERRAL, RECORD_ESCALATION or RECORD_ED_OUTCOME; removes newly created rows, restores removed/changed rows and removes appended entries.
  effects: Item 94 (D-471): an ED outcome's Undo puts back the closed journey with its ward requests and any uncollected transport job, the released pulled stay and the ward's count, or refuses whole once any of them has changed since (another desk pulled a bed on that ward) or the person has since been given a new bed request; the step's unread notices are removed and read ones stay marked Withdrawn:; a phone alert already sent is not recalled. tests/ward-ed-outcome-undo.test.ts.
  effects: Consumes that step Undo record; a removed stay loses its bed-placement Undo. Audit history remains; a unit allocatable revision advances instead of being rolled back.
  tests: tests/ward-ed-outcome-undo.test.ts
  tests: tests/ward-ed-examination-save.dom.test.tsx
  tests: tests/ward-ed-handover-events.test.ts
  tests: tests/ward-fix-JA-ward-transport-need-undo.test.ts
  Reviewed source: src/components/ward-management/ward-flow-undo-events.ts:298; SHA256 ac5640faacb1d3da5f21614ca04cb59e9e9c777e1612aa3decfaea2edb45ad3c
  Reviewed source: src/components/ward-management/ward-undo.ts:74; SHA256 15af75e468ba853a400948a81ef834ce0d32ed61ed7b985175ade5c13c9467de
  Reviewed source: src/components/ward-management/ward-undo.ts:236; SHA256 15af75e468ba853a400948a81ef834ce0d32ed61ed7b985175ade5c13c9467de
  Reviewed source: src/components/ward-management/ward-undo.ts:504; SHA256 15af75e468ba853a400948a81ef834ce0d32ed61ed7b985175ade5c13c9467de
  Reviewed source: src/components/ward-management/ward-access-state.ts:660; SHA256 a43d3cea4461a7cd1c68b17d4ad4a4b06dac34740b2864ff0833d4a5d4d2f1f5
- UNDO_TRANSPORT_STEP — modelled; event roles: officer, ward, coordinator
  Reviewed command model: Newest transport stage reversed, including arrival-created stay and affected bed/resource changes.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:735
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1698
  Event/dispatch reference: src/components/ward-management/ward-flow-undo-events.ts:310
  Subject: Latest undoable TRANSPORT_ACCEPTED, TRANSPORT_EN_ROUTE, PATIENT_COLLECTED or PATIENT_ARRIVED on the named subject
  Before: Saved step record and unchanged post-step state
  After: Newest transport stage reversed, including arrival-created stay and affected bed/resource changes
  Scope: officer, ward or coordinator; original acting role/ward or coordinator. Authenticated record/place scope remains required.
  payload: movementId; actingUnitId when ward; now; role; optional recordSeq matching the exact newest step.
  guards: A matching newest step Undo record exists for this exact subject/action family; a supplied recordSeq must match.
  guards: now is at/after the step and within UNDO_WINDOW_MINUTES (currently five).
  guards: Every affected row/whole-list patch still matches saved after values (a created notice may have been read, and then stays marked Withdrawn:); changed records refuse rather than overwrite newer work.
  guards: Any restored occupied/pulled bed is rechecked against current linked-patient, bed-number and hold conflicts; a sending-occupied/receiving-pulled transfer hold is allowed; a bed held by the restored stay's own journey (found through its movement, including a seeded stay's) counts as its own, not as a clash.
  guards: The complete proposed inverse must keep every leave attached to an occupied same-ward stay, with only one leave per stay; any restored or changed retained UMRN must have no other current owner. Blank, privacy-placeholder and UMRN not recorded values carry no retained identity claim.
  effects: Applies only saved before/after patches for TRANSPORT_ACCEPTED, TRANSPORT_EN_ROUTE, PATIENT_COLLECTED or PATIENT_ARRIVED; removes newly created rows, restores removed/changed rows and removes appended entries.
  effects: Consumes that step Undo record; a removed stay loses its bed-placement Undo. Audit history remains; a unit allocatable revision advances instead of being rolled back.
  tests: tests/ward-undo-steps.test.ts
  tests: tests/ward-undo-dependent-records.test.ts
  Reviewed source: src/components/ward-management/ward-flow-undo-events.ts:298; SHA256 ac5640faacb1d3da5f21614ca04cb59e9e9c777e1612aa3decfaea2edb45ad3c
  Reviewed source: src/components/ward-management/ward-undo.ts:74; SHA256 15af75e468ba853a400948a81ef834ce0d32ed61ed7b985175ade5c13c9467de
  Reviewed source: src/components/ward-management/ward-undo.ts:236; SHA256 15af75e468ba853a400948a81ef834ce0d32ed61ed7b985175ade5c13c9467de
  Reviewed source: src/components/ward-management/ward-undo.ts:504; SHA256 15af75e468ba853a400948a81ef834ce0d32ed61ed7b985175ade5c13c9467de
  Reviewed source: src/components/ward-management/ward-access-state.ts:660; SHA256 a43d3cea4461a7cd1c68b17d4ad4a4b06dac34740b2864ff0833d4a5d4d2f1f5
- UNDO_DEPARTURE — modelled; event roles: ward, coordinator
  Reviewed command model: Departure reversed, stay and capacity restored if still safe.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:736
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1699
  Event/dispatch reference: src/components/ward-management/ward-flow-undo-events.ts:311
  Subject: Latest undoable RECORD_LEAVING or RECORD_PATIENT_DISCHARGE on the named subject
  Before: Saved step record and unchanged post-step state
  After: Departure reversed, stay and capacity restored if still safe
  Scope: ward or coordinator; original acting role/ward or coordinator. Authenticated record/place scope remains required.
  payload: admissionId; actingUnitId when ward; now; role; optional recordSeq matching the exact newest step.
  guards: A matching newest step Undo record exists for this exact subject/action family; a supplied recordSeq must match.
  guards: now is at/after the step and within UNDO_WINDOW_MINUTES (currently five).
  guards: Every affected row/whole-list patch still matches saved after values (a created notice may have been read, and then stays marked Withdrawn:); changed records refuse rather than overwrite newer work.
  guards: Any restored occupied/pulled bed is rechecked against current linked-patient, bed-number and hold conflicts; a sending-occupied/receiving-pulled transfer hold is allowed; a bed held by the restored stay's own journey (found through its movement, including a seeded stay's) counts as its own, not as a clash.
  guards: The complete proposed inverse must keep every leave attached to an occupied same-ward stay, with only one leave per stay; any restored or changed retained UMRN must have no other current owner. Blank, privacy-placeholder and UMRN not recorded values carry no retained identity claim.
  effects: Applies only saved before/after patches for RECORD_LEAVING or RECORD_PATIENT_DISCHARGE; removes newly created rows, restores removed/changed rows and removes appended entries.
  effects: Consumes that step Undo record; a removed stay loses its bed-placement Undo. Audit history remains; a unit allocatable revision advances instead of being rolled back.
  tests: tests/ward-departure-undo-integrity.test.ts
  Reviewed source: src/components/ward-management/ward-flow-undo-events.ts:298; SHA256 ac5640faacb1d3da5f21614ca04cb59e9e9c777e1612aa3decfaea2edb45ad3c
  Reviewed source: src/components/ward-management/ward-undo.ts:74; SHA256 15af75e468ba853a400948a81ef834ce0d32ed61ed7b985175ade5c13c9467de
  Reviewed source: src/components/ward-management/ward-undo.ts:236; SHA256 15af75e468ba853a400948a81ef834ce0d32ed61ed7b985175ade5c13c9467de
  Reviewed source: src/components/ward-management/ward-undo.ts:504; SHA256 15af75e468ba853a400948a81ef834ce0d32ed61ed7b985175ade5c13c9467de
  Reviewed source: src/components/ward-management/ward-access-state.ts:660; SHA256 a43d3cea4461a7cd1c68b17d4ad4a4b06dac34740b2864ff0833d4a5d4d2f1f5
- UNDO_ABSENT_WITHOUT_LEAVE — modelled; event roles: ward, coordinator
  Reviewed command model: Newest absence record and related row changes reversed.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:737
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1700
  Event/dispatch reference: src/components/ward-management/ward-flow-undo-events.ts:312
  Subject: Latest undoable RECORD_ABSENT_WITHOUT_LEAVE on the named subject
  Before: Saved step record and unchanged post-step state
  After: Newest absence record and related row changes reversed
  Scope: ward or coordinator; original acting role/ward or coordinator. Authenticated record/place scope remains required.
  payload: admissionId; actingUnitId when ward; now; role; optional recordSeq matching the exact newest step.
  guards: A matching newest step Undo record exists for this exact subject/action family; a supplied recordSeq must match.
  guards: now is at/after the step and within UNDO_WINDOW_MINUTES (currently five).
  guards: Every affected row/whole-list patch still matches saved after values (a created notice may have been read, and then stays marked Withdrawn:); changed records refuse rather than overwrite newer work.
  guards: Any restored occupied/pulled bed is rechecked against current linked-patient, bed-number and hold conflicts; a sending-occupied/receiving-pulled transfer hold is allowed; a bed held by the restored stay's own journey (found through its movement, including a seeded stay's) counts as its own, not as a clash.
  guards: The complete proposed inverse must keep every leave attached to an occupied same-ward stay, with only one leave per stay; any restored or changed retained UMRN must have no other current owner. Blank, privacy-placeholder and UMRN not recorded values carry no retained identity claim.
  effects: Applies only saved before/after patches for RECORD_ABSENT_WITHOUT_LEAVE; removes newly created rows, restores removed/changed rows and removes appended entries.
  effects: Consumes that step Undo record; a removed stay loses its bed-placement Undo. Audit history remains; a unit allocatable revision advances instead of being rolled back.
  tests: tests/ward-engine-safety.test.ts
  Reviewed source: src/components/ward-management/ward-flow-undo-events.ts:298; SHA256 ac5640faacb1d3da5f21614ca04cb59e9e9c777e1612aa3decfaea2edb45ad3c
  Reviewed source: src/components/ward-management/ward-undo.ts:74; SHA256 15af75e468ba853a400948a81ef834ce0d32ed61ed7b985175ade5c13c9467de
  Reviewed source: src/components/ward-management/ward-undo.ts:236; SHA256 15af75e468ba853a400948a81ef834ce0d32ed61ed7b985175ade5c13c9467de
  Reviewed source: src/components/ward-management/ward-undo.ts:504; SHA256 15af75e468ba853a400948a81ef834ce0d32ed61ed7b985175ade5c13c9467de
  Reviewed source: src/components/ward-management/ward-access-state.ts:660; SHA256 a43d3cea4461a7cd1c68b17d4ad4a4b06dac34740b2864ff0833d4a5d4d2f1f5
- UNDO_BED_MEETING_ACTION — modelled; event roles: coordinator, ward, ed, community, bed_manager
  Reviewed command model: One completed meeting action reopened to its exact prior state.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:739
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1701
  Event/dispatch reference: src/components/ward-management/ward-flow-undo-events.ts:313
  Subject: Latest undoable COMPLETE_BED_MEETING_ACTION or RECORD_BED_MEETING_ACTION on the named subject
  Before: Saved step record and unchanged post-step state
  After: One completed meeting action reopened to its exact prior state
  Scope: coordinator, ward, ed, community or bed_manager; original acting role/ward or coordinator. Authenticated record/place scope remains required.
  payload: subject {kind:movement|admission,id}; action BedMeetingActionKind; actingUnitId when ward; now; role; optional recordSeq matching the exact newest step.
  guards: A matching newest step Undo record exists for this exact subject/action family; a supplied recordSeq must match.
  guards: now is at/after the step and within UNDO_WINDOW_MINUTES (currently five).
  guards: Every affected row/whole-list patch still matches saved after values (a created notice may have been read, and then stays marked Withdrawn:); changed records refuse rather than overwrite newer work.
  guards: Any restored occupied/pulled bed is rechecked against current linked-patient, bed-number and hold conflicts; a sending-occupied/receiving-pulled transfer hold is allowed; a bed held by the restored stay's own journey (found through its movement, including a seeded stay's) counts as its own, not as a clash.
  guards: The complete proposed inverse must keep every leave attached to an occupied same-ward stay, with only one leave per stay; any restored or changed retained UMRN must have no other current owner. Blank, privacy-placeholder and UMRN not recorded values carry no retained identity claim.
  effects: Applies only saved before/after patches for COMPLETE_BED_MEETING_ACTION or RECORD_BED_MEETING_ACTION (Chase Undo); removes newly created rows, restores removed/changed rows and removes appended entries.
  effects: Consumes that step Undo record; a removed stay loses its bed-placement Undo. Audit history remains; a unit allocatable revision advances instead of being rolled back.
  tests: tests/ward-bed-meeting-undo.test.ts
  Reviewed source: src/components/ward-management/ward-flow-undo-events.ts:298; SHA256 ac5640faacb1d3da5f21614ca04cb59e9e9c777e1612aa3decfaea2edb45ad3c
  Reviewed source: src/components/ward-management/ward-undo.ts:74; SHA256 15af75e468ba853a400948a81ef834ce0d32ed61ed7b985175ade5c13c9467de
  Reviewed source: src/components/ward-management/ward-undo.ts:236; SHA256 15af75e468ba853a400948a81ef834ce0d32ed61ed7b985175ade5c13c9467de
  Reviewed source: src/components/ward-management/ward-undo.ts:504; SHA256 15af75e468ba853a400948a81ef834ce0d32ed61ed7b985175ade5c13c9467de
  Reviewed source: src/components/ward-management/ward-access-state.ts:660; SHA256 a43d3cea4461a7cd1c68b17d4ad4a4b06dac34740b2864ff0833d4a5d4d2f1f5
  Reviewed source: src/components/ward-management/ward-bed-meeting-undo-event-type.ts:10; SHA256 a112bd8031c48d720a344b7a3fe9821b6f41db2d88956a2b001f8e5fca8fdb41
- UNDO_BED_STEP — modelled; event roles: ward, bed_manager, coordinator
  Reviewed command model: takes back a bed closed or reopened, or a return from leave, within the Undo window. Item 93 (18 Dec 2026, D-470): also a stay's weekend discharge review tick or delayed-discharge escalation.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:741
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1702
  Event/dispatch reference: src/components/ward-management/ward-flow-undo-events.ts:314
  Subject: One bed (unitId and bedNumber) or one leave bed record, or one stay's weekend review tick or stay escalation
  Before: Bed as the SET_BED_CLOSED or END_LEAVE_BED step left it
  After: Bed or leave record restored to before that step
  Scope: ward, bed_manager or coordinator in the role table.
  payload: now; role; optional recordSeq; actingUnitId when ward; leaveBedId, or unitId and bedNumber.
  guards: A matching Undo record exists for this kind of step on this subject; a supplied recordSeq must match the newest record.
  guards: The undoing role is the role (and ward) that acted, or a coordinator; now is within UNDO_WINDOW_MINUTES.
  guards: The subject has not changed since the step, and restoring it would not put the patient in a second bed or clash with an occupied bed number.
  guards: The complete proposed inverse must keep every leave attached to an occupied same-ward stay, with only one leave per stay; any restored or changed retained UMRN must have no other current owner. Blank, privacy-placeholder and UMRN not recorded values carry no retained identity claim.
  effects: Restores the saved snapshot of the step and consumes the Undo record. Notices that step raised are removed, except one already read, which stays marked Withdrawn: with its read stamp kept so it adds no unread count.
  effects: The audit evidence of the step and of the Undo stays.
  tests: tests/ward-tier1-undo.test.ts
  tests: tests/ward-undo-dependent-records.test.ts
  tests: tests/ward-undo-item93.test.ts
  tests: tests/ward-weekend-review-undo.dom.test.tsx
  Reviewed source: src/components/ward-management/ward-flow-reducer.ts:1702; SHA256 f2b68868ffebad1e491df08fe3920a7e6d5d08936c0d5cb89fa6fd7e5a92907d
  Reviewed source: src/components/ward-management/ward-flow-undo-events.ts:312; SHA256 ac5640faacb1d3da5f21614ca04cb59e9e9c777e1612aa3decfaea2edb45ad3c
- UNDO_RELEASE_STEP — modelled; event roles: coordinator, ward, ed, community, bed_manager
  Reviewed command model: takes back a released bed, confirmed discharge sign-off, cancelled transport, withdrawn ward request or cancelled planned admission. Item 93 (18 Dec 2026, D-470): also a planned arrival recorded by mistake.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:742
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1703
  Event/dispatch reference: src/components/ward-management/ward-flow-undo-events.ts:315
  Subject: One movement, one bed release, or one planned admission
  Before: As the release, confirm, cancel, withdraw or planned-arrival step left it
  After: Restored to before that step
  Scope: coordinator, ward, ed, community or bed_manager in the role table.
  payload: now; role; optional recordSeq; actingUnitId when ward; movementId, releaseId or plannedAdmissionId.
  guards: A matching Undo record exists for this kind of step on this subject; a supplied recordSeq must match the newest record.
  guards: The undoing role is the role (and ward) that acted, or a coordinator; now is within UNDO_WINDOW_MINUTES.
  guards: The subject has not changed since the step, and restoring it would not put the patient in a second bed or clash with an occupied bed number.
  guards: The complete proposed inverse must keep every leave attached to an occupied same-ward stay, with only one leave per stay; any restored or changed retained UMRN must have no other current owner. Blank, privacy-placeholder and UMRN not recorded values carry no retained identity claim.
  guards: For a planned arrival (CONVERT_PLANNED_ADMISSION), refused once any live record outside notices, Undo records and the audit trail names the stay it created (createdStayStillNamed), so no record is left pointing at no stay.
  effects: Restores the saved snapshot of the step and consumes the Undo record. Notices that step raised are removed, except one already read, which stays marked Withdrawn: with its read stamp kept so it adds no unread count.
  effects: The audit evidence of the step and of the Undo stays.
  tests: tests/ward-tier1-undo.test.ts
  tests: tests/ward-undo-planned-arrival.test.ts
  tests: tests/ward-planned-arrival-undo.dom.test.tsx
  Reviewed source: src/components/ward-management/ward-flow-reducer.ts:1703; SHA256 f2b68868ffebad1e491df08fe3920a7e6d5d08936c0d5cb89fa6fd7e5a92907d
  Reviewed source: src/components/ward-management/ward-flow-undo-events.ts:313; SHA256 ac5640faacb1d3da5f21614ca04cb59e9e9c777e1612aa3decfaea2edb45ad3c
- UNDO_PATIENT_RECORD — modelled; event roles: community, coordinator
  Reviewed command model: takes back a community treatment order recorded or ended, or a record archived in error.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:743
  Event/dispatch reference: src/components/ward-management/ward-flow-reducer.ts:1704
  Event/dispatch reference: src/components/ward-management/ward-flow-undo-events.ts:316
  Subject: One patient record
  Before: As the CTO or archive step left it
  After: Patient record restored to before that step
  Scope: community or coordinator in the role table.
  payload: patientId; now; role; optional recordSeq.
  guards: A matching Undo record exists for this kind of step on this subject; a supplied recordSeq must match the newest record.
  guards: The undoing role is the role (and ward) that acted, or a coordinator; now is within UNDO_WINDOW_MINUTES.
  guards: The subject has not changed since the step, and restoring it would not put the patient in a second bed or clash with an occupied bed number.
  guards: The complete proposed inverse must keep every leave attached to an occupied same-ward stay, with only one leave per stay; any restored or changed retained UMRN must have no other current owner. Blank, privacy-placeholder and UMRN not recorded values carry no retained identity claim.
  effects: Restores the saved snapshot of the step and consumes the Undo record. Notices that step raised are removed, except one already read, which stays marked Withdrawn: with its read stamp kept so it adds no unread count.
  effects: The audit evidence of the step and of the Undo stays.
  tests: tests/ward-tier1-undo.test.ts
  tests: tests/ward-retained-umrn.test.ts
  Reviewed source: src/components/ward-management/ward-flow-reducer.ts:1704; SHA256 f2b68868ffebad1e491df08fe3920a7e6d5d08936c0d5cb89fa6fd7e5a92907d
  Reviewed source: src/components/ward-management/ward-flow-undo-events.ts:314; SHA256 ac5640faacb1d3da5f21614ca04cb59e9e9c777e1612aa3decfaea2edb45ad3c
  Reviewed source: src/components/ward-management/ward-retained-umrn.ts:25; SHA256 7968243f077b9d5c9a6fe6a56385f48ff6a97aa39cfdeec8fe97f05919693d80
- RECORD_CARE_PLAN — modelled; event roles: ward, ed, community, coordinator
  Source-reviewed command model: a new Current care plan on the patient; the previous Current plan becomes Superseded.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:747
  Event/dispatch reference: src/components/ward-management/ward-patient-care-plan-events.ts:14
  Event/dispatch reference: src/components/ward-management/ward-patient-care-plan-reducer.ts:44
  Subject: A patient record's care plans
  Before: Patient exists, holding zero or more care plans (at most one Current)
  After: New Current plan appended; any earlier Current plan marked Superseded, never deleted
  Scope: Ward, ED, community or coordinator in EVENT_ROLE. Shared authenticated command scope additionally checks the permitted place and stored record; EVENT_ROLE alone is not place authority.
  payload: patientId; plan with type and what helps from fixed lists, agreed by (short text), typed dates, optional key contact and one short note
  payload: optional attachment as file type and size only (never the file or its name); role and now
  guards: Patient must exist; finite now; plan type and helps on their lists; agreed by and agreed date required
  guards: Short text over its limit refused, never shortened; attachment needs a listed type and a positive byte size; at most 20 plans per person
  effects: Replaces the patient's carePlans with the superseded list plus the new Current plan
  effects: Typed-text event: a session that sends it stops saving to browser storage
  tests: tests/ward-patient-care-plans.test.ts
  tests: tests/ward-event-permissions.test.ts
  Reviewed source: src/components/ward-management/ward-patient-care-plan-reducer.ts:44; SHA256 81b2b9c9bbb7a889db92d77884d605c9de1b2e9a2fa92089e527fb96c22c4386
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:742; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
  Reviewed source: src/components/ward-management/ward-patient-care-plans.ts:98; SHA256 e4c3e8bfa683b5155d38e018f3f5078ef74c0f1841d195b6d6858df5855baf3a
- RECORD_TRIBUNAL_HEARING — modelled; event roles: ward, community, coordinator
  Source-reviewed command model: a Mental Health Tribunal hearing date held on the patient as typed.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:748
  Event/dispatch reference: src/components/ward-management/ward-patient-care-plan-events.ts:22
  Event/dispatch reference: src/components/ward-management/ward-patient-care-plan-reducer.ts:81
  Subject: A patient record's tribunal hearing
  Before: Patient exists, with or without an earlier hearing date
  After: tribunalHearing holds the typed date, optional typed time, role and time recorded; any earlier hearing and outcome replaced
  Scope: Ward, community or coordinator in EVENT_ROLE. Shared authenticated command scope additionally checks the permitted place and stored record; EVENT_ROLE alone is not place authority.
  payload: patientId; date as YYYY-MM-DD; optional time as HH:MM; role and now
  guards: Patient must exist; finite now; a real calendar date; a 24-hour time when given
  effects: Shown as typed, never a countdown (D-93); a worded flag once the date has passed with no outcome
  tests: tests/ward-patient-care-plans.test.ts
  tests: tests/ward-event-permissions.test.ts
  Reviewed source: src/components/ward-management/ward-patient-care-plan-reducer.ts:81; SHA256 81b2b9c9bbb7a889db92d77884d605c9de1b2e9a2fa92089e527fb96c22c4386
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:743; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
  Reviewed source: src/components/ward-management/ward-patient-care-plans.ts:149; SHA256 e4c3e8bfa683b5155d38e018f3f5078ef74c0f1841d195b6d6858df5855baf3a
- RECORD_TRIBUNAL_OUTCOME — modelled; event roles: ward, community, coordinator
  Source-reviewed command model: the outcome of the recorded tribunal hearing, held beside its date.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:749
  Event/dispatch reference: src/components/ward-management/ward-patient-care-plan-events.ts:33
  Event/dispatch reference: src/components/ward-management/ward-patient-care-plan-reducer.ts:95
  Subject: A patient record's tribunal hearing
  Before: Patient exists with a recorded hearing date
  After: tribunalHearing.outcome holds Held, Adjourned or Cancelled with role and time recorded
  Scope: Ward, community or coordinator in EVENT_ROLE. Shared authenticated command scope additionally checks the permitted place and stored record; EVENT_ROLE alone is not place authority.
  payload: patientId; outcome from TRIBUNAL_OUTCOMES; role and now
  guards: Patient must exist; finite now; a hearing date must be recorded; outcome on the list
  effects: Clears the hearing-date-passed flag
  tests: tests/ward-patient-care-plans.test.ts
  tests: tests/ward-event-permissions.test.ts
  Reviewed source: src/components/ward-management/ward-patient-care-plan-reducer.ts:95; SHA256 81b2b9c9bbb7a889db92d77884d605c9de1b2e9a2fa92089e527fb96c22c4386
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:744; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
- SET_CULTURAL_SUPPORT_REQUEST — modelled; event roles: ward, ed, community, coordinator
  Source-reviewed command model: cultural support the person or family asked for, set or taken off.
  Permission source: src/components/ward-management/ward-flow-event-roles.ts:750
  Event/dispatch reference: src/components/ward-management/ward-patient-care-plan-events.ts:41
  Event/dispatch reference: src/components/ward-management/ward-patient-care-plan-reducer.ts:107
  Subject: A patient record's cultural support request
  Before: Patient exists, with or without a request
  After: culturalSupportRequested holds the listed request, or is removed when request is null
  Scope: Ward, ED, community or coordinator in EVENT_ROLE. Shared authenticated command scope additionally checks the permitted place and stored record; EVENT_ROLE alone is not place authority.
  payload: patientId; request from CULTURAL_SUPPORT_REQUESTS or null; role and now
  guards: Patient must exist; finite now; request on the list or null
  effects: Never derived from the Aboriginal status field; set only by this event
  tests: tests/ward-patient-care-plans.test.ts
  tests: tests/ward-event-permissions.test.ts
  Reviewed source: src/components/ward-management/ward-patient-care-plan-reducer.ts:107; SHA256 81b2b9c9bbb7a889db92d77884d605c9de1b2e9a2fa92089e527fb96c22c4386
  Reviewed source: src/components/ward-management/ward-flow-event-roles.ts:745; SHA256 cb8cd64466c627249bd9b4624fee32fbbd0d5fcdbf7f389fa21fa0e13bda39b6
  Reviewed source: src/components/ward-management/ward-patient-care-plans.ts:168; SHA256 e4c3e8bfa683b5155d38e018f3f5078ef74c0f1841d195b6d6858df5855baf3a

## 111 BOXES ON THE ROUTE MAP  (lane = how it is coloured)
- [expected] A community team
- [expected] A crisis service
- [expected] Police
- [expected] Ambulance
- [expected] Another hospital
- [expected] A doctor in an ED
- [expected] A GP
- [heading] Who raises it  ·  seven — A doctor in an ED may only raise it as an ED referral — they cannot claim another source.
- [expected] A referral is raised — Somebody has decided this person needs to go somewhere.
- [expected] Addressed to up to three places at once — Up to the configured recipient cap. Distinct named psychiatric wards can be addressed together; duplicate recipients and mixing a broad ward request with named ward requests are refused.
- [expected] ①  Sent to a community team — Named as free text — there is no register of teams to choose from.
- [expected] ②  Sent to a psychiatric ward — Carries what the bed must be: sex, gender, secure, involuntary, high-acuity nursing.
- [expected] ③  Sent to an emergency department — Must say what it is FOR: a bed, a psychiatric review, or a medical assessment.
- [expected] The team answers
- [end] Accepted — community follow-up — The arm ends here. It never becomes a bed search.
- [end] Declined — four reasons — Outside the team's catchment · needs inpatient care, not community follow-up · the client declined or could not be contacted · already open to another team.
- [stall] No answer yet — The arm remains queued until answered or withdrawn. Other acceptances do not cancel a community arm. Displayed waiting/overdue indicators do not decide or close it.
- [stall] The referrer withdraws just this arm — A narrow exception added 17 September 2026, and only while the arm is still queued — a team that has already answered keeps its answer. The bed request stands.
- [diversion] It can also begin part-way through a bed search — Redirecting a bed search to a community team raises a real referral of this kind — or reuses a queued arm already asking that same team, rather than asking twice. So this arm does not only start at the front door.
- [note] This arm is exempt from the automatic cancellation — In both directions. A ward accepting does not close it, and it accepting does not close the bed search. It is the only arm that behaves this way.
- [expected] The ward answers
- [expected] Accepted — Records the ward answer, with an optional named bed reservation on the referral. It creates no movement or admission.
- [end] Declined — seven reasons — No suitable bed · age band not provided here · no bed of that designation · no secure bed · belongs to another service · referred elsewhere · another reason.
- [stall] No answer at all — The destination remains waiting until answered, withdrawn or cancelled by a competing acceptance. Current target/overdue displays can flag waiting; they do not choose an answer.
- [diversion] Every other waiting arm is cancelled — Automatically, the moment a ward OR a department accepts — except the community arm, which is exempt in both directions. The referrer is neither asked nor told.
- [diversion] The referrer takes the WHOLE referral back — The default, and the opposite of the community arm's one-arm exception: every still-queued destination goes at once. If a bed search is already running it releases the held bed and cancels the transport, and closes as 'did not proceed'. Refused once transport has collected the patient — that needs a coordinator, not an automatic withdrawal.
- [stall] A ward cannot accept while a department's bed search is live — One referral, two arms: if the emergency department already raised the bed search, the ward arm is refused until that movement closes or arrives. Neither arm's screen shows the other.
- [expected] It lands on that department's board — And the referrer can see their patient sitting there.
- [expected] Expected to arrive — Triaged, and not here yet. It sits on a separate list from the referrals.
- [stall] Expected, and never arrives — A queued ED arm can be declined or withdrawn before arrival, removing this expectation. Otherwise it stays until arrival; past 72 hours the screen adds a reminder but changes no record.
- [expected] Marked present — The only door between the two lists. Stamped once; a repeat keeps the earliest time.
- [expected] The department answers, or acts
- [expected] Accepted — the department takes them — And every other destination still waiting is cancelled on the spot, including the ward request sent alongside it. The referrer is not asked.
- [end] Declined — three reasons only — Belongs to another service · referred elsewhere · another reason. The four bed-shaped reasons are withheld on purpose: an ED is not being asked for a bed.
- [expected] A doctor raises a bed search from here — This is what creates the record that moves. It can be linked back to the referral that sent them, or raised for somebody nobody referred.
- [end] The department decides no bed is needed — Six endings (discharge, community follow-up, medical admission, other hospital, left before seen, died), one behaviour: 'for community follow-up' raises no referral and tells no team — only the separate action below does that. Unwinds a held bed, an uncollected transport job and every live ward request. Refused once transport has collected them.
- [diversion] Referred straight to a community team instead — Ends the bed search and creates or reuses a real community referral. Available from the moment the bed search exists until the patient is collected — not only from a department. Refused once they are collected, and while a legal form has no conclusive examination outcome.
- [end] Left the department — Only recordable after an outcome has been recorded first.
- [seam] A separate movement is raised — Acceptance does not create the bed-search record. RAISE_REFERRAL creates it separately and can link it to the referral.
- [expected] Placement requested
- [expected] Wards are asked — One at a time, or several at once, up to three.
- [expected] A ward accepts in principle — Still no bed set aside.
- [expected] A bed is pulled and held — Empty, offered to nobody else. Four hours is the default, not a rule — a coordinator can set the hold anywhere between thirty minutes and four hours. The admission this creates now names the movement it came from — a join added by owner ruling on 21 September, and the first pointer of any kind between the patient's track and the bed's; it is empty for the beds seeded as already occupied, so anything reading it has to cope with nothing being there.
- [expected] Transport is booked — Five answers, none defaulted — provider, escort, CAD number, voluntary or involuntary, estimated time.
- [expected] Handover ready
- [expected] The crew accepts, and sets off
- [expected] The patient is collected — After this point, everything changes.
- [expected] The ward says they have arrived — Ward confirmation closes the movement and records the occupied stay. An officer Delivered stamp ends only the transport leg. STEP_BACK_STAGE refuses arrival; a separate scoped, time-limited Undo can correct the latest unchanged arrival snapshot.
- [expected] Occupied — on the ward
- [expected] Clinically ready to leave — The patient's departure and the named bed-release record proceed on two tracks.
- [stall] A ward declines — seven reasons — No bed · sex mix · no specialling · acuity mix · capability mismatch · bed pulled for an earlier referral · out of catchment.
- [stall] One ward's request is taken back — Seven reasons. The other wards asked carry on considering.
- [stall] The acceptance is withdrawn — A listed reason records why the acceptance is withdrawn. An uncollected pulled or stepped-back hold is released in the same act; cancel a live job first. Handover-ready and moving are refused.
- [end] The bed search is abandoned — Pulled from every ward still considering it, or — once a ward has accepted — the acceptance revoked and any held bed given back. It closes as 'did not proceed'. This is also where an examination outcome of a community order, or a revocation, lands while no bed is held yet.
- [stall] The held bed is given back — four reasons — NINE different actions delete that admission, not one — releasing the pull (four reasons of its own), releasing a held bed after transport was stopped, abandoning the bed search, the referrer withdrawing it, the department deciding no bed is needed, sending them to a community team instead, an examination outcome that ends it, releasing the bed a diverted journey held, and releasing the bed while reopening the search. Whichever it was, the admission record is deleted outright: nobody was ever in this bed.
- [stall] Transport cancelled before collection — A listed reason removes the job without moving the stage or automatically rebooking. The held-bed notice checks the admission link as well as stage, including a stepped-back pull.
- [diversion] The journey is stopped after collection — Three reasons, and somebody must say where the patient now is. The movement closes and the bed stays held.
- [record] Absent without leave is recorded — The occupied stay and held bed remain. The ward records absence, its steps and return against the admission; the current order can also create an action-inbox fact.
- [forced] A coordinator places them anyway — Eight of the bed checks can be passed by recording one of five reasons — the receiving team has agreed despite the mismatch · clinical urgency outweighs it · the bed information is known to be out of date · continuity with an earlier admission here · closer to home or family. Running out of one-to-one nursing or of high-acuity capacity can be passed the same way, and passing the acuity one also demands that the nurse unit manager was consulted.
- [stall] The one refusal nothing can override — If the ward is designated for one gender and the patient's recorded gender is the other, no reason passes it and the app will not even offer the list. Non-binary, Different term, and not-recorded genders can use the coordinator-reviewed exception. Every other bed check here can be forced; this one cannot.
- [forced] A patient with a non-binary, Different term, or unrecorded gender onto a single-gender ward — Only a coordinator, and only with one of six recorded reasons — a single room is available · the patient's stated preference, agreed with the ward · no single room is free and the ward agreed a plan for privacy · the only suitable ready bed, agreed with the ward · they know this ward from an earlier stay · closer to home or supports.
- [record] Record a form from the Forms page — The form selector and checked paper time reach the supported form-writing handler. Authorised users can save; refusal keeps the draft and shows the reason. This does not issue a legal instrument or calculate its statutory expiry.
- [diversion] No transport needed — Marked arrived straight from the held bed, with no journey recorded at all.
- [record] Pulling again when the bed is already held — Restoring an already-linked hold preserves its bed rather than consuming another. Current code rechecks the matching admission, patient placement, observation/high-acuity staffing, legal authority and gender before restoring the pulled stage.
- [stall] A held destination no longer suits — Current gender/legal facts are checked at forward steps. WITHDRAW_ACCEPTANCE can release an uncollected pulled or stepped-back hold atomically after any live job is cancelled; no obsolete three-step sequence should be assumed.
- [record] Cancellation keeps the bed facts separate — The hold is detected from the linked admission OR the pulled-or-later stage. Cancelling removes the job and preserves the bed and current stage, including after a step back.
- [record] The legal authority is revoked before collection — A revoked examination while a bed is held records the examination and flags release without refunding the bed. Acceptance, en-route and collection refuse while that hold is unresolved; physical arrival remains recordable.
- [diversion] Away at an ED, or on leave — An ED trip and leave name the occupied admission. Return records clear the relevant absence. Leave also records its kind and optional psychiatrist-authorisation answer; the bed stays held while away.
- [record] Closure limits corrections; admitted forms have a separate route — Most movement actions refuse closure. The admitting ward can still record a supported written form or typed expiry for a current occupied stay. STEP_BACK_STAGE refuses arrival, while a separate scoped Undo can reverse the latest unchanged transport/arrival snapshot within its window.
- [diversion] Sending a country patient home — Logged against the admission once it has been arranged off the system: home hospital, whether its ward agreed, road or flight, provider and tracking number. It books nothing. Only when the home ward agreed does it also open a new movement asking for a bed at home.
- [expected] Track one — the person leaves — Eight recorded departure destinations. A psychiatric transfer releases the sending ward bed while taking a receiving bed.
- [expected] Track two — the bed is released — Expected can go directly to discharged or pass through confirmed. The named admission leaving completes its release in the same write; capacity reconciliation prevents counting an already-recorded release or an over-capacity arrival twice.
- [stall] Stuck, or waiting on something — Seven things it can wait on, nine reasons it can be stuck. Neither is a stage.
- [end] Discharged to the community — Frees a bed.
- [diversion] Transferred to another psychiatric ward — Frees THIS ward's bed and gains the state nothing — the only one that is not a release.
- [end] Transferred to a general hospital — Frees a bed.
- [end] Moved to residential care — Frees a bed.
- [end] Left against advice — Frees a bed.
- [end] Died on the ward — Frees a bed.
- [end] Transferred to police or prison custody — Frees a bed.
- [end] Did not return — Frees a bed.
- [record] Is this the same person already? — Duplicate matching warns about number and demographic similarities. A duplicate record number blocks registration in both form and reducer; name similarity alone remains a review warning.
- [record] Add patient saves identity; referral saves intake — The current Add patient form asks for identity, optional gender and Aboriginal or Torres Strait Islander status. Clinical intake and location belong to the referral flow. Obsolete non-working Print/Save draft controls are hidden; the historical silent-discard finding no longer describes this screen.
- [record] Is the patient medically cleared? — Three answers, not two — unrecorded, cleared, and explicitly not cleared.
- [absent] The display follows wall-clock time — The provider updates elapsed wall-clock time at minute boundaries and catches up when the page becomes visible. A controlled test clock is separate. A display becoming overdue does not by itself prove that a domain action ran; check the event handler for that action.
- [record] Settings change current operational defaults — WardConfiguration carries twelve fields: access/decision/transfer/booking targets, parallel-recipient cap, pull hold, morning deadline, due-soon warnings and Forecast thresholds. A valid full draft is merged against its baseline or refused for conflicting fields; old optional keys take documented defaults.
- [record] Where they sit in the queue — Flagged urgent first, then the urgency tier, then whoever has waited longest, then the record's own id as a tie-break. Nothing else moves anybody up.
- [record] Duplicate bed requests are surfaced — The current duplicate-bed-request derivation finds multiple active requests for one linked patient and creates a coordinator fact row. It does not rank patients or choose a winner. This is distinct from a physical double-booking check.
- [record] Flagged urgent — Ten reasons. Lifts the patient above every urgency level, and re-sorts nothing on its own.
- [record] Escalated — Which wards were tried and who was rung. Six people it can be escalated to.
- [record] A ward states how many beds it can allocate — Set outright rather than counted up, and refused if it claims more beds than the ward physically has. Asking a ward to refresh it records that somebody asked, and moves no number at all.
- [record] The legal status changes — Four values. Changing it triggers nothing — even if it makes the accepted ward unlawful.
- [record] The legal paperwork arrives — Nine forms can be recorded as received — 1A, 3A, 3C, 3D, 5A, 5B, 6A, 6B, 6C. Receipt can be undone and recorded again; every expiry is a time a clinician typed.
- [record] An examination is recorded — Four outcomes. Only “a further examination is ordered” allows a second one.
- [record] The paperwork is written, continued, or attached — Written and continued forms record paper facts and clear legacy calculated clocks; same-form written-time edits preserve applicable typed facts. An admitted ward has a post-arrival route. A3C after3D is refused. A country1A extension requires a current country setting and a finite typed later paper expiry; no statutory duration is computed.
- [record] The ward's authority does not match the person's status — Two shapes, both named: an involuntary patient on a voluntary ward, and a voluntary patient on a locked one. It can be flagged, and it cannot be overridden: ward authority for an involuntary patient is never overridable (owner ruling, 25 September).
- [record] Somebody is told — Thirty-three kinds of notice. Written once, never rewritten, never deleted, never expiring.
- [record] The journey is diverted while it is under way — Only once the patient is actually in the vehicle — it is refused before collection, after arrival, and a second time on a movement already diverted. It records a reason and where they were taken instead. The held bed does not come back on its own: giving it back is a separate act, and refused unless this movement was in fact diverted.
- [stall] Expiry can be recorded for an admitted patient — The legal-event handler permits the ward to record a typed expiry for its admitted patient even when the movement is closed. This is a recorded time, not a computed legal limit. See ward-flow-record-legal-events.ts.
- [record] A clock somebody starts by hand — Two kinds, forty-eight hours and seven days, raised against a movement and cleared again. Only one can be open at a time — raising a second is refused, and so is clearing one that was never raised. Nothing starts it automatically and nothing expires it; it is a note about time, not a timer.
- [record] The rule for a bed kept during a medical trip — The unwired retention helper keeps the bed by default, including above the24-hour threshold; above threshold adds requiresReview. Only an explicit override changes freesBed. The numeric constant is24 while an adjacent historical provenance comment still says48.
- [record] A row appears in the coordinator's inbox — The current inbox derives fact rows from movements, stays, planned bookings and bed-meeting actions. Facts are acknowledged/owned/snoozed, never ticked away. The daily check is a commitment; its day-shaped ID can be completed and reopened.
- [record] Step-down, and what is holding the discharge up — Two settings on a known admission: step-down candidacy and one discharge barrier. The acting ward must match; a substantive barrier is refused for a stay under seven days. Neither moves a bed figure.
- [record] A discharge recorded the other way — A second event does exactly what recording a departure does, but only for a patient whose identity is linked, and only against the revision number the screen last read. Same result, different door.
- [record] The bed is being prepared — Cleaning/repair is a separate preparation flag. It does not directly rewrite the ward count, and a bed still being made ready may still be pulled (D-181 item 5).
- [record] Only the ward it belongs to may touch it — Confirming a release, reversing it, flagging it stuck, clearing that flag, marking the bed being cleaned, and finally freeing it are each refused to any other ward. It is what stops one ward's freed bed landing in another ward's figures.
- [record] The ward's own day, beside the patient's — A morning count a ward confirms, a message it can be sent, and a sweep that works out which beds on leave are worth warning about. None of them belongs to any one patient, which is why they sit off the journey rather than on it.
- [heading] Recorded alongside  · — Happens at some point without moving the journey.
- [heading] ←  Stalls, undos and endings — Grey goes back into the route. Teal does not.
- [heading] Read down the middle  ↓ — Read straight down.
- [heading] Diversions  → — It carries on, somewhere other than expected.

## 98 ACTIONS, and which boxes each is attached to
- RECEIVE_REFERRAL :: Raise a referral at the front door :: boxes = raised, addressed, armCommunity, armWard, armEd, srcCommunity, srcCrisis, srcPolice, srcAmbulance, srcHospital, srcEd, srcGp
- ADD_PATIENT :: Add a person who is not on file :: boxes = raised, rkDuplicate, rkIntakeLost
- RECORD_MEDICAL_CLEARANCE :: Record whether they are medically cleared :: boxes = addressed, rkClearance, edArrived
- RECORD_ARRIVED_IN_DEPARTMENT :: Mark that an expected patient has turned up :: boxes = addressed, edExpected, edArrived, edNeverArrives
- ACCEPT_REFERRAL :: Accept the referral :: boxes = wardAnswers, wardAccepted, othersCancelled, cmhtAnswers, cmhtAccepted, edAnswers, edAccepted, cmhtNothing, wardBlocked, dForced, dNonBinary
- DECLINE_REFERRAL :: Decline the referral :: boxes = wardAnswers, wardDeclined, cmhtAnswers, cmhtDeclined, edAnswers, edDeclined, cmhtNothing
- RECORD_REFERRER_WITHDRAWAL :: The referrer takes the referral back :: boxes = wardAnswers, cmhtWithdrawn, wardNothing, cmhtNothing, wardWithdrawn
- ADD_REFERRAL_CORRECTION :: Add a correction to a referral :: boxes = wardAnswers, addressed
- RECORD_LOCAL_BED_SOUGHT :: Record that a bed closer to home was looked for :: boxes = wardAnswers, addressed
- RAISE_REFERRAL :: Start a bed search from a department :: boxes = seam, placement, edRaise
- REFER_TO_UNITS :: Ask one or more wards :: boxes = asked, dForced
- ACCEPT_IN_PRINCIPLE :: A ward accepts in principle :: boxes = inPrinciple, dForced, dGenderHard
- DECLINE :: A ward declines the bed search :: boxes = sWardDecline
- WITHDRAW_WARD_REQUEST :: Take back one ward's request :: boxes = asked, sWithdrawWard
- WITHDRAW_ACCEPTANCE :: Undo a ward's acceptance :: boxes = sAcceptWithdrawn
- WITHDRAW_REFERRAL :: Abandon the bed search :: boxes = sAbandoned
- REFER_TO_COMMUNITY_TEAM :: Send them to a community team instead :: boxes = edToCommunity, cmhtFromSearch
- RECORD_ED_OUTCOME :: The department decides they need no bed :: boxes = edOutcome, edAnswers
- RECORD_NO_REFERRAL :: Record that nobody referred them :: boxes = placement, edRaise
- RECORD_ESCALATION :: Record an escalation :: boxes = asked, rkEscalate
- STEP_BACK_STAGE :: Correct the record backwards :: boxes = asked, inPrinciple, pulled
- PULL_PATIENT :: Take the bed :: boxes = pulled, dRepull, dForced, dGenderHard, dNoLongerSuits
- RELEASE_PULL :: Give the held bed back :: boxes = sPullReleased
- RELEASE_HELD_BED :: Release a bed left held by a stopped journey :: boxes = sStopTransport
- RECORD_TRANSPORT_NEED :: Record whether transport is needed :: boxes = booked, dNoTransport
- BOOK_TRANSPORT :: Book the transport :: boxes = booked
- HANDOVER_READY :: Confirm handover is ready :: boxes = handover, dNoLongerSuits
- TRANSPORT_ACCEPTED :: The crew accepts the job :: boxes = enroute, dNoLongerSuits
- TRANSPORT_EN_ROUTE :: The crew sets off :: boxes = enroute
- PATIENT_COLLECTED :: The patient is picked up :: boxes = collected, dNoLongerSuits
- PATIENT_ARRIVED :: The ward says they have arrived :: boxes = arrived, dNoTransport
- CANCEL_TRANSPORT :: Cancel the transport before collection :: boxes = sCancelTransport, dCancelLie
- STOP_TRANSPORT :: Stop the journey after collection :: boxes = sStopTransport
- RECORD_LEFT_DEPARTMENT :: Record that they have left the department :: boxes = edLeft
- RECORD_EXAMINATION :: Record an examination outcome :: boxes = dRevoked, rkExam, sAbandoned
- CHANGE_LEGAL_STATUS :: Change the legal status :: boxes = occupied, asked, rkLegalStatus
- RECORD_LEGAL_FORM_RECEIVED :: Mark a form as physically received :: boxes = occupied, rkForm
- CORRECT_LEGAL_FORM_RECEIPT :: Undo a form receipt :: boxes = occupied, rkForm
- RECORD_LEGAL_FORM_EXPIRY :: Record or extend a form's expiry :: boxes = occupied, rkForm, rkExpiryShut
- RECORD_MOVEMENT_GENDER :: Correct the recorded gender :: boxes = asked, pulled
- RECORD_LEAVING :: Record that the patient has left :: boxes = personLeaves, bedReleased, end0, end1, end2, end3, end4, end5, end6, end7
- RECORD_AWAY_AT_EMERGENCY_DEPARTMENT :: Record that they are away at an ED :: boxes = dAway
- RECORD_RETURNED_FROM_EMERGENCY_DEPARTMENT :: Record that they are back :: boxes = dAway
- RECORD_LEAVE_BED :: Record a bed as on leave :: boxes = dAway
- END_LEAVE_BED :: End a bed's leave :: boxes = dAway
- FLAG_BED_RELEASE :: Flag a bed as coming free :: boxes = bedReleased, ready
- CONFIRM_BED_RELEASE :: Confirm the discharge is going ahead :: boxes = bedReleased, ready
- REVERT_BED_RELEASE :: Put a confirmed discharge back to expected :: boxes = bedReleased, bedStuck, ready
- BLOCK_BED_RELEASE :: Flag a discharge as stuck :: boxes = bedStuck
- CLEAR_BED_RELEASE_BLOCK :: Clear the stuck flag :: boxes = bedStuck
- SET_BED_PREPARATION :: Mark a bed as being made ready :: boxes = bedReleased, rkPrep
- CONFIRM_CAPACITY :: Restate how many beds a ward has :: boxes = asked
- RECORD_WARD_INTAKE_CONSTRAINTS :: Record what is restricting a ward's intake :: boxes = asked
- REQUEST_CAPACITY_REFRESH :: Ask a ward to refresh its numbers :: boxes = asked
- CHANGE_URGENCY :: Change how urgent it is :: boxes = asked, rkUrgent
- FLAG_MOVEMENT_URGENT :: Flag it urgent :: boxes = asked, pulled, rkUrgent, rkQueue
- CLEAR_MOVEMENT_URGENT_FLAG :: Clear the urgent flag :: boxes = asked, pulled, rkUrgent
- RECORD_MOVEMENT_BLOCKER :: Say what is holding this up :: boxes = asked, pulled, handover
- CLEAR_MOVEMENT_BLOCKER :: Say nothing is holding it up :: boxes = asked, pulled, handover
- MARK_NOTICE_READ :: Mark a notice read :: boxes = rkNotice
- ACKNOWLEDGE_INBOX_ITEM :: Acknowledge an inbox row :: boxes = rkInbox
- COMPLETE_INBOX_ITEM :: Tick off an inbox row :: boxes = rkInbox
- REOPEN_INBOX_ITEM :: Reopen a completed row :: boxes = rkInbox
- ADVANCE_CLOCK :: Move the demonstration clock :: boxes = rkClock
- RESET_SCENARIO :: Reset the board :: boxes = NONE
- SET_SCENARIO :: Switch to a different simulated night :: boxes = NONE
- SET_CONFIGURATION :: Change the coordinator's settings :: boxes = rkSettings
- RECORD_PATIENT_DISCHARGE :: Record a patient’s physical departure :: boxes = rkDischarge, personLeaves
- OPEN_DISCHARGE_RECORD :: Open an authorised discharge record :: boxes = rkDischarge
- REVIEW_AUDIT_EVENT :: Record a governance review :: boxes = NONE
- RECORD_DIVERSION :: Divert a journey already under way :: boxes = rkDiversion
- RELEASE_DIVERTED_BED :: Give back the bed a diverted patient was holding :: boxes = rkDiversion
- SET_ARRIVAL_DETAILS :: Record how and when they are expected :: boxes = edExpected
- EVALUATE_ARRIVAL_LATENESS :: Work out whether an expected arrival is late :: boxes = edExpected
- SET_STEP_DOWN_CANDIDATE :: Mark somebody as a step-down candidate :: boxes = rkDischargePlan
- SET_DISCHARGE_BARRIER :: Record what is holding a discharge up :: boxes = rkDischargePlan
- SET_CLINICALLY_READY :: Record clinically ready and why not gone :: boxes = rkDischargePlan
- UPDATE_EXPECTED_DISCHARGE :: Set or move the expected discharge date :: boxes = rkDischargePlan
- RECORD_ADMISSION_CARE :: Record care journey fact :: boxes = rkDischargePlan
- RECORD_ADMISSION_FOLLOW_UP :: Record follow-up arrangement :: boxes = rkDischargePlan
- RECORD_MOVEMENT_MEDICAL_CLEARANCE :: Record medical clearance against the movement :: boxes = rkClearance
- UPLOAD_PATIENT_FORM :: Attach a file to the movement :: boxes = rkLegalWritten
- RECORD_LEGAL_FORM_WRITTEN :: Record that a legal form was written :: boxes = rkLegalWritten
- RECORD_LEGAL_FORM_CONTINUATION :: Record that a form was continued :: boxes = rkLegalWritten
- RECORD_COUNTRY_EXTENSION :: Record a typed country Form 1A extension :: boxes = rkLegalWritten
- FLAG_LEGAL_MISMATCH :: Flag that the ward's authority does not match :: boxes = rkLegalMismatch
- RAISE_EXPECT_FLAG :: Start a forty-eight-hour or seven-day clock by hand :: boxes = rkExpectFlag
- CLEAR_EXPECT_FLAG :: Clear the plan review flag :: boxes = rkExpectFlag
- RELEASE_AND_REOPEN_SEARCH :: Give the bed back and reopen the search, in one act :: boxes = sPullReleased
- CONFIRM_MORNING_ROLLUP :: Confirm the ward's morning count :: boxes = rkWardDay
- SEND_WARD_BUZZ :: Send a message to a ward :: boxes = rkWardDay
- EVALUATE_LEAVE_BED_WARNINGS :: Sweep the beds held during leave :: boxes = rkWardDay
- RECORD_REPATRIATION :: Log a repatriation arranged by phone :: boxes = dRepat
- RECORD_HANDOVER_SIGN_OFF :: Sign off the shift handover :: boxes = rkWardDay
- RECORD_CLINICAL_CONTACT :: Record that a team was contacted :: boxes = rkNotice
- DISPATCH_BROADCAST_ALERT :: Send a network-wide alert :: boxes = rkNotice
- ACKNOWLEDGE_BROADCAST_ALERT :: Acknowledge a network-wide alert :: boxes = rkNotice
- STAND_DOWN_BROADCAST_ALERT :: Stand down a network-wide alert :: boxes = rkNotice

## 11 STATE MACHINES
- A referral destination: states = raised | Waiting | Accepted | Declined | Cancelled | Withdrawn — a flag, not a state
- A movement: states = Movement created | Placement requested | Destination review | Accepted, awaiting bed | Bed pulled | Handover ready | Moving | Arrived | Closed — did not proceed
- An admission: states = No admission | Held | Occupied | Departed | Removed — not a state | Waitlisted
- A transport job: states = No job | Booked | Crew accepted | On the way to collect | Collected | Arrived | Stopped
- A bed release: states = Not flagged | Expected | Confirmed | Discharged | Stuck — a flag, not a stage | Being made ready — a flag
- The front door — an expect becomes a referral: states = Raised | Expected to arrive | In the department | Medically cleared — or not
- A patient's legal status: states = Voluntary | Referred for psychiatric examination | Detained awaiting examination | Involuntary inpatient
- An examination: states = Not examined | Further examination ordered | Inpatient order | Community order, or revoked | Superseded
- A notice: states = Nothing sent | Raised, unread | Read
- A row in the coordinator's inbox: states = Not showing | Showing | Acknowledged | Commitment completed
- A legal form's receipt: states = Not recorded as received | Recorded as received | An expiry, typed by a clinician

## 83 WORD LISTS the map names
- DECLINE_REASONS
- SUPPORT_SERVICE_TYPES
- ARRIVAL_CHECKS
- BED_RELEASE_STATES
- BED_RELEASE_WAITING_ON
- HEALTH_SERVICES
- COHORTS
- BLOCKERS_MEANING_NOTHING_IS_BLOCKING
- SEXES
- RECORDED_SEXES
- URGENCY_LEVELS
- ATS_CATEGORIES
- TRAVEL_MODES
- ARRIVAL_MODES
- UPLOADED_FILE_TYPES
- SEX_DESIGNATIONS
- REFERRAL_GENDERS
- MOVEMENT_STAGES
- STEP_BACK_REASONS
- PAPER_EXPIRY_CORRECTION_REASONS
- LEGAL_FORM_MAKER_ROLES
- LEGAL_FORM_COPY_STATES
- LEGAL_FORM_ENDINGS
- LEGAL_FORM_CONSENT_STATES
- TRANSPORT_PROVIDERS
- TRANSPORT_LEGAL_STATUSES
- TRANSPORT_EXCEPTION_GAPS
- TRANSPORT_EXCEPTION_REASONS
- ESCORT_TYPES
- MOVEMENT_REFERRAL_ABSENCE_REASONS
- PULL_FORM_FIELDS
- EXAMINATION_OUTCOMES
- PSYCH_REVIEW_GRADES
- ED_OUTCOMES
- REFERRAL_SOURCES
- REFERRAL_STATES
- COMMUNITY_DECLINE_REASONS
- HOME_REGIONS
- REFERRAL_DESTINATION_KINDS
- REFERRAL_PURPOSES
- COMMUNITY_REFERRAL_PURPOSES
- REFERRAL_ADDRESSING_STATES
- SUBURB_UNKNOWN_REASONS
- REFERRED_BY_KINDS
- ABSENCE_STEPS
- URGENCY_CHANGE_REASONS
- LEGAL_STATUS_CHANGE_REASONS
- LEGAL_FORM_RECEIPT_CORRECTION_REASONS
- RELEASE_PULL_REASONS
- CANCEL_TRANSPORT_REASONS
- STOP_TRANSPORT_REASONS
- TRANSPORT_WHEREABOUTS
- FOUND_PLACES
- DIVERSION_REASONS
- ESCALATION_CONTACTS
- BED_RELEASE_BLOCKERS
- HOLD_UP_BED_STATES
- WITHDRAWAL_REASONS
- WARD_REQUEST_WITHDRAWAL_REASONS
- OVERRIDE_REASONS
- REFERRAL_CAP_REASONS
- NOT_ON_SENDING_WARD_REASONS
- BED_PREPARATION_NOTES
- GENDER_PLACEMENT_REASONS
- URGENT_MARK_REASONS
- WARD_INTAKE_CONSTRAINTS
- DISCHARGE_DELAY_CLEAR_REASONS
- ADMISSION_STATES
- FOLLOW_UP_STATES
- DISCHARGE_BARRIERS
- PULL_RELEASE_REASONS
- DISCHARGE_ROLE_LABELS
- PLANNED_ADMISSION_REASONS
- PLANNED_ADMISSION_CANCEL_REASONS
- PLANNED_ADMISSION_STATES
- RELEASE_BANDS
- GENDERS
- PATIENT_FIELDS
- ELIGIBILITY_GATES
- CARE_PLAN_TYPES
- CARE_PLAN_HELPS
- TRIBUNAL_OUTCOMES
- CULTURAL_SUPPORT_REQUESTS