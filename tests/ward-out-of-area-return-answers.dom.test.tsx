// R2-3-10 and R2-3-11 (26 Dec 2026): the Out of area row shows the home service's answer and a passed
// review day, and a return the home ward declined no longer reads as a bed being placed.
import { render, screen, within, fireEvent } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

const phone = vi.hoisted(() => ({ value: false }));
vi.mock("@/components/wf", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useIsPhone: () => phone.value,
}));
afterEach(() => {
  phone.value = false;
});

vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import { OutOfAreaBoard } from "@/components/ward-management/out-of-area/out-of-area-board";
import { reviewDayInstant, reviewDayPassed } from "@/components/ward-management/out-of-area/home-service-return";
import {
  homeWardDeclinedBy,
  returnStatus,
  showReturnWords,
} from "@/components/ward-management/out-of-area/out-of-area-model";
import { returnStepsDone } from "@/components/ward-management/out-of-area/out-of-area-return-tracker";
import { BLANK_REPAT_DRAFT } from "@/components/ward-management/out-of-area/out-of-area-model";
import { MINUTES_PER_DAY, dayOf } from "@/components/ward-management/ward-clock";
import { WardFlowOverride, WardFlowProvider, useWardFlow } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState, wardFlowReducer, type WardFlowState } from "@/components/ward-management/ward-flow-reducer";
import type { WardFlowEvent } from "@/components/ward-management/ward-flow-events";
import { outOfAreaLedger } from "@/components/ward-management/ward-referrals";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

import "./helpers/ward-test-travel-bands";

const seed = seedWardFlowState();
const person = outOfAreaLedger(seed.admissions, seed.units, NOW_ANCHOR).entries.find(
  (entry) => entry.admission.state === "occupied" && entry.admission.patientId,
)!;
const ID = person.admission.id;
const HOME = "ALB";

const run = (state: WardFlowState, events: WardFlowEvent[]) =>
  events.reduce((current, event) => {
    const next = wardFlowReducer(current, event);
    expect(next.rejections).toHaveLength(current.rejections.length);
    return next;
  }, state);

const asked = (nextReviewAt?: number): WardFlowEvent => ({
  type: "RECORD_HOME_SERVICE_RETURN",
  role: "coordinator",
  now: NOW_ANCHOR,
  admissionId: ID,
  step: "requested",
  homeHospital: HOME,
  ...(nextReviewAt === undefined ? {} : { nextReviewAt }),
});
const answered = (answer: "agreed" | "declined"): WardFlowEvent => ({
  type: "RECORD_HOME_SERVICE_RETURN",
  role: "coordinator",
  now: NOW_ANCHOR,
  admissionId: ID,
  step: "answered",
  answer,
  prerequisites: [],
});

function Swap({ state, children }: { state: WardFlowState; children: ReactNode }) {
  return <WardFlowOverride value={{ ...useWardFlow(), ...state }}>{children}</WardFlowOverride>;
}
const show = (state: WardFlowState) => {
  render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <Swap state={state}>
        <OutOfAreaBoard />
      </Swap>
    </WardFlowProvider>,
  );
  return screen.getByTestId(`ward-out-of-area-row-${ID}`);
};

/** An agreed return whose only ward asked, at the home hospital, has declined. */
function declinedReturn() {
  const agreed = run(seed, [
    {
      type: "RECORD_REPATRIATION",
      role: "coordinator",
      now: NOW_ANCHOR,
      admissionId: ID,
      homeHospital: HOME,
      receivingWardAgreed: true,
      mode: "road",
      cadNumber: "",
      transportLegalStatus: "involuntary",
    },
  ]);
  const homeWard = agreed.units.find((unit) => unit.siteCode === HOME)!;
  return {
    homeWard,
    agreed,
    declined: {
      ...agreed,
      movements: agreed.movements.map((movement) =>
        movement.sourceAdmissionId === ID
          ? { ...movement, declines: [{ unitId: homeWard.id, at: NOW_ANCHOR, reason: "no_bed" as never }] }
          : movement,
      ),
    } as WardFlowState,
  };
}

it("says the answer and the passed review day on the phone card too", () => {
  phone.value = true;
  render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <Swap state={run(seed, [asked(reviewDayInstant(NOW_ANCHOR, -2))])}>
        <OutOfAreaBoard />
      </Swap>
    </WardFlowProvider>,
  );
  expect(screen.queryByTestId("ward-out-of-area-table")).toBeNull();
  expect(screen.getAllByText("Home service asked").length).toBeGreaterThan(0);
  expect(screen.getAllByText("Review date passed 2 days ago").length).toBeGreaterThan(0);
});

describe("the home service's answer on the Out of area row", () => {
  it.each([
    [[asked()], "Home service asked"],
    [[asked(), answered("declined")], "Home service declined"],
    [[asked(), answered("agreed")], "Home service agreed"],
  ] as const)("reads %#", (events, words) => {
    const row = show(run(seed, [...events]));
    expect(row).toHaveTextContent(words);
    expect(row).not.toHaveTextContent("No plan");
  });

  it("says a passed review day on the row, and only once that day has ended", () => {
    const yesterday = reviewDayInstant(NOW_ANCHOR, -1);
    expect(show(run(seed, [asked(yesterday)]))).toHaveTextContent("Review date passed 1 day ago");
    const today = dayOf(NOW_ANCHOR) * MINUTES_PER_DAY;
    expect(reviewDayPassed({ nextReviewAt: today }, today + MINUTES_PER_DAY - 1)).toBe(false);
    expect(reviewDayPassed({ nextReviewAt: today }, today + MINUTES_PER_DAY)).toBe(true);
  });

  it("keeps the Return words for one answered person even when every row reads the same", () => {
    expect(showReturnWords([{ status: "home_declined" }])).toBe(true);
    expect(showReturnWords([{ status: "none" }, { status: "none" }])).toBe(false);
  });
});

describe("a return the home ward declined", () => {
  it("says so on the row and in the panel, with whose move it is", () => {
    const { declined, homeWard } = declinedReturn();
    const row = show(declined);
    expect(row).toHaveTextContent("Home ward declined");
    expect(row).toHaveTextContent(homeWard.name);
    expect(row).not.toHaveTextContent("bed to place");
    fireEvent.click(row);
    expect(screen.getByTestId("ward-out-of-area-subject-caveat")).toHaveTextContent(
      `Bed coordinator to ask another ward. ${homeWard.name} declined the return`,
    );
    const recorded = screen.getByTestId("ward-out-of-area-recorded");
    expect(recorded).toHaveTextContent(`Declined by ${homeWard.name}`);
    expect(within(recorded).getByRole("link", { name: "Open movement" })).toBeInTheDocument();
  });

  it("reads as agreed before the decline, and again once another ward is asked", () => {
    const { agreed, declined, homeWard } = declinedReturn();
    const record = agreed.repatriations!.find((row) => row.admissionId === ID)!;
    const journey = (state: WardFlowState) => state.movements.find((row) => row.sourceAdmissionId === ID)!;
    expect(homeWardDeclinedBy(record, journey(agreed), agreed.units)).toBeUndefined();
    expect(homeWardDeclinedBy(record, journey(declined), agreed.units)).toBe(homeWard.name);
    expect(
      homeWardDeclinedBy(record, { ...journey(declined), referredUnitIds: ["another"] }, agreed.units),
    ).toBeUndefined();
    expect(returnStatus(record, undefined, NOW_ANCHOR, { declinedBy: homeWard.name })).toBe("ward_declined");
    expect(returnStepsDone(BLANK_REPAT_DRAFT, record, journey(declined), homeWard.name)).toBe(1);
  });
});
