# Replaced Ward Flow decisions

The [decision register](../../ward-flow/decisions.md) records the current status and replacement for each entry. The following text is retained as historical evidence.

<!-- docs-script-refs:historical-start -->

## D-1. Ward Flow is local only, with no linked repository (Replaced by D-27)

- **Date:** 25 September 2026. **Decided by:** Josh.
- **Decision:** All Ward Flow work lives on Josh's own computer, in
  `D:\Worktrees\Database\ward-lead` and worktrees made from it. No GitHub repository is linked.
  Nothing is pushed, and no pull request is opened, unless Josh asks.
- **Why:** The ward line shares history with the live PsychSift app, where pushing to `main`
  deploys the app and changes the live clinical database. Keeping Ward Flow local removes that risk.
  "Fold into main" always means the local ward line, never GitHub (ruling of 12 September).

## D-29. Act time limits shown as a labelled synthetic demo (4 October 2026)

- **Date:** 4 October 2026. **Replaced by D-70** (20 October 2026). **Decided by:** Josh (item 13 thread: "Go ahead for act drafting task",
  then "Ok I give permission" after reviewing the draft of the Act time limits).
- **Decision:** This narrows D5 for one purpose. The Legal forms screen may show the Mental Health
  Act period for a recorded form, with its section reference. It is labelled "Synthetic demo, not
  legally checked" and counts down from the written time a person typed. Only periods with a written
  source appear. They are held in one file,
  `src/components/ward-management/legal-forms/act-periods-demo.ts`, and the section-citation guard
  exempts that file and its test only. The typed expiry from the paper form stays the record, and
  the engine still never writes a computed `dueAt`. Forms 1B and 3D have no period until a source is
  confirmed. Everything else in D5 is unchanged.
- **Why:** Josh asked for statutory countdowns as a clearly labelled synthetic demo. The WA legal
  review on the "before any real patient" list is still required before any real use.

## D-36. Affirmation of External Governance & Clinical Safety Hard Gates (6 October 2026) (Replaced by D-87)

- **Date:** 6 October 2026. **Decided by:** Josh (affirming Item 63 ruling of 17 September 2026).
- **Decision:** The 10 external human, legal, and ethical governance gates remain formally parked hard gates until the prototype progresses toward production readiness and before ANY real patient data or live EHR connection is permitted (per Item 63):
  - External Privacy & Multi-Tenant Azure Entra ID isolation.
  - WA Crown Law formal legal sign-off on Mental Health Act statutory forms and statutory limits.
  - Production multi-tenant cloud database connection and disaster recovery.
  - Live phone-verified statewide mental health service directory.
  - Formal appointment of an Australian Clinical Safety Officer (CSO) and live hazard log.
  - Independent Aboriginal Cultural Safety Review commissioned by Josh.
  - TGA Medical Device (SaMD) regulatory classification.
  - Formal External Privacy Impact Assessment (PIA).
  - Post-Incident Review (PIR) forensic audit logging standard.
- **Why:** These activities require external institutional, legal, and regulatory processes that cannot be simulated or solved in code. They are intentionally decoupled from the demonstration prototype per the Prototype Operating Mode.

## D-37. External Governance Hard Gate Operational Postures & Resolution Roadmap (6 October 2026) (Replaced by D-87)

> **Implementation clarification — 8 October 2026 (evidence, not a new owner ruling):**
> D-37 records intended standards and internal adoption. It does not constitute
> institutional, legal or TGA approval. Local roles are simulated, not authenticated
> staff accounts; the private Azure snapshot service is not shared service persistence;
> runtime logs are mutable and do not provide authenticated tamper-evident PIR exports.
> D-18 stops browser persistence after typed-text events. The current legal forms
> mapping identifies Form 5A as a community treatment order and Forms 6A/6B as
> inpatient treatment orders; the earlier 5A inpatient wording below is corrected.
> TGA exclusion/exemption applicability requires a function-scoped intended-purpose
> assessment; an excluded function and an exempt medical device have different duties.
> See [production-readiness evidence](../../ward-flow/governance/PRODUCTION-READINESS.md).

- **Date:** 6 October 2026. **Decided by:** Josh (product owner & psychiatrist).
- **Decision:** Following full review of the 10 parked external governance gates (Item 63 and Decision D-36), formal operational postures, clinical standards, and resolution pathways are ratified across all 9 domains:
  1. **External Privacy & Service-Scoped Authority:** Ratified 4-tier Role-Based Access Control (RBAC) specification: (1) Statewide Bed Coordinator, (2) Inpatient Nurse Unit Manager / Bed Manager, (3) ED Psychiatric Liaison Clinician, (4) Executive / Operations Viewer. Local demonstrations continue using mock role simulation; Entra ID SSO will map directly to these 4 roles during live hospital hosting commissioning.
  2. **WA Crown Law Legal Advice on Forms & Statutory Limits:** Ratified the "Advisory Notice Only" doctrine. Software displays advisory timers and countdown alerts based strictly on clinician-recorded timestamps; software never computes binding legal expiry or automatically alters/detains/discharges a patient under the WA _Mental Health Act 2014_. Physical signed statutory forms remain authoritative. Involuntary inpatient placements (`Forms 6A/6B`; Form 5A is a community treatment order) remain strictly locked to gazetted authorised hospital beds. Pre-drafted compliance pack (`docs/ward-flow/governance/WA-MENTAL-HEALTH-ACT-COMPLIANCE.md`) approved for State Solicitor's Office / Office of the Chief Psychiatrist submission.
  3. **Authoritative Multi-Tenant Persistence & Live Cloud Recovery:** Ratified cloud database deferral standard (affirming D-18). Backend Azure code and optimistic concurrency control (`expectedRevision`) are complete and verified; live cloud database connection remains parked until Health Service Provider pilot funding and dedicated GovNext network commissioning. Local JSON scenario persistence remains active for demonstrations.
  4. **WA Health Verified Service Directory:** Ratified "Advisory Directory with Coordinator Override" standard. The transcribed 2026 WA Health catchment schedule (~537 suburbs and catchments) is adopted as the demonstration baseline; live clinic-by-clinic phone audit is parked until site onboarding. Bed coordinators may manually assign out-of-catchment clinics by recording an auditable reason flag.
  5. **Clinical Safety Officer & Live Hazard Log:** Ratified Clinical Safety Case (`docs/ward-flow/governance/CLINICAL-SAFETY-CASE.md`) as the formal baseline. Josh acts as Clinical Sponsor / Lead Psychiatrist; Hazards HAZ-01 through HAZ-05 are actively mitigated in code; formal appointment of an external certified Australian CSO (or Health Service Clinical Governance Unit) is scheduled as an entry gate prior to real-patient clinical pilot.
  6. **Aboriginal Cultural Safety Review:** Ratified Aboriginal Cultural Safety Charter (`docs/ward-flow/governance/ABORIGINAL-CULTURAL-SAFETY-CHARTER.md`). The review is formally retained as an independent external engagement commissioned directly by Josh with Derbarl Yerrigan, WACHS Aboriginal Health Strategy, AHCWA, and Aboriginal Lived Experience representatives when real-world deployment is planned.
  7. **Medical Device TGA / SaMD Classification:** D-37 records an internal position, not a TGA determination. The classification remains pending a qualified assessor's review of each function, its intended purpose, claims and intended users against current TGA instruments, and a signed determination. Exclusion and exemption are distinct; an exempt clinical decision support software device remains a regulated device with applicable obligations. The internal position is that Ward Flow is an operational bed-coordination tool that does not automate diagnosis or therapy, does not process raw physiological signals, and requires independent clinician verification for all placement decisions (per D-31).
  8. **External Privacy Impact Assessment:** Ratified Privacy Architecture Standard. 100% synthetic patient isolation guaranteed; data minimisation on public flight decks and ward boards (Bed ID, initials, age, gender code, legal status only); detailed clinical notes restricted to authenticated role-scoped views. External legal PIA scheduled during hospital IT onboarding.
  9. **Post-Incident Review Architectural Scope:** Ratified PIR Immutable Telemetry Specification. The system captures append-only timeline events under Invariants I-01 through I-14 (recording occurrence, dispatch, and commit timestamps, user ID, prior state, new state, and clinician override reasons). A single-click "PIR Chronology Export" standard is adopted to supply tamper-evident chronologies for hospital clinical incident reviews (SAC 1) and Coronial inquiries.
- **Why:** Replaces passive parking with definitive, clinically and legally defensible governance standards across all 10 items, establishing complete pre-pilot governance readiness.

## D-241. The 22 November merge freeze is confirmed (15 November 2026)

- **Date:** 15 November 2026, 3:00 PM AWST (07:00 UTC). **Decided by:** Josh, "Yes to all recommendations", answering the coordinator's list whose item 13 recommended yes to the 22 November freeze so the demo build stays stable.
- **Decision:** D-184's freeze stands: nothing merges into `main` after 22 November 2026 until after the demo, so Josh rehearses on the final screens. Work finished after that date waits in its pull request.
- **Boundary:** a process rule only. No clinical value, screen or data change.

## D-249. Keep today's logo until after the demo (15 November 2026)

- **Date:** 16 November 2026, 2:15 AM AWST (15 November, 18:15 UTC). **Decided by:** Josh, on a decision card: "Keep today's for now", answering "Which logo should become Ward Flow's own?".
- **Decision:** Today's marks stay for the demo, as D-185 planned. The four options (A Arrival, recommended; B Level; C Bed board; D Stepping stones) are kept for the choice after the demo, in `/mnt/project-files/ward-flow-logo/` and the review page https://claude.ai/artifact/HV5gg3RNUQBnQY5yMTEKw4.
- **Why:** a logo change touches the tab, home-screen icons, rail and front door just before the demo.
- **Boundary:** no logo, icon or brand file changes now.

<!-- docs-script-refs:historical-end -->
