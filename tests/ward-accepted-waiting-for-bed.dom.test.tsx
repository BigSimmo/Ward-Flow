// D-809 (R2-7-16, Josh 1 January 2027): a ward with no bed ready that says yes makes no "Pull the bed"
// job. The person stays listed and counted, and the job appears once that ward has a bed ready.
// Synthetic data only.
import { render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", async (load) => ({
  ...(await load<typeof import("next/navigation")>()),
  usePathname: () => "/bedchart",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import { AcceptedPullGroup } from "@/components/ward-management/accepted-pull-group";
import { AlertPullPhoneRows } from "@/components/ward-management/alerts/alerts-pull-phone-rows";
import { alertActionFor, alertGroupOf } from "@/components/ward-management/alerts/alerts-model";
import { taskItems } from "@/components/ward-management/ward-act-now-items";
import {
  acceptedReferralsAwaitingPull,
  type AcceptedAwaitingPull,
} from "@/components/ward-management/ward-accepted-awaiting-pull";
import { acceptedPullTaskRows, alertsNowFigures } from "@/components/ward-management/ward-alerts-figures";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState, type WardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

const withReady = (state: WardFlowState, unitId: string, value: number): WardFlowState => ({
  ...state,
  units: state.units.map((unit) =>
    unit.id === unitId ? { ...unit, allocatable: { ...unit.allocatable, value } } : unit,
  ),
});
const rows = (state: WardFlowState) => taskItems(state, NOW_ANCHOR);
const pulls = (state: WardFlowState) => acceptedReferralsAwaitingPull(state.referrals, state.units, state.movements);

describe("D-809: an accepted person whose ward has no bed ready", () => {
  const seed = seedWardFlowState();

  it("keeps the Ask wards row, counted the same, but with no Pull the bed until a bed is ready", () => {
    const id = "bed-agreed-pull-WF-003";
    const full = rows(withReady(seed, "rph-adult-secure", 0));
    const row = full.find((item) => item.id === id)!;
    expect(row).toMatchObject({ title: "Accepted, waiting for a bed", noBedReady: true, note: "No bed ready yet" });
    expect(row.detail).not.toContain("Pull the bed");
    expect(alertGroupOf(row)).toBe("accepted");
    expect(alertActionFor(row, { displayName: "x", from: "x" } as never)).toMatchObject({ label: "Patient page" });
    const ready = rows(withReady(seed, "rph-adult-secure", 1));
    expect(ready.find((item) => item.id === id)).toMatchObject({ title: "Accepted, bed not pulled" });
    expect(ready.find((item) => item.id === id)!.noBedReady).toBeUndefined();
    expect(alertsNowFigures(full, 0)).toEqual(alertsNowFigures(ready, 0));
  });

  it("marks an accepted referral the same way, never one with a bed kept for them", () => {
    const first = pulls(seed)[0]!;
    const full = withReady(seed, first.unitId, 0);
    const entry = pulls(full).find((row) => row.referral.id === first.referral.id)!;
    expect(entry.noBedReady).toBe(true);
    expect(pulls(full)).toHaveLength(pulls(seed).length);
    const task = acceptedPullTaskRows([entry], NOW_ANCHOR)[0]!;
    expect(task.title).toBe("Accepted, waiting for a bed");
    expect(alertActionFor(task, { displayName: "x", from: "x" } as never)).toMatchObject({ label: "Open referral" });
    const startable = pulls(seed).find((row) => row.startsJourney)!;
    const kept = withReady(seed, startable.unitId, 0);
    const held = {
      ...kept,
      referrals: kept.referrals.map((referral) =>
        referral.id !== startable.referral.id
          ? referral
          : {
              ...referral,
              destinations: referral.destinations.map((arm) =>
                arm.state === "accepted" ? { ...arm, heldBedNumber: 1 } : arm,
              ),
            },
      ),
    } as WardFlowState;
    const keptEntry = pulls(held).find((row) => row.referral.id === startable.referral.id);
    expect(keptEntry).toBeDefined();
    expect(keptEntry!.noBedReady).toBeUndefined();
  });

  it("follows the pull's own bed check: closed wards have none, and a bed already theirs is kept", () => {
    const id = "bed-agreed-pull-WF-003";
    const closed = {
      ...seed,
      units: seed.units.map((unit) => (unit.id === "rph-adult-secure" ? { ...unit, isClosed: true } : unit)),
    } as WardFlowState;
    expect(rows(closed).find((item) => item.id === id)!.noBedReady).toBe(true);
    // A pull stepped back keeps its bed on the record, so the job stays even at 0 ready.
    const full = withReady(seed, "rph-adult-secure", 0);
    const steppedBack = {
      ...full,
      movements: full.movements.map((movement) =>
        movement.id === "WF-003" ? { ...movement, admissionId: "AD-TEST" } : movement,
      ),
    } as WardFlowState;
    expect(rows(steppedBack).find((item) => item.id === id)).toMatchObject({ title: "Accepted, bed not pulled" });
  });

  const two = (): AcceptedAwaitingPull[] => {
    const [a] = pulls(seed);
    const other = { ...a!.referral, id: "REF-TEST-WAITING" };
    return [a!, { ...a!, referral: other, noBedReady: true }] as AcceptedAwaitingPull[];
  };
  const shared = { now: NOW_ANCHOR, pulling: undefined, setPulling: () => {} };

  it.each([false, true])("lists them apart with no button on Home (phone %s)", (phone) => {
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <AcceptedPullGroup {...shared} toPull={two()} phone={phone} testId="t" />
      </WardFlowProvider>,
    );
    const waiting = screen.getByRole("group", { name: /Accepted, waiting for a bed.*1/u });
    expect(waiting).toHaveTextContent("No bed ready yet");
    expect(waiting).not.toHaveTextContent(/Pull the bed|Open ward to pull|0 ready/u);
    expect(within(waiting).getByRole("link").getAttribute("href")).toMatch(/^\/bedchart\/referrals/u);
    const jobs = screen.getByRole("group", { name: /Accepted, bed not pulled.*1/u });
    expect(jobs).toHaveTextContent(/Pull the bed|Open ward to pull/u);
  });

  it("lists them apart on Alerts on a phone", () => {
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <AlertPullPhoneRows {...shared} toPull={two()} testId="t" />
      </WardFlowProvider>,
    );
    const waiting = screen.getByTestId("t-no-bed-group");
    expect(waiting).toHaveTextContent("Accepted, waiting for a bed");
    expect(waiting).not.toHaveTextContent(/Pull the bed|Open ward to pull/u);
    expect(screen.getByTestId("t-group")).toHaveTextContent(/Pull the bed|Open ward to pull/u);
  });
});
