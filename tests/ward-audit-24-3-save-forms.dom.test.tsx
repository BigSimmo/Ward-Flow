import "@testing-library/jest-dom/vitest";
import { currentBookingPull } from "./helpers/ward-current-pull";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { useEffect, useRef, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { WardSharedConnection } from "@/components/ward-management/ward-shared-access";
import type { WardCommandOutcome } from "@/components/ward-management/ward-shared-client";

vi.mock("next/navigation", () => ({
  usePathname: () => "/bedchart/referrals",
  useSearchParams: () => new URLSearchParams(window.location.search),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
}));
vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
const fake = vi.hoisted(() => ({ connection: null as WardSharedConnection | null }));
vi.mock("@/components/ward-management/ward-shared-access", async (original) => {
  const actual = await original<typeof import("@/components/ward-management/ward-shared-access")>();
  return { ...actual, useWardShared: (enabled: boolean) => ({ ...fake.connection!, enabled }) };
});

import { COMMUNITY_TEAM_PAGES } from "@/components/ward-management/community/community-derivations";
import { CommunityScreen } from "@/components/ward-management/community/community-screen";
import { ToastProvider } from "@/components/wf";
import { ReferralMatchView } from "@/components/ward-management/referrals/referral-match";
import { SeclusionScreen } from "@/components/ward-management/restrictive-practice/seclusion-screen";
import { WardObservationControl } from "@/components/ward-management/ward/ward-observation-control";
import type { Admission } from "@/components/ward-management/ward-admissions";
import { useWardFlow, WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowStateAt, wardFlowReducer } from "@/components/ward-management/ward-flow-reducer";
import { TRANSPORT_PROVIDERS, type Referral } from "@/components/ward-management/ward-model";
import { GENERAL_OBSERVATION } from "@/components/ward-management/ward-observation";
import { communityScopedReferrals } from "@/components/ward-management/ward-referral-visibility";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { FIXTURE_HISTORY } from "./helpers/ward-referral-history";
import { pickObservationInterval, pickObservationLevel } from "./helpers/ward-choice-chips";
import { chooseTransportLegal } from "./helpers/transport-legal-choice";

/*
 * Audit 24-3 (saves and shared mode, 24 Oct 2026), SV-1 to SV-4: a form keeps what was typed until
 * its save is accepted. A failed, refused or unanswered save keeps the form open with its answers
 * and says why at the form itself; an accepted save clears or closes it. Synthetic seed data only.
 */

type Mode = "failed" | "refused" | "pending" | "accepted";
const NOT_SAVED: Mode[] = ["failed", "refused", "pending"];
const FAILED_SAYS =
  "Save is not confirmed. It sends again by itself when you are back online, or press Retry. It will not be saved twice.";
const REFUSED_SAYS = "This record changed while you were looking. Your action was not applied.";
const SAYS: Record<Mode, RegExp | null> = {
  failed: /Save is not confirmed\. It sends again by itself when you are back online/u,
  refused: /^Not recorded: This record changed while you were looking/u,
  pending: null,
  accepted: null,
};

function outcomeFor(mode: Mode): Promise<WardCommandOutcome> {
  if (mode === "pending") return new Promise<WardCommandOutcome>(() => {});
  if (mode === "accepted") return Promise.resolve({ commandId: "c-1", status: "accepted" });
  return Promise.resolve(
    mode === "failed"
      ? { commandId: "c-1", status: "failed", message: FAILED_SAYS }
      : { commandId: "c-1", status: "refused", message: REFUSED_SAYS },
  );
}

/** A shared board that stays ready and never changes, so only the command's answer can move the form. */
function sharedConnection(dispatch: WardSharedConnection["dispatch"]): WardSharedConnection {
  const state = JSON.parse(JSON.stringify(seedWardFlowStateAt(0)));
  return {
    enabled: true,
    signedIn: true,
    actorId: "synthetic-shared-account",
    access: { role: "coordinator", scope: { kind: "statewide" } },
    status: "ready",
    error: null,
    eventLog: [],
    receivedAt: Date.now(),
    snapshot: {
      accessContext: "a".repeat(64),
      dataMode: "prototype",
      revision: 1,
      now: 642,
      payload: { version: 1, state, dayZero: "2026-10-07T00:00:00Z", startedAt: "2026-10-07T10:00:00Z" },
    },
    dispatch,
    signIn: vi.fn(),
    signOut: vi.fn(),
    retry: vi.fn(),
    pushApi: { pushKey: vi.fn(), pushStatus: vi.fn(), pushSubscribe: vi.fn(), pushUnsubscribe: vi.fn() },
  } as WardSharedConnection;
}

async function press(element: HTMLElement) {
  await act(async () => {
    fireEvent.click(element);
    await Promise.resolve();
  });
}

function expectSaid(testId: string, mode: Mode) {
  const said = SAYS[mode];
  if (said) expect(screen.getByTestId(testId).textContent).toMatch(said);
  else expect(screen.queryByTestId(testId)).toBeNull();
}

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

describe("SV-1 seclusion, restraint and incident forms (shared mode)", () => {
  beforeEach(() => vi.stubEnv("NEXT_PUBLIC_WARD_SHARED_ENABLED", "true"));

  function renderScreen(mode: Mode) {
    const dispatch = vi.fn(() => outcomeFor(mode));
    fake.connection = sharedConnection(dispatch);
    render(
      <WardFlowProvider>
        <SeclusionScreen />
      </WardFlowProvider>,
    );
    // Open on a ward with a patient to choose, from the table of secure wards.
    for (const row of screen.queryAllByTestId(/^seclusion-ward-row-/u)) {
      fireEvent.click(row);
      if (within(screen.getByTestId("seclusion-start-patient")).getAllByRole("option").length > 1) break;
    }
    return dispatch;
  }

  const typedTime = () => {
    const minute = (((642 - 20) % 1440) + 1440) % 1440;
    return `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;
  };

  it.each([...NOT_SAVED, "accepted" as const])("Record start, %s: answers kept until accepted", async (mode) => {
    const dispatch = renderScreen(mode);
    const patient = screen.getByTestId("seclusion-start-patient") as HTMLSelectElement;
    const value = within(patient).getAllByRole("option")[1]!.getAttribute("value")!;
    fireEvent.change(patient, { target: { value } });
    fireEvent.change(screen.getByTestId("seclusion-start-practice"), { target: { value: "seclusion" } });
    fireEvent.change(screen.getByTestId("seclusion-start-time"), { target: { value: typedTime() } });
    await press(screen.getByTestId("seclusion-start"));
    expect(dispatch).toHaveBeenCalledTimes(1);
    const kept = mode !== "accepted";
    expect(screen.getByTestId("seclusion-start-patient")).toHaveValue(kept ? value : "");
    expect(screen.getByTestId("seclusion-start-practice")).toHaveValue(kept ? "seclusion" : "");
    expect(screen.getByTestId("seclusion-start-time")).toHaveValue(kept ? typedTime() : "");
    expectSaid("seclusion-start-failure", mode);
    if (mode === "pending") {
      // One save at a time: a second press while the first is out sends nothing.
      await press(screen.getByTestId("seclusion-start"));
      expect(dispatch).toHaveBeenCalledTimes(1);
    }
  });

  it.each([...NOT_SAVED, "accepted" as const])("Record incident, %s: answers kept until accepted", async (mode) => {
    const dispatch = renderScreen(mode);
    const category = screen.getByTestId("seclusion-incident-category") as HTMLSelectElement;
    const value = within(category).getAllByRole("option")[1]!.getAttribute("value")!;
    fireEvent.change(category, { target: { value } });
    fireEvent.change(screen.getByTestId("seclusion-incident-time"), { target: { value: typedTime() } });
    await press(screen.getByTestId("seclusion-incident-record"));
    expect(dispatch).toHaveBeenCalledTimes(1);
    const kept = mode !== "accepted";
    expect(screen.getByTestId("seclusion-incident-category")).toHaveValue(kept ? value : "");
    expect(screen.getByTestId("seclusion-incident-time")).toHaveValue(kept ? typedTime() : "");
    expectSaid("seclusion-incident-failure", mode);
  });

  // Item 26 (30 Nov 2026 rulings): the incident time is never prefilled and gets a one-tap Now;
  // the seclusion and restraint start time stays a typed entry with no Now.
  it("Record incident offers a one-tap Now that fills the board time; the start time has none", () => {
    renderScreen("accepted");
    const incident = screen.getByTestId("seclusion-incident-time") as HTMLInputElement;
    expect(incident).toHaveValue("");
    fireEvent.click(screen.getByRole("button", { name: /^Now/u }));
    expect(incident.value).toMatch(/^\d{2}:\d{2}$/u);
    expect(screen.getAllByRole("group", { name: /quick times$/u })).toHaveLength(1);
    expect(screen.getByTestId("seclusion-start-time")).toHaveValue("");
  });

  it("Record incident: a later Retry that confirms the unconfirmed save clears the form, with no second send", async () => {
    let confirm!: (outcome: WardCommandOutcome) => void;
    const confirmation = new Promise<WardCommandOutcome>((resolve) => (confirm = resolve));
    const dispatch = vi.fn(async (): Promise<WardCommandOutcome> => ({
      commandId: "c-1",
      status: "failed",
      message: FAILED_SAYS,
      confirmation,
    }));
    fake.connection = sharedConnection(dispatch);
    render(
      <WardFlowProvider>
        <SeclusionScreen />
      </WardFlowProvider>,
    );
    const category = screen.getByTestId("seclusion-incident-category") as HTMLSelectElement;
    const value = within(category).getAllByRole("option")[1]!.getAttribute("value")!;
    fireEvent.change(category, { target: { value } });
    fireEvent.change(screen.getByTestId("seclusion-incident-time"), { target: { value: typedTime() } });
    await press(screen.getByTestId("seclusion-incident-record"));
    // Held for the status bar's Retry: the same incident cannot go again under a new command id.
    expect(screen.getByTestId("seclusion-incident-category")).toHaveValue(value);
    expect(screen.getByTestId("seclusion-incident-record")).toHaveAttribute("aria-disabled", "true");
    await press(screen.getByTestId("seclusion-incident-record"));
    expect(dispatch).toHaveBeenCalledTimes(1);
    await act(async () => confirm({ commandId: "c-1", status: "accepted" }));
    expect(screen.getByTestId("seclusion-incident-category")).toHaveValue("");
    expect(screen.getByTestId("seclusion-incident-time")).toHaveValue("");
    expect(screen.queryByTestId("seclusion-incident-failure")).toBeNull();
  });

  it("Record incident: a Retry that is refused says so and frees the form", async () => {
    let confirm!: (outcome: WardCommandOutcome) => void;
    const confirmation = new Promise<WardCommandOutcome>((resolve) => (confirm = resolve));
    const dispatch = vi.fn(async (): Promise<WardCommandOutcome> => ({
      commandId: "c-1",
      status: "failed",
      message: FAILED_SAYS,
      confirmation,
    }));
    fake.connection = sharedConnection(dispatch);
    render(
      <WardFlowProvider>
        <SeclusionScreen />
      </WardFlowProvider>,
    );
    const category = screen.getByTestId("seclusion-incident-category") as HTMLSelectElement;
    fireEvent.change(category, {
      target: { value: within(category).getAllByRole("option")[1]!.getAttribute("value")! },
    });
    fireEvent.change(screen.getByTestId("seclusion-incident-time"), { target: { value: typedTime() } });
    await press(screen.getByTestId("seclusion-incident-record"));
    await act(async () => confirm({ commandId: "c-1", status: "refused", message: REFUSED_SAYS }));
    expectSaid("seclusion-incident-failure", "refused");
    expect(screen.getByTestId("seclusion-incident-record")).not.toHaveAttribute("aria-disabled");
  });
});

describe("SV-1 seclusion end form (shared mode)", () => {
  beforeEach(() => vi.stubEnv("NEXT_PUBLIC_WARD_SHARED_ENABLED", "true"));

  it.each([...NOT_SAVED, "accepted" as const])("Save end time, %s: form and typed time kept", async (mode) => {
    const dispatch = vi.fn(() => outcomeFor(mode));
    fake.connection = sharedConnection(dispatch);
    // The shared board already holds a seclusion in use, started an hour before its clock.
    const state = fake.connection.snapshot!.payload.state as ReturnType<typeof seedWardFlowStateAt>;
    const stay = state.admissions.find((admission) => admission.state === "occupied")!;
    const withEpisode = wardFlowReducer(state, {
      type: "RECORD_RESTRICTIVE_PRACTICE_START",
      role: "ward",
      now: 642,
      unitId: stay.unitId,
      actingUnitId: stay.unitId,
      admissionId: stay.id,
      practice: "seclusion",
      startedAt: 642 - 60,
    });
    fake.connection.snapshot!.payload.state = JSON.parse(JSON.stringify(withEpisode));
    render(
      <WardFlowProvider>
        <SeclusionScreen />
      </WardFlowProvider>,
    );
    const picker = screen.queryByTestId("seclusion-ward");
    if (picker) fireEvent.change(picker, { target: { value: stay.unitId } });
    const card = screen.getByTestId("seclusion-ward-card");
    fireEvent.click(within(card).getByTestId("seclusion-episode-end-open"));
    fireEvent.change(within(card).getByTestId("seclusion-episode-end-time"), { target: { value: "10:32" } });
    await press(within(card).getByTestId("seclusion-episode-end"));
    expect(dispatch).toHaveBeenCalledTimes(1);
    if (mode === "accepted") {
      expect(screen.queryByTestId("seclusion-episode-end-time")).toBeNull();
      return;
    }
    expect(screen.getByTestId("seclusion-episode-end-time")).toHaveValue("10:32");
    expectSaid("seclusion-episode-end-failure", mode);
  });
});

describe("SV-2 community transport dialogs (shared mode)", () => {
  beforeEach(() => vi.stubEnv("NEXT_PUBLIC_WARD_SHARED_ENABLED", "true"));
  const TEAM = COMMUNITY_TEAM_PAGES[0]!;

  function referralNamingTeam(): Referral {
    const state = wardFlowReducer(seedWardFlowStateAt(0), {
      type: "RECEIVE_REFERRAL",
      role: "community",
      now: NOW_ANCHOR,
      ageBand: "Adult",
      destinations: [{ kind: "community_team", teamName: TEAM.name }],
      homeRegion: "Perth Metropolitan",
      suburb: { kind: "named", name: "Armadale" },
      source: "community",
      urgency: 2,
      originSiteCode: "RPH",
      transportNeeded: false,
      ...FIXTURE_HISTORY,
    });
    return state.referrals.at(-1)!;
  }

  function renderTeam(mode: Mode, booked: boolean) {
    const dispatch = vi.fn(() => outcomeFor(mode));
    fake.connection = sharedConnection(dispatch);
    const seed = seedWardFlowStateAt(0);
    const movement = seed.movements.find((m) => m.stage === "pulled" && m.transport === undefined)!;
    const snapshot = fake.connection.snapshot!;
    const state = currentBookingPull(snapshot.payload.state as typeof seed, movement.id);
    snapshot.payload.state = JSON.parse(JSON.stringify(state));
    if (booked) {
      // The shared board already holds this team's booking, so the cancel dialog is offered.
      const withJob = wardFlowReducer(state, {
        type: "BOOK_TRANSPORT",
        role: "community",
        now: NOW_ANCHOR,
        movementId: movement.id,
        actingPlaceId: TEAM.id,
        provider: TRANSPORT_PROVIDERS[0]!,
        escortRequired: false,
        cadNumber: "CAD-1234",
        transportLegalStatus: "voluntary",
        estimatedAt: NOW_ANCHOR + 30,
      });
      snapshot.payload.state = JSON.parse(JSON.stringify(withJob));
    }
    const referral = referralNamingTeam();
    const admission = {
      id: "AD-TRANSPORT-01",
      unitId: "unit-under-test",
      observation: GENERAL_OBSERVATION,
      highAcuity: false,
      referralId: referral.id,
      movementId: movement.id,
      patientId: null,
      sex: "Female",
      homeRegion: "Perth Metropolitan",
      tentativeDiagnosis: null,
      state: "pulled",
      pulledAt: NOW_ANCHOR,
      arrivedAt: null,
      awayAtEmergencyDepartmentSince: null,
      expectedDischargeAt: null,
      dischargeDateMoves: 0,
      dischargeDateSetAt: null,
      dischargeDateSetBy: null,
      dischargeConfirmedAt: null,
      dischargeConfirmedBy: null,
      blockReason: null,
      leavingDestination: null,
      leftAt: null,
      followUp: null,
    } as unknown as Admission;
    render(
      <WardFlowProvider>
        <CommunityScreen teamId={TEAM.id} admissions={[admission]} referrals={communityScopedReferrals([referral])} />
      </WardFlowProvider>,
    );
    return { dispatch, id: movement.id };
  }

  it.each([...NOT_SAVED, "accepted" as const])("Confirm booking, %s: dialog and CAD number kept", async (mode) => {
    const { dispatch, id } = renderTeam(mode, false);
    fireEvent.click(screen.getByTestId(`ward-community-book-transport-${id}`));
    const dialog = screen.getByTestId(`ward-community-book-transport-dialog-${id}`);
    fireEvent.change(within(dialog).getByTestId(`ward-community-transport-provider-${id}`), {
      target: { value: TRANSPORT_PROVIDERS[1]! },
    });
    fireEvent.click(within(dialog).getByTestId(`ward-community-transport-escort-nurse-${id}`));
    fireEvent.change(within(dialog).getByTestId(`ward-community-transport-cad-${id}`), {
      target: { value: "CAD-7788" },
    });
    chooseTransportLegal(`ward-community-transport-legal-involuntary-${id}`, dialog);
    fireEvent.change(within(dialog).getByTestId(`ward-community-transport-estimated-time-${id}`), {
      target: { value: "14:30" },
    });
    // Item 44 (30 Nov 2026 rulings): the time is still to come today, so the day is worked out.
    // D-187 item 10: no medical clearance is recorded, so the booking asks for a reason.
    fireEvent.change(within(dialog).getByTestId(`ward-community-transport-legal-reason-${id}`), {
      target: { value: "paper_sighted" },
    });
    await press(within(dialog).getByTestId(`ward-community-book-transport-confirm-${id}`));
    expect(dispatch).toHaveBeenCalledTimes(1);
    if (mode === "accepted") {
      expect(screen.queryByTestId(`ward-community-book-transport-dialog-${id}`)).toBeNull();
      return;
    }
    expect(screen.getByTestId(`ward-community-transport-cad-${id}`)).toHaveValue("CAD-7788");
    expectSaid(`ward-community-book-transport-failure-${id}`, mode);
  });

  it.each([...NOT_SAVED, "accepted" as const])("Confirm cancel, %s: dialog and reason kept", async (mode) => {
    const { dispatch, id } = renderTeam(mode, true);
    fireEvent.click(screen.getByTestId(`ward-community-cancel-transport-${id}`));
    const dialog = screen.getByTestId(`ward-community-cancel-transport-dialog-${id}`);
    const reason = within(dialog).getByTestId(`ward-community-cancel-transport-reason-${id}`) as HTMLSelectElement;
    const value = within(reason).getAllByRole("option")[1]!.getAttribute("value")!;
    fireEvent.change(reason, { target: { value } });
    await press(within(dialog).getByTestId(`ward-community-cancel-transport-confirm-${id}`));
    expect(dispatch).toHaveBeenCalledTimes(1);
    if (mode === "accepted") {
      expect(screen.queryByTestId(`ward-community-cancel-transport-dialog-${id}`)).toBeNull();
      return;
    }
    expect(screen.getByTestId(`ward-community-cancel-transport-reason-${id}`)).toHaveValue(value);
    expectSaid(`ward-community-cancel-transport-failure-${id}`, mode);
  });
});

describe("SV-3 Ask more wards (referral decision pane)", () => {
  const RAISED_ID = "RF-901";

  function Seed({ unitId }: { unitId: string }) {
    const { now, dispatch } = useWardFlow();
    const seeded = useRef(false);
    useEffect(() => {
      if (seeded.current) return;
      seeded.current = true;
      dispatch({
        type: "RECEIVE_REFERRAL",
        role: "community",
        now,
        ageBand: "Adult",
        destinations: [
          {
            kind: "psychiatric_ward",
            unitId,
            sex: "Male",
            gender: "Male",
            secureBedNeeded: false,
            involuntaryBedNeeded: false,
            highAcuityNursingNeeded: false,
          },
        ],
        homeRegion: "Perth Metropolitan",
        suburb: { kind: "named", name: "Midland" },
        source: "community",
        urgency: 2,
        originSiteCode: "RPH",
        transportNeeded: false,
        ...FIXTURE_HISTORY,
      });
    }, [now, dispatch, unitId]);
    return null;
  }

  function FirstOpenUnit() {
    const { units } = useWardFlow();
    const unit = units.find((candidate) => candidate.cohort === "Adult" && !candidate.isClosed);
    return unit ? <Seed unitId={unit.id} /> : null;
  }

  // The pane gets the provider's own dispatch, except that Ask more wards answers as `mode`.
  function Harness({ mode, calls }: { mode: Mode; calls: string[] }) {
    const { referrals, units, now, dispatch, rejections } = useWardFlow();
    const referral = referrals.find((candidate) => candidate.id === RAISED_ID);
    if (!referral) return null;
    const answered = ((event: Parameters<typeof dispatch>[0]) => {
      if (event.type !== "ASK_MORE_WARDS") return dispatch(event);
      calls.push(event.type);
      return outcomeFor(mode);
    }) as typeof dispatch;
    return (
      <ReferralMatchView
        referral={referral}
        units={units}
        now={now}
        dispatch={answered}
        rejections={rejections}
        phone={null}
      />
    );
  }

  it.each([...NOT_SAVED, "accepted" as const])("Ask, %s: list and tick kept until accepted", async (mode) => {
    const calls: string[] = [];
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <FirstOpenUnit />
        <Harness mode={mode} calls={calls} />
      </WardFlowProvider>,
    );
    const card = screen.getByTestId("ward-referral-ask-more-wards");
    fireEvent.click(within(card).getByRole("button", { name: "Ask more wards" }));
    const first = within(within(card).getByRole("group", { name: "Fits, bed ready" })).getAllByRole("checkbox")[0]!;
    fireEvent.click(first);
    await press(screen.getByRole("button", { name: "Ask 1 ward" }));
    expect(calls).toHaveLength(1);
    if (mode === "accepted") {
      expect(screen.queryByTestId("ward-referral-ask-list")).toBeNull();
      expect(screen.queryByTestId("ward-referral-ask-failure")).toBeNull();
      return;
    }
    expect(screen.getByTestId("ward-referral-ask-list")).toBeInTheDocument();
    expect(within(screen.getByTestId("ward-referral-ask-list")).getAllByRole("checkbox")[0]).toBeChecked();
    expectSaid("ward-referral-ask-failure", mode);
  });

  it("the ask's toast offers Undo, which takes the asked ward back (REG-114, BL-33)", async () => {
    function Live() {
      const { referrals, units, now, dispatch, rejections } = useWardFlow();
      const referral = referrals.find((candidate) => candidate.id === RAISED_ID);
      if (!referral) return null;
      return (
        <>
          <output data-testid="asked-count">{referral.destinations.length}</output>
          <ReferralMatchView
            referral={referral}
            units={units}
            now={now}
            dispatch={dispatch}
            rejections={rejections}
            phone={null}
          />
        </>
      );
    }
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <ToastProvider>
          <FirstOpenUnit />
          <Live />
        </ToastProvider>
      </WardFlowProvider>,
    );
    const start = Number(screen.getByTestId("asked-count").textContent);
    const card = screen.getByTestId("ward-referral-ask-more-wards");
    fireEvent.click(within(card).getByRole("button", { name: "Ask more wards" }));
    fireEvent.click(within(within(card).getByRole("group", { name: "Fits, bed ready" })).getAllByRole("checkbox")[0]!);
    await press(screen.getByRole("button", { name: "Ask 1 ward" }));
    expect(screen.getByTestId("asked-count")).toHaveTextContent(String(start + 1));
    expect(screen.getByText(/^Asked 1 ward for /u)).toBeInTheDocument();
    await press(screen.getByRole("button", { name: "Undo" }));
    expect(screen.getByTestId("asked-count")).toHaveTextContent(String(start));
    expect(screen.getByText(/^Undone: Asked 1 ward/u)).toBeInTheDocument();
  });

  it("an ask answered after Cancel and a fresh opening leaves the new ticks alone (PR #695 review)", async () => {
    let answer!: (outcome: WardCommandOutcome) => void;
    function Late() {
      const { referrals, units, now, dispatch, rejections } = useWardFlow();
      const referral = referrals.find((candidate) => candidate.id === RAISED_ID);
      if (!referral) return null;
      const answered = ((event: Parameters<typeof dispatch>[0]) =>
        event.type === "ASK_MORE_WARDS"
          ? new Promise<WardCommandOutcome>((resolve) => (answer = resolve))
          : dispatch(event)) as typeof dispatch;
      return (
        <ReferralMatchView
          referral={referral}
          units={units}
          now={now}
          dispatch={answered}
          rejections={rejections}
          phone={null}
        />
      );
    }
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <FirstOpenUnit />
        <Late />
      </WardFlowProvider>,
    );
    const card = screen.getByTestId("ward-referral-ask-more-wards");
    const fitting = () =>
      within(
        within(screen.getByTestId("ward-referral-ask-more-wards")).getByRole("group", { name: "Fits, bed ready" }),
      ).getAllByRole("checkbox");
    fireEvent.click(within(card).getByRole("button", { name: "Ask more wards" }));
    fireEvent.click(fitting()[0]!);
    await press(screen.getByRole("button", { name: "Ask 1 ward" }));
    fireEvent.click(screen.getByTestId("ward-referral-ask-cancel"));
    fireEvent.click(
      within(screen.getByTestId("ward-referral-ask-more-wards")).getByRole("button", { name: "Ask more wards" }),
    );
    const fresh = fitting().at(-1)!;
    fireEvent.click(fresh);
    await act(async () => answer({ commandId: "c-1", status: "accepted" }));
    expect(screen.getByTestId("ward-referral-ask-list")).toBeInTheDocument();
    expect(fitting().at(-1)).toBeChecked();
  });
});

describe("SV-4 observation level control (ward bed drawer and ED patient record)", () => {
  it.each([...NOT_SAVED, "accepted" as const])("Record level, %s: control and choices kept", async (mode) => {
    const onSave = vi.fn(() => outcomeFor(mode));
    render(<WardObservationControl observation={GENERAL_OBSERVATION} now={NOW_ANCHOR} onSave={onSave} />);
    fireEvent.click(screen.getByTestId("ward-observation-change"));
    pickObservationLevel("intermittent");
    pickObservationInterval(30);
    await press(screen.getByTestId("ward-observation-save"));
    expect(onSave).toHaveBeenCalledTimes(1);
    if (mode === "accepted") {
      expect(screen.queryByTestId("ward-observation-save")).toBeNull();
      expect(screen.getByTestId("ward-observation-change")).toBeInTheDocument();
      return;
    }
    expect(screen.getByTestId("ward-observation-level")).toHaveAttribute("data-value", "intermittent");
    expect(screen.getByTestId("ward-observation-interval")).toHaveAttribute("data-value", "30");
    expectSaid("ward-observation-error", mode);
  });

  it("an answer to a save from an earlier opening does not close the reopened control", async () => {
    let answer: (outcome: WardCommandOutcome) => void = () => {};
    const onSave = vi.fn(() => new Promise<WardCommandOutcome>((resolve) => (answer = resolve)));
    render(<WardObservationControl observation={GENERAL_OBSERVATION} now={NOW_ANCHOR} onSave={onSave} />);
    fireEvent.click(screen.getByTestId("ward-observation-change"));
    pickObservationLevel("intermittent");
    // D-187 item 19 (Q44): the interval starts blank, so one is picked before recording.
    pickObservationInterval(15);
    await press(screen.getByTestId("ward-observation-save"));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    fireEvent.click(screen.getByTestId("ward-observation-change"));
    pickObservationLevel("within_sight");
    expect(screen.getByTestId("ward-observation-level")).toHaveAttribute("data-value", "general");
    await act(async () => {
      answer({ commandId: "c-1", status: "accepted" });
      await Promise.resolve();
    });
    expect(screen.getByTestId("ward-observation-level")).toHaveAttribute("data-value", "general");
    pickObservationLevel("within_sight");
    expect(screen.getByTestId("ward-observation-level")).toHaveAttribute("data-value", "within_sight");
  });

  it("sends the version seen on opening, so a colleague's later change is refused, not overwritten", async () => {
    const onSave = vi.fn(() => outcomeFor("accepted"));
    const view = render(
      <WardObservationControl observation={GENERAL_OBSERVATION} now={NOW_ANCHOR} editingToken="v1" onSave={onSave} />,
    );
    fireEvent.click(screen.getByTestId("ward-observation-change"));
    view.rerender(
      <WardObservationControl observation={GENERAL_OBSERVATION} now={NOW_ANCHOR} editingToken="v2" onSave={onSave} />,
    );
    pickObservationLevel("intermittent");
    pickObservationInterval(15);
    await press(screen.getByTestId("ward-observation-save"));
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ level: "intermittent" }), "v1");
  });
});
