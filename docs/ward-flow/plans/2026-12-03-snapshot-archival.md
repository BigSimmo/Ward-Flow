# DEF-24a — Keep multi-year history outside the active snapshot

_Draft for Josh and the Ward Flow backend owner. Source checked against `30be6d0d1` on 3 December 2026. Updated 5 December 2026 with Josh's ruling that the archive also moves departed stays and patients, and with the measured growth below._

Extend the existing archive to hold completed episodes, departed stays and the patients who no longer have a live stay, with a scoped History reader for older pages. Set the rollout threshold by measured workload. Keep the current 8 MiB limit and preserve records and audit history. This plan covers the synthetic prototype. Decisions about retention, disposal or real data belong in [Retention, correction and backup](../RETENTION-AND-BACKUP.md).

## The size limit and what reaches it

The record-split workspace still checks the JSONB byte estimate for the whole snapshot. The current save path warns and tries to archive above 6 MiB, and a snapshot still over 8 MiB after the attempt is refused. A single record has a separate 1 MiB cap. The usual archive window is 30 days. Above the pressure threshold it is seven days. Routine work can run after commit, while pressure relief runs in the save transaction. [Store](../../../backend/ward-flow/postgres.mjs) · [Thresholds](../../../backend/ward-flow/config.mjs) · [Record accounting](../../../backend/ward-flow/records.mjs)

The archive takes closed movements, referrals whose movements can all go, and closed broadcast alerts. A record referenced by something staying live remains live. Patients and stays are outside those archive collections. The History endpoint reads the latest 5,000 archive records for a workspace generation and supplies revision and scoped floor information. An archive with several years of episodes therefore needs older-page retrieval even when its live snapshot fits. [Archive engine](../../../backend/ward-flow/engine.ts) · [History reader](../../../backend/ward-flow/workspace-archive.mjs)

The 3 December audit consolidation reported 13.94 MB for a 5,000-patient fixture. That is a historical result, with an unspecified MB convention. An independent Windows run on Node 24.22.1 and `30be6d0d1` measured the following valid synthetic worlds using the same `jsonbTextByteLength` function as the store.

| Synthetic world with 5,000 patients                     | Total stays | Before archiving, bytes | After archiving, bytes |
| ------------------------------------------------------- | ----------: | ----------------------: | ---------------------: |
| Patient directory growth alone                          |         311 |               3,003,719 |              2,997,049 |
| One additional completed stay for each added patient    |       4,900 |               6,255,100 |              6,248,430 |
| Two additional completed stays for each added patient   |       9,489 |               9,506,481 |              9,499,811 |
| Three additional completed stays for each added patient |      14,078 |              12,757,862 |             12,751,192 |

To reproduce the sample, start with `seedWorld` on 25 October 2026 UTC. Extend its 411 patients to 5,000 with copies of the first seed patient with a recorded UMRN and no community order, assigning a unique synthetic patient ID and UMRN to each copy. Take the first departed stay with no follow-up. Copy it zero to three times per added patient, assigning unique stay IDs and matching patient IDs, with no referral or movement link. Validate each serialised world with `validWorld`, then run `archiveClosed` on 25 October 2029 UTC with the normal 30-day window and a one-day pressure stress case. Both removed seven existing archive-eligible records and the same 6,670 bytes. The largest individual row in the measured fixtures was 2,810 bytes. A separate local run passed the engine test that compresses an over-limit world built from archivable movements. Its database counterpart was skipped. [Existing archive tests](../../../backend/ward-flow/archive.test.mjs)

These figures establish one reproducible growth path. More of the existing movement archive can help movement-heavy traffic. Completed stays and retained patient rows need separate treatment.

## Measured growth: stays and patients, not movements, fill the snapshot (5 December 2026)

Josh ruled on 5 December 2026 (card, 01:36Z) that the archive also moves departed stays and patients out of the live snapshot. The reason is measured. An offline run of the same store size function over a synthetic world grown year by year (304 beds, the seed's per-stay record sizes, no real data) shows the live snapshot passing the 8 MiB limit (`MAX_WORLD_BYTES`, [`postgres.mjs:63`](../../../backend/ward-flow/postgres.mjs)) in the first year, even though the movement archive keeps working. Evidence: `master-plan-5-dec/group3/archive/` (`archive-size.mjs`, `results.json`, `report.md`).

| Scenario (stay length, occupancy) | Stays at 1 year | Live snapshot at 1 year | At 3 years | At 5 years | Years to reach 6 MiB warning | Years to reach 8 MiB limit |
| --------------------------------- | --------------: | ----------------------: | ---------: | ---------: | ---------------------------: | -------------------------: |
| Base (14 days, 90%)               |           7,133 |                 9.9 MiB |   27.7 MiB |   45.5 MiB |                          0.6 |                        0.8 |
| Low volume (21 days, 85%)         |           4,491 |                 6.4 MiB |   17.1 MiB |   27.8 MiB |                          0.9 |                        1.3 |
| High volume (10 days, 95%)        |          10,541 |                16.3 MiB |   46.9 MiB |   77.4 MiB |                          0.3 |                        0.5 |

Base case: 9.9 MiB at one year, 27.7 at three and 45.5 at five, against the 8 MiB limit. The same data gzips to well under 1 MiB at every point, so the cost is live JSONB size, not stored size. Archiving movements alone cannot help, because departed stays and patients are not in the archive collections, and they dominate.

What this means for the plan:

- **Scope.** Step 3 below moves departed stays that have no live blocker, and then the patients who have no live stay, referral, movement or follow-up left. Both are in scope now. Nothing is disposed of: they move to the archive and stay readable through the scoped History reader.
- **Order.** The bounded History reader (step 2) must come first, because a desk that cannot reach an archived stay or former patient would lose information it can see today.
- **Identity.** Duplicate-UMRN and identity checks stay in the live service, so a returning person resolves to the same identity (step 3). Real-data retention and disposal remain with [Retention, correction and backup](../RETENTION-AND-BACKUP.md).
- **Release test.** The 1, 3 and 5 year fixtures above become the size cases in the release criteria: each must fall below the 6 MiB warning after compaction, with every record still accounted for.
- **Status.** The build stays parked until before real data (Josh, 5 December 2026). The prototype does not reach the limit in its current use, because the demonstration seed is about 0.5 MiB.

## Proposed implementation order

1. **Measure by collection on offline fixtures.** Record bytes, counts, archive-eligible bytes, and remaining bytes by reason. Cover one, three and five years, with closed and still-linked episodes, growth in the directory, append-only logs, long notes and repeated presentations. Include a valid world whose retained active data alone exceeds the cap. Produce aggregate figures without record identifiers, names or typed text. Use the existing size warning for pilot observation, subject to separate authority for any hosted observation.
2. **Read history in bounded pages before moving more records.** Add a stable cursor on the existing archive order with a snapshot revision and workspace generation. Apply the existing role, place, membership and record-view checks to every page and detail open. Keep archive counts, cursor floors and delta responses from disclosing hidden records. Verify History and approved exports show older records without downloading them onto every active desk.
3. **Move eligible completed episodes with all their links.** Start with departed stays past an owner-approved window, then the patients left with no live stay (Josh, 5 December 2026). Keep stays referenced by active movements, planned arrivals or occupied/away beds, unresolved follow-up, leave and legal tasks, review, outstanding receipts or Undo. Use an explicit dependency check with fixtures for each blocker. Preserve graph members, identities, attachments, place and legal provenance, and audit references. If retained patient data later dominates, put older patient details behind a scoped reader while reserving identity and duplicate-UMRN checks in the active service. A later presentation must resolve the same identity using the current authority. Changing identity retention or data disposition needs an owner decision.
4. **Prove transfer and recovery before changing any workspace.** Move a batch with an idempotent key based on workspace, generation, collection and record ID, keeping the archive copy and removal from the live snapshot in one transaction with the existing revision lock. Test rollback, retries, failures between copy and removal, concurrent saves, repeat archive runs and archive reads around a new revision. Check counts, references, byte totals, and content digests against the source. Run a local PostgreSQL recovery drill that opens both current and older records, then restores from a verified backup. Keep the previous reader compatible during rollout. A restore that would unpack more than 8 MiB into the live snapshot must be rehearsed separately before it is used as a rollback option.

## Release criteria

- Mixed-history fixtures above 8 MiB fall below the current 6 MiB warning after compaction while every active, retained and archived record remains accounted for. The still-linked and active-only cases keep their data and fail the size guard safely when they cannot fit.
- A supported desk can save, reload, recover from a conflict, find an old episode and reopen a former patient record within its current authority. A different desk cannot infer a hidden record from a count, cursor, detail response or error. Audit remains append-only.
- The phased rollout fits the measured read and write budgets, preserves recent archive deltas and succeeds after rollback in an isolated synthetic database. Confirm the archive window, pilot measurements and rollback ownership before implementation goes beyond offline fixtures. No disposal or provider change is proposed here.
