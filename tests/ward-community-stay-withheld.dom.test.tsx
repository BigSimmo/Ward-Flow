// H-0096 / H-0700 (27 Oct 2026): a community team sees a catchment client's stay with ward and dates
// only. The projection fills observation with General to keep the record's shape, so the patient
// page must say the level is withheld, never "General".
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/bedchart/people/synthetic",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

import { PatientCarePlansCard } from "@/components/ward-management/patients/patient-care-plans-card";
import { PatientGlance } from "@/components/ward-management/patients/patient-glance";
import { PatientTriageCard } from "@/components/ward-management/triage/patient-triage-card";
import { useTriagePeople } from "@/components/ward-management/triage/use-triage-people";
import { WardAccessScope, useIsDatesOnlyStay } from "@/components/ward-management/shell/ward-access";
import { resetWardAccessStoreForTests, setWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { setWardFeatureFlagOnDevice } from "@/components/ward-management/shell/ward-feature-flag-store";
import { WardFlowProvider, useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

afterEach(() => {
  cleanup();
  setWardFeatureFlagOnDevice("role-access", null);
  resetWardAccessStoreForTests();
});

function Probe() {
  const { admissions } = useWardFlowSelect("admissions");
  const datesOnly = useIsDatesOnlyStay();
  const { people } = useTriagePeople();
  return (
    <>
      <span data-testid="dates-only">{admissions.filter((admission) => datesOnly(admission.id)).length}</span>
      <span data-testid="triage-dates-only">{people.filter((person) => datesOnly(person.id)).length}</span>
    </>
  );
}

/** The care and triage cards of the first person in a stay this desk is sent as dates only, or the first of all. */
function CareCard() {
  const { admissions, patients } = useWardFlowSelect("admissions", "patients");
  const datesOnly = useIsDatesOnlyStay();
  const stays = admissions.filter((admission) => admission.state === "occupied" && admission.patientId);
  const stay = stays.find((candidate) => datesOnly(candidate.patientId!)) ?? stays[0]!;
  return (
    <>
      <PatientCarePlansCard
        patient={patients.find((patient) => patient.id === stay.patientId)!}
        role="community"
        now={NOW_ANCHOR}
        todayIso="2026-11-13"
        nowClock="10:42"
        hasCarer={false}
        gate={() => ({ allowed: true })}
        run={vi.fn()}
      />
      <PatientTriageCard patientId={stay.patientId!} />
    </>
  );
}

function renderAs(access: Parameters<typeof setWardAccess>[0]) {
  setWardFeatureFlagOnDevice("role-access", true);
  setWardAccess(access);
  render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <WardAccessScope>
        <Probe />
        <CareCard />
      </WardAccessScope>
    </WardFlowProvider>,
  );
  return Number(screen.getByTestId("dates-only").textContent);
}

describe("community view of a catchment client's stay", () => {
  it("marks the team's catchment stays as dates only", () => {
    expect(
      renderAs({ role: "community", scope: { kind: "team", teamName: "Midland Community Team" } }),
    ).toBeGreaterThan(0);
  });

  it("says the care plan and hearing are withheld, never missing, and offers no change", () => {
    renderAs({ role: "community", scope: { kind: "team", teamName: "Midland Community Team" } });
    const card = screen.getByTestId("ward-patient-care-plan-card");
    expect(within(card).getAllByText("Withheld, dates only")).toHaveLength(4);
    expect(card).not.toHaveTextContent(/None recorded|Not recorded|Not requested/u);
    expect(card.querySelector("button")).toBeNull();
  });

  it("says the triage is withheld, never that none is saved, and offers no new one", () => {
    renderAs({ role: "community", scope: { kind: "team", teamName: "Midland Community Team" } });
    const card = screen.getByTestId("patient-triage-card");
    expect(card).toHaveTextContent("Withheld, dates only");
    expect(card).not.toHaveTextContent("No triage form saved here");
    expect(screen.queryByTestId("patient-triage-start")).toBeNull();
    // Nor does the triage page, or its search, open one for a dates-only person.
    expect(screen.getByTestId("triage-dates-only")).toHaveTextContent("0");
  });

  it("marks nothing for the statewide desk", () => {
    expect(renderAs({ role: "coordinator", scope: { kind: "statewide" } })).toBe(0);
    expect(screen.queryByText("Withheld, dates only")).toBeNull();
  });

  it("shows the observation as withheld, not General", () => {
    // PT1 (3 Nov 2026): observation moved from the status card into the band's safety line.
    const admission = seedWardFlowState().admissions.find((candidate) => candidate.state === "occupied")!;
    const obs = (withheld: boolean) => {
      cleanup();
      render(<PatientGlance mode="ward" admission={admission} stayWithheld={withheld} riskFlags={[]} />);
      return screen.getByTestId("ward-patient-glance-obs");
    };
    expect(obs(true)).toHaveTextContent("Withheld");
    expect(obs(true)).toHaveTextContent("ward and dates only");
    expect(obs(false)).not.toHaveTextContent("Withheld");
  });

  it("shows an unsent legal status as withheld, and a sent one as recorded", () => {
    const legal = (withheld: boolean, mode: "ward" | "idle", legalStatus?: "Voluntary") => {
      cleanup();
      const patient = { ...seedWardFlowState().patients[0]!, legalStatus, communityTreatmentOrder: undefined };
      render(<PatientGlance mode={mode} patient={patient} stayWithheld={withheld} riskFlags={[]} />);
      return screen.getByTestId("ward-patient-glance-legal").textContent;
    };
    expect(legal(true, "ward")).toContain("Withheld");
    expect(legal(true, "idle")).toContain("Withheld");
    expect(legal(true, "ward", "Voluntary")).not.toContain("Withheld");
    expect(legal(false, "ward")).toContain("Not recorded");
  });
});
