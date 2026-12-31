import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import { useEffect } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AlertsPhoneOffLine } from "@/components/ward-management/alerts/alerts-phone-off-line";
import { AddPatientForm } from "@/components/ward-management/patients/add-patient";
import {
  endCover,
  giveCover,
  resetWardAccessStoreForTests,
  setWardAccess,
} from "@/components/ward-management/shell/ward-access-store";
import { setWardFeatureFlagOnDevice } from "@/components/ward-management/shell/ward-feature-flag-store";
import { WardBroadcastBanner } from "@/components/ward-management/shell/ward-broadcast-banner";
import { WardCoverWatcher, resetCoverWatcherForTests } from "@/components/ward-management/shell/ward-cover-watcher";
import { setPhonePushDesk } from "@/components/ward-management/shell/ward-phone-push-desk";
import { WardFlowProvider, useWardFlow } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowStateAt } from "@/components/ward-management/ward-flow-reducer";
import type { Instant } from "@/components/ward-management/ward-clock";
import type { WardAccess } from "@/components/ward-management/ward-role-access";
import { SharedWorkspaceClient, type SharedView } from "@/components/ward-management/ward-shared-client";
import { WardRolePicker } from "@/components/ward-management/ward-shared-role-gate";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { WardCoverLine } from "@/components/ward-management/ward/ward-cover-line";
import { ToastProvider } from "@/components/wf";

/** Card 26: each desk's waiting work, alerts that name their desk, and messages when cover changes. */

const phone = vi.hoisted(() => ({ state: "off" as string }));
vi.mock("@/components/ward-management/shell/ward-phone-push-switch", () => ({
  usePhonePush: () => [phone.state, async () => "on"],
}));
let pathname = "/bedchart";
vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  usePathname: () => pathname,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
}));

const OWN = "rph-adult-secure";
const COVERED = "fsh-older-adult";
const ward = (unitId: string): WardAccess => ({ role: "ward", scope: { kind: "ward", unitIds: [unitId] } });
const state = seedWardFlowStateAt(0);
const nameOf = (id: string) => state.units.find((unit) => unit.id === id)!.name;

const cover = (scope: WardAccess["scope"] = ward(COVERED).scope) =>
  giveCover({ recipient: ward(OWN), scope, now: NOW_ANCHOR, until: (NOW_ANCHOR + 60) as Instant })!;

beforeEach(() => {
  setWardFeatureFlagOnDevice("role-access", true);
  setWardAccess(ward(OWN));
  resetCoverWatcherForTests();
  pathname = "/bedchart";
});
afterEach(() => {
  cleanup();
  setWardFeatureFlagOnDevice("role-access", null);
  resetWardAccessStoreForTests();
  setPhonePushDesk(null);
  window.sessionStorage.clear();
});

describe("Switch desk", () => {
  it("shows how much is waiting at each desk, and nothing for a desk that sends no count (R2-24-5)", () => {
    render(
      <WardRolePicker
        choices={[
          { workingAs: "a", ...ward(OWN), waiting: 3 },
          { workingAs: "b", ...ward(COVERED), waiting: 0 },
          { workingAs: "c", role: "coordinator", scope: { kind: "statewide" } },
        ]}
        onChoose={() => {}}
        onSignOut={() => {}}
      />,
    );
    const [first, second, third] = screen.getAllByRole("listitem").map((item) => item.textContent);
    expect(first).toContain(`${nameOf(OWN)} · 3 urgent waiting`);
    expect(second).toContain("nothing urgent waiting");
    expect(third).not.toContain("waiting");
  });

  it("keeps the open desk when cover adds a second choice, and lists the cover (R2-24-17)", async () => {
    const mine = "11111111-1111-4111-8111-111111111111";
    const ed = "22222222-2222-4222-8222-222222222222";
    const access = ward(OWN);
    let stored: string | null = null;
    let covered = false;
    const views: SharedView[] = [];
    const client = new SharedWorkspaceClient({
      baseUrl: "https://example.test",
      token: async () => "synthetic-token",
      authenticatedActorId: () => "synthetic-actor",
      workingAs: { get: () => stored, set: (id) => (stored = id) },
      changed: (view) => views.push(view),
      fetch: async (_url, init) => {
        if (covered && !new Headers(init?.headers).get("x-ward-working-as"))
          return Response.json(
            {
              code: "choose-role",
              choices: [
                { workingAs: mine, ...access, waiting: 2 },
                { workingAs: ed, role: "ed", scope: { kind: "ed", edId: "rph" } },
              ],
            },
            { status: 409 },
          );
        return Response.json({
          actorId: "synthetic-actor",
          access,
          workingAs: mine,
          ...(covered
            ? { covers: [{ id: ed, role: "ed", scope: { kind: "ed", edId: "rph" }, until: 1, joined: false }] }
            : {}),
          snapshot: {
            dataMode: "prototype",
            revision: 1,
            now: 642,
            accessContext: "a".repeat(64),
            payload: { version: 1, state, dayZero: "2026-10-07T00:00:00Z", startedAt: "2026-10-07T10:00:00Z" },
          },
        });
      },
    });
    try {
      await client.refresh();
      expect(views.at(-1)?.status).toBe("ready");
      covered = true;
      const before = views.length;
      await client.refresh();
      expect(views.slice(before).every((view) => view.snapshot !== null && view.status !== "choose-role")).toBe(true);
      expect(stored).toBe(mine);
      expect(views.at(-1)).toMatchObject({ canSwitch: true, covers: [{ id: ed, joined: false }] });
      // Asking to switch still opens the list, now with each desk's count.
      client.switchRole();
      await waitFor(() => expect(views.at(-1)?.status).toBe("choose-role"));
      expect(views.at(-1)?.choices?.[0]?.waiting).toBe(2);
    } finally {
      client.dispose();
    }
  });
});

describe("cover of another ward", () => {
  const board = (children: React.ReactNode) => (
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <ToastProvider>{children}</ToastProvider>
    </WardFlowProvider>
  );

  it("says when it starts, with a link, and when it ends, with the way back (R2-24-3, R2-24-10)", async () => {
    render(board(<WardCoverWatcher />));
    expect(screen.queryByTestId("ward-cover-started")).toBeNull();
    let given!: ReturnType<typeof cover>;
    act(() => {
      given = cover();
    });
    const started = await screen.findByTestId("ward-cover-started");
    expect(started.textContent).toContain(`You now cover ${nameOf(COVERED)} until`);
    expect(within(started).getByRole("link", { name: /Open/u }).getAttribute("href")).toBe(`/bedchart/ward/${COVERED}`);
    act(() => endCover(given.id));
    const ended = await screen.findByTestId("ward-cover-ended");
    expect(ended.textContent).toContain(`Your cover of ${nameOf(COVERED)} ended at`);
    expect(
      within(ended)
        .getByRole("link", { name: /My ward/u })
        .getAttribute("href"),
    ).toBe(`/bedchart/ward/${OWN}`);
  });

  it("lists the other ward on each ward page with its decisions due and when cover ends (R2-24-3)", () => {
    const view = render(board(<WardCoverLine unitId={OWN} />));
    expect(screen.queryByTestId("ward-cover-line")).toBeNull();
    act(() => void cover());
    expect(screen.getByTestId("ward-cover-line").textContent).toMatch(
      new RegExp(`Also covering ${nameOf(COVERED)} until .* · (?:no|\\d+) decisions? due`, "u"),
    );
    view.unmount();
    render(board(<WardCoverLine unitId={COVERED} />));
    const line = screen.getByTestId("ward-cover-line");
    expect(line.textContent).toContain("You cover this ward until");
    expect(within(line).getByRole("link").getAttribute("href")).toBe(`/bedchart/ward/${OWN}`);
  });

  it("names the covered ward in a bed call its own ward was not asked, with the way to answer (R2-24-9)", async () => {
    setWardAccess({ role: "coordinator", scope: { kind: "statewide" } });
    function Call() {
      const { dispatch } = useWardFlow();
      useEffect(() => {
        dispatch({
          type: "DISPATCH_BROADCAST_ALERT",
          role: "coordinator",
          now: NOW_ANCHOR,
          kind: "bed_call",
          severity: "warning",
          category: "capacity_gridlock",
          targetScope: "all",
          dispatchedByName: "Bed coordinator",
          title: "Can you take someone?",
          message: "Beds are needed.",
          targetScopeLabel: "Chosen wards",
          targetUnitIds: [COVERED],
          durationMinutes: 60,
        });
      }, [dispatch]);
      return null;
    }
    render(
      board(
        <>
          <Call />
          <WardBroadcastBanner />
        </>,
      ),
    );
    act(() => {
      setWardAccess(ward(OWN));
      cover();
    });
    const banner = await screen.findByTestId("ward-broadcast-banner");
    expect(banner.textContent).toContain(`Bed call for ${nameOf(COVERED)}`);
    expect(within(banner).getByRole("link", { name: "Open ward to answer" }).getAttribute("href")).toBe(
      `/bedchart/ward/${COVERED}`,
    );
    expect(within(banner).queryByRole("group", { name: "Your answer" })).toBeNull();
  });
});

it("Add patient tells a two-ward desk the way round (R2-24-16)", () => {
  setWardAccess({ role: "ward", scope: { kind: "ward", unitIds: [OWN, COVERED] } });
  render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <ToastProvider>
        <AddPatientForm />
      </ToastProvider>
    </WardFlowProvider>,
  );
  expect(document.body.textContent).toContain("Open one ward's page and start the referral there.");
});

describe("the phone's one desk (R2-24-4)", () => {
  it("is named on Alerts, whichever desk is open", () => {
    phone.state = "on";
    const view = render(<AlertsPhoneOffLine />);
    expect(screen.getByTestId("alerts-phone-off-line").textContent).toContain(`${nameOf(OWN)} only.`);
    view.unmount();
    phone.state = "off";
    act(() => setPhonePushDesk(ward(COVERED)));
    render(<AlertsPhoneOffLine />);
    const line = screen.getByTestId("alerts-phone-off-line");
    expect(line.textContent).toMatch(new RegExp(`buzzes for .*${nameOf(COVERED)}, not .*${nameOf(OWN)}`, "u"));
    expect(within(line).getByRole("button", { name: "Change to this desk" })).toBeTruthy();
  });
});
