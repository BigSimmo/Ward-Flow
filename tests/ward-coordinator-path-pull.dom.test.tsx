import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { useEffect, useState, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { push } = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("@/components/ward-management/referrals/accepted-ward-referral", async (load) => {
  const actual = await load<typeof import("@/components/ward-management/referrals/accepted-ward-referral")>();
  return { ...actual, acceptedReferralsAwaitingPull: vi.fn(actual.acceptedReferralsAwaitingPull) };
});
vi.mock("next/navigation", async (load) => ({
  ...(await load<typeof import("next/navigation")>()),
  usePathname: () => "/bedchart",
  useRouter: () => ({ push, replace: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

// jsdom has no App Router context for next/link.
vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import { AlertsScreen } from "@/components/ward-management/alerts/alerts-screen";
import { CoordinatorScreen } from "@/components/ward-management/coordinator/coordinator-screen";
import { bedAgreedPullInboxItems } from "@/components/ward-management/ward-act-now-items";
import { PullAcceptedReferral } from "@/components/ward-management/referrals/pull-accepted-referral";
import { acceptedReferralsAwaitingPull } from "@/components/ward-management/referrals/accepted-ward-referral";
import {
  WardFlowClockContext,
  WardFlowOverride,
  WardFlowProvider,
  useWardFlow,
} from "@/components/ward-management/ward-flow-provider";
import { formatInstant } from "@/components/ward-management/ward-clock";
import { boundedBedAvailability } from "@/components/ward-management/ward-ready-beds";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { ToastProvider } from "@/components/wf";
import { unitHref } from "@/components/ward-management/shell/ward-facade";

/**
 * WS-02 and WS-03 (workflow speed audit, 26 Oct 2026): after a ward accepts, the coordinator pulls
 * the bed in one step from the details already recorded. Synthetic seed data only.
 */
let current: ReturnType<typeof useWardFlow> | undefined;
function Capture() {
  const flow = useWardFlow();
  useEffect(() => {
    current = flow;
  });
  return null;
}

/** Clinical sitting 26 Dec 2026, Q16: one accepted list, longest first, so Home folds more of it. */
function showEveryAccepted() {
  const more = within(screen.getByTestId("home-accepted-group")).queryByRole("button", { name: /^Show all/u });
  if (more) fireEvent.click(more);
}

function PullFirst() {
  const value = useWardFlow();
  // Held from the first render, as Home and the Referrals board hold the row they opened: the
  // referral leaves the awaiting list as soon as its journey starts, before the bed is pulled.
  const [item] = useState(() =>
    acceptedReferralsAwaitingPull(value.referrals, value.units, value.movements).find((entry) => entry.startsJourney),
  );
  return item ? <PullAcceptedReferral item={item} onDone={() => {}} /> : <p>Nothing to pull</p>;
}

function renderWithAcceptedReferral() {
  render(
    <ToastProvider>
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <Capture />
        <PullFirst />
      </WardFlowProvider>
    </ToastProvider>,
  );
  // The seed holds a community referral a ward has accepted with no bed pulled (D-76).
  const first = acceptedReferralsAwaitingPull(current!.referrals, current!.units, current!.movements).find(
    (entry) => entry.startsJourney,
  );
  expect(first).toBeDefined();
  const unit = current!.units.find((candidate) => candidate.id === first!.unitId)!;
  expect(boundedBedAvailability(unit).available).toBeGreaterThan(0);
  return { referral: first!.referral, unitId: first!.unitId, unitName: first!.unitName };
}

describe("Pull the bed in one step", () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    current = undefined;
  });

  it("asks only what is not recorded, then one tap starts the journey and pulls the bed at the ward that accepted", async () => {
    const { referral, unitId, unitName } = renderWithAcceptedReferral();
    const form = screen.getByTestId(`ward-pull-accepted-${referral.id}`);
    expect(form).toBeInTheDocument();
    // The person the bed is for, surname first (D-83), as the form names them.
    const name = (form.getAttribute("aria-label") ?? "").replace(/^Pull the bed for /u, "");
    expect(name).toMatch(/^[^,]+, \S/u);
    const status = screen.getByTestId("ward-pull-accepted-legal-status");
    const legalForm = screen.getByTestId("ward-pull-accepted-legal-form") as HTMLSelectElement;
    const observation = screen.getByTestId("ward-pull-accepted-observation");
    // Answer whatever the records left open. Recorded answers are kept as they are (D-188: a fact
    // the record does not hold has nothing chosen).
    if (!within(status).queryByRole("radio", { checked: true }))
      fireEvent.click(within(status).getByRole("radio", { name: "Voluntary" }));
    if (legalForm.value === "") fireEvent.change(legalForm, { target: { value: "none" } });
    if (!within(observation).queryByRole("radio", { checked: true }))
      fireEvent.click(within(observation).getByRole("radio", { name: "General" }));
    await act(async () => {
      fireEvent.click(screen.getByTestId("ward-pull-accepted-confirm"));
    });
    // WT-08: one tap starts the journey and keeps the bed. There is no second Confirm pull step.
    const journey = current!.movements.find((movement) => movement.referralId === referral.id);
    expect(screen.getByTestId("ward-pull-accepted-status")).toBeEmptyDOMElement();
    expect(current!.rejections.map((rejection) => rejection.reason)).toEqual([]);
    expect(journey).toBeDefined();
    expect(journey!.acceptedUnitId).toBe(unitId);
    expect(journey!.stage).toBe("pulled");
    // Pop-ups build (toast, round 2): the save confirmation names who the bed was pulled for.
    expect(await screen.findByText(`Bed pulled at ${unitName} for ${name}`)).toBeInTheDocument();
    expect(acceptedReferralsAwaitingPull(current!.referrals, current!.units, current!.movements)).not.toContainEqual(
      expect.objectContaining({ referral: expect.objectContaining({ id: referral.id }) }),
    );
  });

  it("does nothing until every answer is given, and says what is missing", async () => {
    const { referral } = renderWithAcceptedReferral();
    // The seed's referral records no observation level, so nothing is chosen (D-188).
    expect(
      within(screen.getByTestId("ward-pull-accepted-observation")).queryByRole("radio", { checked: true }),
    ).toBeNull();
    fireEvent.click(
      within(screen.getByTestId("ward-pull-accepted-legal-status")).getByRole("radio", { name: "Voluntary" }),
    );
    fireEvent.change(screen.getByTestId("ward-pull-accepted-legal-form"), { target: { value: "none" } });
    expect(screen.getByTestId("ward-pull-accepted-confirm")).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByText("Choose observation level", { selector: "[id$='-why']" })).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getByTestId("ward-pull-accepted-confirm"));
    });
    expect(current!.movements.some((movement) => movement.referralId === referral.id)).toBe(false);
  });
});

describe("Pull the bed: form and status that do not fit (finding 78)", () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    current = undefined;
  });

  it("warns when the form does not fit the legal status, and never blocks the pull", () => {
    renderWithAcceptedReferral();
    const status = screen.getByTestId("ward-pull-accepted-legal-status");
    const legalForm = screen.getByTestId("ward-pull-accepted-legal-form");
    fireEvent.click(
      within(screen.getByTestId("ward-pull-accepted-observation")).getByRole("radio", { name: "General" }),
    );
    fireEvent.click(within(status).getByRole("radio", { name: "Voluntary" }));
    fireEvent.change(legalForm, { target: { value: "1A" } });
    expect(screen.getByTestId("ward-pull-accepted-form-mismatch")).toHaveTextContent(
      "Check the legal form: Form 1A is chosen, but the legal status is Voluntary. You can still pull the bed.",
    );
    expect(screen.getByTestId("ward-pull-accepted-confirm")).not.toHaveAttribute("aria-disabled", "true");
    fireEvent.click(within(status).getByRole("radio", { name: "Involuntary inpatient" }));
    fireEvent.change(legalForm, { target: { value: "none" } });
    expect(screen.getByTestId("ward-pull-accepted-form-mismatch")).toHaveTextContent(
      "no form is chosen, but the legal status is Involuntary inpatient.",
    );
    fireEvent.change(legalForm, { target: { value: "6A" } });
    expect(screen.queryByTestId("ward-pull-accepted-form-mismatch")).toBeNull();
  });
});

describe("Home: Act now and Referrals to decide (WS-02, WS-04)", () => {
  const accepted = vi.mocked(acceptedReferralsAwaitingPull);
  const readAccepted = accepted.getMockImplementation()!;
  beforeEach(() => window.sessionStorage.clear());
  afterEach(() => {
    accepted.mockImplementation(readAccepted);
  });

  it("puts an accepted referral with no bed pulled in Act now, with Pull the bed opening the one-step sheet", async () => {
    render(
      <ToastProvider>
        <WardFlowProvider initialNow={NOW_ANCHOR}>
          <Capture />
          <CoordinatorScreen />
        </WardFlowProvider>
      </ToastProvider>,
    );
    const first = acceptedReferralsAwaitingPull(current!.referrals, current!.units, current!.movements).find(
      (entry) => entry.startsJourney,
    );
    showEveryAccepted();
    const rows = screen.getByTestId("home-accepted-to-pull");
    const row = rows.querySelector(`[data-referral-id="${first!.referral.id}"]`) as HTMLElement;
    // V1-1 (D-436 item 2): the group header carries the tag once; the row's open control still says it.
    expect(within(screen.getByTestId("home-accepted-group")).getByRole("heading")).toHaveTextContent(
      "Accepted, bed not pulled",
    );
    expect(within(row).getByRole("button", { name: /Accepted, bed not pulled/u })).toBeInTheDocument();
    // The site code may be spelt out on first use ("FSH (Fiona Stanley Hospital) Adult Secure").
    expect(row).toHaveTextContent(`${first!.unitName.split(" ").slice(1).join(" ")} · from`);
    // The row's title and its Pull the bed button both open the sheet.
    const pull = within(row)
      .getAllByRole("button", { name: /^Pull the bed for / })
      .at(-1)!;
    expect(pull).toHaveTextContent("Pull the bed");
    expect(pull).toHaveAttribute("data-placement-action");
    fireEvent.click(pull);
    const sheet = await screen.findByTestId(`ward-pull-accepted-${first!.referral.id}`);
    expect(sheet).toBeInTheDocument();
    // Audit 1 Nov 2026: Pull the bed is a placement decision, so it keeps the 48px phone and touch
    // size the kit gives `data-placement-action`. Item 17 (30 Nov 2026 rulings, P2): it sits in the
    // sheet's pinned foot, submitting the form by its id.
    const confirm = within(screen.getByTestId("home-pull-accepted-foot")).getByTestId("ward-pull-accepted-confirm");
    expect(confirm).toHaveAttribute("data-placement-action");
    expect(confirm).toHaveAttribute("form", sheet.id);
  });

  it("shows the recorded pull's Undo deadline when the save clock leads the form", async () => {
    let setClock: (now: number) => void = () => {};
    function PullClockHarness() {
      const flow = useWardFlow();
      const [clock, setShownClock] = useState(NOW_ANCHOR);
      useEffect(() => {
        setClock = setShownClock;
      }, []);
      return (
        <WardFlowClockContext.Provider value={clock}>
          <WardFlowOverride
            value={{
              ...flow,
              dispatch: (event) =>
                flow.dispatch(
                  event.type === "RAISE_REFERRAL" && event.pullBed ? { ...event, now: event.now + 1 } : event,
                ),
            }}
          >
            <Capture />
            <CoordinatorScreen />
          </WardFlowOverride>
        </WardFlowClockContext.Provider>
      );
    }
    render(
      <ToastProvider>
        <WardFlowProvider initialNow={NOW_ANCHOR}>
          <PullClockHarness />
        </WardFlowProvider>
      </ToastProvider>,
    );
    const entry = readAccepted(current!.referrals, current!.units, current!.movements).find(
      (candidate) => candidate.startsJourney,
    )!;
    showEveryAccepted();
    const list = screen.getByTestId("home-accepted-to-pull");
    const row = list.querySelector<HTMLElement>(`[data-referral-id="${entry.referral.id}"]`)!;
    fireEvent.click(
      within(row)
        .getAllByRole("button", { name: /^Pull the bed for / })
        .at(-1)!,
    );
    await screen.findByTestId(`ward-pull-accepted-${entry.referral.id}`);
    const status = screen.getByTestId("ward-pull-accepted-legal-status");
    const form = screen.getByTestId("ward-pull-accepted-legal-form") as HTMLSelectElement;
    const observation = screen.getByTestId("ward-pull-accepted-observation");
    if (!within(status).queryByRole("radio", { checked: true }))
      fireEvent.click(within(status).getByRole("radio", { name: "Voluntary" }));
    if (form.value === "") fireEvent.change(form, { target: { value: "none" } });
    if (!within(observation).queryByRole("radio", { checked: true }))
      fireEvent.click(within(observation).getByRole("radio", { name: "General" }));
    await act(async () => fireEvent.click(screen.getByTestId("ward-pull-accepted-confirm")));
    expect(
      current!.movements.find((movement) => movement.referralId === entry.referral.id)?.stageChanges.at(-1),
    ).toMatchObject({
      at: NOW_ANCHOR + 1,
      to: "pulled",
    });

    const deadline = NOW_ANCHOR + 6;
    // D-446 (Josh, 14 Dec 2026): the kept row leaves the "Accepted, bed not pulled" group, drawn after it.
    const kept = () => document.querySelector(`[data-pulled-referral-id="${entry.referral.id}"]`);
    expect(screen.getByTestId("home-accepted-group")).not.toContainElement(kept() as HTMLElement);
    expect(kept()).toHaveTextContent(formatInstant(deadline));
    act(() => setClock(deadline));
    expect(kept()).toBeInTheDocument();
    act(() => setClock(deadline + 1));
    expect(kept()).not.toBeInTheDocument();
  });

  it("opens the pull sheet from the row for both a fresh acceptance and a released pull", async () => {
    // Isolate the one-step entries so this exercises the hero when it starts with that route.
    accepted.mockImplementation((...args) => readAccepted(...args).filter((entry) => entry.startsJourney));
    render(
      <ToastProvider>
        <WardFlowProvider initialNow={NOW_ANCHOR}>
          <Capture />
          <CoordinatorScreen />
        </WardFlowProvider>
      </ToastProvider>,
    );
    const next = () => acceptedReferralsAwaitingPull(current!.referrals, current!.units, current!.movements)[0]!;
    const item = next();
    expect(item.startsJourney).toBe(true);
    expect(item.movementId).toBeUndefined();
    // D-446 (Josh, 14 Dec 2026): the hero's Open next opens Act now items before a bed pull, so the
    // seed's Act now alerts come first; the pull sheet opens from the accepted row's own button.
    const clickHero = () => {
      showEveryAccepted();
      const row = screen.getByTestId("home-accepted-to-pull").querySelector(`[data-referral-id="${item.referral.id}"]`);
      fireEvent.click(
        within(row as HTMLElement)
          .getAllByRole("button", { name: /^Pull the bed for / })
          .at(-1)!,
      );
    };
    clickHero();
    await screen.findByTestId(`ward-pull-accepted-${item.referral.id}`);
    const status = screen.getByTestId("ward-pull-accepted-legal-status");
    const legalForm = screen.getByTestId("ward-pull-accepted-legal-form") as HTMLSelectElement;
    const observation = screen.getByTestId("ward-pull-accepted-observation");
    if (!within(status).queryByRole("radio", { checked: true }))
      fireEvent.click(within(status).getByRole("radio", { name: "Voluntary" }));
    if (legalForm.value === "") fireEvent.change(legalForm, { target: { value: "none" } });
    if (!within(observation).queryByRole("radio", { checked: true }))
      fireEvent.click(within(observation).getByRole("radio", { name: "General" }));
    await act(async () => fireEvent.click(screen.getByTestId("ward-pull-accepted-confirm")));
    const movement = current!.movements.find((entry) => entry.referralId === item.referral.id)!;
    expect(movement.stage).toBe("pulled");

    act(() => {
      current!.dispatch({
        type: "RELEASE_PULL",
        role: "coordinator",
        now: NOW_ANCHOR,
        movementId: movement.id,
        reason: "ward_withdrew_the_bed",
      });
    });
    expect(next()).toMatchObject({ movementId: movement.id });
    clickHero();
    const reopened = await screen.findByTestId(`ward-pull-accepted-${item.referral.id}`);
    expect(reopened).toBeVisible();
    expect(within(reopened).queryByTestId("ward-pull-accepted-legal-status")).toBeNull();
  });

  it("keeps a referral that cannot start a journey here routed to its ward board, and the hero opens Act now first", () => {
    push.mockClear();
    render(
      <ToastProvider>
        <WardFlowProvider initialNow={NOW_ANCHOR}>
          <Capture />
          <CoordinatorScreen />
        </WardFlowProvider>
      </ToastProvider>,
    );
    // D-446 (Josh, 14 Dec 2026): the hero names the first Act now row, not the first bed to pull.
    const button = screen.getByTestId("home-next-action");
    expect(button).not.toHaveAccessibleName("Open next: Open bed board");
    fireEvent.click(button);
    expect(push).not.toHaveBeenCalled();
    expect(screen.queryByTestId("home-pull-accepted-sheet")).toBeNull();
    // The accepted row of a referral that cannot start a journey still links to its ward board.
    const entry = readAccepted(current!.referrals, current!.units, current!.movements).find(
      (candidate) => !candidate.startsJourney,
    )!;
    showEveryAccepted();
    const row = screen.getByTestId("home-accepted-to-pull").querySelector(`[data-referral-id="${entry.referral.id}"]`);
    expect(
      within(row as HTMLElement)
        .getAllByRole("link", { name: /^Open ward to pull for / })
        .at(-1),
    ).toHaveAttribute("href", `${unitHref(entry.unitId)}?tab=board`);
  });

  // Q111 (Josh, 1 Nov 2026): Alerts lists the same rows as Home. Clinical sitting 26 Dec 2026, Q16: in
  // their own neutral list, not in Act now.
  it("lists the same accepted referrals in Alerts' accepted list, with the same Pull the bed", async () => {
    render(
      <ToastProvider>
        <WardFlowProvider initialNow={NOW_ANCHOR}>
          <Capture />
          <AlertsScreen />
        </WardFlowProvider>
      </ToastProvider>,
    );
    const toPull = acceptedReferralsAwaitingPull(current!.referrals, current!.units, current!.movements);
    expect(toPull.length).toBeGreaterThan(0);
    const accepted = screen.getByRole("region", { name: "Accepted, bed not pulled" });
    const rows = within(accepted).getByTestId("ward-alerts-accepted-to-pull");
    const agreed = bedAgreedPullInboxItems(current!).length;
    // Visual review (13 Dec 2026): as on Home, the group's one header carries the tag and the count,
    // and every accepted referral has its row under it.
    expect(within(accepted).getByRole("heading", { name: /Accepted, bed not pulled/u })).toHaveTextContent(
      String(toPull.length + agreed),
    );
    // DA-050: five rows, then "Show all N".
    fireEvent.click(screen.getByRole("button", { name: /^Show all \d+$/u }));
    for (const entry of toPull) {
      expect(rows.querySelector(`[data-referral-id="${entry.referral.id}"]`)).not.toBeNull();
    }
    // Q1: a referral no journey can start from shows the ward link, never the sheet's button.
    for (const entry of toPull.filter((item) => !item.startsJourney)) {
      const row = rows.querySelector(`[data-referral-id="${entry.referral.id}"]`) as HTMLElement;
      expect(within(row).queryByRole("button", { name: /^Pull the bed for / })).toBeNull();
      expect(within(row).getAllByRole("link", { name: /^Open ward to pull for / }).length).toBeGreaterThan(0);
    }
    const firstEntry = toPull.find((item) => item.startsJourney)!;
    const first = rows.querySelector(`[data-referral-id="${firstEntry.referral.id}"]`) as HTMLElement;
    fireEvent.click(
      within(first)
        .getAllByRole("button", { name: /^Pull the bed for / })
        .at(-1)!,
    );
    expect(await screen.findByTestId(`ward-pull-accepted-${firstEntry.referral.id}`)).toBeInTheDocument();
  });

  it("makes Decide a link to the referral on the Referrals board, where Accept and Decline are", () => {
    render(
      <ToastProvider>
        <WardFlowProvider initialNow={NOW_ANCHOR}>
          <Capture />
          <CoordinatorScreen />
        </WardFlowProvider>
      </ToastProvider>,
    );
    const decide = screen.getAllByRole("link", { name: /^Decide referral for / });
    expect(decide.length).toBeGreaterThan(0);
    for (const link of decide) expect(link.getAttribute("href")).toMatch(/^\/bedchart\/referrals\?referral=/);
  });
});
