import { act, cleanup, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
const sent = vi.hoisted(() => [] as Record<string, unknown>[]);
vi.mock("next/navigation", () => ({ usePathname: () => "/bedchart/waiting", useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/components/ward-management/ward-flow-reducer", async (original) => {
  const actual = await original<typeof import("@/components/ward-management/ward-flow-reducer")>();
  return {
    ...actual,
    wardFlowReducer: (
      state: Parameters<typeof actual.wardFlowReducer>[0],
      event: Parameters<typeof actual.wardFlowReducer>[1],
    ) => {
      sent.push(event);
      return actual.wardFlowReducer(state, event);
    },
  };
});
import { DelaysScreen } from "@/components/ward-management/delays/delays-screen";
import { WardLocalPartialViewProvider } from "@/components/ward-management/ward-partial-view";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { isOpen } from "@/components/ward-management/ward-derivations";
import { setWardAccess, resetWardAccessStoreForTests } from "@/components/ward-management/shell/ward-access-store";
import { setWardFeatureFlagOnDevice } from "@/components/ward-management/shell/ward-feature-flag-store";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { delayPersonDrawer, renderAllDelays, inspectDelayPerson } from "./helpers/delays-interactions";
import { installMatchMediaStub } from "./setup/jsdom.setup";
const state = seedWardFlowState();
const movement = state.movements.find((row) => isOpen(row) && !row.escalation)!;
/**
 * Round 8 (31 Oct 2026): "Under 8 hours" is folded. Open the person the way a user would: unfold
 * the band, then Show more (inside `inspectDelayPerson`), then the row.
 */
function openPerson(id: string) {
  if (screen.queryByTestId(`delays-select-${id}`) === null) {
    for (const band of screen.queryAllByTestId(/^delays-band-/u)) {
      if (band.getAttribute("aria-expanded") === "false") fireEvent.click(band);
    }
  }
  return inspectDelayPerson(id);
}
afterEach(() => {
  cleanup();
  act(() => {
    setWardFeatureFlagOnDevice("role-access", null);
    resetWardAccessStoreForTests();
  });
  sent.length = 0;
});
/**
 * Waiting redesign (31 Oct 2026): the nurse in charge's view is a role branch of the same screen
 * that leaves the coordinator's tools out (escalation, candidate wards, override; FD-23), so the
 * ward desk gets no Escalate control at all and can dispatch nothing. The bed manager keeps the
 * control, visible and gated, and the coordinator can escalate.
 */
describe("Delays escalation follows the existing desk permission", () => {
  it("offers the ward desk no Escalate control, so it can dispatch no escalation", () => {
    installMatchMediaStub(false);
    act(() => {
      setWardFeatureFlagOnDevice("role-access", true);
      setWardAccess({ role: "ward", scope: { kind: "ward", unitIds: [state.units[0]!.id] } });
    });
    renderAllDelays(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <DelaysScreen />
      </WardFlowProvider>,
    );
    const panel = openPerson(movement.id);
    expect(within(panel).queryByTestId(`delays-escalate-${movement.id}`)).toBeNull();
    expect(screen.queryByRole("button", { name: /Escalate/u })).toBeNull();
    expect(sent.filter((event) => event.type === "RECORD_ESCALATION")).toHaveLength(0);
  });

  // Drawer review (6 Nov 2026): the person opens in the kit drawer over the list, so the ward desk's
  // list keeps the full width with a person open or not, and nothing opens by itself.
  it("keeps the ward desk's list at the full width, with the person in the drawer (Josh, 31 Oct 2026)", () => {
    installMatchMediaStub(false);
    act(() => {
      setWardFeatureFlagOnDevice("role-access", true);
      setWardAccess({ role: "ward", scope: { kind: "ward", unitIds: [state.units[0]!.id] } });
    });
    renderAllDelays(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <DelaysScreen />
      </WardFlowProvider>,
    );
    const split = () => document.getElementById("delays-table")!.parentElement!;
    expect(screen.queryByRole("region", { name: "Why this person is waiting" })).toBeNull();
    expect(split()).toHaveAttribute("data-single");
    openPerson(movement.id);
    expect(screen.getByTestId(`delays-detail-${movement.id}`)).toBeInTheDocument();
    expect(split()).toHaveAttribute("data-single");
    fireEvent.click(screen.getByTestId("wf-drawer-close"));
    expect(screen.queryByTestId(`delays-detail-${movement.id}`)).toBeNull();
  });

  it.each(["bed_manager", "coordinator"] as const)(
    "offers Escalate only to a desk that can use it: %s (D-192 item 5, D-218)",
    (role) => {
      installMatchMediaStub(false);
      act(() => {
        setWardFeatureFlagOnDevice("role-access", true);
        setWardAccess(
          role === "bed_manager"
            ? { role, scope: { kind: "site", siteCode: state.units[0]!.siteCode } }
            : { role, scope: { kind: "statewide" } },
        );
      });
      renderAllDelays(
        <WardFlowProvider initialNow={NOW_ANCHOR}>
          <DelaysScreen />
        </WardFlowProvider>,
      );
      openPerson(movement.id);
      if (role === "bed_manager") {
        // A desk that can never escalate sees no button and no who-does-it line.
        expect(screen.queryByTestId(`delays-escalate-${movement.id}`)).toBeNull();
        expect(sent.filter((event) => event.type === "RECORD_ESCALATION")).toHaveLength(0);
        return;
      }
      const button = screen.getByTestId(`delays-escalate-${movement.id}`);
      expect(button).not.toBeDisabled();
      fireEvent.click(button);
      const escalations = sent.filter((event) => event.type === "RECORD_ESCALATION");
      expect(escalations.length).toBeGreaterThan(0);
      expect(escalations.every((event) => event.role === "coordinator")).toBe(true);
    },
  );
});

/**
 * FLOW-1 (D-436): on the phone the person sheet's filled button is the stage's next step, as the
 * desktop Movement drawer's. Nobody asked yet: Ask wards leads and Escalate steps down to the row.
 */
describe("Waiting phone sheet leads with the next step", () => {
  it("offers Ask wards first while no ward has been asked", () => {
    const unasked = state.movements.find(
      (row) =>
        isOpen(row) &&
        !row.escalation &&
        row.acceptedUnitId === undefined &&
        row.referredUnitIds.length === 0 &&
        (row.stage === "placement_requested" || row.stage === "destination_review"),
    )!;
    installMatchMediaStub(true);
    act(() => {
      setWardFeatureFlagOnDevice("role-access", true);
      setWardAccess({ role: "coordinator", scope: { kind: "statewide" } });
    });
    renderAllDelays(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <DelaysScreen />
      </WardFlowProvider>,
    );
    const panel = openPerson(unasked.id);
    const ask = within(panel).getByTestId(`delays-panel-ask-wards-${unasked.id}`);
    expect(ask).toHaveTextContent("Ask wards");
    const escalate = within(panel).getByTestId(`delays-escalate-${unasked.id}`);
    expect(ask.compareDocumentPosition(escalate) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    installMatchMediaStub(false);
  });
});

/**
 * Note 8 issue 7 (Josh, 8 Nov 2026): the drawer's Coordinator and ED board buttons open pop-ups that
 * do the job on Waiting, each with a link to the full page; the ward desk still gets no Coordinator.
 */
describe("Waiting drawer footer pop-ups", () => {
  function renderAs(access: Parameters<typeof setWardAccess>[0]) {
    installMatchMediaStub(false);
    act(() => {
      setWardFeatureFlagOnDevice("role-access", true);
      setWardAccess(access);
    });
    renderAllDelays(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <DelaysScreen />
      </WardFlowProvider>,
    );
  }
  const fromEd = state.movements.find((row) => isOpen(row) && !row.escalation && row.originEdId)!;

  // Simplification mock-up (26 Nov 2026): the coordinator's person opens in the Movement drawer, which
  // carries the wards that could take them in place, and the board links under its More menu.
  it("shows the coordinator the wards that could take them in the drawer, with Home one link away", () => {
    renderAs({ role: "coordinator", scope: { kind: "statewide" } });
    openPerson(fromEd.id);
    const drawer = delayPersonDrawer(fromEd.id);
    expect(within(drawer).getByText(/Open on coordinator Home/u)).toBeInTheDocument();
    expect(within(drawer).getByText(/Find a bed in Tools/u)).toBeInTheDocument();
    expect(drawer.textContent ?? "").toMatch(/Wards asked|Could take them|cannot take this person/u);
  });

  it("links the person's ED board from the drawer's foot", () => {
    renderAs({ role: "coordinator", scope: { kind: "statewide" } });
    openPerson(fromEd.id);
    // DA-021: the ED board sits inside the foot's one More menu.
    fireEvent.click(screen.getByTestId(`delays-foot-coordinator-${fromEd.id}`));
    expect(screen.getByRole("menuitem", { name: "ED board" })).toBeInTheDocument();
  });

  it("gives the ward desk no Coordinator pop-up", () => {
    renderAs({ role: "ward", scope: { kind: "ward", unitIds: [state.units[0]!.id] } });
    const id = screen
      .getAllByTestId(/^delays-select-/u)[0]!
      .getAttribute("data-testid")!
      .replace("delays-select-", "");
    openPerson(id);
    expect(screen.queryByTestId(`delays-foot-coordinator-${id}`)).toBeNull();
  });
});

describe("fault 34: a site bed manager is not told the coordinator's step is theirs (2 Jan 2027)", () => {
  function renderAs(access: Parameters<typeof setWardAccess>[0]) {
    installMatchMediaStub(false);
    act(() => {
      setWardFeatureFlagOnDevice("role-access", true);
      setWardAccess(access);
    });
    return renderAllDelays(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <DelaysScreen />
      </WardFlowProvider>,
    );
  }

  it("offers no Ask wards and never says Waiting on you", () => {
    renderAs({ role: "bed_manager", scope: { kind: "site", siteCode: "RPH" } });
    expect(screen.getAllByTestId(/^delays-row-/u).length).toBeGreaterThan(0);
    expect(screen.queryAllByTestId(/^delays-ask-wards-/u)).toHaveLength(0);
    expect(document.body.textContent).not.toMatch(/waiting on you\b/iu);
  });

  it("keeps both for the coordinator", () => {
    renderAs({ role: "coordinator", scope: { kind: "statewide" } });
    expect(screen.queryAllByTestId(/^delays-ask-wards-/u).length).toBeGreaterThan(0);
    expect(document.body.textContent).toMatch(/waiting on you\b/iu);
  });

  it("says a ward's answer is awaited when a ward this site cannot see still owes one", () => {
    installMatchMediaStub(false);
    act(() => {
      setWardFeatureFlagOnDevice("role-access", true);
      setWardAccess({ role: "bed_manager", scope: { kind: "site", siteCode: "RPH" } });
    });
    // The site's own copy: no other ward named, only the summary that one still has to answer.
    const cut = {
      ...state.movements.find((row) => row.id === "WF-003")!,
      stage: "destination_review" as const,
      closure: undefined,
      escalation: undefined,
      legalForm: undefined,
      acceptedUnitId: undefined,
      referredUnitIds: [],
      declines: [],
    };
    const summary = {
      id: cut.id,
      kind: "sender" as const,
      visibleUntil: null,
      destinationStatus: "awaiting_answer" as const,
      nextStep: "wait" as const,
      progress: "awaiting_answer" as const,
    };
    renderAllDelays(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <WardLocalPartialViewProvider
          display={{ source: "local", view: { version: 1, referrals: [], movements: [summary] } }}
        >
          <DelaysScreen movements={[cut]} />
        </WardLocalPartialViewProvider>
      </WardFlowProvider>,
    );
    const row = screen.getByTestId(`delays-row-${cut.id}`);
    expect(row).toHaveTextContent("Awaiting a ward's answer");
    expect(row).not.toHaveTextContent("Waiting on the coordinator");
  });
});
