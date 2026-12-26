// P-611 (first set of audit fixes, D-496): a ward pulling a bed on its own board for someone in an ED
// used to name the bed on the referral only, so the person left the ED and coordinator lists with no
// movement. The board now opens the same Pull the bed sheet as Home. Synthetic data only.
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useEffect, type ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import { ToastProvider } from "@/components/wf/toast-provider";
import { acceptedReferralsAwaitingPull } from "@/components/ward-management/referrals/accepted-ward-referral";
import type { WardFlowEvent } from "@/components/ward-management/ward-flow-events";
import { WardFlowProvider, useWardFlow } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState, wardFlowReducer, type WardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { observationAt } from "@/components/ward-management/ward-observation";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { WardScreen } from "@/components/ward-management/ward/ward-screen";

import { FIXTURE_HISTORY } from "./helpers/ward-referral-history";

const UNIT = "scgh-adult-open";

const receive = (source: "ed_medical" | "community"): WardFlowEvent =>
  ({
    type: "RECEIVE_REFERRAL",
    role: source === "community" ? "community" : "ed",
    now: NOW_ANCHOR,
    ageBand: "Adult",
    destinations: [
      {
        kind: "psychiatric_ward",
        unitId: UNIT,
        sex: "Female",
        gender: "Female",
        secureBedNeeded: false,
        involuntaryBedNeeded: false,
        highAcuityNursingNeeded: false,
      },
    ],
    homeRegion: "Perth Metropolitan",
    suburb: { kind: "named", name: "Armadale" },
    source,
    urgency: 2,
    originSiteCode: "SCGH",
    transportNeeded: false,
    ...FIXTURE_HISTORY,
  }) as WardFlowEvent;

const accept = (referralId: string): WardFlowEvent =>
  ({
    type: "ACCEPT_REFERRAL",
    role: "ward",
    now: NOW_ANCHOR,
    referralId,
    destinationKind: "psychiatric_ward",
    unitId: UNIT,
    actingUnitId: UNIT,
  }) as WardFlowEvent;

/** The seed with one new ED referral to the ward. */
function received() {
  const seed = seedWardFlowState();
  const state = wardFlowReducer(seed, receive("ed_medical"));
  const known = new Set(seed.referrals.map((referral) => referral.id));
  const referral = state.referrals.find((candidate) => !known.has(candidate.id));
  expect(referral, "the ED referral was received").toBeDefined();
  return { state, referralId: referral!.id };
}

const toPull = (state: WardFlowState, referralId: string) =>
  acceptedReferralsAwaitingPull(state.referrals, state.units, state.movements).find(
    (item) => item.referral.id === referralId,
  );

function pullInto(referralId: string, bedNumber: number): WardFlowEvent {
  return {
    type: "RAISE_REFERRAL",
    role: "ward",
    now: NOW_ANCHOR,
    edId: "scgh-ed",
    referralId,
    acceptedUnitId: UNIT,
    actingUnitId: UNIT,
    pullBed: true,
    pullBedNumber: bedNumber,
    draft: {
      cohort: "Adult",
      security: "Open",
      sex: "Female",
      gender: "Female",
      highAcuity: false,
      observation: observationAt("general"),
      legalStatus: "Voluntary",
      legalFormCode: null,
      urgency: 2,
    },
  } as WardFlowEvent;
}

let latest: WardFlowState;
function Probe({ events }: { events: WardFlowEvent[] }) {
  const flow = useWardFlow();
  useEffect(() => {
    events.forEach((event) => flow.dispatch(event));
    // Once, on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    latest = flow as unknown as WardFlowState;
  });
  return null;
}

const cells = () => Array.from(document.querySelectorAll<HTMLElement>("[data-testid^='ward-board-bed-']"));

/** Picks the person up on the board, presses a bed that fits and confirms. */
function pressOnBoard(events: WardFlowEvent[], referralId: string) {
  render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <ToastProvider>
        <Probe events={events} />
        <WardScreen unitId={UNIT} />
      </ToastProvider>
    </WardFlowProvider>,
  );
  fireEvent.click(screen.getByTestId("ward-open-bed-board"));
  fireEvent.click(screen.getByTestId(`ward-board-pick-${referralId}`));
  const free = cells().find((cell) => /, Ready, [^,]+, fits$/.test(cell.getAttribute("aria-label") ?? ""))!;
  fireEvent.click(free);
  fireEvent.click(screen.getByTestId("ward-board-confirm-send"));
  return Number(free.dataset.testid!.replace("ward-board-bed-", ""));
}

describe("a pull from the ward's bed board keeps the person visible (P-611)", () => {
  it.each([
    ["accepted already", true],
    ["not answered yet", false],
  ])("opens the Pull the bed sheet for an ED referral %s, and needs an observation level", async (_label, accepted) => {
    const { referralId } = received();
    const bed = pressOnBoard(
      accepted ? [receive("ed_medical"), accept(referralId)] : [receive("ed_medical")],
      referralId,
    );

    const sheet = await screen.findByTestId("home-pull-accepted-sheet");
    const confirm = await within(sheet).findByTestId("ward-pull-accepted-confirm");
    // Nothing is pulled yet, and no bed is named: the person is still waiting on every list.
    expect(within(sheet).getByText(`Bed ${String(bed).padStart(2, "0")}`)).toBeVisible();
    expect(confirm).toHaveAttribute("aria-disabled", "true");
    expect(toPull(latest, referralId)).toBeDefined();

    fireEvent.click(within(sheet).getByRole("radio", { name: "Voluntary" }));
    fireEvent.change(within(sheet).getByRole("combobox", { name: /legal form/i }), { target: { value: "none" } });
    fireEvent.click(confirm);
    expect(latest.movements.some((movement) => movement.referralId === referralId)).toBe(false);

    fireEvent.click(within(sheet).getByRole("radio", { name: /general/i }));
    fireEvent.click(confirm);
    await waitFor(() =>
      expect(latest.movements.find((movement) => movement.referralId === referralId)).toMatchObject({
        stage: "pulled",
        originEdId: "scgh-ed",
        acceptedUnitId: UNIT,
        observation: { level: "general" },
      }),
    );
    expect(latest.admissions.find((admission) => admission.referralId === referralId)?.bedNumber).toBe(bed);
  });
});

describe("the numbered pull (RAISE_REFERRAL.pullBedNumber)", () => {
  it("takes the chosen bed, or refuses and starts nothing", () => {
    const { state, referralId } = received();
    const accepted = wardFlowReducer(state, accept(referralId));
    const refused = wardFlowReducer(accepted, pullInto(referralId, 999));
    expect(refused.movements).toBe(accepted.movements);
    expect(refused.referrals).toBe(accepted.referrals);
    expect(refused.rejections.length).toBe(accepted.rejections.length + 1);
    expect(toPull(refused, referralId)).toBeDefined();
  });

  it("names no bed when the movement itself is refused", () => {
    const { state, referralId } = received();
    const accepted = wardFlowReducer(state, accept(referralId));
    const events = Array.from({ length: 24 }, (_, index) => pullInto(referralId, index + 1));
    const event = events.find((candidate) => wardFlowReducer(accepted, candidate).movements !== accepted.movements);
    expect(event, "one bed can be pulled").toBeDefined();
    const broken = { ...event, draft: { ...(event as { draft: object }).draft, observation: undefined } };
    const refused = wardFlowReducer(accepted, broken as unknown as WardFlowEvent);
    expect(refused.referrals).toBe(accepted.referrals);
    expect(refused.movements).toBe(accepted.movements);
    expect(refused.rejections.length).toBe(accepted.rejections.length + 1);
  });

  it("is refused without the pull itself", () => {
    const { state, referralId } = received();
    const accepted = wardFlowReducer(state, accept(referralId));
    const next = wardFlowReducer(accepted, { ...pullInto(referralId, 1), pullBed: undefined } as WardFlowEvent);
    expect(next.movements).toBe(accepted.movements);
  });

  it("keeps someone listed whose bed was already named on the referral alone", () => {
    const { state, referralId } = received();
    const accepted = wardFlowReducer(state, accept(referralId));
    const held = Array.from({ length: 24 }, (_, index) => index + 1)
      .map((bedNumber) =>
        wardFlowReducer(accepted, {
          type: "HOLD_REFERRAL_BED",
          role: "ward",
          now: NOW_ANCHOR,
          referralId,
          unitId: UNIT,
          actingUnitId: UNIT,
          bedNumber,
        }),
      )
      .find((next) => next.referrals !== accepted.referrals);
    expect(held, "one bed can be named").toBeDefined();
    expect(toPull(held!, referralId)).toMatchObject({ unitId: UNIT, startsJourney: true });
  });
});
