// Item 93 (18 Dec 2026, the D-421 pattern): the weekend discharge "Reviewed" tick asks nothing first
// and offers the standard Undo toast; "Mark N reviewed" (sitting 26 Dec 2026, Q27h) offers one Undo for every tick it
// recorded, each sent with its own record number. Synthetic names only.
import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { DischargeWeekendReview } from "@/components/ward-management/discharges/discharge-weekend-review-card";
import { upcomingWeekendWindow } from "@/components/ward-management/discharges/discharge-weekend-review";
import { perthMidnight } from "@/components/ward-management/ward-clock";
import type { DischargeRecord } from "@/components/ward-management/ward-discharge-records";
import type { WardFlowEvent } from "@/components/ward-management/ward-flow-events";
import type { BedRelease } from "@/components/ward-management/ward-model";
import type { WardCommandOutcome } from "@/components/ward-management/ward-shared-client";
import { ToastProvider } from "@/components/wf/toast-provider";

const dayZero = perthMidnight(2026, 10, 12); // Thursday
const now = 10 * 60;
const window = upcomingWeekendWindow(now, dayZero);

const record = (id: string, familyName: string) =>
  ({
    id: `rec-${id}`,
    generation: 1,
    revision: 1,
    admissionId: id,
    unitId: "u1",
    identity: { kind: "linked", patient: { familyName, givenName: "Testa", umrn: `T-${id}` } },
    admissionState: "occupied",
    expectedDischargeAt: window.start + 600,
  }) as unknown as DischargeRecord;
const records = [record("a1", "Synthwell"), record("a2", "Mockridge"), record("a3", "Fakeham")];
// a1 and a2 have nothing open; a3 has no release, so only its own tick.
const releases = ["a1", "a2"].map((id) => ({
  id: `r-${id}`,
  admissionId: id,
  state: "expected",
  dependencies: [{ kind: "transport", state: "done" }],
})) as unknown as BedRelease[];

function setup() {
  const sent: WardFlowEvent[] = [];
  let seq = 10;
  const dispatch = (event: WardFlowEvent): WardCommandOutcome => {
    sent.push(event);
    const admissionId = (event as { admissionId: string }).admissionId;
    return {
      commandId: `c${sent.length}`,
      status: "accepted",
      ...(event.type === "MARK_WEEKEND_DISCHARGE_REVIEWED"
        ? { undoStep: { undoType: "UNDO_BED_STEP", subjectId: `weekend-review:${admissionId}`, seq: ++seq } }
        : {}),
    };
  };
  render(
    <ToastProvider>
      <DischargeWeekendReview
        records={records}
        releases={releases}
        units={[{ id: "u1", name: "Test Ward" }] as never}
        now={now}
        dayZero={dayZero}
        actorFor={() => ({ role: "coordinator" })}
        dispatch={dispatch}
      />
    </ToastProvider>,
  );
  return sent;
}

describe("weekend review tick Undo (item 93)", () => {
  it("marks all with nothing open at once, then one Undo takes back each tick with its record number", async () => {
    const sent = setup();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Mark 2 reviewed" }));
    });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByText(/cannot be undone/)).toBeNull();
    expect(sent.map((event) => event.type)).toEqual([
      "MARK_WEEKEND_DISCHARGE_REVIEWED",
      "MARK_WEEKEND_DISCHARGE_REVIEWED",
    ]);
    expect(await screen.findByText(/Marked 2 reviewed/)).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /^Undo/ }));
    });
    expect(sent.slice(2)).toEqual([
      expect.objectContaining({ type: "UNDO_BED_STEP", admissionId: "a1", stayStep: "weekend-review", recordSeq: 11 }),
      expect.objectContaining({ type: "UNDO_BED_STEP", admissionId: "a2", stayStep: "weekend-review", recordSeq: 12 }),
    ]);
    expect(await screen.findByText("Undone: 2 weekend review ticks")).toBeInTheDocument();
  });

  it("one tick offers the standard Undo toast naming the person", async () => {
    const sent = setup();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Mark reviewed: Fakeham, Testa" }));
    });
    expect(sent).toHaveLength(1);
    expect(await screen.findByText(/Marked reviewed for Fakeham, Testa/)).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /^Undo/ }));
    });
    expect(sent[1]).toEqual(
      expect.objectContaining({ type: "UNDO_BED_STEP", admissionId: "a3", stayStep: "weekend-review" }),
    );
  });
});
