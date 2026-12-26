import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { findBedOccupants } from "@/components/ward-management/search/bed-occupants";
import { PatientSearchPage } from "@/components/ward-management/search/patient-search";
import { searchWardFlow } from "@/components/ward-management/search/ward-smart-search";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { smartSearchGroups } from "@/components/ward-management/ward-global-search-groups";
import { findPatients, type Patient } from "@/components/ward-management/ward-patients";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { STATEWIDE_COORDINATOR } from "@/components/ward-management/ward-role-access";

/** Josh, card 27 (26 Dec 2026): "Either order, and goes-by name. Whole words only. Results show date
 *  of birth. Near spellings still find nothing." Synthetic records only. */
const PERSON: Patient = {
  id: "PT-901",
  umrn: "UM900901",
  givenName: "Testina",
  familyName: "Quillfeather",
  preferredName: "Wrenny",
  dateOfBirth: "1985-03-03",
};
const OTHER: Patient = {
  ...PERSON,
  id: "PT-902",
  umrn: "UM900902",
  givenName: "Orla",
  familyName: "Tarnish",
  preferredName: undefined,
  dateOfBirth: "1990-01-01",
};
const found = (query: string) => findPatients([PERSON, OTHER], query).map((patient) => patient.id);

afterEach(() => {
  cleanup();
  sessionStorage.clear();
  localStorage.clear();
});

describe("a person is found however the name is typed", () => {
  it.each([
    "Quillfeather Testina",
    "Testina Quillfeather",
    "Wrenny",
    "quillfeather wrenny",
    "UMRN UM900901",
    "URN: 900901",
    "3 March 1985",
    "3rd Mar 1985",
    "March 3, 1985",
  ])("finds the one person for %s", (query) => expect(found(query)).toEqual(["PT-901"]));

  it.each(["Quillfeather Test", "Wren", "Wreny", "Quilfeather Testina", "30 February 1985", "UMRN"])(
    "finds nobody for %s: part words of a pair or goes-by name, and near spellings",
    (query) => expect(found(query)).toEqual([]),
  );

  it("shows goes by with the UMRN and date of birth in the header's results", () => {
    const seed = seedWardFlowState();
    const patients = [...seed.patients, PERSON];
    const results = searchWardFlow({ query: "Wrenny", patients, movements: seed.movements, units: seed.units });
    const [row] = smartSearchGroups(results, "Wrenny", seed.units, { ...seed, patients }).find(
      (group) => group.key === "people",
    )!.items;
    expect(row).toMatchObject({ umrn: "UM900901", dateOfBirth: "1985-03-03", goesBy: "Wrenny" });
  });
});

describe("a numbered bed finds who is in it", () => {
  const seed = seedWardFlowState();
  const stay = seed.admissions.find((entry) => entry.state === "occupied" && entry.bedNumber !== undefined)!;
  const unit = seed.units.find((entry) => entry.id === stay.unitId)!;
  const row = { key: `adm:${stay.id}`, patientRecordId: null } as never;
  const ward = (...unitIds: string[]) => ({ role: "ward" as const, scope: { kind: "ward" as const, unitIds } });
  const ask = (text: string, access: Parameters<typeof findBedOccupants>[1]) =>
    findBedOccupants(text, access, seed.units, seed.admissions, [row], () => undefined);

  it("answers a named ward's bed, and the desk's own ward when none is named", () => {
    expect(ask(`${unit.name} bed ${stay.bedNumber}`, STATEWIDE_COORDINATOR)?.rows).toEqual([row]);
    expect(ask(`bed ${stay.bedNumber}`, ward(unit.id))?.rows).toEqual([row]);
  });

  it("offers the bed on both wards a nurse holds", () => {
    const other = seed.units.find((entry) => entry.id !== unit.id && entry.beds >= stay.bedNumber!)!;
    const query = `bed ${stay.bedNumber}`;
    const results = searchWardFlow({ ...seed, query, now: NOW_ANCHOR, deskUnitIds: [unit.id, other.id] });
    expect(results.beds.map((bed) => bed.unit.id).sort()).toEqual([unit.id, other.id].sort());
    expect(results.movements).toEqual([]);
  });

  it("says an empty bed has nobody recorded, and reads no ward the desk may not open", () => {
    expect(
      findBedOccupants(`${unit.name} bed ${stay.bedNumber}`, STATEWIDE_COORDINATOR, seed.units, [], [], () => undefined)
        ?.empty,
    ).toHaveLength(1);
    const other = seed.units.find((entry) => entry.siteCode !== unit.siteCode)!;
    expect(ask(`${unit.name} bed ${stay.bedNumber}`, ward(other.id))).toMatchObject({ rows: [], empty: [] });
  });

  it("lists that bed on each ward on Find, never people on stray words (D-682)", () => {
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <PatientSearchPage />
      </WardFlowProvider>,
    );
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "bed 4" } });
    expect(screen.getByTestId("ward-patient-search-beds")).toHaveTextContent("Bed 4 · ");
    expect(screen.queryByTestId("ward-patient-search-bed-note")).toBeNull();
    expect(screen.getByTestId("ward-patient-search-count")).toHaveTextContent("0 people shown");
    expect(screen.queryByText(/No patient matches/u)).toBeNull();
  });
});

it.each(["3C", "3E", "5B", "6B", "6C", "6D"])("finds Form %s by its number", (code) => {
  const seed = seedWardFlowState();
  const results = searchWardFlow({ ...seed, query: `Form ${code}` });
  expect(results.legalForms.map((entry) => entry.form.code)).toEqual([code]);
});
