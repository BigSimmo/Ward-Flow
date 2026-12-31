// Ward page extras, 26 Dec 2026: FE-27 (accept box), PJ-07 (details held on an earlier referral),
// R2-13-14 (the ED's finished arrival tasks), FE-28 (Record return) and N-12 (ward cards' "In today").
// Synthetic seed data only.
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createRef, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";

import { PatientArrivalChecksDone } from "@/components/ward-management/patients/patient-arrival-checks-done";
import type { AdmissionChecklistItem } from "@/components/ward-management/ward-admission-checklist";
import { BED_TIME_NOT_LISTED, expectedBedTimeChoices } from "@/components/ward-management/ward-expected-bed-time";
import { eligibility } from "@/components/ward-management/ward-eligibility";
import type { WardFlowEvent } from "@/components/ward-management/ward-flow-events";
import { WardFlowOverride, WardFlowProvider, useWardFlow } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState, wardFlowReducer } from "@/components/ward-management/ward-flow-reducer";
import { isOpen } from "@/components/ward-management/ward-derivations";
import { NOW_ANCHOR, unitById } from "@/components/ward-management/ward-sites";
import { resolveSubjectPatient } from "@/components/ward-management/ward-patient-resolver";
import { WardAcceptDialog } from "@/components/ward-management/ward/ward-answer-accept-dialog";
import { arrivalsExpectedToday } from "@/components/ward-management/ward/ward-coming-and-going-rows";
import { referralFit } from "@/components/ward-management/ward/ward-referral-fit";
import { WardReferralDetail } from "@/components/ward-management/ward/ward-referral-detail";
import { WardScreen } from "@/components/ward-management/ward/ward-screen";
import { WardIndex } from "@/components/ward-management/wards/ward-index";

vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

afterEach(cleanup);

const WARD = "gry-older-adult";
const seed = seedWardFlowState();
const waiting = seed.movements.find((movement) => movement.id === "WF-013")!;

describe("FE-27: the accept box", () => {
  it("allocates no bed in its words and sends the bed time the ward chose", () => {
    const confirm = vi.fn();
    render(
      <WardAcceptDialog
        movement={waiting}
        patientName="SYNTHETIC, Test"
        unitId={WARD}
        unitName="Test ward"
        now={NOW_ANCHOR}
        extended={false}
        holdChoices={[{ extended: false, label: "standard" }]}
        dialogRef={createRef<HTMLDivElement>()}
        onChooseHold={() => {}}
        onCancel={() => {}}
        onConfirm={confirm}
      />,
    );
    const box = screen.getByTestId("ward-accept-dialog");
    expect(box).toHaveTextContent("Accepting does not allocate a bed.");
    expect(box).not.toHaveTextContent("Ready now");
    fireEvent.click(within(box).getByRole("combobox", { name: /Bed from about/u }));
    fireEvent.click(screen.getAllByRole("option")[0]);
    fireEvent.click(within(box).getByRole("button", { name: "Accept" }));
    expect(confirm).toHaveBeenCalledWith({ bedFromAt: expectedBedTimeChoices(NOW_ANCHOR)[0] });
  });

  it("says the bed asked for, the named waits and the locked ward reminder (R2-43-2)", () => {
    const unit = seed.units.find((candidate) => candidate.id === "rph-adult-secure")!;
    render(
      <WardAcceptDialog
        movement={{ ...waiting, legalStatus: "Voluntary", security: "Secure" }}
        patientName="SYNTHETIC, Test"
        unitId={unit.id}
        unitName={unit.name}
        unit={unit}
        now={NOW_ANCHOR}
        extended={false}
        holdChoices={[{ extended: false, label: "standard" }]}
        dialogRef={createRef<HTMLDivElement>()}
        onChooseHold={() => {}}
        onCancel={() => {}}
        onConfirm={() => {}}
      />,
    );
    expect(screen.getByTestId("ward-accept-dialog-needs")).toHaveTextContent(/^Locked bed · .*in ED/u);
    expect(screen.getByTestId(/^ward-referral-notices-/u)).toHaveTextContent(/voluntary/iu);
  });

  const accept = (bedFromAt?: number) =>
    wardFlowReducer(seed, {
      type: "ACCEPT_IN_PRINCIPLE",
      role: "ward",
      now: NOW_ANCHOR,
      movementId: waiting.id,
      unitId: WARD,
      actingUnitId: WARD,
      ...(bedFromAt === undefined ? {} : { bedFromAt }),
    });

  it("keeps the time with the acceptance, and leaves it out when none was chosen", () => {
    const at = expectedBedTimeChoices(NOW_ANCHOR)[1];
    const accepted = accept(at).movements.find((movement) => movement.id === waiting.id)!;
    expect(accepted.acceptedUnitId).toBe(WARD);
    expect(accepted.expectedBedTime).toMatchObject({ at, saidAt: NOW_ANCHOR, unitId: WARD });
    expect(accept().movements.find((movement) => movement.id === waiting.id)!.expectedBedTime).toBeUndefined();
  });

  it("refuses a time that is not on the list, and accepts nothing", () => {
    const after = accept(NOW_ANCHOR - 7);
    expect(after.rejections.at(-1)?.reason).toBe(BED_TIME_NOT_LISTED);
    expect(after.movements.find((movement) => movement.id === waiting.id)!.acceptedUnitId).toBeUndefined();
  });
});

describe("PJ-07: details held on an earlier referral", () => {
  const sheet = (heldEarlier: boolean) =>
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <WardReferralDetail
          movement={waiting}
          now={NOW_ANCHOR}
          identity={resolveSubjectPatient(waiting, seed)}
          fit={referralFit(eligibility(waiting, unitById(WARD)!, NOW_ANCHOR).gates, unitById(WARD)!, NOW_ANCHOR)}
          heldEarlier={heldEarlier}
        />
      </WardFlowProvider>,
    ).container;

  it("says so instead of Not recorded", () => {
    const held = sheet(true);
    expect(held).toHaveTextContent("Held on an earlier referral, not shown here");
    expect(held).not.toHaveTextContent("Not recorded on this referral.");
    cleanup();
    expect(sheet(false)).not.toHaveTextContent("Held on an earlier referral");
  });
});

describe("R2-13-14: the ED's finished arrival tasks", () => {
  const item = (key: string, state: string, label: string) => ({ key, state, label }) as AdmissionChecklistItem;

  it("lists only the three, only when done", () => {
    render(
      <PatientArrivalChecksDone
        checklist={[
          item("contraband_search", "done", "Contraband search"),
          item("interpreter_booked", "outstanding", "Interpreter not booked"),
          item("aboriginal_liaison_offered", "done", "Aboriginal liaison offered"),
          item("something_else", "done", "Something else"),
        ]}
      />,
    );
    const lines = within(screen.getByTestId("ward-patient-arrival-checks-done")).getAllByRole("listitem");
    expect(lines.map((line) => line.textContent)).toEqual(["Contraband search done", "Aboriginal liaison offered"]);
  });

  it("says nothing when none is done", () => {
    render(<PatientArrivalChecksDone checklist={[item("contraband_search", "outstanding", "Contraband search")]} />);
    expect(screen.queryByTestId("ward-patient-arrival-checks-done")).toBeNull();
  });
});

function Recorder({ events, children }: { events: WardFlowEvent[]; children: ReactNode }) {
  const flow = useWardFlow();
  return (
    <WardFlowOverride
      value={{
        ...flow,
        dispatch: (event) => {
          events.push(event);
          return flow.dispatch(event);
        },
      }}
    >
      {children}
    </WardFlowOverride>
  );
}

describe("FE-28: Record return on the leave row", () => {
  it("ends that leave and takes the row away", async () => {
    const leave = seed.leaveBeds.find((bed) => !bed.absentWithoutLeave)!;
    const events: WardFlowEvent[] = [];
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <Recorder events={events}>
          <WardScreen unitId={leave.unitId} />
        </Recorder>
      </WardFlowProvider>,
    );
    const row = await screen.findByTestId(`ward-coming-row-leave-${leave.id}`);
    fireEvent.click(within(row).getByRole("button", { name: /^Record return/u }));
    await waitFor(() => expect(screen.queryByTestId(`ward-coming-row-leave-${leave.id}`)).toBeNull());
    expect(events).toContainEqual(
      expect.objectContaining({ type: "END_LEAVE_BED", leaveBedId: leave.id, actingUnitId: leave.unitId }),
    );
  });
});

describe("N-12: a ward card's In today", () => {
  it("is the ward page's own arrivals figure for every ward shown", () => {
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <WardIndex />
      </WardFlowProvider>,
    );
    let checked = 0;
    for (const unit of seed.units) {
      const card = document.querySelector(`[data-testid="ward-index-link-${unit.id}"]`)?.parentElement;
      const said = card?.textContent?.match(/(\d+)\s*in today/iu)?.[1];
      if (said === undefined) continue;
      const accepted = seed.movements.filter((movement) => isOpen(movement) && movement.acceptedUnitId === unit.id);
      expect(Number(said), unit.name).toBe(arrivalsExpectedToday(accepted, NOW_ANCHOR).length);
      checked += 1;
    }
    expect(checked).toBeGreaterThan(0);
  });
});
