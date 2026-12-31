import type { ReactNode } from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/bedchart/ed/peel-ed",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn(), back: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
// The access card loads lazily for the phone budget; a stand-in shows only whether the page asks for it.
vi.mock("@/components/ward-management/forecast/forecast-lazy", () => ({
  EdAccessRiskCard: () => <div data-testid="ed-access-risk-card-stand-in" />,
}));

import { EdScreen } from "@/components/ward-management/ed/ed-screen";
import { PatientAddToEd } from "@/components/ward-management/ed/ed-add-now";
import { resetWardAccessStoreForTests, setWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { setWardFeatureFlagOnDevice } from "@/components/ward-management/shell/ward-feature-flag-store";
import { useWardFlow, WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState, wardFlowReducer } from "@/components/ward-management/ward-flow-reducer";
import type { WardFlowEvent } from "@/components/ward-management/ward-flow-events";
import { allEmergencyDepartments, NOW_ANCHOR } from "@/components/ward-management/ward-sites";

/* FE-14 (Josh: "own site only"): an ED adds somebody already here, with the arrival time as typed. */

const seed = seedWardFlowState();
const ed = allEmergencyDepartments()[0]!;
const linked = new Set([...seed.movements, ...seed.referrals, ...seed.admissions].map((record) => record.patientId));
const patient = seed.patients.find(
  (candidate) => !linked.has(candidate.id) && /^\d{4}-/.test(candidate.dateOfBirth ?? ""),
)!;

afterEach(() => {
  cleanup();
  act(() => {
    setWardFeatureFlagOnDevice("role-access", null);
    resetWardAccessStoreForTests();
  });
});

describe("Add to my ED now", () => {
  it("puts the person in this ED with the typed arrival, only once the time and urgency are answered", () => {
    setWardFeatureFlagOnDevice("role-access", true);
    setWardAccess({ role: "ed", scope: { kind: "ed", edId: ed.id } });
    let flow!: ReturnType<typeof useWardFlow>;
    function Probe() {
      flow = useWardFlow();
      return null;
    }
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <Probe />
        <PatientAddToEd patient={patient} />
        <EdScreen edId={ed.id} />
      </WardFlowProvider>,
    );
    const onBoard = () => Number(screen.getByTestId("ward-ed-figure-on-board").textContent!.match(/\d+/)![0]);
    const before = onBoard();
    const mine = () => flow.referrals.filter((referral) => referral.patientId === patient.id);
    const add = screen.getByRole("button", { name: "Add to my ED now" });
    fireEvent.click(add);
    expect(mine()).toHaveLength(0);
    expect(within(screen.getByTestId("ward-patient-add-to-ed")).getAllByText("Not answered")).toHaveLength(2);
    expect(screen.queryByTestId("ward-patient-add-to-ed-age-band")).toBeNull();
    fireEvent.change(within(screen.getByTestId("ward-patient-add-to-ed")).getByRole("textbox"), {
      target: { value: "00:05" },
    });
    fireEvent.click(within(screen.getByTestId("ward-patient-add-to-ed")).getByRole("radio", { name: /^Tier 2/ }));
    fireEvent.click(add);
    expect(mine()).toHaveLength(1);
    expect(mine()[0]).toMatchObject({ source: "ed_medical", originSiteCode: ed.siteCode, urgency: 2 });
    expect(mine()[0]!.inDepartmentAt! % 1440).toBe(5);
    expect(mine()[0]!.inDepartmentAt!).toBeLessThanOrEqual(flow.now);
    // The ED board and its count have the person at once, with no Mark arrived.
    expect(within(screen.getByTestId("ed-in-department")).getByText(new RegExp(patient.umrn))).toBeInTheDocument();
    expect(onBoard()).toBe(before + 1);
  });

  it("is refused for another ED's patient or a time still to come", () => {
    const event: Extract<WardFlowEvent, { type: "RECEIVE_REFERRAL" }> = {
      type: "RECEIVE_REFERRAL",
      role: "ed",
      now: NOW_ANCHOR,
      patientId: patient.id,
      ageBand: "Adult",
      suburb: { kind: "unknown", reason: "not_known" },
      destinations: [{ kind: "emergency_department", edId: ed.id, purpose: "psychiatric_review" }],
      source: "ed_medical",
      originSiteCode: ed.siteCode,
      urgency: 2,
      transportNeeded: false,
      history: "",
      inDepartmentAt: NOW_ANCHOR - 60,
    };
    const added = (sent: typeof event) => wardFlowReducer(seed, sent).referrals.length - seed.referrals.length;
    const other = allEmergencyDepartments().find((candidate) => candidate.siteCode !== ed.siteCode)!;
    expect(added(event)).toBe(1);
    expect(added({ ...event, inDepartmentAt: NOW_ANCHOR + 1 })).toBe(0);
    expect(added({ ...event, originSiteCode: other.siteCode })).toBe(0);
  });
});
