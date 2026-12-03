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
import {
  WardShellAuthorityProvider,
  WardShellPublicProvider,
} from "@/components/ward-management/shell/ward-shell-public-context";
import { wardPlaceLookup } from "@/components/ward-management/ward-access-places";
import { commandScopeRefusal } from "@/components/ward-management/ward-access-state";
import type { WardFlowEvent } from "@/components/ward-management/ward-flow-events";
import { WardFlowOverride, WardFlowProvider, useWardFlow } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState, wardFlowReducer, type WardFlowState } from "@/components/ward-management/ward-flow-reducer";
import type { Referral, ReferralAddressing } from "@/components/ward-management/ward-model";
import { GENERAL_OBSERVATION } from "@/components/ward-management/ward-observation";
import { OUTSIDE_PLACE } from "@/components/ward-management/ward-permit-place-rules";
import type { WardAccess } from "@/components/ward-management/ward-role-access";
import type { WardCommandDispatch } from "@/components/ward-management/ward-shared-client";
import { NOW_ANCHOR, siteByCode } from "@/components/ward-management/ward-sites";
import { ToastProvider } from "@/components/wf";

const ACCEPTING_UNIT = "scgh-adult-open"; // North Metro
const OTHER_UNIT = "fsh-adult-secure"; // South Metro
const ORIGIN_SITE = "RPH"; // East Metro (cross-service from SCGH)
const ORIGIN_ED = siteByCode(ORIGIN_SITE)!.emergencyDepartment!.id; // rph-ed
const WRONG_ED = siteByCode("FSH")!.emergencyDepartment!.id; // fsh-ed
const SCGH_ED = siteByCode("SCGH")!.emergencyDepartment!.id;
const acceptingWard: WardAccess = { role: "ward", scope: { kind: "ward", unitIds: [ACCEPTING_UNIT] } };
const northCoordinator: WardAccess = { role: "coordinator", scope: { kind: "service", service: "North Metro" } };
const eastCoordinator: WardAccess = { role: "coordinator", scope: { kind: "service", service: "East Metro" } };
const statewideCoordinator: WardAccess = { role: "coordinator", scope: { kind: "statewide" } };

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

describe("accepted ED referrals keep the source-ED place boundary", () => {
  const base = seedWardFlowState();
  const places = wardPlaceLookup(base.units);
  const options = { now: NOW_ANCHOR, places };
  const otherWard: WardAccess = { role: "ward", scope: { kind: "ward", unitIds: [OTHER_UNIT] } };
  const southCoordinator: WardAccess = { role: "coordinator", scope: { kind: "service", service: "South Metro" } };

  it("refuses new ED and ambulance journeys from a source ED outside the accepting ward desk's place", () => {
    for (const source of ["ed_medical", "ambulance"] as const) {
      const referral = makeReferral(base, { id: `REF-H1-${source}`, source });
      const state: WardFlowState = { ...base, referrals: [...base.referrals, referral] };
      const command = makePullCommand(referral.id);

      expect(commandScopeRefusal(state, acceptingWard, command, options)).toBe(OUTSIDE_PLACE);
      expect(commandScopeRefusal(state, acceptingWard, { ...command, pullBed: undefined }, options)).toBe(
        OUTSIDE_PLACE,
      );
    }
  });

  it("requires coverage of the source ED as well as the accepting ward, and keeps statewide access", () => {
    const referral = makeReferral(base, { id: "REF-H1-CROSS-SERVICE" });
    const state: WardFlowState = { ...base, referrals: [...base.referrals, referral] };
    const command = makePullCommand(referral.id, { role: "coordinator", actingUnitId: undefined });

    expect(commandScopeRefusal(state, northCoordinator, command, options)).toBe(OUTSIDE_PLACE);
    expect(commandScopeRefusal(state, eastCoordinator, command, options)).toBe(OUTSIDE_PLACE);
    expect(commandScopeRefusal(state, southCoordinator, command, options)).toBe(OUTSIDE_PLACE);
    expect(commandScopeRefusal(state, statewideCoordinator, command, options)).toBeNull();

    const next = wardFlowReducer(state, { ...command, now: NOW_ANCHOR } as unknown as WardFlowEvent);
    expect(next.rejections.length).toBe(state.rejections.length);
    expect(next.movements.find((m) => m.referralId === referral.id)).toMatchObject({
      originEdId: ORIGIN_ED,
      acceptedUnitId: ACCEPTING_UNIT,
      stage: "pulled",
    });

    const localReferral = makeReferral(base, { originSiteCode: "SCGH" });
    const localState = { ...base, referrals: [...base.referrals, localReferral] };
    expect(
      commandScopeRefusal(
        localState,
        northCoordinator,
        makePullCommand(localReferral.id, { role: "coordinator", actingUnitId: undefined, edId: SCGH_ED }),
        options,
      ),
    ).toBeNull();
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

function renderPull(
  access: WardAccess,
  overrides: Partial<Referral> = {},
  { linked = false, refuseFirst = false } = {},
) {
  const seed = seedWardFlowState();
  const referral = makeReferral(seed, overrides);
  const serverState: WardFlowState = { ...seed, referrals: [...seed.referrals, referral] };
  const item = acceptedReferralsAwaitingPull(serverState.referrals, seed.units, seed.movements).find(
    (entry) => entry.referral.id === referral.id,
  );
  expect(item).toBeDefined();
  const board = linked
    ? wardFlowReducer(serverState, {
        ...makePullCommand(referral.id, { role: "coordinator", actingUnitId: undefined, pullBed: undefined }),
        now: NOW_ANCHOR,
      } as unknown as WardFlowEvent)
    : serverState;
  const movementId = linked ? board.movements.find((movement) => movement.referralId === referral.id)?.id : undefined;
  if (linked) expect(movementId).toBeDefined();
  const dispatch = vi.fn<WardCommandDispatch>();
  if (refuseFirst) dispatch.mockReturnValueOnce({ commandId: "synthetic-refusal", status: "refused" });
  const places = wardPlaceLookup(seed.units);

  function Harness({ desk }: { desk: WardAccess }) {
    const flow = useWardFlow();
    return (
      <WardShellAuthorityProvider access={desk}>
        <WardShellPublicProvider value={{ places, placeLabel: "Desk", now: NOW_ANCHOR }}>
          <WardFlowOverride
            value={{
              ...flow,
              referrals: board.referrals,
              movements: board.movements,
              dispatch,
              shared: { enabled: true, status: "ready", error: null },
            }}
          >
            <PullAcceptedReferral item={{ ...item!, movementId }} onDone={() => {}} />
          </WardFlowOverride>
        </WardShellPublicProvider>
      </WardShellAuthorityProvider>
    );
  }

  const page = (desk: WardAccess) => (
    <ToastProvider>
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <Harness desk={desk} />
      </WardFlowProvider>
    </ToastProvider>
  );
  const view = render(page(access));
  return { dispatch, serverState, places, movementId, changeDesk: (desk: WardAccess) => view.rerender(page(desk)) };
}

async function submitPull() {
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
}

describe("Pull the bed checks the source-ED place before starting a movement", () => {
  afterEach(() => {
    cleanup();
    window.sessionStorage.clear();
  });

  it.each([acceptingWard, northCoordinator, eastCoordinator])(
    "shows coordinator guidance without both places in scope",
    (desk) => {
      const { dispatch } = renderPull(desk);
      expect(screen.getByTestId("ward-pull-accepted-origin-scope")).toHaveTextContent(
        /coordinator who covers the source ED/,
      );
      expect(screen.queryByTestId("ward-pull-accepted-confirm")).not.toBeInTheDocument();
      expect(screen.queryByTestId("ward-pull-accepted-start-only")).not.toBeInTheDocument();
      expect(dispatch).not.toHaveBeenCalled();
    },
  );

  it.each([
    ["the coordinator covering the source ED", northCoordinator, "SCGH", SCGH_ED],
    ["the statewide coordinator", statewideCoordinator, ORIGIN_SITE, ORIGIN_ED],
  ] as const)(
    "starts the accepted movement for %s with the correct origin ED",
    async (_label, desk, originSiteCode, edId) => {
      const { dispatch, serverState, places } = renderPull(desk, { originSiteCode });
      await submitPull();
      expect(dispatch).toHaveBeenCalledOnce();
      const event = dispatch.mock.calls[0][0];
      expect(event).toMatchObject({ type: "RAISE_REFERRAL", edId, acceptedUnitId: ACCEPTING_UNIT });
      expect(
        commandScopeRefusal(serverState, desk, event as unknown as Record<string, unknown>, {
          now: NOW_ANCHOR,
          places,
        }),
      ).toBeNull();
    },
  );

  it("withdraws both actions when the desk loses source-ED scope after a pull refusal", async () => {
    const { dispatch, changeDesk } = renderPull(statewideCoordinator, {}, { refuseFirst: true });
    await submitPull();
    const fallback = screen.getByTestId("ward-pull-accepted-start-only");
    changeDesk(northCoordinator);
    expect(screen.getByTestId("ward-pull-accepted-origin-scope")).toBeInTheDocument();
    expect(screen.queryByTestId("ward-pull-accepted-confirm")).not.toBeInTheDocument();
    expect(fallback).not.toBeInTheDocument();
    fireEvent.click(fallback);
    expect(dispatch).toHaveBeenCalledOnce();
  });

  it("pulls a linked movement without starting a new ED journey", async () => {
    const { dispatch, movementId } = renderPull(acceptingWard, {}, { linked: true });
    expect(screen.queryByTestId("ward-pull-accepted-origin-scope")).not.toBeInTheDocument();
    expect(screen.getByTestId("ward-pull-accepted-recorded")).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getByTestId("ward-pull-accepted-confirm"));
    });
    expect(dispatch).toHaveBeenCalledOnce();
    expect(dispatch.mock.calls[0][0]).toMatchObject({ type: "PULL_PATIENT", movementId, unitId: ACCEPTING_UNIT });
  });

  it("starts a community movement from the accepting ward without naming an ED", async () => {
    const { dispatch, serverState, places } = renderPull(acceptingWard, {
      source: "community",
      sendingTeamName: "Midland Community Team",
    });
    await submitPull();
    expect(dispatch).toHaveBeenCalledOnce();
    const event = dispatch.mock.calls[0][0];
    expect(event).toMatchObject({ type: "RAISE_REFERRAL", actingUnitId: ACCEPTING_UNIT });
    expect(event).not.toHaveProperty("edId");
    expect(
      commandScopeRefusal(serverState, acceptingWard, event as unknown as Record<string, unknown>, {
        now: NOW_ANCHOR,
        places,
      }),
    ).toBeNull();
  });
});
