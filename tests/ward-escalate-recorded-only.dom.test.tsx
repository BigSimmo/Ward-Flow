// R2-7-08 (Josh, 26 Dec 2026): Escalate only saves a record, so the words after it say so, and it is
// never called something agreed at the bed meeting. Synthetic data.
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { DueActions } from "@/components/ward-management/bed-meeting/meeting-actions-due-list";
import { EscalateNoReply } from "@/components/ward-management/referrals/referral-no-reply-timers";
import { taskItems } from "@/components/ward-management/ward-act-now-items";
import { WardFlowProvider, useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState, wardFlowReducer } from "@/components/ward-management/ward-flow-reducer";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { ToastProvider } from "@/components/wf";

afterEach(cleanup);

const WORDS = "Recorded only. Someone still needs to ring.";
const seed = seedWardFlowState();
const movement = seed.movements.find((row) => !row.meetingActions?.length && !row.closure && row.stage !== "arrived")!;
const ward = seed.units[0]!;

const escalated = wardFlowReducer(seed, {
  type: "RECORD_BED_MEETING_ACTION",
  role: "coordinator",
  now: NOW_ANCHOR,
  subject: { kind: "movement", id: movement.id },
  action: "escalate_ward_answer",
  owner: "ward",
  unitId: ward.id,
  dueAt: NOW_ANCHOR + 60,
});

function Live() {
  const row = useWardFlowSelect("movements").movements.find((entry) => entry.id === movement.id)!;
  return (
    <EscalateNoReply
      movement={row}
      wait={{
        referralId: "R-1",
        place: ward.name,
        unitId: ward.id,
        askedAt: NOW_ANCHOR - 120,
        waitedMinutes: 120,
        limitMinutes: 60,
        dueAt: NOW_ANCHOR - 60,
        pastLimit: true,
      }}
      now={NOW_ANCHOR}
      personName="Test, Person"
    />
  );
}

describe("Escalate says it is a record only", () => {
  it("in place of the button and on the toast after pressing", async () => {
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <ToastProvider>
          <Live />
        </ToastProvider>
      </WardFlowProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: /Escalate/u }));
    const note = await screen.findByTestId(`ward-offer-escalated-${movement.id}`);
    expect(note).toHaveTextContent(`${WORDS} Due `);
    await waitFor(() =>
      expect(screen.getAllByText(/Recorded only\. Someone still needs to ring/u).length).toBeGreaterThan(1),
    );
    expect(document.body).not.toHaveTextContent("Agreed at the bed meeting");
  });

  it("on the ward's Needs you row", () => {
    expect(escalated.rejections).toEqual(seed.rejections);
    const row = taskItems(escalated, NOW_ANCHOR).find((item) => item.id.startsWith("meeting-action-"))!;
    expect(row.title).toBe("Escalate ward answer");
    expect(row.detail).toMatch(/^Recorded only\. Someone still needs to ring\. Due /u);
  });

  it("on the record's list of open actions", () => {
    const actions = escalated.movements.find((entry) => entry.id === movement.id)!.meetingActions!;
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <DueActions
          subject={{ kind: "movement", id: movement.id }}
          desk="ward"
          actions={actions}
          onMarkDone={vi.fn()}
        />
      </WardFlowProvider>,
    );
    const card = screen.getByTestId("meeting-actions-due");
    expect(card).toHaveTextContent(WORDS);
    expect(card).toHaveTextContent("Recorded actions");
    expect(card).not.toHaveTextContent("Agreed at the bed meeting");
  });
});
