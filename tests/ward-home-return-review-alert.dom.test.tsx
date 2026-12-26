// R2-3-8 (26 Dec 2026): a home service review day that has ended puts one row in the coordinator's
// Alerts, opens that person's return step even while the Out of area list is empty (D-193), and
// clears when an answer or a new review day is recorded.
import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import {
  admissionIdOfInboxId,
  alertActionFor,
  alertKindLabel,
  isQueueItem,
  type AlertSubject,
} from "@/components/ward-management/alerts/alerts-model";
import {
  homeReturnReviewsPassed,
  homeServiceReturnHref,
  reviewDayInstant,
} from "@/components/ward-management/out-of-area/home-service-return";
import { OutOfAreaBoard } from "@/components/ward-management/out-of-area/out-of-area-board";
import { recordIdFromAddress } from "@/components/ward-management/shell/ward-record-address";
import {
  activeActNowItems,
  activeTaskItems,
  homeReturnReviewInboxItems,
  inboxItemsForRole,
} from "@/components/ward-management/ward-act-now-items";
import { alertsNowFigures } from "@/components/ward-management/ward-alerts-figures";
import { MINUTES_PER_DAY } from "@/components/ward-management/ward-clock";
import type { WardFlowEvent } from "@/components/ward-management/ward-flow-events";
import { WardFlowOverride, WardFlowProvider, useWardFlow } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState, wardFlowReducer, type WardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

const ADMISSION = "AD-RPHS-18";
const REVIEW = reviewDayInstant(NOW_ANCHOR, 1);
const DAY_ENDS = REVIEW + MINUTES_PER_DAY;
const ROW = `home-return-review-${ADMISSION}`;

type ReturnEvent = Extract<WardFlowEvent, { type: "RECORD_HOME_SERVICE_RETURN" }>;
const step = (state: WardFlowState, rest: Partial<ReturnEvent>) => {
  const next = wardFlowReducer(state, {
    type: "RECORD_HOME_SERVICE_RETURN",
    role: "coordinator",
    now: NOW_ANCHOR,
    admissionId: ADMISSION,
    step: "answered",
    ...rest,
  } as ReturnEvent);
  expect(next.rejections).toHaveLength(state.rejections.length);
  return next;
};
const asked = () => step(seedWardFlowState(), { step: "requested", homeHospital: "BUN", nextReviewAt: REVIEW });
const rows = (state: WardFlowState, now: number) => homeReturnReviewInboxItems(state, now);

describe("a passed home service review day", () => {
  it("raises one amber row only after that day has ended", () => {
    const state = asked();
    expect(rows(state, REVIEW)).toHaveLength(0);
    expect(rows(state, DAY_ENDS - 1)).toHaveLength(0);
    const [row, ...others] = rows(state, DAY_ENDS);
    expect(others).toHaveLength(0);
    expect(row).toMatchObject({ id: ROW, tone: "warning", owner: "Bed coordinator", since: DAY_ENDS });
    expect(row!.detail).toContain("Review date passed 1 day ago");
  });

  it("counts once as waiting on the shared list, for the coordinator alone, and never as act now", () => {
    const state = asked();
    const before = activeTaskItems({ ...state, homeServiceReturns: [] }, DAY_ENDS);
    const after = activeTaskItems(state, DAY_ENDS);
    expect(after.length).toBe(before.length + 1);
    expect(alertsNowFigures(after, 0).waiting).toBe(alertsNowFigures(before, 0).waiting + 1);
    expect(activeActNowItems(state, DAY_ENDS).some((item) => item.id === ROW)).toBe(false);
    const wards = state.units.map((unit) => unit.name);
    expect(inboxItemsForRole(after, "coordinator", wards).some((item) => item.id === ROW)).toBe(true);
    for (const role of ["bed_manager", "ward", "ed", "officer", "community"] as const) {
      expect(inboxItemsForRole(after, role, wards).some((item) => item.id === ROW)).toBe(false);
    }
  });

  it("is a queue row about the person, with a link to their return plan", () => {
    const [row] = rows(asked(), DAY_ENDS);
    expect(isQueueItem(row!)).toBe(true);
    expect(admissionIdOfInboxId(row!.id)).toBe(ADMISSION);
    expect(alertKindLabel(row!.id)).toBe("Return review date passed");
    const action = alertActionFor(row!, {} as AlertSubject);
    expect(action).toEqual({ kind: "link", label: "Open return plan", href: homeServiceReturnHref(ADMISSION) });
    const code = new URL(row!.href!, "https://example.test").searchParams.get("admissionId")!;
    expect(code).not.toContain(ADMISSION);
    expect(recordIdFromAddress(code)).toBe(ADMISSION);
  });

  it.each(["agreed", "declined", "not_yet_agreed"] as const)("clears when the answer is %s", (answer) => {
    const answered = step(asked(), { now: DAY_ENDS + 5, answer, prerequisites: [] });
    expect(rows(answered, DAY_ENDS + 5)).toHaveLength(0);
    expect(rows(answered, DAY_ENDS + 30 * MINUTES_PER_DAY)).toHaveLength(0);
  });

  it("clears on a new review day and comes back when that one ends", () => {
    const later = reviewDayInstant(DAY_ENDS, 2);
    const moved = step(asked(), {
      now: DAY_ENDS,
      answer: "not_yet_agreed",
      prerequisites: [],
      nextReviewAt: later,
    });
    expect(rows(moved, DAY_ENDS)).toHaveLength(0);
    expect(rows(moved, later + MINUTES_PER_DAY)).toHaveLength(1);
  });

  it("keeps a day still to come when the home service has not yet agreed, but not once it has decided", () => {
    expect(rows(step(asked(), { answer: "not_yet_agreed", prerequisites: [] }), DAY_ENDS)).toHaveLength(1);
    expect(rows(step(asked(), { answer: "agreed", prerequisites: [] }), DAY_ENDS)).toHaveLength(0);
  });

  it("leaves the list when the stay ends", () => {
    const state = asked();
    expect(
      homeReturnReviewsPassed(state.homeServiceReturns, [{ id: ADMISSION, state: "departed" }], DAY_ENDS),
    ).toHaveLength(0);
  });

  it("can be acknowledged and snoozed like the other rows", () => {
    const acknowledged = wardFlowReducer(asked(), {
      type: "ACKNOWLEDGE_INBOX_ITEM",
      role: "coordinator",
      now: DAY_ENDS,
      inboxItemId: ROW,
    });
    expect(acknowledged.inboxAcknowledgements[ROW]).toHaveLength(1);
  });
});

function Shown({ state, children }: { state: WardFlowState; children: ReactNode }) {
  return <WardFlowOverride value={{ ...useWardFlow(), ...state }}>{children}</WardFlowOverride>;
}

describe("the alert's link", () => {
  it("opens the person's home service step while the list itself holds nobody", async () => {
    const state = asked();
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <Shown state={state}>
          <OutOfAreaBoard openAdmissionId={ADMISSION} />
        </Shown>
      </WardFlowProvider>,
    );
    expect(screen.getByTestId("ward-out-of-area-empty")).toBeInTheDocument();
    expect(await screen.findByTestId("ward-home-service-return")).toHaveTextContent("Return requested");
    expect(screen.getByRole("button", { name: "Record home service answer" })).toBeInTheDocument();
  });
});
