// MR-24 (clinical sitting 26 Dec 2026): a move to another psychiatric ward asks which ward, keeps it on
// the stay, and says "receiving ward not recorded" when nobody chose one. Synthetic data only.
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { leavingDestinationWords } from "@/components/ward-management/discharges/leaving-destination-words";
import type { LeavingDestination } from "@/components/ward-management/ward-admissions";
import { WardFlowProvider, useWardFlow } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState, wardFlowReducer } from "@/components/ward-management/ward-flow-reducer";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { useDepartureChoice } from "@/components/ward-management/ward/ward-departure-choice";

afterEach(cleanup);

const TRANSFER = "transferred-to-another-psychiatric-ward" as const;
const seed = seedWardFlowState();
const stay = seed.admissions.find(
  (each) =>
    each.state === "occupied" &&
    seed.patients.find((patient) => patient.id === each.patientId)?.legalStatus === "Voluntary",
)!;
const other = seed.units.find((unit) => unit.id !== stay.unitId)!;

function leave(leavingDestination: LeavingDestination, receivingUnitId?: string) {
  const after = wardFlowReducer(seed, {
    type: "RECORD_LEAVING",
    role: "ward",
    now: NOW_ANCHOR,
    admissionId: stay.id,
    actingUnitId: stay.unitId,
    leavingDestination,
    ...(receivingUnitId === undefined ? {} : { receivingUnitId }),
  });
  return {
    refused: after.rejections.length > seed.rejections.length,
    stay: after.admissions.find((each) => each.id === stay.id)!,
  };
}
const nameOf = (id: string) => seed.units.find((unit) => unit.id === id)?.name;

describe("the receiving ward on a transfer", () => {
  it("is kept on the stay and named wherever the destination shows", () => {
    const after = leave(TRANSFER, other.id);
    expect(after.stay).toMatchObject({ state: "departed", receivingUnitId: other.id });
    expect(leavingDestinationWords(after.stay, nameOf)).toContain(other.name);
  });

  it("never holds the step: left out, it reads as not recorded", () => {
    const after = leave(TRANSFER);
    expect(after.stay.state).toBe("departed");
    expect(leavingDestinationWords(after.stay, nameOf)).toMatch(/, receiving ward not recorded$/u);
  });

  it.each([
    ["this same ward", TRANSFER, stay.unitId],
    ["a ward the network does not hold", TRANSFER, "no-such-ward"],
    ["a discharge home", "discharged-to-the-community", other.id],
  ] as const)("is refused for %s", (_name, destination, unitId) => {
    const after = leave(destination, unitId);
    expect(after.refused).toBe(true);
    expect(after.stay.state).toBe("occupied");
  });
});

function Ask({ destination }: { destination: LeavingDestination }) {
  const { admissions } = useWardFlow();
  const choice = useDepartureChoice(
    admissions.find((each) => each.id === stay.id),
    destination,
    "ask",
  );
  return (
    <>
      {choice.field}
      <output data-testid="entry">{JSON.stringify(choice.entry)}</output>
    </>
  );
}

describe("asking for it", () => {
  const show = (destination: LeavingDestination) =>
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <Ask destination={destination} />
      </WardFlowProvider>,
    );

  it("lists every other ward, with nothing chosen", () => {
    show(TRANSFER);
    const field = screen.getByTestId("ask-receiving-ward");
    expect(field).toHaveTextContent("Not recorded");
    fireEvent.click(field);
    const list = screen.getByRole("listbox");
    expect(within(list).queryByRole("option", { name: nameOf(stay.unitId) })).toBeNull();
    fireEvent.click(within(list).getByRole("option", { name: other.name }));
    expect(screen.getByTestId("entry")).toHaveTextContent(JSON.stringify({ receivingUnitId: other.id }));
  });

  it("does not ask for a discharge home", () => {
    show("discharged-to-the-community");
    expect(screen.queryByTestId("ask-receiving-ward")).toBeNull();
  });
});
