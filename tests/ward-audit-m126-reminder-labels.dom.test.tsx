import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useWardFlow, WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { NOW_ANCHOR, allEmergencyDepartments } from "@/components/ward-management/ward-sites";
import { seedWardFlowState, wardFlowReducer } from "@/components/ward-management/ward-flow-reducer";
import { ToolRemindMe } from "@/components/ward-management/tools/ward-tool-remind-me";
import { referralReference } from "@/components/ward-management/tools/ward-tool-remind-store";
import { resetWardAccessStoreForTests, setWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { setWardFeatureFlagOnDevice } from "@/components/ward-management/shell/ward-feature-flag-store";
import type { WardAccess } from "@/components/ward-management/ward-role-access";

/*
 * Audit M126, GNG row C3: Tools reminders keep a target label in localStorage, which outlives the
 * tab. The label must be place or bed text only. This sets a reminder on every open movement shown
 * (the target kind that belongs to a person; ward and bed labels are place text by construction),
 * and checks the stored value holds no
 * part of any seeded patient's name or record number. Rows C1 and C4 are owned by another thread.
 */
vi.mock("next/navigation", () => ({
  usePathname: () => "/bedchart/capacity",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

const KEY = "wf-mock-tools-reminders";
const seed = seedWardFlowState();

// Place names are allowed in a label, so a given name that is also part of a hospital name
// ("Fiona" in Fiona Stanley Hospital) is not counted as a person.
const PLACE_TEXT = JSON.stringify([
  seed.units.map((u) => u.name),
  allEmergencyDepartments().map((ed) => ed.name),
]).toLowerCase();

function personTokens(): string[] {
  const tokens = new Set<string>();
  for (const patient of seed.patients) {
    if (patient.umrn) tokens.add(patient.umrn.toLowerCase());
    for (const part of [patient.givenName, patient.familyName])
      for (const word of String(part ?? "").split(/[\s'-]+/)) if (word.length >= 3) tokens.add(word.toLowerCase());
  }
  return [...tokens].filter((token) => !PLACE_TEXT.includes(token));
}

function leaks(stored: string): string[] {
  const lower = stored.toLowerCase();
  return personTokens().filter((token) => new RegExp(`(^|[^a-z0-9])${token}([^a-z0-9]|$)`).test(lower));
}

beforeEach(() => window.localStorage.clear());

describe("M126 C3: reminder labels hold place or bed text only", () => {
  it("a movement reminder stores where the movement starts, never the person or record number", () => {
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <ToolRemindMe onNavigate={vi.fn()} />
      </WardFlowProvider>,
    );
    fireEvent.click(screen.getByRole("radio", { name: "Movement" }));
    const moves = within(screen.getByRole("list", { name: "Which movement" })).getAllByRole("button");
    expect(moves.length).toBeGreaterThan(0);
    // Every open movement shown, so a label built from any one of them is checked.
    for (const move of moves) {
      fireEvent.click(move);
      fireEvent.click(within(screen.getByRole("group", { name: "Reason" })).getByRole("button", { name: "Call back" }));
      fireEvent.click(screen.getByRole("button", { name: "Set reminder" }));
    }
    const stored = window.localStorage.getItem(KEY) ?? "";
    const saved: { kind: string; targetLabel: string }[] = JSON.parse(stored || "[]");
    expect(saved.filter((r) => r.kind === "movement").length).toBe(moves.length);
    for (const reminder of saved) expect(reminder.targetLabel).toMatch(/^Movement /);
    expect(leaks(stored)).toEqual([]);
  });

  it("the check can fail: a label with a seeded name in it is caught", () => {
    const patient = seed.patients.find((p) => !PLACE_TEXT.includes(p.familyName.toLowerCase()))!;
    expect(leaks(JSON.stringify([{ targetLabel: `Movement for ${patient.familyName}` }])).length).toBeGreaterThan(0);
    expect(leaks(JSON.stringify([{ targetLabel: `Movement for ${patient.umrn}` }])).length).toBeGreaterThan(0);
  });
});

describe("Remind me about a referral (REG-182, D-767)", () => {
  const TEAM = "Mead Centre (Armadale)";
  const OTHER_TEAM = "Albany";
  const refer = (movementId: string, team: string) =>
    ({ type: "REFER_TO_COMMUNITY_TEAM", role: "ed", now: NOW_ANCHOR, movementId, team }) as const;
  // Two seeded people the reducer lets an ED refer on, so each referral belongs to a named person.
  const [first, second] = seed.movements.filter((movement) => {
    const next = wardFlowReducer(seed, refer(movement.id, TEAM));
    return next.referrals.length > seed.referrals.length;
  });

  let ids: Record<string, string> = {};
  function Fixture() {
    const { dispatch, referrals } = useWardFlow();
    ids = Object.fromEntries(
      referrals.flatMap((referral) =>
        referral.destinations.flatMap(({ destination }) =>
          destination.kind === "community_team" ? [[destination.teamName, referral.id]] : [],
        ),
      ),
    );
    return (
      <button
        onClick={() => {
          dispatch(refer(first!.id, TEAM));
          dispatch(refer(second!.id, OTHER_TEAM));
        }}
      >
        Refer both
      </button>
    );
  }

  function atDesk(access: WardAccess) {
    const view = render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <Fixture />
        <ToolRemindMe onNavigate={vi.fn()} />
      </WardFlowProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Refer both" }));
    act(() => setWardFeatureFlagOnDevice("role-access", true));
    act(() => setWardAccess(access));
    return view;
  }
  afterEach(() => {
    act(() => setWardFeatureFlagOnDevice("role-access", null));
    resetWardAccessStoreForTests();
  });

  it("offers the desk its own team's open referrals by reference, with nothing that names a person", () => {
    const { container } = atDesk({ role: "community", scope: { kind: "team", teamName: TEAM } });
    expect(ids[TEAM]).toBeTruthy();
    expect(ids[OTHER_TEAM]).toBeTruthy();
    fireEvent.click(screen.getByRole("radio", { name: "Referral" }));
    const picks = within(screen.getByRole("list", { name: "Which referral" })).getAllByRole("button");
    expect(picks).toHaveLength(1);
    expect(picks[0]!.textContent).toMatch(new RegExp(`^Referral ${referralReference(ids[TEAM]!)}From .+, sent `, "u"));
    expect(container.textContent).not.toContain(referralReference(ids[OTHER_TEAM]!));

    fireEvent.click(picks[0]!);
    fireEvent.click(within(screen.getByRole("group", { name: "Reason" })).getByRole("button", { name: "Call back" }));
    fireEvent.click(screen.getByRole("button", { name: "Set reminder" }));
    // The store keeps the movement reminders set above in memory, so read only the referral's.
    const all: { kind: string; targetId: string; targetLabel: string }[] = JSON.parse(
      window.localStorage.getItem(KEY) ?? "[]",
    );
    const saved = all.filter((reminder) => reminder.kind === "referral");
    const stored = JSON.stringify(saved);
    expect(saved).toHaveLength(1);
    expect(saved[0]!.targetId).toBe(referralReference(ids[TEAM]!));
    expect(saved[0]!.targetLabel).toBe(`Referral ${referralReference(ids[TEAM]!)}`);
    for (const text of [stored, container.innerHTML]) {
      expect(leaks(text)).toEqual([]);
      // D-39: no record numbers on screen or in storage.
      expect(text).not.toMatch(/\b(?:RF|WF|PT|AD)-\d/u);
    }
  });

  it.each([
    ["ward", { role: "ward", scope: { kind: "ward", unitIds: ["rph-adult-secure"] } }],
    ["coordinator", { role: "coordinator", scope: { kind: "statewide" } }],
    ["emergency department", { role: "ed", scope: { kind: "ed", edId: "rph-ed" } }],
  ] as const)("does not offer the kind to a %s desk", (_name, access) => {
    atDesk(access as unknown as WardAccess);
    expect(screen.getByRole("radio", { name: "Ward" })).toBeTruthy();
    expect(screen.queryByRole("radio", { name: "Referral" })).toBeNull();
  });
});
