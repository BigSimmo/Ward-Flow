import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { afterRowTapGuard } from "./helpers/ward-row-tap-clock";

import {
  bedStripWord,
  useWalkRound,
  WalkRoundRowMarks,
  WardWalkRound,
  type WalkRoundBed,
} from "@/components/ward-management/ward/ward-walk-round";
import { announceToWardShell } from "@/components/ward-management/shell/ward-live-region";

vi.mock("@/components/ward-management/shell/ward-live-region", async (importActual) => ({
  ...(await importActual<typeof import("@/components/ward-management/shell/ward-live-region")>()),
  announceToWardShell: vi.fn(),
}));

// Made-up beds, deliberately out of bed order so the walk has to sort them.
const beds: WalkRoundBed[] = [
  {
    bedNumber: 2,
    number: "02",
    name: "Tom R.",
    note: "Accommodation",
    stateWord: "Held up",
    changeKey: "occupied|barrier",
    glyph: "warning",
    days: "23d",
    accessibleName: "Bed 2",
  },
  {
    bedNumber: 1,
    number: "01",
    name: "Mia K.",
    note: "Expected out today",
    stateWord: "Discharge due",
    changeKey: "occupied|due",
    glyph: "info",
    days: "12d",
    accessibleName: "Bed 1",
  },
  {
    bedNumber: 3,
    number: "03",
    name: "Free to offer",
    note: "Free to offer",
    stateWord: "Ready",
    changeKey: "ready",
    glyph: null,
    days: "",
    accessibleName: "Bed 3",
  },
];

function list(mark: (bedNumber: number) => { reviewed: boolean; changed: boolean }, walkFrom: (n: number) => void) {
  return (
    <ul>
      {beds.map((bed) => (
        <li key={bed.bedNumber}>
          <button type="button" onClick={() => walkFrom(bed.bedNumber)}>
            List bed {bed.number}
          </button>
          <WalkRoundRowMarks mark={mark(bed.bedNumber)} />
          {mark(bed.bedNumber).reviewed ? <span>Reviewed</span> : null}
        </li>
      ))}
    </ul>
  );
}

/** The ward page holds the round; `phone` false stands in for turning the phone to landscape. */
function Harness({
  bedList = beds,
  onOpenBed = vi.fn(),
  onConfirmRelease,
  phone = true,
}: {
  bedList?: WalkRoundBed[];
  onOpenBed?: (n: number) => void;
  onConfirmRelease?: (releaseId: string) => void;
  phone?: boolean;
}) {
  const [round, setRound] = useWalkRound("ward-a", bedList);
  return phone ? (
    <WardWalkRound
      beds={bedList}
      round={round}
      setRound={setRound}
      onOpenBed={onOpenBed}
      onConfirmRelease={onConfirmRelease}
      renderList={list}
    />
  ) : (
    <p>Desktop list</p>
  );
}

beforeEach(() => afterRowTapGuard());

describe("phone round (item 23, redrawn as Option B on 20 Oct 2026)", () => {
  it("walks beds in bed order on their own card, marks them reviewed and goes back to the list", () => {
    render(<Harness />);
    expect(screen.getByText("List bed 01")).toBeTruthy();
    expect(screen.getByTestId("walk-round-progress").textContent).toBe("0 of 3 reviewed");
    // Option B: no bed strip; the list is the round.
    expect(screen.queryByRole("group", { name: "Beds in bed order" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Start the round" }));
    expect(screen.getByRole("region", { name: "Bed 01, 1 of 3" })).toBeTruthy();
    // The card has the page: the list steps aside, and its Close button has focus.
    expect(screen.queryByText("List bed 01")).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Close, back to the round" }));
    expect(screen.getByText("No change since the round started")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Reviewed, next bed" }));
    expect(screen.getByRole("region", { name: "Bed 02, 2 of 3" })).toBeTruthy();
    expect(screen.getByTestId("walk-round-progress").textContent).toBe("1 of 3 reviewed");
    expect(screen.getByRole("button", { name: "Previous" })).toBeEnabled();

    fireEvent.click(screen.getByRole("button", { name: "Close, back to the round" }));
    expect(screen.getByText("List bed 02")).toBeTruthy();
    expect(screen.getAllByText("Reviewed")).toHaveLength(1);
    const carryOn = screen.getByRole("button", { name: "Carry on from bed 02" });
    expect(document.activeElement).toBe(carryOn);
  });

  it("starts from a tapped list row and finishes on the last bed", () => {
    render(<Harness />);
    fireEvent.click(screen.getByText("List bed 03"));
    fireEvent.click(screen.getByRole("button", { name: "Reviewed, finish" }));
    expect(screen.getByText("List bed 03")).toBeTruthy();
    expect(screen.getByTestId("walk-round-progress").textContent).toBe("1 of 3 reviewed");
  });

  it("opens the bed's existing panel to update it", () => {
    const onOpenBed = vi.fn();
    render(<Harness onOpenBed={onOpenBed} />);
    fireEvent.click(screen.getByText("List bed 02"));
    fireEvent.click(screen.getByRole("button", { name: "Update this bed" }));
    expect(onOpenBed).toHaveBeenCalledWith(2);
  });

  it("marks a bed changed this round when its state moves, not when only its text ticks", () => {
    const { rerender } = render(<Harness />);
    expect(screen.queryByText("Changed")).toBeNull();
    const ticked = beds.map((bed) => (bed.bedNumber === 2 ? { ...bed, note: "Pull 26 min left" } : bed));
    rerender(<Harness bedList={ticked} />);
    expect(screen.queryByText("Changed")).toBeNull();
    const moved = beds.map((bed) =>
      bed.bedNumber === 1 ? { ...bed, note: "Discharge confirmed", changeKey: "occupied|confirmed" } : bed,
    );
    rerender(<Harness bedList={moved} />);
    expect(screen.getAllByText("Changed")).toHaveLength(1);
    fireEvent.click(screen.getByText("List bed 01"));
    expect(screen.getByText("Changed this round")).toBeTruthy();
  });

  it("keeps the round when the layout leaves the phone and comes back", () => {
    const { rerender } = render(<Harness />);
    fireEvent.click(screen.getByRole("button", { name: "Start the round" }));
    fireEvent.click(screen.getByRole("button", { name: "Reviewed, next bed" }));
    const announce = vi.mocked(announceToWardShell);
    rerender(<Harness phone={false} />);
    announce.mockClear();
    rerender(<Harness />);
    expect(screen.getByTestId("walk-round-progress").textContent).toBe("1 of 3 reviewed");
    // Coming back mid round says which bed the round is on.
    expect(announce).toHaveBeenLastCalledWith("Now on bed 02.");
  });

  it("starts a finished round again from nothing", () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole("button", { name: "Start the round" }));
    fireEvent.click(screen.getByRole("button", { name: "Reviewed, next bed" }));
    afterRowTapGuard();
    fireEvent.click(screen.getByRole("button", { name: "Reviewed, next bed" }));
    afterRowTapGuard();
    fireEvent.click(screen.getByRole("button", { name: "Reviewed, finish" }));
    expect(screen.getByTestId("walk-round-progress").textContent).toBe("3 of 3 reviewed");
    fireEvent.click(screen.getByRole("button", { name: "Start again from bed 01" }));
    expect(screen.getByTestId("walk-round-progress").textContent).toBe("0 of 3 reviewed");
    expect(screen.getByRole("region", { name: "Bed 01, 1 of 3" })).toBeTruthy();
  });
  it("tells a screen reader which bed it is on and when the round is finished, not on first show", () => {
    const announce = vi.mocked(announceToWardShell);
    announce.mockClear();
    render(<Harness />);
    expect(announce).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Start the round" }));
    expect(announce).toHaveBeenLastCalledWith("Now on bed 01.");
    fireEvent.click(screen.getByRole("button", { name: "Reviewed, next bed" }));
    expect(announce).toHaveBeenLastCalledWith("Now on bed 02.");
    afterRowTapGuard();
    fireEvent.click(screen.getByRole("button", { name: "Reviewed, next bed" }));
    afterRowTapGuard();
    fireEvent.click(screen.getByRole("button", { name: "Reviewed, finish" }));
    expect(announce).toHaveBeenLastCalledWith("Round finished. Every bed reviewed.");
  });
});

// WH4 (Josh, 4 Nov 2026): the phone fast round. Empty beds are skipped unless All beds is chosen,
// each card shows the same rows, the one quick action stays on the card, and swipe and Back move.
describe("phone fast round (WH4)", () => {
  const withFacts: WalkRoundBed[] = beds.map((bed) =>
    bed.bedNumber === 3
      ? { ...bed, occupied: false }
      : bed.bedNumber === 1
        ? { ...bed, observation: "General, hourly", dueOut: "Today 15:00", confirmReleaseId: "WR-1" }
        : { ...bed, flag: "Accommodation" },
  );

  it("skips empty beds by default, and All beds walks every bed", () => {
    render(<Harness bedList={withFacts} />);
    expect(screen.getByTestId("walk-round-progress").textContent).toBe("0 of 2 reviewed");
    fireEvent.click(screen.getByRole("button", { name: "Start the round" }));
    fireEvent.click(screen.getByRole("button", { name: "Reviewed, next bed" }));
    expect(screen.getByRole("region", { name: "Bed 02, 2 of 2" })).toBeTruthy();
    expect(screen.getByTestId("walk-round-position").textContent).toBe("2 of 2 people");
    fireEvent.click(screen.getByRole("button", { name: "Close, back to the round" }));
    fireEvent.click(screen.getByRole("radio", { name: /All beds/ }));
    expect(screen.getByTestId("walk-round-progress").textContent).toBe("1 of 3 reviewed");
  });

  it("shows the same three rows on every card, with a plain word when nothing is recorded", () => {
    render(<Harness bedList={withFacts} />);
    fireEvent.click(screen.getByRole("button", { name: "Start the round" }));
    expect(screen.getByText("General, hourly")).toBeTruthy();
    expect(screen.getByText("Nothing flagged")).toBeTruthy();
    expect(screen.getByText("Today 15:00")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Reviewed, next bed" }));
    expect(screen.getByText("Not recorded")).toBeTruthy();
    expect(screen.getByText("Accommodation")).toBeTruthy();
    expect(screen.getByText("No date recorded")).toBeTruthy();
  });

  it("confirms an expected discharge from the card without opening the bed", () => {
    const onConfirmRelease = vi.fn();
    const onOpenBed = vi.fn();
    render(<Harness bedList={withFacts} onConfirmRelease={onConfirmRelease} onOpenBed={onOpenBed} />);
    fireEvent.click(screen.getByRole("button", { name: "Start the round" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirm discharge date" }));
    expect(onConfirmRelease).toHaveBeenCalledWith("WR-1");
    expect(onOpenBed).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Reviewed, next bed" }));
    expect(screen.queryByRole("button", { name: "Confirm discharge date" })).toBeNull();
  });

  it("moves bed to bed on a sideways swipe, without marking it reviewed", () => {
    render(<Harness bedList={withFacts} />);
    fireEvent.click(screen.getByRole("button", { name: "Start the round" }));
    const card = screen.getByRole("region", { name: "Bed 01, 1 of 2" });
    fireEvent.touchStart(card, { touches: [{ clientX: 300, clientY: 400 }] });
    fireEvent.touchEnd(card, { changedTouches: [{ clientX: 120, clientY: 410 }] });
    expect(screen.getByRole("region", { name: "Bed 02, 2 of 2" })).toBeTruthy();
    expect(screen.getByTestId("walk-round-progress").textContent).toBe("0 of 2 reviewed");
    const next = screen.getByRole("region", { name: "Bed 02, 2 of 2" });
    // Mostly up and down is a scroll, not a swipe.
    fireEvent.touchStart(next, { touches: [{ clientX: 120, clientY: 100 }] });
    fireEvent.touchEnd(next, { changedTouches: [{ clientX: 300, clientY: 500 }] });
    expect(screen.getByRole("region", { name: "Bed 02, 2 of 2" })).toBeTruthy();
  });

  it("leaves history alone when the page goes with the card open, so a desk switch is not undone", () => {
    const back = vi.spyOn(window.history, "back").mockImplementation(() => undefined);
    try {
      const view = render(<Harness bedList={withFacts} />);
      fireEvent.click(screen.getByRole("button", { name: "Start the round" }));
      expect((window.history.state as Record<string, unknown> | null)?.wardWalkRound).toBe(true);
      view.unmount();
      expect(back).not.toHaveBeenCalled();
    } finally {
      back.mockRestore();
      window.history.replaceState({}, "");
    }
  });

  it("steps back over its own entry when the card is closed", () => {
    const back = vi.spyOn(window.history, "back").mockImplementation(() => undefined);
    try {
      render(<Harness bedList={withFacts} />);
      fireEvent.click(screen.getByRole("button", { name: "Start the round" }));
      fireEvent.click(screen.getByRole("button", { name: "Close, back to the round" }));
      expect(back).toHaveBeenCalledTimes(1);
    } finally {
      back.mockRestore();
      window.history.replaceState({}, "");
    }
  });

  it("closes the card on the browser's Back", () => {
    render(<Harness bedList={withFacts} />);
    fireEvent.click(screen.getByRole("button", { name: "Start the round" }));
    expect((window.history.state as Record<string, unknown> | null)?.wardWalkRound).toBe(true);
    window.history.replaceState({}, "");
    fireEvent.popState(window);
    expect(screen.getByRole("button", { name: "Start the round" })).toBeTruthy();
  });
});

// C3 (phone simplification, 19 Oct 2026): each bed in the round has a word for its state, so a
// colour never carries the meaning alone. Each word comes from the bed's existing state.
describe("the bed state word (C3)", () => {
  const none = { free: false, preparing: false, awayAtEd: false, leaving: false };
  const occupied = { status: "occupied" } as const;

  it.each([
    ["Ready", occupied, { ...none, free: true }],
    ["Preparing", { status: "ready" }, { ...none, preparing: true }],
    ["Closed", { status: "closed" }, none],
    ["Absent", { status: "leave", statusText: "Absent without leave" }, none],
    ["Leave", { status: "leave", statusText: "On leave" }, none],
    ["Not back", { status: "leave", statusText: "On leave", leaveBack: { returnPassed: true } }, none],
    ["Held up", { ...occupied, blockReason: "Awaiting a bed elsewhere" }, none],
    ["At ED", occupied, { ...none, awayAtEd: true }],
    ["Past date", { ...occupied, pastDate: true }, none],
    ["Held up", { ...occupied, dischargeBarrier: "Accommodation" }, none],
    ["Pulled", { status: "incoming" }, none],
    ["Discharge due", occupied, { ...none, leaving: true }],
    ["Occupied", occupied, none],
  ] as const)("reads %s", (word, bed, flags) => {
    expect(bedStripWord(bed as Parameters<typeof bedStripWord>[0], flags)).toBe(word);
  });
});
