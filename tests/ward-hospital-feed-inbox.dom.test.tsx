import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useState } from "react";
import type { WardCommandOutcome } from "@/components/ward-management/ward-shared-client";

import { readFeedMessage } from "@/components/ward-management/integration/hospital-feed";
import { feedSuggestion, simulatedFeedMessages } from "@/components/ward-management/integration/hospital-feed-sim";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { WardFlowProvider, useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { ReceiveNextFeedMessage, ToolFeed } from "@/components/ward-management/tools/ward-tool-feed";
import { createPatientResolver } from "@/components/ward-management/ward-patient-resolver";
import { ToastProvider } from "@/components/wf/toast-provider";
import {
  receiveFeedMessage,
  resetFeedInboxForTests,
  startFeedScript,
  syncFeedInboxGeneration,
  useFeedInbox,
} from "@/components/ward-management/tools/ward-feed-inbox-store";

const route = vi.hoisted(() => ({ pathname: "/bedchart/capacity" }));
// Lets a test stand in for a shared save that has not answered yet. Null keeps the real raise.
const heldRaise = vi.hoisted(() => ({ raise: null as null | ((...args: unknown[]) => unknown) }));

vi.mock("@/components/ward-management/ward-flow-raise", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/components/ward-management/ward-flow-raise")>();
  return {
    ...actual,
    useWardRaise: (role: Parameters<typeof actual.useWardRaise>[0]) => {
      const real = actual.useWardRaise(role);
      return (heldRaise.raise ?? real) as typeof real;
    },
  };
});

vi.mock("next/navigation", () => ({
  usePathname: () => route.pathname,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

afterEach(() => {
  cleanup();
  route.pathname = "/bedchart/capacity";
  heldRaise.raise = null;
  act(() => resetFeedInboxForTests());
});

/*
 * Fix plan item 5 (21 Oct 2026): a synthetic hospital feed whose messages a person confirms or
 * rejects. Confirming raises the normal event; refused and duplicate messages change nothing.
 */

const seed = seedWardFlowState();
const messages = simulatedFeedMessages(seed);

describe("simulated hospital feed", () => {
  it("builds readable synthetic messages from the demo's own records, with one refusal and one repeat", () => {
    const read = messages.map(readFeedMessage);
    expect(read.filter((result) => !result.ok)).toEqual([
      { ok: false, reason: "Refused: the record number is not a synthetic UMnnnnnn number." },
    ]);
    const ids = read.flatMap((result) => (result.ok ? [result.message.controlId] : []));
    expect(new Set(ids).size).toBe(ids.length - 1);
    expect(read.some((result) => result.ok && result.message.event === "admitted")).toBe(true);
    expect(read.some((result) => result.ok && result.message.event === "discharged")).toBe(true);
  });

  it("suggests an arrival for an admission and a departure for a discharge, matched by record number", () => {
    const suggestions = messages.flatMap((raw) => {
      const result = readFeedMessage(raw);
      return result.ok ? [feedSuggestion(result.message, seed)] : [];
    });
    expect(suggestions.some((suggestion) => suggestion.kind === "arrival")).toBe(true);
    expect(suggestions.some((suggestion) => suggestion.kind === "departure")).toBe(true);
    expect(suggestions.find((suggestion) => suggestion.kind === "none")).toEqual({
      kind: "none",
      reason: "No person holds UM999901. Nothing to confirm.",
    });
  });

  it("refuses a message received twice, and one with a record number that is not synthetic", () => {
    const first = receiveFeedMessage(messages[0]!);
    expect(first.status).toBe("waiting");
    expect(receiveFeedMessage(messages[0]!)).toMatchObject({
      status: "refused",
      note: `Refused: message ${first.message!.controlId} was already received.`,
    });
    const notSynthetic = messages.find((raw) => !readFeedMessage(raw).ok)!;
    const refused = receiveFeedMessage(notSynthetic);
    expect(refused.status).toBe("refused");
    expect(refused.message).toBeUndefined();
  });
});

function MovementStage({ id }: { id: string }) {
  const { movements } = useWardFlowSelect("movements");
  return <output data-testid="probe-stage">{movements.find((movement) => movement.id === id)?.stage}</output>;
}

function InboxCount() {
  return <output data-testid="probe-count">{useFeedInbox().items.length}</output>;
}

describe("feed script", () => {
  it("keeps the first script until the demo world changes, so closing Tools cannot reshuffle what is to come", () => {
    function Probe() {
      return <output data-testid="probe-script">{JSON.stringify(useFeedInbox().script)}</output>;
    }
    render(<Probe />);
    act(() => syncFeedInboxGeneration(1));
    act(() => startFeedScript(["first"]));
    act(() => startFeedScript(["second"]));
    expect(screen.getByTestId("probe-script")).toHaveTextContent('["first"]');
    act(() => syncFeedInboxGeneration(2));
    expect(screen.getByTestId("probe-script")).toHaveTextContent("null");
  });
});

/**
 * The Tools Hospital feed (ward-tool-feed.tsx) and its Demo row's Receive message button. The old
 * Tools inbox view went with the Tools overhaul (#1316); these cases are re-pointed at the new tool,
 * which lists only what waits for a person and folds settled messages into one Done line.
 */
function Feed() {
  return (
    <>
      <ReceiveNextFeedMessage />
      <ToolFeed onNavigate={() => {}} />
    </>
  );
}

function waitingList() {
  return screen.getByRole("list", { name: "Messages waiting" });
}

/** MR-21: Confirm on an arrival with no bed pulled asks which bed; choose the first offered. */
async function chooseBed() {
  const sheet = await screen.findByTestId("ward-pull-then-arrive");
  fireEvent.click(within(sheet).getAllByRole("radio")[0]!);
  await act(async () => {
    fireEvent.submit(sheet.querySelector("form")!);
  });
}

async function confirmArrival(seq: number) {
  fireEvent.click(screen.getByTestId(`ward-feed-confirm-${seq}`));
  await chooseBed();
}

function openDone() {
  if (screen.getByTestId("ward-feed-done").getAttribute("aria-expanded") !== "true") {
    fireEvent.click(screen.getByTestId("ward-feed-done"));
  }
  return screen.getByRole("list", { name: "Messages done" });
}

describe("feed inbox in Tools", () => {
  it("never settles a replacement message when an old confirmation answers after an inbox reset", async () => {
    let finish!: (outcome: WardCommandOutcome) => void;
    heldRaise.raise = () =>
      new Promise<WardCommandOutcome>((resolve) => {
        finish = resolve;
      });
    function ResetInbox() {
      const { worldGeneration } = useWardFlowSelect("worldGeneration");
      return (
        <button
          type="button"
          onClick={() => {
            resetFeedInboxForTests();
            syncFeedInboxGeneration(worldGeneration);
            receiveFeedMessage(messages[0]!);
          }}
        >
          Replace inbox
        </button>
      );
    }
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <Feed />
        <ResetInbox />
      </WardFlowProvider>,
    );
    fireEvent.click(screen.getByTestId("ward-feed-receive"));
    await confirmArrival(1);
    fireEvent.click(screen.getByRole("button", { name: "Replace inbox" }));
    await act(async () => finish({ commandId: "old", status: "accepted" }));
    expect(within(waitingList()).getByTestId("ward-feed-item-1")).toBeInTheDocument();
    expect(screen.queryByTestId("ward-feed-done")).toBeNull();
  });

  it("keeps a saving message locked across closing and reopening Tools", async () => {
    let finish!: (outcome: WardCommandOutcome) => void;
    const raise = vi.fn(
      () =>
        new Promise<WardCommandOutcome>((resolve) => {
          finish = resolve;
        }),
    );
    heldRaise.raise = raise;
    function ReopenFeed() {
      const [open, setOpen] = useState(true);
      return (
        <>
          <button type="button" onClick={() => setOpen((value) => !value)}>
            Toggle feed
          </button>
          <ReceiveNextFeedMessage />
          {open ? <ToolFeed onNavigate={() => {}} /> : null}
        </>
      );
    }
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <ReopenFeed />
      </WardFlowProvider>,
    );
    fireEvent.click(screen.getByTestId("ward-feed-receive"));
    await confirmArrival(1);
    fireEvent.click(screen.getByRole("button", { name: "Toggle feed" }));
    fireEvent.click(screen.getByRole("button", { name: "Toggle feed" }));
    expect(screen.getByTestId("ward-feed-confirm-1")).toHaveAttribute("aria-busy", "true");
    fireEvent.click(screen.getByTestId("ward-feed-confirm-1"));
    expect(raise).toHaveBeenCalledTimes(1);
    await act(async () => finish({ commandId: "held", status: "accepted" }));
    expect(within(openDone()).getByTestId("ward-feed-item-1")).toHaveTextContent("Confirmed");
  });

  it("waits for the same uncertain command's confirmation instead of sending a new command", async () => {
    let confirm!: (outcome: WardCommandOutcome) => void;
    const confirmation = new Promise<WardCommandOutcome>((resolve) => {
      confirm = resolve;
    });
    const raise = vi.fn(() => ({ commandId: "held", status: "failed", confirmation }));
    heldRaise.raise = raise;
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <Feed />
      </WardFlowProvider>,
    );
    fireEvent.click(screen.getByTestId("ward-feed-receive"));
    await confirmArrival(1);
    expect(screen.getByTestId("ward-feed-confirm-1")).toHaveAttribute("aria-busy", "true");
    fireEvent.click(screen.getByTestId("ward-feed-confirm-1"));
    expect(raise).toHaveBeenCalledTimes(1);
    await act(async () => confirm({ commandId: "held", status: "accepted" }));
    expect(within(openDone()).getByTestId("ward-feed-item-1")).toHaveTextContent("Confirmed");
  });

  it("does not confirm a message from an accepted but no-longer-current command", async () => {
    heldRaise.raise = () => ({ commandId: "stale", status: "accepted", isCurrent: () => false });
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <Feed />
      </WardFlowProvider>,
    );
    fireEvent.click(screen.getByTestId("ward-feed-receive"));
    await confirmArrival(1);
    expect(within(waitingList()).getByTestId("ward-feed-item-1")).toBeInTheDocument();
  });

  it("confirms an arrival only when a person taps Confirm, and rejecting changes nothing", async () => {
    const first = readFeedMessage(messages[0]!);
    if (!first.ok) throw new Error("first simulated message should be readable");
    const suggestion = feedSuggestion(first.message, seed);
    if (suggestion.kind !== "arrival") throw new Error("first simulated message should be an arrival");
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <Feed />
        <MovementStage id={suggestion.movementId} />
        <InboxCount />
      </WardFlowProvider>,
    );
    const before = screen.getByTestId("probe-stage").textContent;
    fireEvent.click(screen.getByTestId("ward-feed-receive"));
    expect(screen.getByTestId("probe-count")).toHaveTextContent("1");
    expect(screen.getByTestId("probe-stage").textContent).toBe(before);

    fireEvent.click(screen.getByTestId("ward-feed-receive"));
    fireEvent.click(screen.getByTestId("ward-feed-reject-2"));
    expect(screen.getByText("Message 2 rejected. Nothing changed.")).toBeInTheDocument();
    expect(screen.getByTestId("probe-stage").textContent).toBe(before);
    expect(within(openDone()).getByTestId("ward-feed-item-2")).toHaveTextContent("Rejected");

    await confirmArrival(1);
    await waitFor(() => expect(screen.getByTestId("probe-stage")).toHaveTextContent("arrived"));
    expect(within(within(openDone()).getByTestId("ward-feed-item-1")).getByText("Confirmed")).toBeInTheDocument();
  });

  it("asks which bed before confirming an arrival with none pulled, and sends that bed (MR-21)", async () => {
    const raise = vi.fn(() => ({ commandId: "bed", status: "accepted" }));
    heldRaise.raise = raise;
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <Feed />
      </WardFlowProvider>,
    );
    fireEvent.click(screen.getByTestId("ward-feed-receive"));
    fireEvent.click(screen.getByTestId("ward-feed-confirm-1"));
    const sheet = await screen.findByTestId("ward-pull-then-arrive");
    expect(within(sheet).getAllByText("Choose the bed").length).toBeGreaterThan(0);
    expect(raise).not.toHaveBeenCalled();
    await chooseBed();
    expect(raise).toHaveBeenCalledTimes(1);
    expect(raise).toHaveBeenCalledWith("PATIENT_ARRIVED", expect.objectContaining({ bedNumber: expect.any(Number) }));
    expect(screen.queryByTestId("ward-pull-then-arrive")).toBeNull();
  });

  it("names the person by name, record number and ward, says who it recorded, and offers Undo (audit CS3-06)", async () => {
    const first = readFeedMessage(messages[0]!);
    if (!first.ok) throw new Error("first simulated message should be readable");
    const suggestion = feedSuggestion(first.message, seed);
    if (suggestion.kind !== "arrival") throw new Error("first simulated message should be an arrival");
    const movement = seed.movements.find((candidate) => candidate.id === suggestion.movementId)!;
    const person = createPatientResolver(seed)(movement);
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <ToastProvider>
          <Feed />
          <MovementStage id={suggestion.movementId} />
        </ToastProvider>
      </WardFlowProvider>,
    );
    const before = screen.getByTestId("probe-stage").textContent;
    fireEvent.click(screen.getByTestId("ward-feed-receive"));
    const note = document.getElementById("ward-feed-note-1")!;
    expect(note).toHaveTextContent(person.formalName.trim());
    expect(note).toHaveTextContent(first.message.umrn);
    const ward = seed.units.find((unit) => unit.id === suggestion.unitId)!;
    expect(note).toHaveTextContent(ward.name);

    await confirmArrival(1);
    await waitFor(() => expect(screen.getByTestId("probe-stage")).toHaveTextContent("arrived"));
    expect(
      screen.getAllByText(`Message 1: Arrival confirmed: ${person.displayName}`, { exact: false }).length,
    ).toBeGreaterThan(0);
    fireEvent.click(await screen.findByRole("button", { name: "Undo" }));
    await waitFor(() => expect(screen.getByTestId("probe-stage").textContent).toBe(before));
  });

  it("holds Confirm and Reject while a confirmation is still saving", async () => {
    let answer: (outcome: { status: "accepted" }) => void = () => {};
    const raise = vi.fn(() => new Promise((resolve) => (answer = resolve)));
    heldRaise.raise = raise;
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <Feed />
      </WardFlowProvider>,
    );
    fireEvent.click(screen.getByTestId("ward-feed-receive"));
    await confirmArrival(1);
    const reject = screen.getByTestId("ward-feed-reject-1");
    expect(reject).toHaveAttribute("aria-disabled", "true");
    expect(reject).toHaveAccessibleDescription(expect.stringContaining("Saving this confirmation."));

    fireEvent.click(screen.getByTestId("ward-feed-confirm-1"));
    fireEvent.click(reject);
    expect(raise).toHaveBeenCalledTimes(1);
    expect(within(waitingList()).getByTestId("ward-feed-item-1")).toBeInTheDocument();

    await act(async () => answer({ status: "accepted" }));
    expect(within(within(openDone()).getByTestId("ward-feed-item-1")).getByText("Confirmed")).toBeInTheDocument();
  });

  it("ties Record departure to its prompt until a destination is chosen", () => {
    const index = messages.findIndex((raw) => {
      const read = readFeedMessage(raw);
      return read.ok && feedSuggestion(read.message, seed).kind === "departure";
    });
    if (index < 0) throw new Error("the simulated feed should include a departure");
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <Feed />
      </WardFlowProvider>,
    );
    for (let count = 0; count <= index; count += 1) fireEvent.click(screen.getByTestId("ward-feed-receive"));
    const seq = index + 1;
    const confirm = screen.getByTestId(`ward-feed-confirm-${seq}`);
    expect(confirm).toHaveAttribute("aria-disabled", "true");
    expect(confirm.getAttribute("aria-describedby")?.split(" ")).toContain(`ward-feed-note-${seq}`);
    expect(confirm).toHaveAccessibleDescription(expect.stringContaining("Choose where they went first."));

    fireEvent.click(screen.getByTestId(`ward-feed-leaving-${seq}`));
    fireEvent.click(screen.getAllByRole("menuitemradio")[0]!);
    expect(screen.getByTestId(`ward-feed-confirm-${seq}`)).not.toHaveAttribute("aria-disabled");
  });

  it("offers no confirmation a desk would be refused, and says why", () => {
    const first = readFeedMessage(messages[0]!);
    if (!first.ok) throw new Error("first simulated message should be readable");
    const suggestion = feedSuggestion(first.message, seed);
    if (suggestion.kind !== "arrival") throw new Error("first simulated message should be an arrival");
    const otherWard = seed.units.find((unit) => unit.id !== suggestion.unitId)!;
    route.pathname = `/bedchart/ward/${otherWard.id}`;
    const { unmount } = render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <Feed />
      </WardFlowProvider>,
    );
    fireEvent.click(screen.getByTestId("ward-feed-receive"));
    const confirm = screen.getByTestId("ward-feed-confirm-1");
    expect(confirm).toHaveAttribute("aria-disabled", "true");
    expect(confirm).toHaveAccessibleDescription(expect.stringContaining("Open that ward to confirm it."));
    fireEvent.click(confirm);
    expect(within(waitingList()).getByTestId("ward-feed-item-1")).toBeInTheDocument();
    expect(screen.queryByTestId("ward-feed-done")).toBeNull();
    unmount();
    act(() => resetFeedInboxForTests());

    route.pathname = `/bedchart/ed/${seed.movements[0]!.originEdId}`;
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <Feed />
      </WardFlowProvider>,
    );
    fireEvent.click(screen.getByTestId("ward-feed-receive"));
    expect(screen.getByTestId("ward-feed-confirm-1")).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByTestId("ward-feed-confirm-1")).toHaveAccessibleDescription(
      expect.stringContaining("This desk cannot record this."),
    );
  });
});
