# BedChart hospital interface: what a hospital IT team needs to know

<!-- last-checked: 2026-12-02 -->

**Document only. No build is approved (D-330).** Nothing here connects BedChart to a hospital system, and the owner is holding integrations (see [backlog.md](backlog.md)). BedChart holds synthetic data only. This page describes what the code does today, drawn from `src/components/ward-management/integration/hospital-feed.ts`.

## Status

A preview-only reader exists. It parses one pasted HL7 v2 ADT message and says what BedChart would suggest. It makes no network call and changes no record. Tests: `tests/ward-hospital-feed.test.ts`. A simulator (`hospital-feed-sim.ts`) makes invented messages for the Tools inbox; they live in memory and clear at sign-out.

## What BedChart reads today

HL7 v2 ADT messages (segments MSH, EVN, PID, PV1):

| Event | Meaning   | Handling                                                                                            |
| ----- | --------- | --------------------------------------------------------------------------------------------------- |
| A01   | Admit     | Suggests checking the ward bed board                                                                |
| A02   | Transfer  | Suggests checking ward and bed                                                                      |
| A03   | Discharge | Suggests checking the discharge is recorded                                                         |
| A04   | Register  | Only an emergency attendance (PV1-2 = `E`) suggests a bed request; any other class suggests nothing |

## What it refuses, and why

Anything else is refused, not guessed at. Today that includes A08 (demographic update), A11/A12/A13 (cancel admit, transfer, discharge), A21/A22 (leave out and in), A38 (cancel pre-admit) and A40 (patient merge). Refusal is safe, but a cancelled discharge or a leave of absence would leave the board wrong, and a merge is a wrong-patient risk that needs a deliberate design. Handling these with a stated reason is the next proposed step, not built.

## Identifier

BedChart matches on record number only (PID-3), never on name or date of birth. Today it accepts only the synthetic `UMnnnnnn` form and refuses any other number before reading further. Which real identifier (hospital MRN, state URN or IHI) a site sends is to be agreed per site.

## Location mapping

Not built. PV1-3 (ward, room, bed) is read but not mapped to a BedChart unit or bed. A table of the hospital's ward codes against BedChart units is needed before any message could touch a bed.

## Transport and acknowledgements

None yet. There is no listener, no endpoint, no ACK or NACK, and no replay of missed messages. Two options for discussion: HL7 v2 over MLLP through the hospital's interface engine, or FHIR R4 (Encounter, Location, Patient). Neither is chosen.

## Freshness

Ward bed counts carry a source tag and `staleAfterMinutes` (for example 15 minutes for a feed count, 90 for a ward count; `src/components/ward-management/ward-sites.ts`), so a stale feed is shown as stale rather than trusted.

## Safety stance

Preview, then a person confirms. The feed never acts alone, never guesses, never reads legal status (it stays typed by a person) and refuses a message it cannot read whole. A duplicate control id (MSH-10) is refused.

## Questions BedChart needs a hospital to answer

1. Which patient administration system, and which version of HL7 v2 or FHIR does it send?
2. Is there an interface engine, and may it send over MLLP or HTTPS?
3. Which identifier will PID-3 carry, and in what format?
4. What are the ward and point-of-care codes, and which BedChart unit does each map to?
5. How are cancellations, leave and merges sent?
6. Does the hospital expect acknowledgements, replay of missed messages, or bed status sent back?
7. Who is the data custodian, and when will the privacy impact assessment and hosting approval happen?

Related: [OPERATIONS-RUNBOOK.md](OPERATIONS-RUNBOOK.md), [decisions.md](decisions.md).
