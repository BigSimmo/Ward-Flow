import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { createRef, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const route = vi.hoisted(() => ({ pathname: "/bedchart/ward/rph-adult-secure" }));
vi.mock("next/navigation", () => ({
  usePathname: () => route.pathname,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn(), back: vi.fn() }),
  useSearchParams: () => new URLSearchParams(window.location.search),
}));
vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import { ToastProvider, WF_PHONE_QUERY } from "@/components/wf";
import { resetWardAccessStoreForTests, setWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { setWardFeatureFlagOnDevice } from "@/components/ward-management/shell/ward-feature-flag-store";
import { LEAVING_DESTINATIONS } from "@/components/ward-management/ward-admissions";
import type { WardFlowEvent } from "@/components/ward-management/ward-flow-events";
import { WardFlowOverride, WardFlowProvider, useWardFlow } from "@/components/ward-management/ward-flow-provider";
import { setDeskRole } from "@/components/ward-management/ward-role-gate";
import type { WardCommandDispatch, WardCommandOutcome } from "@/components/ward-management/ward-shared-client";
import { allUnits, NOW_ANCHOR, unitById } from "@/components/ward-management/ward-sites";
import { WardBedDossierDrawer } from "@/components/ward-management/ward/ward-bed-dossier-drawer";
import type { BedItem } from "@/components/ward-management/ward/ward-bed-tone";
import { WardScreen } from "@/components/ward-management/ward/ward-screen";
import { chooseChip, chosenChip } from "./helpers/ward-choice-chips";
import { getBedStep, queryBedStep } from "./helpers/ward-bed-steps";

/*
 * Live test, 26 Oct 2026: a bed manager's "Save blocker" in the bed drawer closed the form and sent
 * nothing, because the drawer offered the blocker controls with no handler behind them. Josh (26 Oct):
 * bed managers record blockers from the bed drawer. The controls now show only where this desk can
 * save, and the form closes only once the save is accepted. Synthetic seed data only.
 */
const UNIT = allUnits()[0];
const bed = (blockReason?: string): BedItem =>
  ({
    bedNumber: 3,
    bedLabel: "Bed 03",
    status: "occupied",
    statusText: "Inpatient",
    patientAlias: "Synthetic Person B",
    admissionId: "adm-blocker",
    stayAdmissionId: "adm-blocker",
    blockReason,
  }) as BedItem;

function drawer(
  item: BedItem,
  onUpdateBlocker?: (id: string, blocker: string | null) => ReturnType<WardCommandDispatch>,
) {
  return (
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <WardBedDossierDrawer
        selectedBed={3}
        bedItem={item}
        unit={UNIT}
        onClose={() => {}}
        drawerLeavingDestination={LEAVING_DESTINATIONS[0].id}
        setDrawerLeavingDestination={() => {}}
        onRecordLeft={() => {}}
        onUpdateBlocker={onUpdateBlocker}
        bedDrawerRef={createRef<HTMLElement>()}
        onKeyDown={() => {}}
      />
    </WardFlowProvider>
  );
}

function asPhone() {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      matches: query === WF_PHONE_QUERY,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
}

function openEditor() {
  const tab = screen.queryByRole("tab", { name: "Leaving" });
  if (tab) fireEvent.click(tab);
  fireEvent.click(getBedStep(/^(Record|Change) held-up reason$/));
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  act(() => {
    setWardFeatureFlagOnDevice("role-access", null);
    resetWardAccessStoreForTests();
  });
});

describe.each([
  ["desktop", () => {}],
  ["phone", asPhone],
])("bed drawer blocker on %s", (_layout, setup) => {
  it("offers no blocker control where this desk has no handler", () => {
    setup();
    render(drawer(bed()));
    expect(queryBedStep(/^(Record|Change) held-up reason$/)).toBeNull();
    cleanup();
    render(drawer(bed("Awaiting clean")));
    const tab = screen.queryByRole("tab", { name: "Leaving" });
    if (tab) fireEvent.click(tab);
    expect(queryBedStep(/^(Record|Change) held-up reason$/)).toBeNull();
    expect(screen.queryByRole("button", { name: "Clear the reason" })).toBeNull();
    expect(screen.queryByTestId("ward-why-not-leaving-picker")).toBeNull();
  });

  // A2 / CP 23a (5 Dec 2026): one "Held-up reason" list; a tap saves, so there is no
  // separate Save. A desk that records only hold-ups saves a paired word as its hold-up.
  it("opens the one list blank and sends nothing until a word is tapped", () => {
    setup();
    const onUpdateBlocker = vi.fn(() => Promise.resolve<WardCommandOutcome>({ commandId: "c-0", status: "accepted" }));
    render(drawer(bed(), onUpdateBlocker));
    openEditor();
    expect(chosenChip("Held-up reason")).toBe("");
    expect(screen.queryByRole("button", { name: "Clear the reason" })).toBeNull();
    expect(onUpdateBlocker).not.toHaveBeenCalled();
  });

  it("sends the chosen word as the hold-up and closes only once the save is accepted", async () => {
    setup();
    let finish: (outcome: WardCommandOutcome) => void = () => {};
    const onUpdateBlocker = vi.fn(() => new Promise<WardCommandOutcome>((resolve) => (finish = resolve)));
    render(drawer(bed(), onUpdateBlocker));
    openEditor();
    chooseChip("Held-up reason", "Accommodation / Housing");
    expect(onUpdateBlocker).toHaveBeenCalledWith("adm-blocker", "Awaiting accommodation");
    // Not answered yet: still open, saying so.
    expect(screen.getByTestId("ward-why-not-leaving-picker")).toBeInTheDocument();
    expect(screen.getByText("Saving…")).toBeInTheDocument();
    await act(async () => finish({ commandId: "c-1", status: "accepted" }));
    expect(screen.queryByTestId("ward-why-not-leaving-picker")).toBeNull();
    expect(screen.queryByTestId("ward-blocker-error")).toBeNull();
  });

  it("shows a stored hold-up by its kept word and clears it", () => {
    setup();
    const onUpdateBlocker = vi.fn(() => Promise.resolve<WardCommandOutcome>({ commandId: "c-3", status: "accepted" }));
    render(drawer(bed("Awaiting family or carer arrangement"), onUpdateBlocker));
    openEditor();
    // The summary row steps aside while the picker is open: the same fact is not shown twice.
    expect(screen.queryByTestId("ward-drawer-hold-up-today")).toBeNull();
    expect(chosenChip("Held-up reason")).toBe("Social / Family");
    fireEvent.click(screen.getByRole("button", { name: "Clear the reason" }));
    expect(onUpdateBlocker).toHaveBeenCalledWith("adm-blocker", null);
  });

  it.each(["refused", "failed"] as const)("stays open and says why when the save is %s", async (status) => {
    setup();
    const onUpdateBlocker = vi.fn(() =>
      Promise.resolve<WardCommandOutcome>({ commandId: "c-2", status, message: "Review the shared board" }),
    );
    render(drawer(bed(), onUpdateBlocker));
    openEditor();
    chooseChip("Held-up reason", "Awaiting pharmacy");
    await act(async () => {});
    expect(onUpdateBlocker).toHaveBeenCalledWith("adm-blocker", "Awaiting pharmacy");
    expect(screen.getByTestId("ward-why-not-leaving-picker")).toBeInTheDocument();
    expect(screen.getByTestId("ward-blocker-error")).not.toBeEmptyDOMElement();
  });
});

/** Holds each command until the test answers it, recording what was sent. */
function commands() {
  const pending: { finish: (outcome: WardCommandOutcome) => void; commit: () => ReturnType<WardCommandDispatch> }[] =
    [];
  const record = vi.fn<
    (event: WardFlowEvent, commit: () => ReturnType<WardCommandDispatch>) => ReturnType<WardCommandDispatch>
  >((_event, commit) => new Promise<WardCommandOutcome>((finish) => pending.push({ finish, commit })));
  return {
    record,
    async accept() {
      const next = pending.shift()!;
      const outcome = await next.commit();
      if (!outcome) throw new Error("The real provider did not return a command outcome");
      next.finish(outcome);
      return outcome;
    },
  };
}

function Override({ control, children }: { control: ReturnType<typeof commands>; children: ReactNode }) {
  const flow = useWardFlow();
  const dispatch: WardCommandDispatch = (event) => control.record(event, () => flow.dispatch(event));
  return <WardFlowOverride value={{ ...flow, dispatch }}>{children}</WardFlowOverride>;
}

const SCREEN_UNIT = "rph-adult-secure";

async function recordBlockerOnScreen(control: ReturnType<typeof commands>) {
  render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <ToastProvider>
        <Override control={control}>
          <WardScreen unitId={SCREEN_UNIT} />
        </Override>
      </ToastProvider>
    </WardFlowProvider>,
  );
  const everyBed = document.getElementById("bed-capacity")!;
  const occupied = within(everyBed)
    .getAllByRole("button", { name: /^Bed \d{2},/ })
    .filter(
      (tile) => !/Free|Ready|Closed|Pulled|Held up|Discharge due|Past date/.test(tile.getAttribute("aria-label") ?? ""),
    );
  expect(occupied.length).toBeGreaterThan(0);
  fireEvent.click(occupied.at(-1)!);
  const drawerEl = await screen.findByTestId("bed-telemetry-drawer");
  fireEvent.click(within(drawerEl).getByRole("tab", { name: "Leaving" }));
  fireEvent.click(getBedStep("Record held-up reason", drawerEl));
  // A16-06: "Awaiting clean" is an empty-bed reason (draft split), so it is not offered here.
  chooseChip("Held-up reason", "Awaiting pharmacy", drawerEl);
  expect(control.record).toHaveBeenCalledTimes(1);
  const sent = control.record.mock.calls[0]![0];
  expect(["RECORD_STAY_DISCHARGE_BLOCKER", "BLOCK_BED_RELEASE"]).toContain(sent.type);
  // Still open until the answer comes back.
  expect(within(drawerEl).getByTestId("ward-why-not-leaving-picker")).toBeInTheDocument();
  let outcome: WardCommandOutcome | void = undefined;
  await act(async () => {
    outcome = await control.accept();
  });
  expect((outcome as WardCommandOutcome | undefined)?.status).toBe("accepted");
  expect(within(drawerEl).queryByTestId("ward-why-not-leaving-picker")).toBeNull();
  expect(within(drawerEl).getByTestId("ward-drawer-hold-up-today")).toHaveTextContent("Awaiting pharmacy");
  return sent;
}

describe("the ward screen's bed drawer wires the blocker for each desk that may record one", () => {
  beforeEach(() => {
    window.history.replaceState(null, "", "/");
    route.pathname = `/bedchart/ward/${SCREEN_UNIT}`;
  });

  it("a signed-in site bed manager (role access on) records it as bed_manager", async () => {
    act(() => {
      setWardFeatureFlagOnDevice("role-access", true);
      setWardAccess({ role: "bed_manager", scope: { kind: "site", siteCode: unitById(SCREEN_UNIT)!.siteCode } });
    });
    const sent = await recordBlockerOnScreen(commands());
    expect(sent.role).toBe("bed_manager");
  });

  it("a coordinator desk switch on the ward route records it as coordinator", async () => {
    setDeskRole("coordinator", route.pathname);
    const sent = await recordBlockerOnScreen(commands());
    expect(sent.role).toBe("coordinator");
  });

  it("the ward desk still records it as ward", async () => {
    const sent = await recordBlockerOnScreen(commands());
    expect(sent.role).toBe("ward");
  });
});

describe("who chases the hold-up, set beside it on the bed record (FR-18, D-708)", () => {
  it("offers a role and a day once a hold-up is recorded, and shows both", async () => {
    window.history.replaceState(null, "", "/");
    route.pathname = `/bedchart/ward/${SCREEN_UNIT}`;
    const control = commands();
    await recordBlockerOnScreen(control);
    const drawerEl = screen.getByTestId("bed-telemetry-drawer");
    expect(within(drawerEl).getByTestId("ward-drawer-hold-up-chase")).toHaveTextContent("Not set");
    fireEvent.click(within(drawerEl).getByRole("button", { name: "Set who chases it" }));
    expect(within(drawerEl).getByTestId("ward-hold-up-chase-save")).toBeDisabled();
    chooseChip("Who chases it", "Social work", drawerEl);
    fireEvent.click(within(drawerEl).getByRole("button", { name: /^Tomorrow/u }));
    fireEvent.click(within(drawerEl).getByTestId("ward-hold-up-chase-save"));
    expect(control.record.mock.calls[1]![0]).toMatchObject({ type: "SET_HOLD_UP_CHASE", owner: "social_work" });
    await act(async () => {
      await control.accept();
    });
    expect(within(drawerEl).getByTestId("ward-drawer-hold-up-chase")).toHaveTextContent(/^Social work · chase by \d/u);
    expect(within(drawerEl).queryByTestId("ward-hold-up-chase-form")).toBeNull();
    expect(screen.getAllByRole("button", { name: /^Undo/u }).length).toBeGreaterThan(0);
  });
});

describe("Place someone here shows only for a desk that may place a stay (live walk 16 Nov 2026)", () => {
  beforeEach(() => {
    window.history.replaceState(null, "", "/");
    route.pathname = `/ward-flow/ward/${SCREEN_UNIT}`;
  });

  async function openReadyBed() {
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <ToastProvider>
          <WardScreen unitId={SCREEN_UNIT} />
        </ToastProvider>
      </WardFlowProvider>,
    );
    const everyBed = document.getElementById("bed-capacity")!;
    const ready = within(everyBed).getAllByRole("button", { name: /^Bed \d{2}, Ready\b/ });
    fireEvent.click(ready[0]!);
    return screen.findByTestId("bed-telemetry-drawer");
  }

  it("the ward desk sees it", async () => {
    const drawerEl = await openReadyBed();
    expect(queryBedStep(/^Place someone here$/, drawerEl)).not.toBeNull();
  });

  it("a site bed manager, who can never place, does not", async () => {
    act(() => {
      setWardFeatureFlagOnDevice("role-access", true);
      setWardAccess({ role: "bed_manager", scope: { kind: "site", siteCode: unitById(SCREEN_UNIT)!.siteCode } });
    });
    const drawerEl = await openReadyBed();
    expect(within(drawerEl).getByRole("link", { name: "Review current referrals" })).toBeInTheDocument();
    expect(queryBedStep(/^Place someone here$/, drawerEl)).toBeNull();
  });
});

// Audit four #98: the phone bed record is the kit PanelDrawer, as on tablet and desktop. Head: the
// name and close, then the bed pill and the status chip on line two. Foot: the same steps band as
// the desktop drawer. The body draws no head, foot, scrim or dialog of its own.
describe("phone bed record on the kit drawer", () => {
  it("draws the kit head and foot, and the body keeps the four facts only", () => {
    asPhone();
    const onUpdateBlocker = vi.fn(() => Promise.resolve<WardCommandOutcome>({ commandId: "c-0", status: "accepted" }));
    render(drawer(bed("Awaiting clean"), onUpdateBlocker));
    const dialogs = screen.getAllByRole("dialog");
    expect(dialogs).toHaveLength(1);
    const sheet = screen.getByTestId("bed-telemetry-drawer");
    expect(sheet).toBe(dialogs[0]);
    expect(sheet).toHaveAccessibleName("Synthetic Person B");
    const head = sheet.querySelector("[data-drawer-head]") as HTMLElement;
    const foot = sheet.querySelector("[data-drawer-foot]") as HTMLElement;
    const scroll = sheet.querySelector("[data-drawer-scroll]") as HTMLElement;
    const pill = within(head).getByText("Bed 03");
    expect(pill.closest("p")).not.toBeNull();
    expect(within(head).getByTestId("bed-record-phone-chip")).toBeInTheDocument();
    expect(within(head).getAllByRole("button", { name: "Close bed drawer" })).toHaveLength(1);
    expect(within(foot).getByTestId("bed-record-actions")).toBeInTheDocument();
    expect(within(scroll).queryByTestId("bed-record-actions")).toBeNull();
    expect(within(scroll).queryByRole("link", { name: /Patient page/u })).toBeNull();
    expect(within(scroll).queryByRole("heading", { name: /Bed 03/u })).toBeNull();
    expect(within(scroll).getByText("Stay")).toBeInTheDocument();
    expect(within(scroll).getByText("Observation")).toBeInTheDocument();
  });
});

describe("FE-68 (D-707): clearing a discharge's hold-up from the bed drawer", () => {
  beforeEach(() => {
    window.history.replaceState(null, "", "/");
    route.pathname = "/bedchart/ward/rph-adult-secure";
  });

  it("ends the old delay reason and offers Undo", async () => {
    act(() => {
      setWardFeatureFlagOnDevice("role-access", true);
      setWardAccess({ role: "bed_manager", scope: { kind: "site", siteCode: unitById(SCREEN_UNIT)!.siteCode } });
    });
    const control = commands();
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <ToastProvider>
          <Override control={control}>
            <WardScreen unitId={SCREEN_UNIT} />
          </Override>
        </ToastProvider>
      </WardFlowProvider>,
    );
    // The seeded clinically ready person, held up for accommodation.
    const everyBed = document.getElementById("bed-capacity")!;
    fireEvent.click(within(everyBed).getAllByRole("button", { name: /^Bed \d{2},.*Held up/ })[0]!);
    const drawerEl = await screen.findByTestId("bed-telemetry-drawer");
    fireEvent.click(within(drawerEl).getByRole("tab", { name: "Leaving" }));
    fireEvent.click(getBedStep("Change held-up reason", drawerEl));
    fireEvent.click(within(drawerEl).getByRole("button", { name: "Clear the reason" }));
    expect(control.record.mock.calls[0]![0]).toMatchObject({ type: "CLEAR_BED_RELEASE_BLOCK", endsDelay: true });
    let outcome: WardCommandOutcome | undefined;
    await act(async () => {
      outcome = await control.accept();
    });
    expect(outcome?.status).toBe("accepted");
    expect(await screen.findByRole("button", { name: /Undo/ })).toBeInTheDocument();
  });
});
