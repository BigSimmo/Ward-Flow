// D-676 (Josh, 26 Dec 2026): Who to call lists the wards that still owe an answer, and an ED does not
// see its own number on its own patient's page.
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const desk = vi.hoisted(() => ({ access: { role: "coordinator", scope: { kind: "statewide" } } as unknown }));
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  usePathname: () => "/bedchart",
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn(), back: vi.fn() }),
}));
vi.mock("@/components/ward-management/shell/ward-access-store", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/components/ward-management/shell/ward-access-store")>()),
  useEffectiveWardAccess: () => desk.access,
}));

import { PatientNowScreen } from "@/components/ward-management/patients/patient-now-screen";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { edById, NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { wardsOwingAnswer } from "@/components/ward-management/ward-waitlist";

afterEach(cleanup);

const state = seedWardFlowState();
const person = state.movements.find(
  (movement) =>
    movement.stage === "destination_review" &&
    movement.closure === undefined &&
    movement.originEdId !== undefined &&
    wardsOwingAnswer(movement).length > 0,
)!;
const wards = wardsOwingAnswer(person).map((unitId) => state.units.find((unit) => unit.id === unitId)!.name);
const edName = edById(person.originEdId)!.name;

function calls(access: unknown) {
  desk.access = access;
  render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <PatientNowScreen patientId={person.id} />
    </WardFlowProvider>,
  );
  return within(screen.getByTestId("ward-patient-who-to-call"));
}

describe("Who to call (D-676)", () => {
  it("lists each ward yet to answer with its number, then the sending ED, for the coordinator", () => {
    const card = calls({ role: "coordinator", scope: { kind: "statewide" } });
    const rows = card.getAllByRole("listitem");
    wards.forEach((name, index) => {
      expect(rows[index]).toHaveTextContent(name);
      expect(within(rows[index]!).getByTestId("ward-patient-call-number")).toBeVisible();
    });
    expect(card.getByText(edName)).toBeVisible();
  });

  it("leaves the ED's own number off when that ED is reading", () => {
    const card = calls({ role: "ed", scope: { kind: "ed", edId: person.originEdId } });
    expect(card.getByText(wards[0]!)).toBeVisible();
    expect(card.queryByText(edName)).toBeNull();
  });
});
