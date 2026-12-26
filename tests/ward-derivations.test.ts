// tests/ward-derivations.test.ts
import { describe, expect, it } from "vitest";

import { isClockBreached } from "../src/components/ward-management/ward-clock";
import {
  buildActionInbox,
  destinationNoLongerLawful,
  eligibleCandidatesAmong,
  INFORMATIONAL_GATES,
  isOpen,
  transportLeg,
  unitCapacity,
} from "../src/components/ward-management/ward-derivations";
import { arrivalTiming } from "../src/components/ward-management/ward-arrival-timing";
import { divertedAwaitingRelease } from "../src/components/ward-management/ward-stage-copy";
import { eligibility, requiresAuthorisedDestination } from "../src/components/ward-management/ward-eligibility";
import {
  DECLINE_REASONS,
  PARALLEL_REFERRAL_CAP,
  type Decline,
  type Movement,
  type MovementId,
  type TransportJob,
} from "../src/components/ward-management/ward-model";
import { wardMovements } from "../src/components/ward-management/ward-movements";
import { allUnits, NOW_ANCHOR, siteByCode } from "../src/components/ward-management/ward-sites";

function transportJob(overrides: Partial<TransportJob> = {}): TransportJob {
  return {
    id: "TR-TEST",
    provider: "Patient transport service",
    escortRequired: true,
    ...overrides,
  };
}

// A real, valid, open fixture movement to spread from when a test needs to inject its own
// movement list — same approach as tests/ward-pressure.test.ts's `movementFrom`. Object.assign
// rather than spread, because `{ ...base, ...Partial<T> }` widens every overridden field back to
// optional under TypeScript's spread-merge rules even though every field is present at runtime.
const inboxBaseMovement = wardMovements.find((movement) => movement.id === "WF-002");
if (!inboxBaseMovement) throw new Error("Fixture movement WF-002 is required as a template for ward-derivations tests");

function movementFrom(overrides: Partial<Movement>): Movement {
  return Object.assign({}, inboxBaseMovement, overrides);
}

describe("buildActionInbox", () => {
  // RULING 1 (Task 8): buildActionInbox used to build each of its three categories with
  // `.find()`, so it could only ever report one movement per category. Expected numbers here
  // are derived from `wardMovements` itself, never hard-coded, so this test keeps proving the
  // real count rather than pinning today's fixture size — a shape kept below even though the
  // legal-timing category is dormant (see the next test): if a `dueAt` ever returns to this
  // fixture, `.find()` regressing to one-item-per-category must still be caught here.
  it("emits no legal-timing item for the real fixture, which carries no past-due deadline", () => {
    const expectedIds = wardMovements
      .filter(
        (movement) => movement.legalForm?.dueAt !== undefined && isClockBreached(movement.legalForm.dueAt, NOW_ANCHOR),
      )
      .map((movement) => `legal-${movement.id}`)
      .sort();

    const items = buildActionInbox(wardMovements, NOW_ANCHOR, allUnits())
      .filter((item) => item.id.startsWith("legal-"))
      .map((item) => item.id)
      .sort();

    // 2026-08-23: neither a Form 1A nor a Form 3B carries a `dueAt` any longer (see
    // `LegalForm`'s own doc comment in ward-model.ts) — the only other legal-form kinds in this
    // fixture, the transport/transfer forms 4A/4C, still carry one but are not currently due in
    // the past — so this category is empty on today's fixture. `expectedIds`/`items` still
    // agreeing on that, computed independently, is the proof that `buildActionInbox` itself has
    // not silently started fabricating a breach.
    //
    // This is an ABSENCE check and cannot catch a `.find()` regression. The positive proof that
    // the legal category emits one item PER movement lives in the next test, which injects its
    // own movements rather than relying on a fixture that no longer contains a breach.
    expect(expectedIds).toHaveLength(0);
    expect(items).toEqual(expectedIds);
  });

  /**
   * Fix wave 1, finding 3 — the restored `.find()`-regression guard for the legal category.
   *
   * The original test asserted `expectedIds.length > 1` against the real fixture. After the
   * 2026-08-23 correction the fixture carries no past-due 1A/3B at all, so that assertion was
   * changed to `toHaveLength(0)` and the guard silently stopped guarding: appending `.slice(0, 1)`
   * to `breachedLegal` in ward-derivations.ts — the exact historical `.find()` regression this
   * test exists to catch — left the whole suite green (measured: 45 passed).
   *
   * `buildActionInbox(movements, now)` takes an explicit array, so the fix is to inject two
   * qualifying movements instead of hoping the fixture contains some. Both carry a Form **4A**
   * ("Transport order"), which is about moving a person and is unrelated to the examination
   * timeline this project's fabrications were about. The `- 20` and `- 90` offsets are arbitrary
   * test scaffolding chosen to sit in the past; they are NOT Mental Health Act figures and
   * nothing derives them from one.
   */
  it("emits a legal-timing item for EVERY past-due movement, not just the first", () => {
    const first = movementFrom({
      id: "WF-TEST-legal-one",
      legalForm: { code: "4A", kind: "transport", dueAt: NOW_ANCHOR - 20 },
    });
    const second = movementFrom({
      id: "WF-TEST-legal-two",
      legalForm: { code: "4A", kind: "transport", dueAt: NOW_ANCHOR - 90 },
    });
    const notDue = movementFrom({
      id: "WF-TEST-legal-not-due",
      legalForm: { code: "4A", kind: "transport", dueAt: NOW_ANCHOR + 500 },
    });

    const items = buildActionInbox([first, second, notDue], NOW_ANCHOR, allUnits())
      .filter((item) => item.id.startsWith("legal-"))
      .map((item) => item.id)
      .sort();

    // Both past-due movements, and only those two. `.slice(0, 1)` or a `.find()` yields one id
    // and fails; a filter that ignored `clockState` would also emit the not-due one and fail.
    expect(items).toEqual(["legal-WF-TEST-legal-one", "legal-WF-TEST-legal-two"]);
  });

  // Regression proof for the 2026-08-23 correction: WF-303 is the real fixture Form 1A that an
  // earlier, now-deleted authored `dueAt` made "breached" at `NOW_ANCHOR` (an arbitrary window
  // unrelated to how long the patient had actually waited — see the fixture's own file header).
  // It must never surface a "legal-WF-303" inbox item, because the form now carries no deadline
  // at all.
  it("never lists a legal-timing item for WF-303, a long-waiting Form 1A with no dueAt", () => {
    const movement = wardMovements.find((candidate) => candidate.id === "WF-303");
    expect(movement?.legalForm?.code).toBe("1A");
    expect(movement?.legalForm?.dueAt).toBeUndefined();

    const items = buildActionInbox(wardMovements, NOW_ANCHOR, allUnits());
    expect(items.find((item) => item.id === "legal-WF-303")).toBeUndefined();
  });

  // Fix wave 2, finding 3. Exactly one fixture movement (WF-009) reaches the cap, so this
  // fixture-derived test could not catch a one-item regression: `.slice(0, 1)` on
  // `heavilyDeclined` left it green (measured: 19 passed). It is kept — agreement between two
  // independently computed lists is still worth pinning — but the positive proof now lives in the
  // injected test below, and the floor here stops it degrading into a pure absence check if the
  // fixture ever loses WF-009.
  it("emits one item per movement that reached the parallel-referral cap, not just the first", () => {
    const expectedIds = wardMovements
      .filter((movement) => movement.declines.length >= PARALLEL_REFERRAL_CAP)
      .map((movement) => `declines-${movement.id}`)
      .sort();

    const items = buildActionInbox(wardMovements, NOW_ANCHOR, allUnits())
      .filter((item) => item.id.startsWith("declines-"))
      .map((item) => item.id)
      .sort();

    expect(expectedIds.length, "the fixture no longer contains a capped movement").toBeGreaterThan(0);
    expect(items).toEqual(expectedIds);
  });

  // The `.find()`-regression guard for the declines category, on injected movements so it does not
  // depend on how many fixture movements happen to qualify. No legal form and no deadline is
  // involved here at all — this category counts declines.
  it("emits a declines item for EVERY capped movement, not just the first", () => {
    const decline = (unitId: string): Decline => ({ unitId, at: NOW_ANCHOR - 60, reason: DECLINE_REASONS[0] });
    const capped = (id: MovementId): Movement =>
      movementFrom({ id, declines: [decline("unit-a"), decline("unit-b"), decline("unit-c")] });
    const underCap = movementFrom({ id: "WF-TEST-declines-under", declines: [decline("unit-a")] });

    expect(capped("WF-TEST-declines-one").declines.length, "fixture assumption: three declines meets the cap").toBe(
      PARALLEL_REFERRAL_CAP,
    );

    const items = buildActionInbox(
      [capped("WF-TEST-declines-one"), capped("WF-TEST-declines-two"), underCap],
      NOW_ANCHOR,
      allUnits(),
    )
      .filter((item) => item.id.startsWith("declines-"))
      .map((item) => item.id)
      .sort();

    expect(items).toEqual(["declines-WF-TEST-declines-one", "declines-WF-TEST-declines-two"]);
  });

  // Fix wave 2, finding 3 — checked for the same shape as the declines category above. Two
  // fixture movements currently qualify, so a one-item regression IS caught here today; the floor
  // below is what keeps that true if the fixture changes, and the injected test after it does not
  // depend on the fixture at all.
  it("emits one item per movement with transport accepted but not yet en route, not just the first", () => {
    // Clinical sitting 26 Dec 2026, Q19: a job with no arrival time is the "No arrival time" row
    // instead (`ward-stuck-rows.ts`), so every job here is given one.
    const withArrivalTime = wardMovements.map((movement) =>
      movement.transport
        ? { ...movement, transport: { ...movement.transport, estimatedAt: NOW_ANCHOR + 30 } }
        : movement,
    );
    const expectedIds = withArrivalTime
      .filter(
        (movement) =>
          movement.transport?.acceptedAt !== undefined &&
          movement.transport.enRouteAt === undefined &&
          movement.transport.cancelledAt === undefined,
      )
      .map((movement) => `transport-${movement.id}`)
      .sort();

    expect(expectedIds.length, "the fixture no longer contains a stalled transport").toBeGreaterThan(1);

    const items = buildActionInbox(withArrivalTime, NOW_ANCHOR, allUnits())
      .filter((item) => item.id.startsWith("transport-"))
      .map((item) => item.id)
      .sort();

    expect(expectedIds.length).toBeGreaterThan(1);
    expect(items).toEqual(expectedIds);
  });

  // The drawer's toggle count and the drawer's own rendered rows must agree (Task 8 ruling 3).
  // This is the model-side half of that guarantee: the total item count really is the sum of
  // every category's own real count, never a number computed independently of the rows below it.
  it("lists expired bed pulls so a lapsed reservation cannot disappear silently", () => {
    const expired = wardMovements.find((movement) => movement.id === "WF-004")!;
    expect(expired.pullExpiresAt).toBeLessThan(NOW_ANCHOR);

    expect(buildActionInbox(wardMovements, NOW_ANCHOR, allUnits())).toContainEqual(
      expect.objectContaining({
        id: "bed-pull-WF-004",
        title: "Pull expired, bed still pulled",
        movementId: "WF-004",
      }),
    );
  });

  /**
   * ⚠️ **THE COUNT TEST BELOW CANNOT PROVE THIS CATEGORY EXISTS, AND SINCE 2026-09-05 NOTHING ELSE
   * COULD EITHER.** The fixture's one unlawful placement (WF-318) was a defect in the generated
   * data and was fixed at its source, so the category's real population is now zero — which means
   * the sum test agrees whether `buildActionInbox` emits these items or has the whole block
   * deleted. `destinationNoLongerLawful` has its own suite further down; what had NO guard was the
   * inbox actually surfacing what it returns. This is that guard, on an injected movement rather
   * than on a fixture population that is allowed to be empty.
   */
  it("D-189 item 9(a): raises no 'no longer suitable' item from the invented authorisation flag", () => {
    // `sjgs-adult-open` is flagged `authorised: false` in the sample data. Until Q42 is signed every
    // ward's authorisation is "not stated", so the flag raises nothing.
    const movement = movementFrom({ legalStatus: "Involuntary inpatient", acceptedUnitId: "sjgs-adult-open" });
    expect(
      buildActionInbox([movement], NOW_ANCHOR, allUnits()).filter((item) =>
        item.id.startsWith("destination-unlawful-"),
      ),
    ).toEqual([]);
  });

  // Mechanism review (1 Dec 2026), item 6: closing a ward flags each accepted or pulled person once.
  describe("accepted ward closed to admissions", () => {
    const closedRows = (movements: Movement[], units: ReturnType<typeof allUnits>) =>
      buildActionInbox(movements, NOW_ANCHOR, units).filter((item) => item.id.startsWith("accepted-ward-closed-"));
    const wardId = "scgh-adult-open";
    const withClosed = (isClosed: boolean) =>
      allUnits().map((unit) => (unit.id === wardId ? { ...unit, isClosed } : unit));
    const accepted = (id: string, stage: Movement["stage"]) =>
      movementFrom({ id: id as MovementId, stage, acceptedUnitId: wardId, closure: undefined } as Partial<Movement>);

    it("raises one row for each accepted, pulled or handover-ready person when the ward closes", () => {
      const movements = [
        accepted("WF-C01", "accepted_awaiting_bed"),
        accepted("WF-C02", "pulled"),
        accepted("WF-C03", "handover_ready"),
      ];
      const rows = closedRows(movements, withClosed(true));
      expect(rows.map((row) => row.movementId).sort()).toEqual(["WF-C01", "WF-C02", "WF-C03"]);
      expect(rows[0]).toMatchObject({ title: "Accepting ward closed to admissions", tone: "danger" });
      expect(rows[0]!.detail).toMatch(/^WF-C0\d · .+ closed to admissions\. Confirm with the ward or re-place\.$/);
    });

    it("raises nothing once the ward reopens", () => {
      expect(closedRows([accepted("WF-C01", "accepted_awaiting_bed")], withClosed(false))).toEqual([]);
    });

    it("raises nothing for a person already moving", () => {
      expect(closedRows([accepted("WF-C04", "moving")], withClosed(true))).toEqual([]);
    });
  });

  /**
   * ⚠️ **THIS TEST WAS BLIND TO A WHOLE CATEGORY BY CONSTRUCTION, AND ITS OWN NAME SAID SO.**
   *
   * It counted FOUR categories against an inbox that builds FIVE — `destination-unlawful-` has
   * been in `buildActionInbox` since it was written and was never in the sum. For a long time
   * nothing showed it, because no movement in the fixture qualified; the day one did
   * (`be5327210` moved the generated destination pool) this went red on "expected 4, got 5" and
   * read as the derivation being broken when the derivation was right.
   *
   * Two things are asserted, because the count alone cannot notice a category it does not know
   * about. The second is the one that matters: it fails on a SIXTH category being added without
   * being counted here, which is the failure this test has already had once.
   */
  it("counts every inbox category, and goes red if a new one appears uncounted", () => {
    const legalCount = wardMovements.filter(
      (movement) => movement.legalForm?.dueAt !== undefined && isClockBreached(movement.legalForm.dueAt, NOW_ANCHOR),
    ).length;
    const declineCount = wardMovements.filter((movement) => movement.declines.length >= PARALLEL_REFERRAL_CAP).length;
    const transportCount = wardMovements.filter(
      (movement) =>
        movement.transport?.acceptedAt !== undefined &&
        movement.transport.enRouteAt === undefined &&
        movement.transport.cancelledAt === undefined &&
        // Clinical sitting 26 Dec 2026, Q19: with no arrival time it is a stuck row, built elsewhere.
        (movement.transport.estimatedAt ?? movement.arrivalDetails?.estimatedArrivalAt) !== undefined,
    ).length;
    const expiredHoldCount = wardMovements.filter(
      (movement) =>
        movement.stage === "pulled" && movement.pullExpiresAt !== undefined && movement.pullExpiresAt < NOW_ANCHOR,
    ).length;
    // Re-expressed from the movement's own fields rather than by calling
    // `destinationNoLongerLawful` — the function `buildActionInbox` itself calls. Counting a
    // category with the very predicate that produced it is a tautology: it agrees by
    // construction and can never report a disagreement. The other four terms here are
    // independent re-expressions for the same reason.
    /*
     * 🔴 **THIS ASSERTION COUNTED FOUR CATEGORIES WHILE `buildActionInbox` BUILDS FIVE.** It passed
     * for as long as the fifth — "Accepted destination no longer suitable" — happened to be empty,
     * and it would have broken on any change that populated it. Which is exactly what happened on
     * 2026-09-04: a fixture change re-pointed a generated acceptance onto an unauthorised ward, the
     * fifth category fired for WF-318, and this test failed with "expected 4, got 5".
     *
     * ⚠️ **THE FAILURE WAS CORRECT AND THE OBVIOUS FIX WOULD HAVE BEEN WRONG.** Editing the four to
     * a five would have made it green while leaving a generated patient accepted somewhere that
     * could not lawfully hold them — and the fifth category is precisely the safety flag that
     * noticed. The fixture was repaired instead; see `fallbackUnitId`.
     *
     * The fifth is counted now, so this can never again pass by a category being empty.
     *
     * ⚠️ **BOTH BRANCHES WROTE THIS COUNT INDEPENDENTLY AND ONE OF THEM OMITTED `isOpen`.**
     * `destinationNoLongerLawful` gates on it first, so a CLOSED movement holding an unauthorised
     * accepted unit is not emitted by the inbox — but a count without that line would still tally
     * it, and the assertion would fail with the derivation innocent. It is invisible today only
     * because the fixture now holds no unlawful placement at all, so both versions count nought.
     * The line stays.
     */
    const unlawfulDestinationCount = wardMovements.filter((movement) => {
      if (!isOpen(movement)) return false;
      if (!requiresAuthorisedDestination(movement.legalStatus)) return false;
      const unit = allUnits().find((candidate) => candidate.id === movement.acceptedUnitId);
      return unit !== undefined && !unit.authorised;
    }).length;

    // Clinical owner ruling (14 Oct 2026): an open, unplaced movement with no eligible ward in its
    // cohort notifies the bed coordinator. Re-expressed from `eligibility` per unit, not from the
    // shortlist helper `buildActionInbox` calls.
    const noEligibleBedCount = wardMovements.filter(
      (movement) =>
        isOpen(movement) &&
        (movement.stage === "placement_requested" || movement.stage === "destination_review") &&
        movement.acceptedUnitId === undefined &&
        !allUnits().some(
          (unit) =>
            unit.cohort === movement.cohort &&
            eligibility(movement, unit, NOW_ANCHOR).gates.every(
              (gate) => gate.pass || gate.gate === "capacity_freshness" || INFORMATIONAL_GATES.includes(gate.gate),
            ),
        ),
    ).length;

    // P068 (27 Oct 2026), bounded by D-221 (14 Nov 2026): one arrival-timing rule. Past ETA is a
    // review row up to the signed grace; Late arrival and a diversion are their own act-now rows.
    const open = wardMovements.filter((movement) => movement.closure === undefined);
    const bookingEstimatePassedCount = open.filter(
      (movement) => !divertedAwaitingRelease(movement) && arrivalTiming(movement, NOW_ANCHOR).state === "past_eta",
    ).length;
    const arrivalLateCount = open.filter(
      (movement) => !divertedAwaitingRelease(movement) && arrivalTiming(movement, NOW_ANCHOR).state === "late",
    ).length;
    const divertedCount = open.filter((movement) => divertedAwaitingRelease(movement)).length;

    const items = buildActionInbox(wardMovements, NOW_ANCHOR, allUnits());

    expect(items).toHaveLength(
      legalCount +
        declineCount +
        transportCount +
        expiredHoldCount +
        unlawfulDestinationCount +
        noEligibleBedCount +
        bookingEstimatePassedCount +
        arrivalLateCount +
        divertedCount,
    );

    // The anti-blindness half. Every id prefix the inbox can emit, listed here so a new category
    // cannot be added without this file being opened — the count above would happily stay right
    // for the four it knows while a fifth went unnoticed, which is exactly what happened.
    const KNOWN_CATEGORY_PREFIXES = [
      "legal-",
      "declines-",
      "transport-",
      "bed-pull-",
      "destination-unlawful-",
      "no-eligible-bed-",
      "eta-passed-",
      "arrival-late-",
      "diverted-",
    ];
    const unrecognised = items.filter((item) => !KNOWN_CATEGORY_PREFIXES.some((prefix) => item.id.startsWith(prefix)));
    expect(
      unrecognised.map((item) => item.id),
      "a category this test does not count is a category this test cannot guard",
    ).toEqual([]);
  });

  it("gives every item a unique id even with several movements in the same category", () => {
    const items = buildActionInbox(wardMovements, NOW_ANCHOR, allUnits());
    const ids = items.map((item) => item.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  // Task 6A: WF-003 is a real fixture Form 3B, which honestly carries no dueAt — the clinician,
  // asked directly, settled that the post-examination clock is elapsed ED wait counting up, not a
  // countdown, so this model records no deadline for a 3B. It must never surface a "legal-WF-003"
  // inbox item, however long it has been open — a form with no deadline is never breached.
  it("never lists a legal-timing item for a movement whose form has no dueAt", () => {
    const movement = wardMovements.find((candidate) => candidate.id === "WF-003");
    expect(movement?.legalForm?.code).toBe("3B");
    expect(movement?.legalForm?.dueAt).toBeUndefined();

    const items = buildActionInbox(wardMovements, NOW_ANCHOR, allUnits());
    expect(items.find((item) => item.id === "legal-WF-003")).toBeUndefined();
  });
});

describe("eligibleCandidatesAmong", () => {
  /**
   * R79, adopted from the diverged branch (`5ae4fbf43`) and adapted to this side's signature —
   * theirs called `eligibleCandidates(movement, now, limit, units)`, which no longer exists here.
   * Whole-branch review Critical 1 at unit level: this side proves the same property in Playwright
   * (`ui-ward-roles.spec.ts`, "live capacity"), but a vitest assertion is sharper and cheaper, so
   * both are kept. The mutation that kills it is reverting `eligibleCandidatesAmong` to read
   * `allUnits()` internally — then the exhausted copy is never consulted and the second
   * expectation reads `true`.
   */
  it("evaluates candidates against the caller's live unit state, not the frozen fixture", () => {
    const movement = wardMovements.find((candidate) => candidate.id === "WF-001")!;
    const liveUnits = allUnits();
    const original = eligibleCandidatesAmong(movement, liveUnits, NOW_ANCHOR, Number.POSITIVE_INFINITY).find(
      (candidate) => candidate.unit.id === "rph-adult-secure",
    );
    expect(original?.verdict.eligible).toBe(true);

    const exhaustedUnits = liveUnits.map((unit) =>
      unit.id === "rph-adult-secure" ? { ...unit, allocatable: { ...unit.allocatable, value: 0 } } : unit,
    );
    const exhausted = eligibleCandidatesAmong(movement, exhaustedUnits, NOW_ANCHOR, Number.POSITIVE_INFINITY).find(
      (candidate) => candidate.unit.id === "rph-adult-secure",
    );
    expect(exhausted?.verdict.eligible).toBe(false);
  });

  // Audit 1, Josh 20 Oct (NB-4): eligible first, then a fixed neutral order (health service, then
  // ward name), then the cut. The "least restrictive first" reorder is gone. The expected order is
  // rebuilt here from `allUnits()` and `eligibility()` directly, never from the function itself.
  it("orders eligible first, then by health service and ward name, before the cut", () => {
    const CAP = PARALLEL_REFERRAL_CAP;
    const service = (unit: { siteCode: string }) => siteByCode(unit.siteCode)?.service ?? "";
    let checked = 0;
    for (const movement of wardMovements) {
      const cohortUnits = allUnits().filter((unit) => unit.cohort === movement.cohort);
      if (cohortUnits.length <= CAP) continue;
      const expected = cohortUnits
        .map((unit) => ({ unit, verdict: eligibility(movement, unit, NOW_ANCHOR) }))
        .sort(
          (a, b) =>
            Number(b.verdict.eligible) - Number(a.verdict.eligible) ||
            service(a.unit).localeCompare(service(b.unit)) ||
            a.unit.name.localeCompare(b.unit.name),
        )
        .slice(0, CAP)
        .map((candidate) => candidate.unit.id);
      const capped = eligibleCandidatesAmong(movement, allUnits(), NOW_ANCHOR, CAP).map((c) => c.unit.id);
      expect(capped, movement.id).toEqual(expected);
      checked += 1;
    }
    expect(checked, "no movement's cohort was larger than the cut, so this proves nothing").toBeGreaterThan(0);
  });
});

describe("transportLeg", () => {
  // RULING (Task 10 prep): transportStatusLabel mixes the discrete transport leg with
  // provider prose, so a caller that needs "which leg is this job on" cannot use it directly —
  // two of its seven outputs embed the provider name instead of a leg name. transportLeg
  // exists to give that caller a value that is always exactly one of the five capitalised leg
  // names, or a distinct "Cancelled"/absent value, never prose. The real fixture only exercises
  // "Accepted" and "En route" (all 8 transport jobs carry acceptedAt; 6 of those also carry
  // enRouteAt), so every case here is built directly rather than pulled from wardMovements —
  // otherwise this test would silently prove far less than its name claims.

  it("returns undefined when the movement carries no transport job at all", () => {
    expect(transportLeg(undefined)).toBeUndefined();
  });

  it("returns Requested for a transport job with no stamps at all", () => {
    expect(transportLeg(transportJob())).toBe("Requested");
  });

  it("returns Accepted once acceptedAt is stamped", () => {
    expect(transportLeg(transportJob({ acceptedAt: NOW_ANCHOR - 10 }))).toBe("Accepted");
  });

  it("returns En route once enRouteAt is stamped", () => {
    expect(transportLeg(transportJob({ acceptedAt: NOW_ANCHOR - 20, enRouteAt: NOW_ANCHOR - 10 }))).toBe("En route");
  });

  it("returns Collected once collectedAt is stamped", () => {
    expect(
      transportLeg(
        transportJob({ acceptedAt: NOW_ANCHOR - 30, enRouteAt: NOW_ANCHOR - 20, collectedAt: NOW_ANCHOR - 10 }),
      ),
    ).toBe("Collected");
  });

  it("returns Arrived once arrivedAt is stamped", () => {
    expect(
      transportLeg(
        transportJob({
          acceptedAt: NOW_ANCHOR - 40,
          enRouteAt: NOW_ANCHOR - 30,
          collectedAt: NOW_ANCHOR - 20,
          arrivedAt: NOW_ANCHOR - 10,
        }),
      ),
    ).toBe("Arrived");
  });

  it("returns Cancelled when cancelledAt is stamped, distinct from every leg", () => {
    expect(transportLeg(transportJob({ cancelledAt: NOW_ANCHOR - 5 }))).toBe("Cancelled");
  });

  it("resolves precedence to the furthest-progressed stamp when several are set at once, and cancelledAt always wins", () => {
    const fullyProgressed = transportJob({
      acceptedAt: NOW_ANCHOR - 40,
      enRouteAt: NOW_ANCHOR - 30,
      collectedAt: NOW_ANCHOR - 20,
      arrivedAt: NOW_ANCHOR - 10,
    });
    expect(transportLeg(fullyProgressed)).toBe("Arrived");

    const cancelledAfterProgress = transportJob({
      acceptedAt: NOW_ANCHOR - 40,
      enRouteAt: NOW_ANCHOR - 30,
      collectedAt: NOW_ANCHOR - 20,
      arrivedAt: NOW_ANCHOR - 10,
      cancelledAt: NOW_ANCHOR - 5,
    });
    expect(transportLeg(cancelledAfterProgress)).toBe("Cancelled");
  });
});

describe("destinationNoLongerLawful", () => {
  // "sjgs-adult-open" is a real fixture unit that is `authorised: false` — private, and never
  // authorised to receive an involuntary admission under the Mental Health Act (see its own
  // comment in ward-sites.ts).
  const UNAUTHORISED_UNIT_ID = "sjgs-adult-open";

  it("D-189 item 9(a): returns undefined for a status needing authorisation at a flagged unit, while not stated", () => {
    const movement = movementFrom({ legalStatus: "Involuntary inpatient", acceptedUnitId: UNAUTHORISED_UNIT_ID });
    expect(destinationNoLongerLawful(movement, allUnits())).toBeUndefined();
  });

  it("returns undefined for the same movement when it is Voluntary — Voluntary needs no authorisation", () => {
    const movement = movementFrom({ legalStatus: "Voluntary", acceptedUnitId: UNAUTHORISED_UNIT_ID });
    expect(destinationNoLongerLawful(movement, allUnits())).toBeUndefined();
  });

  it("returns undefined for a closed movement, even with an unauthorised accepted unit and a status requiring authorisation", () => {
    const movement = movementFrom({
      legalStatus: "Involuntary inpatient",
      acceptedUnitId: UNAUTHORISED_UNIT_ID,
      closure: { at: NOW_ANCHOR, outcome: "arrived", reason: "arrived at unit" },
    });
    expect(destinationNoLongerLawful(movement, allUnits())).toBeUndefined();
  });

  it("returns undefined when the accepted unit IS authorised", () => {
    const movement = movementFrom({ legalStatus: "Involuntary inpatient", acceptedUnitId: "rph-adult-secure" });
    expect(destinationNoLongerLawful(movement, allUnits())).toBeUndefined();
  });

  it("returns undefined when there is no accepted unit at all", () => {
    const movement = movementFrom({ legalStatus: "Involuntary inpatient", acceptedUnitId: undefined });
    expect(destinationNoLongerLawful(movement, allUnits())).toBeUndefined();
  });
});

describe("unitCapacity clamping and closed unit protection", () => {
  // Clinical owner ruling, 14 Oct 2026: main's capacity rule stands — Ready = min(allocatable,
  // empty), not clamped to the nominal bed count — and a closed unit counts as zero capacity.
  it("A3-14: keeps main's Ready rule and pins available to 0 for a closed unit", () => {
    const baseUnit = allUnits()[0];
    const zeroBedUnit = {
      ...baseUnit,
      beds: 0,
      empty: { ...baseUnit.empty, value: 5 },
      allocatable: { ...baseUnit.allocatable, value: 5 },
    };
    const zeroCap = unitCapacity(zeroBedUnit, []);
    expect(zeroCap.available).toBe(5);
    expect(zeroCap.held).toBe(0);

    const closedUnit = { ...baseUnit, isClosed: true } as unknown as typeof baseUnit & { isClosed?: boolean };
    const closedCap = unitCapacity(closedUnit, []);
    expect(closedCap.available).toBe(0);
    // A closed ward's empty beds are still physically empty: they move from available to held
    // (not offered) so the five-state grid still partitions unit.beds exactly.
    expect(closedCap.held).toBe(Math.max(0, baseUnit.empty.value));
    expect(closedCap.available + closedCap.held + closedCap.blocked + closedCap.occupied).toBe(baseUnit.beds);

    const overEmptyUnit = {
      ...baseUnit,
      beds: 10,
      empty: { ...baseUnit.empty, value: 15 },
      allocatable: { ...baseUnit.allocatable, value: 15 },
    };
    const overEmptyCap = unitCapacity(overEmptyUnit, []);
    expect(overEmptyCap.available).toBe(15);
  });
});
