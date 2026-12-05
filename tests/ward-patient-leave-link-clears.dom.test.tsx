import "@testing-library/jest-dom/vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
const replace = vi.fn();
vi.mock("next/navigation", () => ({
  usePathname: () => "/bedchart/people/PT-001",
  useRouter: () => ({ push: vi.fn(), replace, back: vi.fn() }),
}));
import { PatientNowScreen } from "@/components/ward-management/patients/patient-now-screen";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

/** The bed drawer's `?leave=1` link opens Start leave once, then the parameter is cleared (R1c, 5 Dec 2026). */
const seed = seedWardFlowState();
const occupied = seed.admissions.find(
  (a) =>
    a.state === "occupied" &&
    a.patientId &&
    a.awayAtEmergencyDepartmentSince === null &&
    !seed.leaveBeds.some((bed) => bed.admissionId === a.id),
)!;

describe("Patient page ?leave=1", () => {
  it("clears the parameter after opening, keeping other parameters", async () => {
    window.history.replaceState(null, "", "/bedchart/people/PT-001?leave=1&tab=now");
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <PatientNowScreen patientId={occupied.patientId!} />
      </WardFlowProvider>,
    );
    expect(screen.getByTestId("ward-person-screen")).toBeInTheDocument();
    await waitFor(() => expect(replace).toHaveBeenCalledTimes(1));
    expect(replace.mock.calls[0][0]).toBe("/bedchart/people/PT-001?tab=now");
  });
});
