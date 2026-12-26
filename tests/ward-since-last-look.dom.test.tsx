import { hashAccountId } from "@/components/ward-management/ward-account-hash";
import { fireEvent, render, screen, within, waitFor } from "@testing-library/react";
import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/bedchart",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

import { CoordinatorScreen } from "@/components/ward-management/coordinator/coordinator-screen";
import { NextBar as WardBar } from "@/components/ward-management/shell-next/next-bar";
import {
  LAST_LOOK_STORAGE_KEY,
  parseLastLookSnapshot,
  takeLastLookSnapshot,
  scopeLastLookWorld,
  type LastLookWorld,
} from "@/components/ward-management/coordinator/since-last-look";
import { useSinceLastLook } from "@/components/ward-management/coordinator/since-last-look-panel";
import {
  SharedAccessContext,
  type SharedAccessApi,
} from "@/components/ward-management/shell/ward-shared-access-context";
import { useWardFlow, WardFlowProvider, WardFlowOverride } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

import { DEFAULT_DUE_SOON_THRESHOLDS } from "@/components/ward-management/ward-clock";

import { WorkedExamplesOn, workedExamplesWorld } from "./helpers/ward-worked-examples-on";
const NOW = NOW_ANCHOR;

function scopedStorageKey(scopeKey: string, userId: string, scenario: string, generation: number) {
  return `${LAST_LOOK_STORAGE_KEY}:${scopeKey}:${hashAccountId(userId)}:${encodeURIComponent(scenario)}:${generation}`;
}

/** Q99 (1 Nov 2026): the review lives in the app bar's Activity panel, so the bar is drawn too. */
function renderCommand({ workedExamples = false }: { workedExamples?: boolean } = {}) {
  return render(
    <WardFlowProvider initialNow={NOW}>
      {workedExamples ? <WorkedExamplesOn /> : null}
      <WardBar />
      <CoordinatorScreen />
    </WardFlowProvider>,
  );
}

function seededSnapshot({ workedExamples = false }: { workedExamples?: boolean } = {}) {
  const state = workedExamples ? workedExamplesWorld() : seedWardFlowState();
  return takeLastLookSnapshot(
    {
      worldGeneration: state.worldGeneration,
      scenario: state.scenario,
      referrals: state.referrals,
      movements: state.movements,
      units: state.units,
      bedReleases: state.bedReleases,
      admissions: state.admissions,
    },
    NOW,
    DEFAULT_DUE_SOON_THRESHOLDS,
  );
}

/**
 * The app bar's Activity button, which opens the one Activity panel. Sticky header redesign (Josh,
 * 9 Nov 2026): Home's hero changes chip is gone, so the review is reached from the bar, as on every page.
 */
const activityTrigger = () => screen.getByTestId("ward-bar-activity-trigger");
const activityPanel = () => screen.getByTestId("ward-bar-activity-sheet");
/** The panel's code loads on demand, so an open waits for it. */
async function openActivity() {
  fireEvent.click(activityTrigger());
  return screen.findByTestId("ward-bar-activity-sheet");
}

describe("the Command screen's changes since the last review (Activity panel)", () => {
  beforeEach(() => window.sessionStorage.clear());

  // Home and Activity design (Josh, 31 Oct 2026): review is explicit. Leaving the screen saves nothing.
  it("counts from last night on a first look (item 11), and saves no picture when the coordinator leaves", async () => {
    const { unmount } = renderCommand();
    await openActivity();
    expect(within(activityPanel()).getByRole("tab", { name: /Changes/u, selected: true })).toBeInTheDocument();
    expect(activityPanel()).toHaveTextContent("Since last night at 11:00 pm");
    expect(
      within(activityPanel()).getByRole("button", {
        name: /^Mark (this change|these \d+) seen(, an escalation|, including \d+ escalations?)?$/u,
      }),
    ).toBeInTheDocument();
    expect(window.sessionStorage.getItem(LAST_LOOK_STORAGE_KEY)).toBeNull();
    fireEvent(window, new Event("pagehide"));
    unmount();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(window.sessionStorage.getItem(LAST_LOOK_STORAGE_KEY)).toBeNull();
  });

  it("does not save the picture when the screen closes because the session ended (Audit 4 A4-07)", async () => {
    const { endWardFlowBrowserSession } = await import("@/components/ward-management/ward-browser-data");
    const { unmount } = renderCommand();
    // A review made in the session is swept when the session ends, and nothing writes it back.
    await openActivity();
    fireEvent.click(
      within(activityPanel()).getByRole("button", {
        name: /^Mark (this change|these \d+) seen(, an escalation|, including \d+ escalations?)?$/u,
      }),
    );
    expect(parseLastLookSnapshot(window.sessionStorage.getItem(LAST_LOOK_STORAGE_KEY))).toBeDefined();
    endWardFlowBrowserSession();
    expect(window.sessionStorage.getItem(LAST_LOOK_STORAGE_KEY)).toBeNull();
    fireEvent(window, new Event("pagehide"));
    unmount();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(window.sessionStorage.getItem(LAST_LOOK_STORAGE_KEY)).toBeNull();
  });

  it("does not save the picture when the screen re-renders signed out before it closes (Audit 4 A4-07)", async () => {
    const { endWardFlowBrowserSession } = await import("@/components/ward-management/ward-browser-data");
    const account = { actorId: "synthetic-account-one", api: {} as SharedAccessApi };
    const Command = ({ value }: { value: typeof account | null }) => (
      <WardFlowProvider initialNow={NOW}>
        <SharedAccessContext.Provider value={value}>
          <WardBar />
          <CoordinatorScreen />
        </SharedAccessContext.Provider>
      </WardFlowProvider>
    );
    const view = render(<Command value={account} />);
    await openActivity();
    fireEvent.click(
      within(activityPanel()).getByRole("button", {
        name: /^Mark (this change|these \d+) seen(, an escalation|, including \d+ escalations?)?$/u,
      }),
    );
    expect(parseLastLookSnapshot(window.sessionStorage.getItem(LAST_LOOK_STORAGE_KEY))?.viewer).toBe(
      hashAccountId("synthetic-account-one"),
    );
    endWardFlowBrowserSession();
    expect(window.sessionStorage.getItem(LAST_LOOK_STORAGE_KEY)).toBeNull();
    // The real order: the workspace drops its account context, the screen re-renders, then closes.
    view.rerender(<Command value={null} />);
    fireEvent(window, new Event("pagehide"));
    view.unmount();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(window.sessionStorage.getItem(LAST_LOOK_STORAGE_KEY)).toBeNull();

    // A new sign-in saves nothing on the way out either; only its own explicit review saves.
    const next = render(<Command value={{ ...account }} />);
    next.unmount();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(window.sessionStorage.getItem(LAST_LOOK_STORAGE_KEY)).toBeNull();
    render(<Command value={{ ...account }} />);
    await openActivity();
    fireEvent.click(
      within(activityPanel()).getByRole("button", {
        name: /^Mark (this change|these \d+) seen(, an escalation|, including \d+ escalations?)?$/u,
      }),
    );
    expect(parseLastLookSnapshot(window.sessionStorage.getItem(LAST_LOOK_STORAGE_KEY))?.viewer).toBe(
      hashAccountId("synthetic-account-one"),
    );
  });

  it("lists what is new since the remembered picture, and clears when marked reviewed", async () => {
    // A16-14 (D-175 item 1): the absence without leave at 10:07 is WL-RD07, a worked example that is
    // off by default, so this test switches the examples on for both the picture and the screen.
    const snapshot = seededSnapshot({ workedExamples: true });
    const droppedReferral = snapshot.referralIds[snapshot.referralIds.length - 1]!;
    const unitId = Object.keys(snapshot.readyByUnit).find((id) => snapshot.readyByUnit[id]! > 0)!;
    window.sessionStorage.setItem(
      LAST_LOOK_STORAGE_KEY,
      JSON.stringify({
        ...snapshot,
        at: NOW - 60,
        referralIds: snapshot.referralIds.filter((id) => id !== droppedReferral),
        readyByUnit: { ...snapshot.readyByUnit, [unitId]: snapshot.readyByUnit[unitId]! - 1 },
      }),
    );

    renderCommand({ workedExamples: true });
    // Activity opens on Changes while there are changes, and counts them in its review button.
    await openActivity();
    const panel = within(activityPanel());
    expect(panel.getByRole("tab", { name: /Changes/u, selected: true })).toBeInTheDocument();
    expect(activityPanel()).toHaveTextContent("Since you marked seen at 9:42 am");
    expect(panel.getByRole("region", { name: /Referrals/u })).toHaveTextContent(/new referral from /u);
    const beds = panel.getByRole("region", { name: /Beds/u });
    const before = snapshot.readyByUnit[unitId]! - 1;
    expect(beds).toHaveTextContent(`ready beds ${before} to ${before + 1}`);

    // Item 11: the seed's absence without leave recorded at 10:07 is listed from its recorded time.
    expect(panel.getByRole("region", { name: /Absent without leave/u })).toHaveTextContent(
      /absent without leave from /u,
    );
    fireEvent.click(panel.getByRole("button", { name: "Mark these 3 seen" }));
    expect(panel.queryByRole("region", { name: /Referrals|Beds|Absent/u })).toBeNull();
    expect(activityPanel()).toHaveTextContent("Nothing new since 10:42");
  });
});

describe("actual last-look provider fences", () => {
  function LookProbe() {
    const world = useWardFlow();
    const { changes } = useSinceLastLook(world, world.now);
    return (
      <>
        <output data-testid="look-basis">{changes.basis ?? "look"}</output>
        <button onClick={() => world.dispatch({ type: "RESET_SCENARIO", role: "demo", now: world.now })}>
          Reset world
        </button>
      </>
    );
  }
  function Look({ userId }: { userId: string }) {
    return (
      <WardFlowProvider initialNow={NOW}>
        <SharedAccessContext.Provider value={{ actorId: userId, api: {} as SharedAccessApi }}>
          <LookProbe />
        </SharedAccessContext.Provider>
      </WardFlowProvider>
    );
  }
  it("starts fresh after a same-scenario reset or account change", () => {
    window.sessionStorage.setItem(
      LAST_LOOK_STORAGE_KEY,
      JSON.stringify({ ...seededSnapshot(), viewer: hashAccountId("account-one"), at: NOW - 5 }),
    );
    const view = render(<Look userId="account-one" />);
    expect(screen.getByTestId("look-basis").textContent).toBe("look");
    view.rerender(<Look userId="account-two" />);
    expect(screen.getByTestId("look-basis").textContent).toBe("shift");
    view.rerender(<Look userId="account-one" />);
    expect(screen.getByTestId("look-basis").textContent).toBe("look");
    fireEvent.click(screen.getByText("Reset world"));
    expect(screen.getByTestId("look-basis").textContent).toBe("shift");
  });
});

import { SinceLastLookPill } from "@/components/ward-management/since-last-look-pill";
import { WardScreen } from "@/components/ward-management/ward/ward-screen";
import { EdScreen } from "@/components/ward-management/ed/ed-screen";

function ScopedFixture() {
  const base = useWardFlow();
  const [step, setStep] = useState(0);
  const movement = {
    ...base.movements[0]!,
    acceptedUnitId: base.units[0]!.id,
    stage: step === 0 ? ("accepted_awaiting_bed" as const) : ("arrived" as const),
    closure: step === 0 ? undefined : { at: NOW, outcome: "arrived" as const, reason: "" },
  };
  return (
    <>
      <button onClick={() => setStep(1)}>Synthetic arrival</button>
      <WardFlowOverride value={{ ...base, worldGeneration: 0, movements: [movement], referrals: [], bedReleases: [] }}>
        <SinceLastLookPill scopeKey={`ward:${base.units[0]!.id}`} />
        <SinceLastLookPill scopeKey={`ed:${movement.originEdId}`} />
        <SinceLastLookPill scopeKey="ward:unrelated" />
      </WardFlowOverride>
    </>
  );
}

describe("scoped Ward and ED last-look sheets", () => {
  beforeEach(() => window.sessionStorage.clear());

  it("captures reviewed rows, isolates acknowledgements, and preserves arrivals while open", async () => {
    const state = seedWardFlowState();
    const unitId = state.units[0]!.id;
    const movement = { ...state.movements[0]!, acceptedUnitId: unitId, stage: "placement_requested" as const };
    const world = { ...state, movements: [movement], referrals: [], bedReleases: [] };
    for (const scopeKey of [`ward:${unitId}`, `ed:${movement.originEdId}`]) {
      const picture = takeLastLookSnapshot(
        scopeLastLookWorld(world, scopeKey),
        NOW - 5,
        DEFAULT_DUE_SOON_THRESHOLDS,
        scopeKey,
      );
      window.sessionStorage.setItem(
        scopedStorageKey(scopeKey, "local-demo", state.scenario, 0),
        JSON.stringify(picture),
      );
    }
    render(
      <WardFlowProvider initialNow={NOW}>
        <ScopedFixture />
      </WardFlowProvider>,
    );
    const ward = within(screen.getByTestId(`since-last-look-ward:${unitId}`));
    const ed = within(screen.getByTestId(`since-last-look-ed:${movement.originEdId}`));
    expect(ward.getByRole("button")).toHaveTextContent("1 update");
    expect(ed.getByRole("button")).toHaveTextContent("1 update");
    // Nothing new for this ward: the slot stays, with no "0 updates" button (simplification A4).
    expect(within(screen.getByTestId("since-last-look-ward:unrelated")).queryByRole("button")).toBeNull();
    const trigger = ward.getByRole("button");
    trigger.focus();
    fireEvent.click(trigger);
    expect(trigger).toHaveTextContent("0 updates");
    expect(ed.getByRole("button")).toHaveTextContent("1 update");
    expect(screen.getByRole("dialog", { name: /^Since / })).toHaveTextContent("1 movement updated");
    fireEvent.click(screen.getByText("Synthetic arrival"));
    expect(trigger).toHaveTextContent("1 update");
    expect(screen.getByRole("dialog")).toHaveTextContent("1 movement updated");
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(trigger));
    fireEvent.click(trigger);
    expect(trigger).toHaveTextContent("0 updates");
  });

  it("renders the tracker on both routed Ward and ED headers", () => {
    const state = seedWardFlowState();
    const ward = render(
      <WardFlowProvider initialNow={NOW}>
        <WardScreen unitId={state.units[0]!.id} />
      </WardFlowProvider>,
    );
    // Page tops (9 Nov 2026): on the Ward header the tracker is the hero's Updates chip.
    expect(screen.getByTestId("ward-updates")).toHaveTextContent("Since you looked");
    fireEvent.click(screen.getByTestId("ward-updates"));
    expect(screen.getByRole("dialog", { name: /^Since / })).toBeInTheDocument();
    fireEvent.keyDown(document, { key: "Escape" });
    ward.unmount();
    render(
      <WardFlowProvider initialNow={NOW}>
        <EdScreen edId={state.movements[0]!.originEdId!} />
      </WardFlowProvider>,
    );
    // Page tops (QA, 10 Nov 2026): on the ED header the tracker is the hero's Updates chip.
    const edUpdates = screen.getByTestId("ward-ed-updates");
    expect(edUpdates).toHaveTextContent("Since you looked");
    fireEvent.click(edUpdates);
    expect(screen.getByRole("dialog", { name: /^Since / })).toBeInTheDocument();
  });
});

describe("scoped review persistence", () => {
  beforeEach(() => window.sessionStorage.clear());

  function scopedWorld(at: number): LastLookWorld {
    const state = seedWardFlowState();
    const movement = {
      ...state.movements[0]!,
      acceptedUnitId: state.units[0]!.id,
      openedAt: at,
      acceptedAt: undefined,
      referredAt: undefined,
      leftDepartmentAt: undefined,
      closure: undefined,
      transport: undefined,
      stageChanges: [],
      referralAnswerHistory: [],
      withdrawnReferrals: [],
    };
    return { ...state, worldGeneration: 0, movements: [movement], referrals: [], bedReleases: [] };
  }

  function Probe({ world }: { world: LastLookWorld }) {
    const scopeKey = `ward:${world.units[0]!.id}`;
    const { changes, markSeen } = useSinceLastLook(world, NOW, { scopeKey });
    return <button onClick={markSeen}>{changes.updates?.length ?? 0} unread</button>;
  }

  function fixture(world: LastLookWorld, account = "account-one") {
    return (
      <SharedAccessContext.Provider value={{ actorId: account, api: {} as SharedAccessApi }}>
        <Probe world={world} />
      </SharedAccessContext.Provider>
    );
  }

  it("keeps an initial recent update unread across pagehide and an actual remount until reviewed", async () => {
    const world = scopedWorld(NOW - 5);
    const key = scopedStorageKey(`ward:${world.units[0]!.id}`, "account-one", world.scenario, 0);
    const first = render(fixture(world));
    expect(screen.getByRole("button")).toHaveTextContent("1 unread");
    fireEvent(window, new Event("pagehide"));
    expect(window.sessionStorage.getItem(key)).toBeNull();
    first.unmount();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(window.sessionStorage.getItem(key)).toBeNull();
    const second = render(fixture(world));
    expect(screen.getByRole("button")).toHaveTextContent("1 unread");
    fireEvent.click(screen.getByRole("button"));
    expect(screen.getByRole("button")).toHaveTextContent("0 unread");
    const reviewed = window.sessionStorage.getItem(key);
    second.unmount();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(window.sessionStorage.getItem(key)).toBe(reviewed);
    render(fixture(world));
    expect(screen.getByRole("button")).toHaveTextContent("0 unread");
  });

  it("preserves a reviewed baseline when a later update survives leaving and remounting", async () => {
    // Before the first look's window (the previous shift's start), so nothing is unread yet.
    const world = scopedWorld(NOW - 24 * 60);
    const key = scopedStorageKey(`ward:${world.units[0]!.id}`, "account-one", world.scenario, 0);
    const view = render(fixture(world));
    expect(screen.getByRole("button")).toHaveTextContent("0 unread");
    fireEvent.click(screen.getByRole("button"));
    const reviewed = window.sessionStorage.getItem(key);
    const changed = {
      ...world,
      movements: [
        {
          ...world.movements[0]!,
          stage: "arrived" as const,
          closure: { at: NOW, outcome: "arrived" as const, reason: "" },
        },
      ],
    };
    view.rerender(fixture(changed));
    expect(screen.getByRole("button")).toHaveTextContent("1 unread");
    fireEvent(window, new Event("pagehide"));
    view.unmount();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(window.sessionStorage.getItem(key)).toBe(reviewed);
    render(fixture(changed));
    expect(screen.getByRole("button")).toHaveTextContent("1 unread");
  });

  it("isolates reviewed baselines by account, scenario and generation and recovers each on return", () => {
    const world = scopedWorld(NOW - 5);
    const view = render(fixture(world));
    fireEvent.click(screen.getByRole("button"));
    for (const [other, account] of [
      [world, "account-two"],
      [{ ...world, scenario: "other-scenario" }, "account-one"],
      [{ ...world, worldGeneration: 1 }, "account-one"],
    ] as const) {
      view.rerender(fixture(other, account));
      expect(screen.getByRole("button")).toHaveTextContent("1 unread");
      fireEvent.click(screen.getByRole("button"));
      view.rerender(fixture(world));
      expect(screen.getByRole("button")).toHaveTextContent("0 unread");
      view.rerender(fixture(other, account));
      expect(screen.getByRole("button")).toHaveTextContent("0 unread");
    }
    expect(Object.keys(window.sessionStorage).filter((key) => key.startsWith(LAST_LOOK_STORAGE_KEY))).toHaveLength(4);
  });

  it("names yesterday in both the header and the review's title when the last look was before midnight", () => {
    // A look taken at 11:50 pm yesterday, before the fixture's movement was accepted, so the pill has
    // one update to show (it shows nothing when nothing changed, simplification A4).
    const seeded = seedWardFlowState();
    const unitId = seeded.units[0]!.id;
    const before = { ...seeded.movements[0]!, acceptedUnitId: unitId, stage: "placement_requested" as const };
    const world = { ...seeded, movements: [before], referrals: [], bedReleases: [] };
    const scopeKey = `ward:${unitId}`;
    window.sessionStorage.setItem(
      scopedStorageKey(scopeKey, "local-demo", seeded.scenario, 0),
      JSON.stringify(
        takeLastLookSnapshot(scopeLastLookWorld(world, scopeKey), 1430, DEFAULT_DUE_SOON_THRESHOLDS, scopeKey),
      ),
    );
    render(
      <WardFlowProvider initialNow={1445}>
        <ScopedFixture />
      </WardFlowProvider>,
    );
    const trigger = within(screen.getByTestId(`since-last-look-ward:${unitId}`)).getByRole("button");
    expect(trigger).toHaveTextContent("since 11:50 pm yesterday");
    fireEvent.click(trigger);
    // D-687: it counts from the real last look, so no 15-minute window is named.
    expect(screen.getByRole("dialog", { name: "Since 11:50 pm yesterday" })).not.toHaveTextContent("window");
  });

  it("returns focus to the header slot after reviewing the last unread update", async () => {
    // Reviewing the only update empties the slot, so its button is gone when the sheet closes.
    // Focus must land on the slot, not fall to the page body.
    const seeded = seedWardFlowState();
    const unitId = seeded.units[0]!.id;
    const before = { ...seeded.movements[0]!, acceptedUnitId: unitId, stage: "placement_requested" as const };
    const world = { ...seeded, movements: [before], referrals: [], bedReleases: [] };
    const scopeKey = `ward:${unitId}`;
    window.sessionStorage.setItem(
      scopedStorageKey(scopeKey, "local-demo", seeded.scenario, 0),
      JSON.stringify(
        takeLastLookSnapshot(scopeLastLookWorld(world, scopeKey), 1430, DEFAULT_DUE_SOON_THRESHOLDS, scopeKey),
      ),
    );
    render(
      <WardFlowProvider initialNow={1445}>
        <ScopedFixture />
      </WardFlowProvider>,
    );
    const slot = screen.getByTestId(`since-last-look-ward:${unitId}`);
    fireEvent.click(within(slot).getByRole("button"));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(within(slot).queryByRole("button")).toBeNull();
    await waitFor(() => expect(slot).toHaveFocus());
  });
});
