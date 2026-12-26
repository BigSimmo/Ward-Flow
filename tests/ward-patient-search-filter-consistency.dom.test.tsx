import "@testing-library/jest-dom/vitest";
import { cleanup, configure, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { PatientSearchPage } from "@/components/ward-management/search/patient-search";
import { isOpen } from "@/components/ward-management/ward-derivations";
import { WardFlowOverride, WardFlowProvider, useWardFlow } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { resolveSubjectPatient } from "@/components/ward-management/ward-patient-resolver";
import { findPatients } from "@/components/ward-management/ward-patients";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

import { installMatchMediaStub } from "./setup/jsdom.setup";

configure({ getElementError: () => new Error("Patient filter query failed; record-bearing diagnostics suppressed.") });

afterEach(() => {
  cleanup();
  sessionStorage.clear();
  localStorage.clear();
});

describe("Patient census place search and structured filters", () => {
  it("keeps legitimate place matches and applies Department and Stage to them", () => {
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <PatientSearchPage />
      </WardFlowProvider>,
    );
    fireEvent.change(screen.getByLabelText("Find a person by name, UMRN, place or date of birth"), {
      target: { value: "Armadale" },
    });
    // Synthetic movement WF-001 belongs to arm-ed. A place match is useful with no conflicting filter.
    expect(screen.queryByTestId("ward-patient-search-case-WF-001")).not.toBeNull();
    const department = screen.getByLabelText("Department");
    // The retained filter is outside Tab order, but neither hidden nor inert for assistive technology.
    expect(department).toHaveAttribute("tabindex", "-1");
    expect(department.closest("[inert], [hidden], [aria-hidden=true]")).toBeNull();
    fireEvent.change(department, { target: { value: "rph-ed" } });
    expect(screen.queryByTestId("ward-patient-search-case-WF-001")).toBeNull();
    fireEvent.change(department, { target: { value: "" } });
    expect(screen.queryByTestId("ward-patient-search-case-WF-001")).not.toBeNull();
    fireEvent.change(screen.getByLabelText("Stage"), { target: { value: "moving" } });
    expect(screen.queryByTestId("ward-patient-search-case-WF-001")).toBeNull();
  });
});

describe("Find matches a person as the header search does", () => {
  const box = () => screen.getByLabelText("Find a person by name, UMRN, place or date of birth");

  it("finds an open movement by a record number typed with a space, or a full date of birth (R2-30-3)", () => {
    const seed = seedWardFlowState();
    const movement = seed.movements.find((candidate) => candidate.id === "WF-001")!;
    const person = resolveSubjectPatient(movement, seed).patient!;
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <PatientSearchPage />
      </WardFlowProvider>,
    );
    const [year, month, day] = person.dateOfBirth.split("-");
    for (const typed of [person.umrn.replace(/^UM/u, "UM "), `${day}${month}${year}`, `${day}/${month}/${year}`]) {
      expect(findPatients(seed.patients, typed).map((match) => match.id)).toContain(person.id);
      fireEvent.change(box(), { target: { value: typed } });
      expect(screen.queryByTestId("ward-patient-search-case-WF-001")).not.toBeNull();
    }
  });

  it.each([false, true])("marks a recorded legal mismatch on the row (R2-46-12, phone %s)", (phone) => {
    installMatchMediaStub(phone);
    const seed = seedWardFlowState();
    const accepted = seed.movements.find(
      (movement) => isOpen(movement) && movement.acceptedUnitId !== undefined && movement.legalStatus !== "Voluntary",
    )!;
    const flagged = {
      ...accepted,
      legalStatus: "Voluntary" as const,
      legalMismatch: { kind: "voluntary_on_locked_ward" as const, unitId: accepted.acceptedUnitId!, at: NOW_ANCHOR },
    };
    function Flagged() {
      const value = useWardFlow();
      const movements = value.movements.map((movement) => (movement.id === accepted.id ? flagged : movement));
      return (
        <WardFlowOverride value={{ ...value, movements }}>
          <PatientSearchPage />
        </WardFlowOverride>
      );
    }
    try {
      render(
        <WardFlowProvider initialNow={NOW_ANCHOR}>
          <Flagged />
        </WardFlowProvider>,
      );
      fireEvent.change(box(), { target: { value: resolveSubjectPatient(accepted, seed).patient!.umrn } });
      expect(screen.getAllByTestId(`ward-legal-mismatch-chip-${accepted.id}`)).toHaveLength(1);
    } finally {
      installMatchMediaStub(false);
    }
  });
});
