import { act, cleanup, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/bedchart/capacity",
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
}));

import { useStepDownRequestGate } from "@/components/ward-management/referrals/step-down-request";
import { resetWardAccessStoreForTests, setWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { setWardFeatureFlagOnDevice } from "@/components/ward-management/shell/ward-feature-flag-store";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState, wardFlowReducer } from "@/components/ward-management/ward-flow-reducer";
import { resolveSubjectPatient } from "@/components/ward-management/ward-patient-resolver";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

/** R2-24-12 (Josh, 26 Dec 2026): a desk holding several wards asks for a patient on any of them. */
afterEach(() => {
  cleanup();
  act(() => {
    setWardFeatureFlagOnDevice("role-access", null);
    resetWardAccessStoreForTests();
  });
});

const seed = seedWardFlowState();
const stay = seed.admissions.find((a) => a.state === "occupied" && resolveSubjectPatient(a, seed).patient)!;
const personId = resolveSubjectPatient(stay, seed).patient!.id;
const [firstOther, secondOther] = seed.units.filter((unit) => unit.id !== stay.unitId);

function asWardFor(unitIds: string[]) {
  act(() => {
    setWardFeatureFlagOnDevice("role-access", true);
    setWardAccess({ role: "ward", scope: { kind: "ward", unitIds } });
  });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <WardFlowProvider initialNow={NOW_ANCHOR}>{children}</WardFlowProvider>
  );
  return renderHook(() => useStepDownRequestGate(stay.unitId, stay), { wrapper }).result.current;
}

/** The ward referral the form sends, from one ward, for the person in the bed. */
function send(originUnitId: string) {
  return wardFlowReducer(seed, {
    type: "RECEIVE_REFERRAL",
    role: "ward",
    actingUnitId: originUnitId,
    originUnitId,
    now: NOW_ANCHOR,
    patientId: personId,
    ageBand: "Adult",
    destinations: [
      {
        kind: "psychiatric_ward",
        sex: "Female",
        gender: "Female",
        secureBedNeeded: false,
        involuntaryBedNeeded: false,
        highAcuityNursingNeeded: false,
      },
    ],
    homeRegion: "Perth Metropolitan",
    suburb: { kind: "named", name: "Armadale" },
    source: "psychiatric_ward",
    urgency: 2,
    originSiteCode: seed.units.find((unit) => unit.id === originUnitId)!.siteCode,
    transportNeeded: false,
    history: "Synthetic history",
  });
}

describe("a step-down request from a desk holding several wards", () => {
  it("is offered when the desk holds the patient's ward, first or not", () => {
    const gate = asWardFor([firstOther!.id, stay.unitId]);
    expect(gate.asWard).toBe(true);
    expect(gate.gate.allowed).toBe(true);
  });

  it("is not offered when the desk does not hold the patient's ward", () => {
    expect(asWardFor([firstOther!.id, secondOther!.id]).asWard).toBe(false);
  });

  it("is refused by the engine from any ward but the patient's own", () => {
    const refused = send(firstOther!.id);
    expect(refused.referrals).toHaveLength(seed.referrals.length);
    expect(refused.rejections.at(-1)?.reason).toContain("Only the ward they are on can send them to a ward");
    expect(
      send(stay.unitId)
        .rejections.map((r) => r.reason)
        .join(),
    ).not.toContain("Only the ward they are on");
  });
});
