import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";

import { PatientGlance } from "@/components/ward-management/patients/patient-glance";
import type { TriageSignedRecord } from "@/components/ward-management/triage/triage-record";

// Clinical sitting 26 Dec 2026, Q3 and F45: triage and referral facts carry their source and date, and
// the signed triage opens to read. Synthetic data only.
const triages: { current: TriageSignedRecord[] } = { current: [] };
vi.mock("@/components/ward-management/ward-flow-provider", () => ({
  useWardFlowSelect: () => ({ triages: triages.current, dayZero: new Date("2026-12-26T00:00:00+08:00") }),
}));
const { FromTriageCard } = await import("@/components/ward-management/ward-from-triage-card");

const signed: TriageSignedRecord = {
  patientId: "PT-SYN-1",
  at: 600,
  by: "ed",
  urgency: "C",
  outcome: "Accepted",
  legal: "vol",
  review: "72h",
  riskFlags: [],
};

describe("New referral reads the signed triage (F45)", () => {
  it("shows nothing when the person has no signed triage", () => {
    triages.current = [];
    const { container } = render(<FromTriageCard patientId="PT-SYN-1" />);
    expect(container).toBeEmptyDOMElement();
  });

  it("shows risk and legal with the day, and opens the form to read", async () => {
    triages.current = [signed];
    render(<FromTriageCard patientId="PT-SYN-1" />);
    expect(screen.getByTestId("ward-referral-from-triage")).toHaveTextContent("From triage, 26 Dec");
    expect(screen.getByTestId("ward-referral-from-triage")).toHaveTextContent("Voluntary");
    fireEvent.click(screen.getByRole("button", { name: "Open triage" }));
    expect(await screen.findByRole("dialog", undefined, { timeout: 10_000 })).toHaveTextContent("Accepted");
  });
});

describe("the patient band (Q3)", () => {
  it("shows the triage and referral lines under the lead fact, each with its source", () => {
    render(
      <PatientGlance
        mode="idle"
        referralLegal={{ words: "Form 1A", source: "From the referral, 26 Dec", flagged: true }}
        triageRisk={{ words: "Suicide", source: "From triage, 26 Dec", flagged: true }}
        triageLegal={{ words: "Voluntary", source: "From triage, 26 Dec", flagged: true }}
      />,
    );
    expect(screen.getByTestId("ward-patient-glance-legal")).toHaveTextContent("From the referral, 26 Dec");
    expect(screen.getByTestId("ward-patient-glance-legal")).toHaveTextContent("From triage, 26 Dec");
    expect(screen.getByTestId("ward-patient-glance-risk")).toHaveTextContent("Suicide");
  });
});
