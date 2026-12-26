/** D-682: "bed 14" or "14" on Find and in the header search, only on wards the desk may open. */
import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/bedchart/search",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

import { PatientSearchPage } from "@/components/ward-management/search/patient-search";
import { searchBeds } from "@/components/ward-management/search/search-places";
import { searchWardFlow } from "@/components/ward-management/search/ward-smart-search";
import { patientHref, unitHref } from "@/components/ward-management/shell/ward-facade";
import { setWardFeatureFlagOnDevice } from "@/components/ward-management/shell/ward-feature-flag-store";
import { resetWardAccessStoreForTests, setWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { bedNumbersInUse } from "@/components/ward-management/ward-bed-numbers";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { resolveSubjectPatient } from "@/components/ward-management/ward-patient-resolver";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

import { installMatchMediaStub } from "./setup/jsdom.setup";

const state = seedWardFlowState();
const patientIdFor = (stay: (typeof state.admissions)[number]) => resolveSubjectPatient(stay, state).patient?.id;

const found = state.units.flatMap((unit) => {
  const used = bedNumbersInUse(unit, state.admissions);
  const taken = [...used].find(([, id]) => {
    const stay = state.admissions.find((admission) => admission.id === id);
    return stay?.state === "occupied" && patientIdFor(stay) !== undefined;
  });
  const free = Array.from({ length: unit.beds }, (_, index) => index + 1).find((bed) => !used.has(bed));
  if (!taken || free === undefined) return [];
  const stay = state.admissions.find((admission) => admission.id === taken[1])!;
  return [{ unit, taken: taken[0], free, stay, patientId: patientIdFor(stay)! }];
})[0];
if (!found) throw new Error("fixture drifted: no ward with both a patient in a bed and a free bed");
const { unit, taken, free, stay, patientId } = found;

const all = { admissions: state.admissions, patientIdFor, canOpenHref: () => true };
const own = (href: string) => !href.startsWith("/bedchart/ward/") || href.startsWith(unitHref(unit.id));

afterEach(() => {
  cleanup();
  act(() => {
    setWardFeatureFlagOnDevice("role-access", null);
    resetWardAccessStoreForTests();
  });
  installMatchMediaStub(false);
});

describe("a bare bed number", () => {
  it("lists the bed on every ward that has it, each with its ward", () => {
    const beds = searchBeds(`bed ${taken}`, state.units, [], all);
    expect(beds.map((bed) => bed.unit.id)).toEqual(
      state.units.filter((candidate) => candidate.beds >= taken).map((candidate) => candidate.id),
    );
    expect(searchBeds(String(taken), state.units, [], all)).toEqual(beds);
  });

  it("leads an occupied bed to its patient and an empty one to its ward", () => {
    const at = (bed: number) => searchBeds(String(bed), [unit], [], all)[0]!;
    expect(at(taken)).toMatchObject({ occupied: true, href: patientHref(patientId) });
    expect(at(free)).toMatchObject({ occupied: false, href: `${unitHref(unit.id)}?bed=${free}` });
  });

  it("offers no bed on a ward the desk may not open, even though it holds the patient", () => {
    const beds = searchBeds(String(taken), state.units, [], { ...all, canOpenHref: own });
    expect(beds.map((bed) => bed.unit.id)).toEqual([unit.id]);
  });

  it("answers a bed held by somebody the desk is not sent exactly as it answers an empty one", () => {
    const scoped = { ...unit, seatHistoryStays: [stay] } as typeof unit;
    const admissions = state.admissions.filter((admission) => admission.id !== stay.id);
    expect(searchBeds(String(taken), [scoped], [], { ...all, admissions })[0]).toMatchObject({
      occupied: false,
      href: `${unitHref(unit.id)}?bed=${taken}`,
    });
  });

  it("reaches the header search through the same gate, before any group limit", () => {
    const results = searchWardFlow({
      ...state,
      query: String(taken),
      now: NOW_ANCHOR,
      limitPerGroup: 1,
      canOpenHref: own,
    });
    expect(results.beds.map((bed) => bed.href)).toEqual([patientHref(patientId)]);
    expect(results.truncatedGroups).not.toContain("beds");
  });
});

describe("the Find page", () => {
  const open = (phone: boolean) => {
    installMatchMediaStub(phone);
    act(() => {
      setWardFeatureFlagOnDevice("role-access", true);
      setWardAccess({ role: "ward", scope: { kind: "ward", unitIds: [unit.id] } });
    });
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <PatientSearchPage />
      </WardFlowProvider>,
    );
  };
  const type = (value: string) =>
    fireEvent.change(screen.getByTestId("ward-patient-typeahead-input"), { target: { value } });

  it.each([false, true])("lists only the desk's own ward (phone: %s)", (phone) => {
    open(phone);
    type(`bed ${free}`);
    // Card 27: a ward desk is told who is in its own bed, so the list of every ward's bed is not drawn.
    expect(screen.queryByTestId("ward-patient-search-beds")).toBeNull();
    const note = screen.getByTestId("ward-patient-search-bed-note");
    expect(note).toHaveTextContent(`Nobody is recorded in bed ${free}, ${unit.name}.`);
    const links = within(note).getAllByRole("link");
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveAttribute("href", `${unitHref(unit.id)}?bed=${free}`);
    expect(screen.queryByText(/No patient matches/)).toBeNull();
  });

  it("offers Add patient second when nothing matches", () => {
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <PatientSearchPage />
      </WardFlowProvider>,
    );
    type("zzqx nobody");
    expect(screen.queryByTestId("ward-patient-search-beds")).toBeNull();
    const line = screen.getByText(/No patient matches/).parentElement!;
    const add = within(line).getByRole("link", { name: "Add patient" });
    const clear = within(line).getByRole("button", { name: "Clear search" });
    expect(add.className).toBe(clear.className);
  });
});
