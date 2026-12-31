import "@testing-library/jest-dom/vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const replace = vi.fn();
vi.mock("next/navigation", () => ({
  usePathname: () => "/bedchart",
  useRouter: () => ({ push: vi.fn(), replace, refresh: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

import { alertActionFor } from "@/components/ward-management/alerts/alerts-model";
import { bedKindGaps, bedKindTotals } from "@/components/ward-management/capacity/capacity-derivations";
import { CapacityScreen } from "@/components/ward-management/capacity/capacity-screen";
import { AcceptedPullRows } from "@/components/ward-management/coordinator/accepted-pull-rows";
import { BedsGapCard } from "@/components/ward-management/coordinator/beds-gap-card";
import { CoordinatorScreen } from "@/components/ward-management/coordinator/coordinator-screen";
import { HomeEdPressure } from "@/components/ward-management/coordinator/home-ed-pressure";
import { HomeSinceBanner } from "@/components/ward-management/coordinator/home-since-banner";
import { usePlannedRows } from "@/components/ward-management/coordinator/planned-rows";
import { PatientNowScreen } from "@/components/ward-management/patients/patient-now-screen";
import { ReferralBoard } from "@/components/ward-management/referrals/referral-board";
import { acceptedReferralsAwaitingPull } from "@/components/ward-management/referrals/accepted-awaiting-pull";
import { railCountNote } from "@/components/ward-management/shell-next/next-rail-parts";
import { resetWardAccessStoreForTests, setWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { resetServiceScopeForTests, setServiceScope } from "@/components/ward-management/shell/ward-service-store";
import { setWardFeatureFlagOnDevice } from "@/components/ward-management/shell/ward-feature-flag-store";
import { DEFAULT_DUE_SOON_THRESHOLDS } from "@/components/ward-management/ward-clock";
import { isOpen } from "@/components/ward-management/ward-derivations";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { wardNavCounts } from "@/components/ward-management/ward-nav-counts";
import { gapUnits } from "@/components/ward-management/ward-own-units";
import type { WardAccess } from "@/components/ward-management/ward-role-access";
import {
  edHealthService,
  movementBelongsToService,
  referralBelongsToService,
  unitHealthService,
} from "@/components/ward-management/ward-service-scope";
import { sharedReadyLookup } from "@/components/ward-management/ward-shared-ready";
import { NOW_ANCHOR, wardSites } from "@/components/ward-management/ward-sites";

const seed = seedWardFlowState();
const SERVICE = "East Metro" as const;
const eastDesk: WardAccess = { role: "coordinator", scope: { kind: "service", service: SERVICE } };
const wrap = (children: ReactNode) => render(<WardFlowProvider initialNow={NOW_ANCHOR}>{children}</WardFlowProvider>);

beforeEach(() => {
  replace.mockClear();
  window.sessionStorage.clear();
  window.localStorage.clear();
  window.history.replaceState(null, "", "/bedchart");
  resetServiceScopeForTests();
  resetWardAccessStoreForTests();
  setWardFeatureFlagOnDevice("role-access", true);
});
afterEach(() => {
  resetServiceScopeForTests();
  resetWardAccessStoreForTests();
});

describe("D-670: Home's Pull the bed opens the pull panel", () => {
  const agreed = seed.movements.find((m) => isOpen(m) && m.stage === "accepted_awaiting_bed" && m.acceptedUnitId)!;

  it("links with ?pull=1 and no name in the address", () => {
    const action = alertActionFor(
      { id: `bed-agreed-pull-${agreed.id}`, movementId: agreed.id, title: "x" } as never,
      { displayName: "x", from: "x" } as never,
    );
    if (action.kind === "link" && action.label === "Pull the bed") expect(action.href).toMatch(/\?pull=1$/u);
    else throw new Error(`not the pull action: ${action.label}`);
  });

  it("opens the panel once, pulls nothing, and clears the parameter", async () => {
    window.history.replaceState(null, "", "/bedchart?pull=1");
    wrap(<PatientNowScreen movementId={agreed.id} />);
    const panel = await screen.findByRole("dialog");
    expect(within(panel).getByRole("button", { name: /^Pull the bed/u })).toBeEnabled();
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/bedchart", { scroll: false }));
    expect(screen.queryByText(/Bed pulled/u)).toBeNull();
  });

  it("does not open it without the parameter", () => {
    wrap(<PatientNowScreen movementId={agreed.id} />);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("does not open it for a desk that may not pull", async () => {
    setWardAccess({ role: "executive", scope: { kind: "statewide" } });
    window.history.replaceState(null, "", "/bedchart?pull=1");
    wrap(<PatientNowScreen movementId={agreed.id} />);
    await waitFor(() => expect(replace).toHaveBeenCalled());
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("D-671: the ward's ready count beside Pull the bed", () => {
  it("says the accepting ward's own shared Ready on the desk row and the phone row", () => {
    const toPull = acceptedReferralsAwaitingPull(seed.referrals, seed.units, seed.movements);
    expect(toPull.length).toBeGreaterThan(0);
    const entry = toPull[0]!;
    const ready = sharedReadyLookup(seed)(seed.units.find((unit) => unit.id === entry.unitId)!);
    for (const phone of [false, true]) {
      const view = wrap(
        <AcceptedPullRows
          toPull={[entry]}
          now={NOW_ANCHOR}
          phone={phone}
          testId="rows"
          pulling={undefined}
          setPulling={() => {}}
        />,
      );
      expect(screen.getByTestId("rows")).toHaveTextContent(`${entry.unitName} · ${ready} ready · from`);
      view.unmount();
    }
  });
});

describe("D-672: a service desk never subtracts its waiting list from the network's beds", () => {
  it("sets its own waiting list against its own wards, with the network-wide count beside", () => {
    const own = gapUnits(eastDesk, seed.units);
    expect(own.length).toBeGreaterThan(0);
    expect(own.length).toBeLessThan(seed.units.length);
    expect(own.every((unit) => unitHealthService(unit) === SERVICE)).toBe(true);
    expect(gapUnits({ role: "coordinator", scope: { kind: "statewide" } }, seed.units)).toBe(seed.units);

    setWardAccess(eastDesk);
    wrap(<BedsGapCard now={NOW_ANCHOR} />);
    expect(screen.getByTestId("home-beds-fit")).toHaveTextContent(/East Metro, \d+ fit network-wide/u);
  });

  it("labels Home's Ready and In use network-wide, with the desk's own number beside Ready", () => {
    setWardAccess(eastDesk);
    wrap(<CoordinatorScreen />);
    expect(screen.getByTestId("home-figure-beds")).toHaveTextContent(/Ready · network-wide, \d+ in East Metro$/u);
    expect(screen.getByTestId("home-figure-occupancy")).toHaveTextContent("In use · network-wide");
  });

  it("labels Capacity's Ready network-wide with the desk's own number, and its gaps with the service", () => {
    setWardAccess(eastDesk);
    wrap(<CapacityScreen />);
    expect(screen.getByTestId("capacity-hero-ready-own")).toHaveTextContent(/^network-wide, \d+ in East Metro$/u);
    expect(screen.getByTestId("capacity-mismatch")).toHaveTextContent("East Metro");
    const fits = [...screen.getByTestId("capacity-mismatch").querySelectorAll("button")].reduce(
      (sum, cell) => sum + Number(/(\d+) fit/u.exec(cell.textContent ?? "")?.[1] ?? 0),
      0,
    );
    const args = [NOW_ANCHOR, seed.admissions, seed.referrals, seed.bedReleases] as const;
    const network = bedKindTotals(bedKindGaps(seed.movements, seed.units, ...args)).bedsThatFit;
    expect(fits).toBeLessThan(network);
  });
});

describe("D-673: EDs outside a service desk's service", () => {
  const strip = () => (
    <HomeEdPressure
      now={NOW_ANCHOR}
      movements={seed.movements.filter((m) => movementBelongsToService(m, SERVICE, seed.units)).slice(0, 1)}
      edHref={() => "/bedchart/waiting"}
      service={null}
      onHero
    />
  );

  it("says not in your view, and never no wait, for them", () => {
    setWardAccess(eastDesk);
    wrap(strip());
    const unseen = screen.getByTestId("ward-home-ed-unseen");
    expect(unseen).toHaveTextContent("not in your view");
    expect(unseen).not.toHaveTextContent("no wait");
    for (const id of (unseen.dataset.edIds ?? "").split(" ")) expect(edHealthService(id)).not.toBe(SERVICE);
    const clear = screen.queryByTestId("ward-home-ed-clear")?.dataset.edIds?.split(" ") ?? [];
    for (const id of clear) expect(edHealthService(id)).toBe(SERVICE);
  });

  it("keeps no wait for a statewide desk", () => {
    wrap(strip());
    expect(screen.queryByTestId("ward-home-ed-unseen")).toBeNull();
    expect(screen.getByTestId("ward-home-ed-clear")).toHaveTextContent("no wait");
  });
});

describe("D-674: figures follow the chosen service or say network-wide", () => {
  const input = {
    movements: seed.movements,
    units: seed.units,
    sites: wardSites,
    referrals: seed.referrals,
    bedReleases: seed.bedReleases,
    leaveBeds: seed.leaveBeds,
    admissions: seed.admissions,
    now: NOW_ANCHOR,
    thresholds: DEFAULT_DUE_SOON_THRESHOLDS,
  };

  it("narrows the Movements badge, and keeps Capacity's at every ward under network-wide", () => {
    const all = wardNavCounts(input);
    const scoped = wardNavCounts({ ...input, service: SERVICE });
    expect(scoped.movements!.value).toBeLessThan(all.movements!.value);
    expect(scoped.capacity!.value).toBe(all.capacity!.value);
    const statewide: WardAccess = { role: "coordinator", scope: { kind: "statewide" } };
    expect(railCountNote("capacity", statewide, SERVICE)).toBe("network-wide");
    expect(railCountNote("movements", statewide, SERVICE)).toBe("for East Metro");
  });

  it("narrows Later today", () => {
    const seen: Record<string, readonly { id: string }[]> = {};
    function Probe() {
      seen.all = usePlannedRows(NOW_ANCHOR);
      seen.east = usePlannedRows(NOW_ANCHOR, SERVICE);
      return null;
    }
    wrap(<Probe />);
    expect(seen.east!.length).toBeLessThan(seen.all!.length);
    const stays = seen.east!.filter((row) => row.id.startsWith("discharge:")).map((row) => row.id.slice(10));
    for (const id of stays) {
      const unitId = seed.admissions.find((admission) => admission.id === id)!.unitId;
      expect(unitHealthService(seed.units.find((unit) => unit.id === unitId)!)).toBe(SERVICE);
    }
  });

  it("filters the Referrals list, says what it hides, and shows them again on request", () => {
    act(() => setServiceScope(SERVICE));
    wrap(<ReferralBoard />);
    const bar = screen.getByTestId("ward-service-scope-bar");
    const [, shown, total] = /Showing (\d+) of (\d+) referrals to decide, in East Metro\./u.exec(
      bar.textContent ?? "",
    )!;
    expect(Number(shown)).toBeLessThan(Number(total));
    expect(within(bar).getByTestId("ward-service-scope-bar-hidden")).toHaveTextContent(
      new RegExp(`^Hidden outside East Metro: ${Number(total) - Number(shown)} to decide`, "u"),
    );
    expect(screen.getByTestId("ward-referral-beds-ready")).toHaveTextContent("Beds ready, network-wide");
    const outside = seed.referrals.filter((referral) => !referralBelongsToService(referral, SERVICE, seed.units));
    for (const referral of outside) expect(document.querySelector(`[data-referral-id="${referral.id}"]`)).toBeNull();
    fireEvent.click(within(bar).getByTestId("ward-service-scope-bar-clear"));
    expect(screen.queryByTestId("ward-service-scope-bar")).toBeNull();
    expect(screen.queryByTestId("ward-referral-decided-elsewhere")).toBeNull();
  });
});

describe("D-680: the since line says what it counts", () => {
  it("names what is counted, links to Activity, and says network-wide with a service chosen", () => {
    wrap(<HomeSinceBanner now={NOW_ANCHOR} />);
    const note = screen.getByTestId("home-since-counts-note");
    expect(note).toHaveTextContent(/^Counts new requests, escalations/u);
    expect(within(note).getByRole("link", { name: "All in Activity" })).toHaveAttribute("href", "/bedchart/activity");
    act(() => setServiceScope(SERVICE));
    expect(screen.getByTestId("home-since-counts-note")).toHaveTextContent(/^Network-wide\. Counts/u);
  });
});
