// One Ready figure everywhere (P-510, P-212, P-208, R2-4-1 to R2-4-3; D-496 item 3, D-179 item 8,
// D-115). A bed named for someone, or still being made ready, is never Ready; the ward's confirm
// boxes start at and mean the shared Ready, and confirming it changes nothing. Synthetic seed data.
import { ToastProvider } from "@/components/wf";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { useState, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const view = vi.hoisted(() => ({ phone: false }));
vi.mock("@/components/wf", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/components/wf")>()),
  useIsPhone: () => view.phone,
}));
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
}));

import { networkWardRows } from "@/components/ward-management/capacity/capacity-derivations";
import { bedStates } from "@/components/ward-management/ward-bed-states";
import { WardFlowOverride, WardFlowProvider, useWardFlow } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import type { Movement } from "@/components/ward-management/ward-model";
import { readyBedsAllPromised } from "@/components/ward-management/ward-ready-bed-promises";
import { offeredForReady, readyIfOffered, readyPartition } from "@/components/ward-management/ward-shared-ready";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { deriveStepDownBoard } from "@/components/ward-management/ward-step-down";
import { WardAnswerView } from "@/components/ward-management/ward/ward-answer-view";
import { WardReadyForNextLines } from "@/components/ward-management/ward/ward-ready-for-next-lines";
import { WardScreen } from "@/components/ward-management/ward/ward-screen";

type World = Pick<
  ReturnType<typeof seedWardFlowState>,
  "units" | "admissions" | "movements" | "referrals" | "bedReleases"
>;

/** Seeded with 2 offered beds, 1 of them being made ready: 1 Ready. */
const MOODJAR = "arm-adult-open";
const DABAKARN = "rph-adult-secure";

const holdsOf = (world: World) => [...world.movements, ...world.referrals];
const statesOf = (world: World, unitId: string) =>
  bedStates(
    world.units.find((unit) => unit.id === unitId)!,
    world.admissions,
    world.bedReleases,
    [],
    holdsOf(world),
  );

/** Names one empty bed of `unitId`, on the kind asked for, for a person who has not arrived. */
function promiseBed<T extends World>(world: T, unitId: string, kind?: "locked" | "open"): T {
  const unit = world.units.find((row) => row.id === unitId)!;
  const template = world.movements.find((movement) => !movement.closure && movement.stage === "destination_review")!;
  const before = readyPartition(unit, world.admissions, world.bedReleases, holdsOf(world)).named;
  for (let bed = kind === "open" ? unit.lockedBeds + 1 : 1; bed <= unit.beds; bed += 1) {
    const held: Movement = {
      ...template,
      id: "WF-990",
      referralId: undefined,
      stage: "accepted_awaiting_bed",
      acceptedUnitId: unitId,
      heldBedNumber: bed,
    };
    const next = { ...world, movements: [...world.movements, held] };
    if (readyPartition(unit, next.admissions, next.bedReleases, holdsOf(next)).named === before + 1) return next;
  }
  throw new Error("no bed to name");
}

/** Turns one of a ward's offered beds into one still being made ready. */
function makeReady<T extends World>(world: T, unitId: string): T {
  const template = world.bedReleases.find((release) => release.unitId === MOODJAR && release.preparing)!;
  return { ...world, bedReleases: [...world.bedReleases, { ...template, id: "BR-990", unitId }] };
}

function Patched({ patch, children }: { patch: (world: World) => World; children: ReactNode }) {
  const flow = useWardFlow();
  return <WardFlowOverride value={{ ...flow, ...patch(flow as unknown as World) }}>{children}</WardFlowOverride>;
}
function ReadyProbe({ unitId }: { unitId: string }) {
  const flow = useWardFlow() as unknown as World;
  const unit = flow.units.find((row) => row.id === unitId)!;
  return (
    <output data-testid="ready-probe">{`${statesOf(flow, unitId).ready} of ${unit.allocatable.value} confirmed ${unit.allocatable.confirmations ?? 0}`}</output>
  );
}
const show = (children: ReactNode, patch: (world: World) => World = (world) => world) =>
  render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <Patched patch={patch}>{children}</Patched>
    </WardFlowProvider>,
  );

beforeEach(() => {
  view.phone = false;
});
afterEach(cleanup);

describe("confirming the Ready figure shown changes nothing (R2-4-1, P-208)", () => {
  it("Confirm numbers starts at Ready and leaves it as it was", async () => {
    show(
      <>
        <ReadyProbe unitId={MOODJAR} />
        <WardScreen unitId={MOODJAR} />
      </>,
    );
    expect(screen.getByTestId("ready-probe")).toHaveTextContent("1 of 2 confirmed 0");
    fireEvent.click(screen.getByTestId("ward-confirm-numbers"));
    const input = await screen.findByTestId("ward-capacity-input");
    expect(input).toHaveValue(1);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: /^Confirm beds and morning numbers/ })));
    expect(screen.getByTestId("ready-probe")).toHaveTextContent("1 of 2 confirmed 1");
  });

  it("a different number typed there becomes the Ready figure", async () => {
    show(
      <>
        <ReadyProbe unitId={MOODJAR} />
        <WardScreen unitId={MOODJAR} />
      </>,
    );
    fireEvent.click(screen.getByTestId("ward-confirm-numbers"));
    const input = await screen.findByTestId("ward-capacity-input");
    fireEvent.change(input, { target: { value: "2" } });
    expect(input).toHaveValue(2);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: /^Confirm beds and morning numbers/ })));
    expect(screen.getByTestId("ready-probe")).toHaveTextContent("2 of 3 confirmed 1");
  });

  it("a number above what can show says so before and after confirming (audit 28)", async () => {
    show(
      <ToastProvider>
        <ReadyProbe unitId={MOODJAR} />
        <WardScreen unitId={MOODJAR} />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByTestId("ward-confirm-numbers"));
    const input = await screen.findByTestId("ward-capacity-input");
    fireEvent.change(input, { target: { value: "15" } });
    const shown = Number(/Only (\d+) beds? will show as ready/u.exec(document.body.textContent ?? "")![1]);
    expect(shown).toBeLessThan(15);
    await act(async () => fireEvent.click(screen.getByTestId("ward-capacity-beds-only")));
    expect(screen.getByTestId("ready-probe")).toHaveTextContent(new RegExp(`^${shown} of`, "u"));
    expect(await screen.findByText(new RegExp(`${shown} beds? ready now, confirmed, not 15`, "u"))).toBeInTheDocument();
  });

  /** A pulled bed takes one off the offered count and moves its revision, as the reducer does. */
  const pullBed = (world: World, unitId: string): World => ({
    ...world,
    units: world.units.map((unit) =>
      unit.id === unitId
        ? {
            ...unit,
            allocatable: {
              ...unit.allocatable,
              value: unit.allocatable.value - 1,
              revision: (unit.allocatable.revision ?? 0) + 1,
            },
          }
        : unit,
    ),
  });

  it("asks before leaving only when a person typed a different number, not when the figures move", async () => {
    function Turning() {
      const [turned, setTurned] = useState(false);
      return (
        <Patched patch={(world) => (turned ? pullBed(world, MOODJAR) : world)}>
          <button onClick={() => setTurned(true)}>Another desk pulls a bed</button>
          <ReadyProbe unitId={MOODJAR} />
          <WardScreen unitId={MOODJAR} />
        </Patched>
      );
    }
    const asksBeforeLeaving = () => !window.dispatchEvent(new Event("beforeunload", { cancelable: true }));
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <Turning />
      </WardFlowProvider>,
    );
    fireEvent.click(screen.getByTestId("ward-confirm-numbers"));
    const input = await screen.findByTestId("ward-capacity-input");
    fireEvent.click(screen.getByText("Another desk pulls a bed"));
    expect(screen.getByTestId("ready-probe")).toHaveTextContent("0 of 1");
    expect(asksBeforeLeaving()).toBe(false);
    fireEvent.change(input, { target: { value: "2" } });
    expect(asksBeforeLeaving()).toBe(true);
  });

  it("holds for every seeded ward, with a bed named and one being made ready", () => {
    const seed = seedWardFlowState();
    for (const { id } of seed.units) {
      for (const world of [seed, makeReady(seed, id)]) {
        const unit = world.units.find((row) => row.id === id)!;
        const records = [unit, world.admissions, world.bedReleases, holdsOf(world)] as const;
        const ready = statesOf(world, id).ready;
        expect(offeredForReady(...records, ready)).toBe(unit.allocatable.value);
        for (let typed = 0; typed <= ready; typed += 1)
          expect(readyIfOffered(...records, offeredForReady(...records, typed))).toBe(typed);
        expect(offeredForReady(...records, unit.beds)).toBeLessThanOrEqual(unit.beds);
      }
    }
  });

  it.each(["2.5", "3.9"])("refuses decimal %s without truncating the delta or closing the dialog", async (typed) => {
    show(
      <>
        <ReadyProbe unitId={MOODJAR} />
        <WardScreen unitId={MOODJAR} />
      </>,
    );
    expect(screen.getByTestId("ready-probe")).toHaveTextContent("1 of 2 confirmed 0");
    fireEvent.click(screen.getByTestId("ward-confirm-numbers"));
    const input = await screen.findByTestId("ward-capacity-input");
    fireEvent.change(input, { target: { value: typed } });
    const dialog = screen.getByRole("dialog", { name: /Confirm capacity figures/ });
    expect(within(dialog).getByText("Not recorded")).toBeInTheDocument();

    // Stepping from an invalid decimal starts from the current Ready count (1), never truncated or fractional.
    fireEvent.click(within(dialog).getByRole("button", { name: "One bed more" }));
    expect(input).toHaveValue(2);

    fireEvent.change(input, { target: { value: typed } });
    expect(within(dialog).getByText("Not recorded")).toBeInTheDocument();

    await act(async () => fireEvent.click(within(dialog).getByRole("button", { name: "Confirm beds only" })));
    expect(screen.getByRole("dialog", { name: /Confirm capacity figures/ })).toBeInTheDocument();
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(within(dialog).getByText(/Enter a whole number from 0 to \d+ beds\./)).toBeInTheDocument();
    expect(screen.getByTestId("ready-probe")).toHaveTextContent("1 of 2 confirmed 0");

    await act(async () =>
      fireEvent.click(within(dialog).getByRole("button", { name: /^Confirm beds and morning numbers/ })),
    );
    expect(screen.getByRole("dialog", { name: /Confirm capacity figures/ })).toBeInTheDocument();
    expect(screen.getByTestId("ready-probe")).toHaveTextContent("1 of 2 confirmed 0");
  });

  it("does not disable the minus stepper for decimal 0.5", async () => {
    show(<WardScreen unitId={MOODJAR} />);
    fireEvent.click(screen.getByTestId("ward-confirm-numbers"));
    const input = await screen.findByTestId("ward-capacity-input");
    fireEvent.change(input, { target: { value: "0.5" } });
    const dialog = screen.getByRole("dialog", { name: /Confirm capacity figures/ });
    expect(within(dialog).getByText("Not recorded")).toBeInTheDocument();
    const minus = within(dialog).getByRole("button", { name: "One bed fewer" });
    expect(minus).not.toHaveAttribute("aria-disabled", "true");
    fireEvent.click(minus);
    expect(input).toHaveValue(0);
  });
});

describe.each<[string, (world: World) => World]>([
  ["promised to someone", (world: World) => promiseBed(world, DABAKARN)],
  ["being made ready", (world: World) => makeReady(world, DABAKARN)],
])("the ward's one offered bed, %s, is not Ready (P-510, R2-4-2)", (what, patch) => {
  it("in Confirm numbers and on the Full bed list", async () => {
    expect(statesOf(patch(seedWardFlowState()), DABAKARN).ready).toBe(0);
    show(<WardScreen unitId={DABAKARN} />, patch);
    expect(screen.getAllByTestId("ward-hero-ready")[0]).toHaveTextContent("0");
    // The tile counts the beds its press lists.
    const tile = within(screen.getByTestId("ward-beds-count-strip")).getByRole("button", {
      name: /^Ready, 0 beds/,
      hidden: true,
    });
    expect(tile).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("ward-confirm-numbers"));
    expect(await screen.findByTestId("ward-capacity-input")).toHaveValue(0);
    const facts = screen.getByRole("region", { name: "Bed roster and census" });
    expect(within(facts).getByText("Ready").nextElementSibling).toHaveTextContent(/^0$/);
  });

  it("in Decisions", () => {
    show(<WardScreen unitId={DABAKARN} />, patch);
    expect(screen.getByRole("region", { name: "Staffing", hidden: true })).toHaveTextContent("0 ready now");
  });

  it("on the phone accept sheet", () => {
    view.phone = true;
    const ward = "gry-adult-secure";
    show(<WardAnswerView unitId={ward} />, (world) =>
      what === "being made ready" ? makeReady(world, ward) : promiseBed(world, ward),
    );
    const id = screen.getByTestId(/^ward-incoming-/).dataset.testid!.replace("ward-incoming-", "");
    fireEvent.click(screen.getByTestId(`ward-accept-${id}`));
    const sheet = screen.getByTestId(`ward-accept-sheet-${id}`);
    // FE-27 (26 Dec 2026): the sheet names no bed, whatever the ward has, so it never says Ready.
    expect(within(sheet).getByText("Bed").nextElementSibling).toHaveTextContent(
      /^Accepting does not allocate a bed\.$/u,
    );
  });

  it("in the step-down list's figure, without changing which wards it lists", () => {
    const seed = seedWardFlowState();
    const admissions = seed.admissions.map((stay) =>
      stay.state === "occupied" ? { ...stay, stepDownCandidate: true } : stay,
    );
    const input = { admissions, units: seed.units, movements: seed.movements, now: NOW_ANCHOR };
    const plain = deriveStepDownBoard(input);
    const target = plain.flatMap((row) => row.wards)[0]!.unit.id;
    const world = what === "being made ready" ? makeReady(seed, target) : promiseBed(seed, target);
    const ready = (unit: { id: string }) => statesOf(world, unit.id).ready;
    const shared = deriveStepDownBoard({ ...input, ready });
    expect(shared.map((row) => row.wards.map((ward) => ward.unit.id))).toEqual(
      plain.map((row) => row.wards.map((ward) => ward.unit.id)),
    );
    for (const ward of shared.flatMap((row) => row.wards)) expect(ward.readyBeds).toBe(ready(ward.unit));
  });
});

describe("a promised locked bed is not locked and ready (P-212)", () => {
  it("comes off the locked count, and a promised open bed does not", () => {
    const ward = "fsh-adult-secure";
    const seed = seedWardFlowState();
    const lockedReady = (world: World) => {
      const unit = world.units.find((row) => row.id === ward)!;
      return networkWardRows([unit], NOW_ANCHOR, world.bedReleases, world.admissions, [], holdsOf(world))[0]!;
    };
    expect(lockedReady(seed)).toMatchObject({ ready: 3, lockedReady: 2 });
    expect(lockedReady(promiseBed(seed, ward, "locked"))).toMatchObject({ ready: 2, lockedReady: 1 });
    expect(lockedReady(promiseBed(seed, ward, "open"))).toMatchObject({ ready: 2, lockedReady: 2 });
  });
});

describe("the already promised warning prints the shared Ready (R2-4-2)", () => {
  const promisedAt = (world: World, unitId: string) => {
    const unit = world.units.find((row) => row.id === unitId)!;
    const shared = readyPartition(unit, world.admissions, world.bedReleases, holdsOf(world));
    return readyBedsAllPromised({ movements: world.movements, acceptedReferralIds: [] }, unit, {}, shared);
  };
  it("still warns when the only offered bed is the one promised, and says 0 Ready", () => {
    expect(promisedAt(promiseBed(seedWardFlowState(), DABAKARN), DABAKARN)).toMatchObject({ ready: 0 });
  });
  it("does not warn of a yes when nobody has been given one", () => {
    const seed = makeReady(seedWardFlowState(), DABAKARN);
    expect(promisedAt({ ...seed, movements: [] }, DABAKARN)).toBeUndefined();
  });
});

describe("Home's ready for next patient line shows the ward's counts (R2-4-3)", () => {
  it("prints Ready and being made ready, in the order the wards marked themselves", () => {
    show(<WardReadyForNextLines />, (world) => ({
      ...world,
      units: world.units.map((unit) =>
        unit.id === MOODJAR
          ? { ...unit, readyForNextAt: NOW_ANCHOR }
          : unit.id === "fsh-older-adult"
            ? { ...unit, readyForNextAt: NOW_ANCHOR - 5 }
            : unit,
      ),
    }));
    const lines = within(screen.getByTestId("home-ward-ready-lines")).getAllByRole("listitem");
    expect(lines.map((line) => line.dataset.testid)).toEqual([
      "home-ward-ready-fsh-older-adult",
      `home-ward-ready-${MOODJAR}`,
    ]);
    expect(lines[0]).toHaveTextContent("· 0 ready, 0 being made ready ·");
    expect(lines[1]).toHaveTextContent("· 1 ready, 1 being made ready ·");
  });
});
