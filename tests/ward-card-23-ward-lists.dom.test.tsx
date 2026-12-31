import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ShortlistPanel } from "@/components/ward-management/coordinator/shortlist-panel";
import { candidateWards } from "@/components/ward-management/delays/delays-board-model";
import { wardAdmissions } from "@/components/ward-management/ward-admissions-seed";
import { useWardFlow, WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { wardIntakeNote } from "@/components/ward-management/ward-intake-note";
import type { Movement, Unit } from "@/components/ward-management/ward-model";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { FindAWard } from "@/components/ward-management/referrals/find-a-ward";

/** Card 23 (Josh, 26 Dec 2026): R2-1-3, R2-1-5 and R2-43-3. Synthetic data only. */
const limit = (unit: Unit): Unit => ({
  ...unit,
  intakeConstraints: ["staffing_shortage"],
  intakeWindow: { from: NOW_ANCHOR + 600, to: NOW_ANCHOR + 900, at: NOW_ANCHOR } as Unit["intakeWindow"],
});

function Harness({ movementId, limited = false }: { movementId: string; limited?: boolean }) {
  const { movements, units, bedReleases, leaveBeds, referrals, now, dispatch, configuration } = useWardFlow();
  return (
    <ShortlistPanel
      movement={movements.find((candidate) => candidate.id === movementId)}
      now={now}
      units={limited ? units.map(limit) : units}
      bedReleases={bedReleases}
      leaveBeds={leaveBeds}
      admissions={wardAdmissions}
      referrals={referrals}
      selectedUnitId={undefined}
      onSelectUnit={() => undefined}
      dispatch={dispatch}
      parallelReferralCap={configuration.parallelReferralCap}
    />
  );
}
const show = (movementId: string, limited = false) =>
  render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <Harness movementId={movementId} limited={limited} />
    </WardFlowProvider>,
  );
const order = () =>
  Array.from(document.querySelectorAll('[data-testid^="ward-shortlist-candidate-"]')).map((row) =>
    row.getAttribute("data-testid"),
  );

describe("Home's ward list", () => {
  it("lists a ward that declined before openly, outside the override count (R2-1-3)", () => {
    show("WF-009");
    const group = document.querySelector<HTMLElement>('[data-fit-group="check"]')!;
    expect(within(group).getByRole("heading")).toHaveTextContent(/^No reason needed, check first/u);
    expect(group).toHaveTextContent("Already declined this movement");
    const toggle = screen.queryByTestId("ward-shortlist-review-toggle");
    expect(toggle).toHaveAttribute("aria-expanded", "false");
  });

  it("puts the ward's own intake note on its row and moves no ward (R2-1-5)", () => {
    const plain = show("WF-009");
    const before = order();
    const notes = screen.queryAllByTestId(/^ward-intake-note-/u).length;
    plain.unmount();
    show("WF-009", true);
    expect(order()).toEqual(before);
    expect(screen.getAllByTestId(/^ward-intake-note-/u).length).toBeGreaterThan(notes);
    expect(screen.getAllByTestId(/^ward-intake-note-/u)[0]).toHaveTextContent(
      /^Limiting intake: .+ · Tonight: admit /u,
    );
  });

  it("shows the suburb on the patient record when no referral gives one (R2-43-3)", () => {
    const state = seedWardFlowState("standard");
    const movement = state.movements.find(
      (item) =>
        item.referralId === undefined &&
        item.closure === undefined &&
        state.patients.some((patient) => patient.id === item.patientId && patient.suburb),
    )!;
    const patient = state.patients.find((item) => item.id === movement.patientId)!;
    show(movement.id);
    expect(screen.getByTestId("ward-shortlist-suburb")).toHaveTextContent(patient.suburb!);
  });
});

describe("the other ward lists (R2-1-5)", () => {
  const state = seedWardFlowState("standard");

  it("Waiting carries the note on every ward, in the same order", () => {
    const movement = state.movements.find((item) => item.id === "WF-009") as Movement;
    const units = [...state.units];
    const plain = candidateWards(movement, units, NOW_ANCHOR);
    const noted = candidateWards(movement, units.map(limit), NOW_ANCHOR);
    expect(noted.offerable.map((ward) => ward.unitId)).toEqual(plain.offerable.map((ward) => ward.unitId));
    for (const ward of [...noted.offerable, ...noted.unavailable])
      expect(ward.intakeNote).toMatch(/^Limiting intake: /u);
  });

  it("Find a ward says it on the row", () => {
    const unit = limit(state.units[0]!);
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <FindAWard
          query=""
          onQueryChange={() => undefined}
          rows={[{ unit, fit: true, ready: 1 }]}
          chosen={[]}
          onToggle={() => undefined}
          testIdPrefix="w"
        />
      </WardFlowProvider>,
    );
    expect(screen.getByTestId(`w-${unit.id}`)).toHaveTextContent(wardIntakeNote(unit, NOW_ANCHOR)!);
  });
});
