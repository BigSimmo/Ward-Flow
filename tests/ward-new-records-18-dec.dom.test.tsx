import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/bedchart",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

import { COMMUNITY_TEAM_PAGES } from "@/components/ward-management/community/community-derivations";
import {
  DischargeHeldUpNetwork,
  heldUpNetworkNamesShown,
} from "@/components/ward-management/discharges/discharge-held-up-network";
import { hearingsThisWeek } from "@/components/ward-management/legal-forms/legal-forms-hearings-week";
import {
  currentExpectedBedTime,
  expectedBedTimeChoices,
  expectedBedTimeLine,
} from "@/components/ward-management/ward-expected-bed-time";
import { buildOnCallDirectory } from "@/components/ward-management/on-call/on-call-directory";
import { ReferralOpenedLine } from "@/components/ward-management/referrals/referral-no-reply-flag";
import { ReferredByCountLine, referredByCounts } from "@/components/ward-management/referrals/referred-by-counts";
import { resetWardAccessStoreForTests, setWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { setWardFeatureFlagOnDevice } from "@/components/ward-management/shell/ward-feature-flag-store";
import { ToolCallLog } from "@/components/ward-management/tools/ward-tool-call-log";
import { wardPlaceLookup } from "@/components/ward-management/ward-access-places";
import { scopeWardFlowState } from "@/components/ward-management/ward-access-state";
import { keepTimesWhole } from "@/components/ward-management/ward-clock";
import { latestFollowUps } from "@/components/ward-management/ward-clinical-follow-up";
import { WardFlowProvider, useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState, wardFlowReducer, type WardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { isValidStoredWardFlowState } from "@/components/ward-management/ward-flow-storage-validation";
import type { Movement, Referral } from "@/components/ward-management/ward-model";
import type { Patient } from "@/components/ward-management/ward-patients";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import {
  TRANSPORT_PROVIDER_HOURS,
  transportProviderHoursLine,
} from "@/components/ward-management/ward-transport-provider-hours";
import { makeReadyRows } from "@/components/ward-management/ward/ward-make-ready-model";

/*
 * The 18 Dec 2026 new records (items 111, 113, 116, 119, 120, 122, 123, 125 and 126), built from the
 * reviewed mock-ups. Synthetic records only.
 */

afterEach(() => {
  cleanup();
  setWardFeatureFlagOnDevice("role-access", null);
  resetWardAccessStoreForTests();
  window.localStorage.clear();
});

const NOW = NOW_ANCHOR;

describe("Item 111: the opened receipt line", () => {
  const opened = {
    id: "RF-SYN-OPEN",
    raisedAt: NOW - 60,
    urgency: 2,
    destinations: [
      {
        destination: { kind: "psychiatric_ward", unitId: "rph-adult-secure", sex: "Female" },
        state: "queued",
        referredAt: NOW - 60,
        openedAt: NOW - 20,
      },
    ],
  } as unknown as Referral;

  it("shows the ward's first opening, its time kept whole, off a ward desk", () => {
    render(
      <WardFlowProvider initialNow={NOW}>
        <ReferralOpenedLine referral={opened} now={NOW} testId="opened" />
      </WardFlowProvider>,
    );
    const line = screen.getByTestId("opened");
    expect(line.textContent).toMatch(/^Opened by the ward \d{1,2}:\d{2}\u00a0(am|pm)$/u);
  });

  it("is hidden on a ward desk", () => {
    act(() => {
      setWardFeatureFlagOnDevice("role-access", true);
      setWardAccess({ role: "ward", scope: { kind: "ward", unitIds: ["rph-adult-secure"] } });
    });
    render(
      <WardFlowProvider initialNow={NOW}>
        <ReferralOpenedLine referral={opened} now={NOW} testId="opened" />
      </WardFlowProvider>,
    );
    expect(screen.queryByTestId("opened")).not.toBeInTheDocument();
  });

  it("glues am and pm to their time, so a narrow cell never splits them", () => {
    expect(keepTimesWhole("Opened 10:11 am, then 2:05 pm")).toBe("Opened 10:11\u00a0am, then 2:05\u00a0pm");
  });
});

describe("Item 113: a call about a person goes on that referral's shared call log", () => {
  it("saves the picked ward and outcome to the referral's contact log", async () => {
    const seeded = seedWardFlowState();
    render(
      <WardFlowProvider initialNow={NOW}>
        <ToolCallLog />
        <ProbeForFirstPerson />
      </WardFlowProvider>,
    );
    const people = screen.getByRole("group", { name: "About a person" });
    const person = within(people).getAllByRole("button")[0]!;
    fireEvent.click(person);
    const wards = screen.getByRole("group", { name: "Which ward" });
    fireEvent.click(within(wards).getAllByRole("button")[0]!);
    fireEvent.click(screen.getByRole("radio", { name: /Call back later/u }));
    fireEvent.click(screen.getByRole("button", { name: /Save call/u }));
    await waitFor(() => expect(screen.getByTestId("probe-count")).not.toHaveTextContent("0"));
    const entry = JSON.parse(screen.getByTestId("probe-last").textContent ?? "null");
    expect(entry.contact.kind).toBe("psychiatric_ward");
    expect(entry.outcome).toBe("call_back");
    expect(seeded.units.some((unit) => unit.id === entry.contact.unitId)).toBe(true);
  });

  function ProbeForFirstPerson() {
    const { referrals } = useWardFlowSelect("referrals");
    const logs = referrals.flatMap((referral) => referral.contactLog ?? []);
    const newest = [...logs].sort((left, right) => left.at - right.at).at(-1) ?? null;
    return (
      <>
        <output data-testid="probe-count">{String(logs.filter((entry) => entry.at === NOW).length)}</output>
        <output data-testid="probe-last">{JSON.stringify(newest)}</output>
      </>
    );
  }

  it("a ward's copy keeps only its own calls", () => {
    const seeded = seedWardFlowState();
    const [unitA, unitB] = seeded.units;
    const base = seeded.referrals[0]!;
    const referral: Referral = {
      ...base,
      id: "RF-SYN-CALLS",
      contactLog: undefined,
      destinations: [unitA!.id, unitB!.id].map((unitId) => ({
        destination: {
          kind: "psychiatric_ward",
          unitId,
          sex: "Female",
          secureBedNeeded: false,
          involuntaryBedNeeded: false,
          highAcuityNursingNeeded: false,
        },
        state: "queued",
        referredAt: NOW - 60,
      })),
    } as Referral;
    let state: WardFlowState = { ...seeded, referrals: [...seeded.referrals, referral] };
    for (const unit of [unitA!, unitB!])
      state = wardFlowReducer(state, {
        type: "LOG_REFERRAL_CONTACT",
        role: "coordinator",
        now: NOW,
        referralId: referral.id,
        contact: { kind: "psychiatric_ward", unitId: unit.id },
        outcome: "call_back",
      } as Parameters<typeof wardFlowReducer>[1]);
    expect(state.referrals.find((candidate) => candidate.id === referral.id)?.contactLog).toHaveLength(2);
    const wardCopy = scopeWardFlowState(
      state,
      { role: "ward", scope: { kind: "ward", unitIds: [unitA!.id] } },
      { now: NOW, places: wardPlaceLookup(state.units) },
    ).state.referrals.find((candidate) => candidate.id === referral.id);
    expect(wardCopy?.contactLog?.map((entry) => entry.contact)).toEqual([
      { kind: "psychiatric_ward", unitId: unitA!.id },
    ]);
  });
});

describe("Item 116: Referred by", () => {
  it("stays off a ward desk's copy and is counted without names", () => {
    const seeded = seedWardFlowState();
    const state: WardFlowState = {
      ...seeded,
      movements: seeded.movements.map((movement) => ({ ...movement, referredBy: "gp" }) as Movement),
    };
    const unitId = state.units[0]!.id;
    const wardCopy = scopeWardFlowState(
      state,
      { role: "ward", scope: { kind: "ward", unitIds: [unitId] } },
      { now: NOW, places: wardPlaceLookup(state.units) },
    ).state;
    expect(wardCopy.movements.length).toBeGreaterThan(0);
    expect(wardCopy.movements.some((movement) => movement.referredBy !== undefined)).toBe(false);

    const waiting = state.movements.filter(
      (movement) => movement.closure === undefined && movement.stage !== "arrived",
    );
    const counts = referredByCounts(state.movements);
    expect(counts).toEqual([{ kind: "gp", count: waiting.length }]);
    for (const entry of counts) expect(Object.keys(entry).sort()).toEqual(["count", "kind"]);
    render(<ReferredByCountLine movements={state.movements} />);
    expect(screen.getByTestId("ward-referral-referred-by-counts")).toHaveTextContent(
      `Waiting in ED, referred by: GP ${waiting.length}`,
    );
  });

  const referredByEverywhere = (): WardFlowState => {
    const seeded = seedWardFlowState();
    return {
      ...seeded,
      movements: seeded.movements.map((movement) => ({ ...movement, referredBy: "police" }) as Movement),
    };
  };

  it("a break glass grant on a ward desk does not bring it back", () => {
    const state = referredByEverywhere();
    const target = state.movements.find((movement) => movement.patientId)!;
    const unitId = state.units.find(
      (unit) => !target.referredUnitIds.includes(unit.id) && target.acceptedUnitId !== unit.id,
    )!.id;
    const scoped = scopeWardFlowState(
      state,
      { role: "ward", scope: { kind: "ward", unitIds: [unitId] } },
      {
        now: NOW,
        places: wardPlaceLookup(state.units),
        grants: [{ patientId: target.patientId!, until: NOW + 60 }],
      },
    );
    const granted = scoped.state.movements.find((movement) => movement.id === target.id);
    expect(granted, "the grant brings the movement in").toBeDefined();
    expect(granted!.referredBy).toBeUndefined();
  });

  it("is kept for the coordinator and the ED, and dropped for bed manager and community desks", () => {
    const state = referredByEverywhere();
    const places = wardPlaceLookup(state.units);
    const coordinator = scopeWardFlowState(
      state,
      { role: "coordinator", scope: { kind: "statewide" } },
      { now: NOW, places },
    ).state;
    expect(coordinator.movements.every((movement) => movement.referredBy === "police")).toBe(true);
    const edIds = [
      ...new Set(state.movements.flatMap((movement) => (movement.originEdId ? [movement.originEdId] : []))),
    ];
    const edCopies = edIds.flatMap(
      (edId) =>
        scopeWardFlowState(state, { role: "ed", scope: { kind: "ed", edId } }, { now: NOW, places }).state.movements,
    );
    expect(edCopies.length).toBeGreaterThan(0);
    expect(edCopies.every((movement) => movement.referredBy === "police")).toBe(true);

    const siteCodes = [...new Set(state.units.map((unit) => unit.siteCode))];
    const bedManagerCopies = siteCodes.flatMap(
      (siteCode) =>
        scopeWardFlowState(state, { role: "bed_manager", scope: { kind: "site", siteCode } }, { now: NOW, places })
          .state.movements,
    );
    expect(bedManagerCopies.length).toBeGreaterThan(0);
    expect(bedManagerCopies.some((movement) => movement.referredBy !== undefined)).toBe(false);

    // A community team's own referral, with its movement: the team gets the movement whole.
    const linked = state.movements.find(
      (movement) =>
        movement.referralId !== undefined && state.referrals.some((referral) => referral.id === movement.referralId),
    )!;
    const teamName = "Synthetic North";
    const withTeam: WardFlowState = {
      ...state,
      referrals: state.referrals.map((referral) =>
        referral.id === linked.referralId
          ? ({ ...referral, source: "community", sendingTeamName: teamName } as Referral)
          : referral,
      ),
    };
    const communityCopies = scopeWardFlowState(
      withTeam,
      { role: "community", scope: { kind: "team", teamName } },
      { now: NOW, places },
    ).state.movements;
    expect(communityCopies.length).toBeGreaterThan(0);
    expect(communityCopies.some((movement) => movement.referredBy !== undefined)).toBe(false);
  });
});

describe("Item 119: the ward's expected bed time", () => {
  it("is recorded on the acceptance, shown as said, and reads the same once the time has passed", () => {
    const seeded = seedWardFlowState();
    const accepted = seeded.movements.find(
      (movement) =>
        movement.acceptedUnitId !== undefined && movement.closure === undefined && movement.stage !== "arrived",
    );
    expect(accepted, "the seed has an open accepted move").toBeDefined();
    const at = Math.floor(NOW / 60) * 60 + 120;
    const after = wardFlowReducer(seeded, {
      type: "RECORD_EXPECTED_BED_TIME",
      role: "coordinator",
      now: NOW,
      movementId: accepted!.id,
      at,
    });
    expect(after.rejections.at(-1)?.reason ?? null).toBeNull();
    const movement = after.movements.find((candidate) => candidate.id === accepted!.id)!;
    expect(movement.stage).toBe(accepted!.stage);
    const said = currentExpectedBedTime(movement);
    expect(said?.at).toBe(at);
    const before = expectedBedTimeLine(said!, NOW);
    expect(before).toMatch(/^Ward said about \d{1,2} (am|pm)/u);
    // No colour and no change of wording when the time passes: the same line, an hour after.
    expect(expectedBedTimeLine(said!, at + 60)).toBe(before);
  });

  it("still saves a time picked just before the hour rolled over, and refuses one off the clock hours", () => {
    const seeded = seedWardFlowState();
    const accepted = seeded.movements.find(
      (movement) =>
        movement.acceptedUnitId !== undefined && movement.closure === undefined && movement.stage !== "arrived",
    )!;
    const hour = Math.floor(NOW / 60) * 60;
    // Picked at 10:59 (the first choice is 11:00), saved at 11:00 and stamped a minute later.
    const picked = expectedBedTimeChoices(hour + 59)[0]!;
    for (const savedAt of [hour + 60, hour + 61]) {
      const after = wardFlowReducer(seeded, {
        type: "RECORD_EXPECTED_BED_TIME",
        role: "coordinator",
        now: savedAt,
        movementId: accepted.id,
        at: picked,
      });
      expect(after.rejections.at(-1)?.reason ?? null).toBeNull();
    }
    for (const at of [hour - 60, hour + 90, hour + 60 * 48]) {
      const refused = wardFlowReducer(seeded, {
        type: "RECORD_EXPECTED_BED_TIME",
        role: "coordinator",
        now: NOW,
        movementId: accepted.id,
        at,
      });
      expect(refused.rejections.at(-1)?.reason).toBe("Choose the bed time from the listed hours");
    }
  });

  it("another ward that was also asked never receives the accepting ward's bed time", () => {
    const seeded = seedWardFlowState();
    const accepted = seeded.movements.find(
      (movement) =>
        movement.acceptedUnitId !== undefined && movement.closure === undefined && movement.stage !== "arrived",
    )!;
    const other = seeded.units.find((unit) => unit.id !== accepted.acceptedUnitId)!;
    const withTime = wardFlowReducer(seeded, {
      type: "RECORD_EXPECTED_BED_TIME",
      role: "coordinator",
      now: NOW,
      movementId: accepted.id,
      at: expectedBedTimeChoices(NOW)[1]!,
    });
    const state: WardFlowState = {
      ...withTime,
      movements: withTime.movements.map((movement) =>
        movement.id === accepted.id
          ? { ...movement, referredUnitIds: [...new Set([...movement.referredUnitIds, other.id])] }
          : movement,
      ),
    };
    expect(state.movements.find((movement) => movement.id === accepted.id)?.expectedBedTime).toBeDefined();
    const places = wardPlaceLookup(state.units);
    const otherCopy = scopeWardFlowState(
      state,
      { role: "ward", scope: { kind: "ward", unitIds: [other.id] } },
      { now: NOW, places },
    ).state.movements.find((movement) => movement.id === accepted.id);
    expect(otherCopy, "the asked ward still sees the request").toBeDefined();
    expect(otherCopy!.acceptedUnitId).toBeUndefined();
    expect(otherCopy!.expectedBedTime).toBeUndefined();
    const ownCopy = scopeWardFlowState(
      state,
      { role: "ward", scope: { kind: "ward", unitIds: [accepted.acceptedUnitId!] } },
      { now: NOW, places },
    ).state.movements.find((movement) => movement.id === accepted.id);
    expect(ownCopy?.expectedBedTime).toBeDefined();
  });
});

describe("Item 120: a 7-day follow-up result is stored on the contact record", () => {
  const teamId = COMMUNITY_TEAM_PAGES[0]!.id;

  it("saves the picked result with the contact, and it survives the storage check", () => {
    const after = wardFlowReducer(seedWardFlowState(), {
      type: "RECORD_CLINICAL_CONTACT",
      role: "community",
      now: NOW,
      teamId,
      followUp: { umrn: "UM200270", result: "dna" },
    });
    expect(after.rejections).toEqual([]);
    expect(after.clinicalContacts).toEqual([
      { teamId, at: NOW, by: "community", followUp: { umrn: "UM200270", result: "dna" } },
    ]);
    // As saved: JSON, the way the device copy stores it.
    expect(isValidStoredWardFlowState(JSON.parse(JSON.stringify(after)))).toBe(true);
    const later = wardFlowReducer(after, {
      type: "RECORD_CLINICAL_CONTACT",
      role: "community",
      now: NOW + 5,
      teamId,
      followUp: { umrn: "UM200270", result: "rebooked" },
    });
    expect(latestFollowUps(later.clinicalContacts).get("UM200270")).toEqual({ result: "rebooked", at: NOW + 5 });
  });

  it("refuses a result off the list or anything but a synthetic UMRN, and keeps a contact with none", () => {
    for (const followUp of [
      { umrn: "UM200270", result: "maybe" },
      { umrn: "typed words", result: "seen" },
      { umrn: "UM200270", result: "seen", note: "typed" },
    ]) {
      const after = wardFlowReducer(seedWardFlowState(), {
        type: "RECORD_CLINICAL_CONTACT",
        role: "community",
        now: NOW,
        teamId,
        followUp,
      } as unknown as Parameters<typeof wardFlowReducer>[1]);
      expect(after.rejections.at(-1)?.reason).toMatch(/followUp/u);
      expect(after.clinicalContacts).toEqual([]);
    }
    const plain = wardFlowReducer(seedWardFlowState(), {
      type: "RECORD_CLINICAL_CONTACT",
      role: "community",
      now: NOW,
      teamId,
    });
    expect(plain.clinicalContacts).toEqual([{ teamId, at: NOW, by: "community" }]);
  });

  it("a stored follow-up with typed text in it fails the storage check", () => {
    const state = {
      ...JSON.parse(JSON.stringify(seedWardFlowState())),
      clinicalContacts: [{ teamId, at: NOW, by: "community", followUp: { umrn: "typed", result: "seen" } }],
    };
    expect(isValidStoredWardFlowState(state)).toBe(false);
  });
});

describe("Item 122: held up across the network", () => {
  it("names people only on the coordinator and bed manager desks", () => {
    expect(heldUpNetworkNamesShown("coordinator")).toBe(true);
    expect(heldUpNetworkNamesShown("bed_manager")).toBe(true);
    for (const role of ["ward", "executive", "ed", "community", "transport", undefined])
      expect(heldUpNetworkNamesShown(role)).toBe(false);
  });

  it("tallies who recorded each hold-up by role only, one count a role, never a ward (R2-29-04, D-756)", () => {
    const state = seedWardFlowState();
    const template = state.bedReleases.find((release) => release.state !== "discharged")!;
    const by = ["NUM Dabakarn", "NUM Mental Health Unit", "Nurse in charge", "Bed coordinator", "Dabakarn", null];
    const releases = by.map((blockedBy, index) => ({
      ...template,
      id: `R2-29-04-${index}`,
      blocker: "Awaiting transport" as const,
      blockedBy,
    }));
    render(
      <DischargeHeldUpNetwork releases={releases} units={state.units} showNames now={NOW} dayZero={new Date(0)} />,
    );
    expect(screen.getByTestId("ward-network-recorded-by")).toHaveTextContent(
      /^Recorded by: Nurse in charge 3 · Not recorded 2 · Bed coordinator 1$/,
    );
  });
});

describe("Item 123: beds to make ready", () => {
  it("lists only beds being made ready, oldest first", () => {
    const releases = [
      { id: "r1", confirmedAt: NOW - 30, preparationNote: null },
      { id: "r2", confirmedAt: NOW - 300, preparationNote: "Being cleaned" },
      { id: "r3", confirmedAt: NOW - 90, preparationNote: null },
    ] as unknown as Parameters<typeof makeReadyRows>[1];
    const rows = makeReadyRows(
      [
        { bedNumber: 1, bedLabel: "Bed 1", preparing: true, preparingReleaseId: "r1" },
        { bedNumber: 2, bedLabel: "Bed 2", preparing: false },
        { bedNumber: 3, bedLabel: "Bed 3", preparing: true, preparingReleaseId: "r2" },
        { bedNumber: 4, bedLabel: "Bed 4", preparing: true, preparingReleaseId: "r3" },
      ],
      releases,
      NOW,
    );
    expect(rows.map((row) => [row.bedLabel, row.minutes])).toEqual([
      ["Bed 3", 300],
      ["Bed 4", 90],
      ["Bed 1", 30],
    ]);
  });
});

describe("Item 125: tribunal hearings in the next 7 days", () => {
  const person = (id: string, tribunalHearing?: Patient["tribunalHearing"]) =>
    ({ id, umrn: "UM100001", givenName: "Ada", familyName: `Synthetic${id}`, tribunalHearing }) as unknown as Patient;

  it("lists recorded dates only, from today to six days on, earliest first", () => {
    const list = hearingsThisWeek(
      [
        person("a", { date: "2026-12-23", time: "14:00" } as Patient["tribunalHearing"]),
        person("b", { date: "2026-12-19" } as Patient["tribunalHearing"]),
        person("c", { date: "2026-12-25" } as Patient["tribunalHearing"]),
        person("d", { date: "2026-12-26" } as Patient["tribunalHearing"]),
        person("e", { date: "2026-12-18" } as Patient["tribunalHearing"]),
        person("f", { date: "next Tuesday" } as Patient["tribunalHearing"]),
        person("g"),
      ],
      "2026-12-19",
    );
    expect(list.map((hearing) => [hearing.personId, hearing.date, hearing.time])).toEqual([
      ["b", "2026-12-19", undefined],
      ["a", "2026-12-23", "14:00"],
      ["c", "2026-12-25", undefined],
    ]);
  });
});

describe("Item 126: transport provider hours have one source", () => {
  it("the On-call directory's patient transport row and the booking line read the same constants", () => {
    const row = buildOnCallDirectory().find((entry) => entry.id === "sw-pts");
    expect(row?.lines[0]?.window).toEqual(TRANSPORT_PROVIDER_HOURS.nonEmergencyWindow);
    const line = transportProviderHoursLine();
    expect(line).toContain("6:00\u00a0am to 10:00\u00a0pm");
    expect(line).toContain(TRANSPORT_PROVIDER_HOURS.sourceLine);
    const shifted = transportProviderHoursLine({ ...TRANSPORT_PROVIDER_HOURS, nonEmergencyWindow: [420, 1140] });
    expect(shifted).toContain("7:00\u00a0am to 7:00\u00a0pm");
  });
});
