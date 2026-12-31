import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useEffect } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

/* R2-14-6 and R2-14-7 (Josh, 26 Dec 2026): the old entry stays on screen, marked Corrected. */
vi.mock("next/navigation", () => ({ usePathname: () => "/bedchart/discharges" }));

import { DepartureCorrection } from "@/components/ward-management/discharges/departure-correction";
import { PatientIdentityCorrection } from "@/components/ward-management/patients/patient-identity-correction";
import {
  WardFlowProvider,
  useWardFlow,
  type WardFlowContextValue,
} from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

afterEach(cleanup);

const seed = seedWardFlowState();
const person = seed.patients.find((patient) => patient.umrn !== "")!;
const stay = seed.admissions.find((candidate) => candidate.waitingForTransport)!;
let current: WardFlowContextValue | undefined;
const corrected = vi.fn();
function Panel() {
  const flow = useWardFlow();
  useEffect(() => {
    current = flow;
  });
  return (
    <>
      <PatientIdentityCorrection patient={flow.patients.find((patient) => patient.id === person.id)!} />
      <DepartureCorrection admissionId={stay.id} onCorrected={corrected} />
    </>
  );
}
const open = () =>
  render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <Panel />
    </WardFlowProvider>,
  );

describe("Corrections on the record", () => {
  it("corrects a family name and shows what it was", async () => {
    open();
    fireEvent.click(screen.getByTestId("ward-patient-identity-correct"));
    fireEvent.change(screen.getByLabelText("Family name"), { target: { value: "Exampleton" } });
    fireEvent.click(screen.getByTestId("ward-patient-identity-save"));
    await waitFor(() =>
      expect(screen.getByTestId("ward-patient-identity-corrected")).toHaveTextContent(
        new RegExp(`Was: Family name ${person.familyName}\\. Corrected by .*coordinator`, "i"),
      ),
    );
    expect(current!.patients.find((patient) => patient.id === person.id)!.familyName).toBe("Exampleton");
  });

  it("puts a departure back in two taps and keeps it listed", async () => {
    open();
    fireEvent.click(screen.getByTestId("departure-correct"));
    expect(current!.admissions.find((candidate) => candidate.id === stay.id)!.state).toBe("departed");
    fireEvent.click(screen.getByTestId("departure-correct-save"));
    await waitFor(() =>
      expect(screen.getByTestId("departure-corrected")).toHaveTextContent(/Corrected by .*coordinator/i),
    );
    expect(current!.admissions.find((candidate) => candidate.id === stay.id)!.state).toBe("occupied");
    // NEW-39: the panel around it is told to close, so it never reads as a failed open.
    await waitFor(() => expect(corrected).toHaveBeenCalledTimes(1));
  });
});
