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

import { PullAcceptedReferral } from "@/components/ward-management/referrals/pull-accepted-referral";
import { acceptedReferralsAwaitingPull } from "@/components/ward-management/referrals/accepted-ward-referral";
import { resetWardAccessStoreForTests, setWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { setWardFeatureFlagOnDevice } from "@/components/ward-management/shell/ward-feature-flag-store";
import { wardPlaceLookup } from "@/components/ward-management/ward-access-places";
import { commandScopeRefusal } from "@/components/ward-management/ward-access-state";
import type { WardFlowEvent } from "@/components/ward-management/ward-flow-events";
import { WardFlowOverride, WardFlowProvider, useWardFlow } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState, wardFlowReducer, type WardFlowState } from "@/components/ward-management/ward-flow-reducer";
import type { Referral, ReferralAddressing } from "@/components/ward-management/ward-model";
import { GENERAL_OBSERVATION } from "@/components/ward-management/ward-observation";
import { OUTSIDE_PLACE } from "@/components/ward-management/ward-permit-place-rules";
import type { WardAccess } from "@/components/ward-management/ward-role-access";
import { NOW_ANCHOR, siteByCode } from "@/components/ward-management/ward-sites";
import { ToastProvider } from "@/components/wf";

const ACCEPTING_UNIT = "scgh-adult-open"; // North Metro
const OTHER_UNIT = "fsh-adult-secure"; // South Metro
const ORIGIN_SITE = "RPH"; // East Metro (cross-service from SCGH)
const ORIGIN_ED = siteByCode(ORIGIN_SITE)!.emergencyDepartment!.id; // rph-ed
const WRONG_ED = siteByCode("FSH")!.emergencyDepartment!.id; // fsh-ed

function makeReferral(
  base: WardFlowState,
  overrides: Partial<Referral> & { addressing?: Partial<ReferralAddressing> } = {},
): Referral {
  const { addressing, ...rest } = overrides;
  return {
    ...base.referrals[0]!,
    id: "REF-H1-ED-ACCEPTED",
    source: "ed_medical",
    originSiteCode: ORIGIN_SITE,
    ageBand: "Adult",
    raisedAt: NOW_ANCHOR - 60,
    destinations: [
      {
        destination: {
          kind: "psychiatric_ward",
          unitId: ACCEPTING_UNIT,
          sex: "Female",
          gender: "Female",
          secureBedNeeded: false,
          involuntaryBedNeeded: false,
          highAcuityNursingNeeded: false,
        },
        state: "accepted",
        acceptedUnitId: ACCEPTING_UNIT,
        referredAt: NOW_ANCHOR - 60,
        decidedAt: NOW_ANCHOR - 10,
        ...addressing,
      },
    ],
    ...rest,
  };
}

function makePullCommand(referralId: string, overrides: Record<string, unknown> = {}) {
  return {
    type: "RAISE_REFERRAL",
    role: "ward",
    edId: ORIGIN_ED,
    referralId,
    acceptedUnitId: ACCEPTING_UNIT,
    actingUnitId: ACCEPTING_UNIT,
    pullBed: true,
    draft: {
      cohort: "Adult",
      security: "Open",
      sex: "Female",
      gender: "Female",
      highAcuity: false,
      observation: GENERAL_OBSERVATION,
      legalStatus: "Voluntary",
      legalFormCode: null,
      urgency: 2,
    },
    ...overrides,
  };
}

describe("H1: accepting ward and cross-service coordinator ED referral pull scope", () => {
  const base = seedWardFlowState();
  const places = wardPlaceLookup(base.units);
  const options = { now: NOW_ANCHOR, places };
  const acceptingWard: WardAccess = { role: "ward", scope: { kind: "ward", unitIds: [ACCEPTING_UNIT] } };
  const otherWard: WardAccess = { role: "ward", scope: { kind: "ward", unitIds: [OTHER_UNIT] } };
  const northCoordinator: WardAccess = { role: "coordinator", scope: { kind: "service", service: "North Metro" } };
  const southCoordinator: WardAccess = { role: "coordinator", scope: { kind: "service", service: "South Metro" } };

  it("permits the accepting ward desk to pull an accepted ED or ambulance referral with its origin edId", () => {
    for (const source of ["ed_medical", "ambulance"] as const) {
      const referral = makeReferral(base, { id: `REF-H1-${source}`, source });
      const state: WardFlowState = { ...base, referrals: [...base.referrals, referral] };
      const command = makePullCommand(referral.id);

      expect(commandScopeRefusal(state, acceptingWard, command, options)).toBeNull();

      const next = wardFlowReducer(state, { ...command, now: NOW_ANCHOR } as unknown as WardFlowEvent);
      expect(next.rejections.length).toBe(state.rejections.length);
      const movement = next.movements.find((m) => m.referralId === referral.id);
      expect(movement?.originEdId).toBe(ORIGIN_ED);
      expect(movement?.acceptedUnitId).toBe(ACCEPTING_UNIT);
      expect(movement?.stage).toBe("pulled");
    }
  });

  it("permits a cross-service coordinator whose service holds the accepting ward to pull from another service's ED", () => {
    const referral = makeReferral(base, { id: "REF-H1-CROSS-SERVICE" });
    const state: WardFlowState = { ...base, referrals: [...base.referrals, referral] };
    const command = makePullCommand(referral.id, { role: "coordinator", actingUnitId: undefined });

    expect(commandScopeRefusal(state, northCoordinator, command, options)).toBeNull();
    expect(commandScopeRefusal(state, southCoordinator, command, options)).toBe(OUTSIDE_PLACE);

    const next = wardFlowReducer(state, { ...command, now: NOW_ANCHOR } as unknown as WardFlowEvent);
    expect(next.rejections.length).toBe(state.rejections.length);
    expect(next.movements.find((m) => m.referralId === referral.id)?.stage).toBe("pulled");
  });

  it("refuses unaccepted, withdrawn, wrong-ED, wrong-ward, community, or actingPlaceId spoofing attempts", () => {
    const accepted = makeReferral(base, { id: "REF-H1-ACCEPTED" });
    const queued = makeReferral(base, {
      id: "REF-H1-QUEUED",
      addressing: { state: "queued", acceptedUnitId: undefined, decidedAt: undefined },
    });
    const declined = makeReferral(base, {
      id: "REF-H1-DECLINED",
      addressing: { state: "declined", acceptedUnitId: undefined },
    });
    const withdrawn = makeReferral(base, {
      id: "REF-H1-WITHDRAWN",
      addressing: { state: "accepted", withdrawnAt: NOW_ANCHOR - 5 },
    });
    const community = makeReferral(base, {
      id: "REF-H1-COMMUNITY",
      source: "community",
      sendingTeamName: "Midland Community Team",
    });
    const state: WardFlowState = {
      ...base,
      referrals: [...base.referrals, accepted, queued, declined, withdrawn, community],
    };

    // Unaccepted / withdrawn referrals must NOT relax acting-place
    expect(commandScopeRefusal(state, acceptingWard, makePullCommand(queued.id), options)).toBe(OUTSIDE_PLACE);
    expect(commandScopeRefusal(state, acceptingWard, makePullCommand(declined.id), options)).toBe(OUTSIDE_PLACE);
    expect(commandScopeRefusal(state, acceptingWard, makePullCommand(withdrawn.id), options)).toBe(OUTSIDE_PLACE);

    // Arbitrary / mismatched ED must be refused
    expect(commandScopeRefusal(state, acceptingWard, makePullCommand(accepted.id, { edId: WRONG_ED }), options)).toBe(
      OUTSIDE_PLACE,
    );

    // Community referral must NOT be allowed to pass an out-of-scope edId
    expect(commandScopeRefusal(state, acceptingWard, makePullCommand(community.id), options)).toBe(OUTSIDE_PLACE);

    // Another ward or mismatched actingUnitId must be refused
    expect(
      commandScopeRefusal(
        state,
        otherWard,
        makePullCommand(accepted.id, { acceptedUnitId: OTHER_UNIT, actingUnitId: OTHER_UNIT }),
        options,
      ),
    ).toBe(OUTSIDE_PLACE);
    expect(
      commandScopeRefusal(state, acceptingWard, makePullCommand(accepted.id, { actingUnitId: undefined }), options),
    ).toBe(OUTSIDE_PLACE);

    // Out-of-scope actingPlaceId must still be refused even on an accepted referral
    expect(
      commandScopeRefusal(state, acceptingWard, makePullCommand(accepted.id, { actingPlaceId: ORIGIN_ED }), options),
    ).toBe(OUTSIDE_PLACE);

    // An ED desk cannot use another ED's edId via acceptedUnitId
    const wrongEdDesk: WardAccess = { role: "ed", scope: { kind: "ed", edId: WRONG_ED } };
    expect(commandScopeRefusal(state, wrongEdDesk, makePullCommand(accepted.id, { role: "ed" }), options)).toBe(
      OUTSIDE_PLACE,
    );

    // Dropping edId on an ED referral is still rejected by the reducer (never drop edId blindly)
    const droppedEd = makePullCommand(accepted.id);
    delete (droppedEd as { edId?: string }).edId;
    const rejected = wardFlowReducer(state, { ...droppedEd, now: NOW_ANCHOR } as unknown as WardFlowEvent);
    expect(rejected.rejections.length).toBe(state.rejections.length + 1);
  });
});

describe("H1 UI: PullAcceptedReferral dispatched command passes shared commandScopeRefusal for ward desk", () => {
  afterEach(() => {
    cleanup();
    act(() => {
      setWardFeatureFlagOnDevice("role-access", null);
      resetWardAccessStoreForTests();
    });
    window.sessionStorage.clear();
  });

  it("dispatches RAISE_REFERRAL with origin edId and actingUnitId that passes shared server scope checks", async () => {
    const dispatched: WardFlowEvent[] = [];
    const seeded = seedWardFlowState();
    const referral = makeReferral(seeded, { id: "REF-H1-UI-PULL" });
    const serverState: WardFlowState = { ...seeded, referrals: [...seeded.referrals, referral] };

    function Harness() {
      const flow = useWardFlow();
      const referrals = [...flow.referrals, referral];
      const overridden = {
        ...flow,
        referrals,
        dispatch: (event: WardFlowEvent) => {
          dispatched.push(event);
          return flow.dispatch(event);
        },
      };
      const item = acceptedReferralsAwaitingPull(referrals, flow.units, flow.movements).find(
        (entry) => entry.referral.id === referral.id,
      );
      return (
        <WardFlowOverride value={overridden}>
          {item ? <PullAcceptedReferral item={item} onDone={() => {}} /> : <p>Missing</p>}
        </WardFlowOverride>
      );
    }

    render(
      <ToastProvider>
        <WardFlowProvider initialNow={NOW_ANCHOR}>
          <Harness />
        </WardFlowProvider>
      </ToastProvider>,
    );

    const wardDesk: WardAccess = { role: "ward", scope: { kind: "ward", unitIds: [ACCEPTING_UNIT] } };
    act(() => {
      setWardFeatureFlagOnDevice("role-access", true);
      setWardAccess(wardDesk);
    });

    const status = screen.getByTestId("ward-pull-accepted-legal-status");
    const legalForm = screen.getByTestId("ward-pull-accepted-legal-form") as HTMLSelectElement;
    const observation = screen.getByTestId("ward-pull-accepted-observation");
    if (!within(status).queryByRole("radio", { checked: true }))
      fireEvent.click(within(status).getByRole("radio", { name: "Voluntary" }));
    if (legalForm.value === "") fireEvent.change(legalForm, { target: { value: "none" } });
    if (!within(observation).queryByRole("radio", { checked: true }))
      fireEvent.click(within(observation).getByRole("radio", { name: "General" }));

    await act(async () => {
      fireEvent.click(screen.getByTestId("ward-pull-accepted-confirm"));
    });

    const raiseEvent = dispatched.find((event) => event.type === "RAISE_REFERRAL");
    expect(raiseEvent).toBeDefined();
    expect((raiseEvent as { edId?: string }).edId).toBe(ORIGIN_ED);
    expect((raiseEvent as { actingUnitId?: string }).actingUnitId).toBe(ACCEPTING_UNIT);
    expect((raiseEvent as { acceptedUnitId?: string }).acceptedUnitId).toBe(ACCEPTING_UNIT);

    const places = wardPlaceLookup(serverState.units);
    expect(
      commandScopeRefusal(serverState, wardDesk, raiseEvent as unknown as Record<string, unknown>, {
        now: NOW_ANCHOR,
        places,
      }),
    ).toBeNull();
  });
});
