// Audit 1 (#1564): wrong-patient binding on every action. Each patient action is tied to the
// patient captured when its step opened, not to whatever is selected or first in a list when the
// confirm is pressed. Each test opens the action for patient A, then reorders the underlying lists
// and, where the screen allows it, selects someone else, then confirms and checks the change names
// patient A. Synthetic seed data only.
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { useEffect, useState, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import { ToastProvider } from "@/components/wf/toast-provider";
import type { BedMeetingSubject } from "@/components/ward-management/bed-meeting/bed-meeting-actions";
import { MeetingActionsDue } from "@/components/ward-management/bed-meeting/meeting-actions-due";
import { WardBoard } from "@/components/ward-management/board/ward-board";
import { resetWardAccessStoreForTests, setWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { setWardFeatureFlagOnDevice } from "@/components/ward-management/shell/ward-feature-flag-store";
import { bedIsOccupied, LEAVING_DESTINATIONS } from "@/components/ward-management/ward-admissions";
import type { WardFlowEvent } from "@/components/ward-management/ward-flow-events";
import {
  WardFlowOverride,
  WardFlowProvider,
  useWardFlow,
  useWardFlowSelect,
} from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState, wardFlowReducer, type WardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { NOW_ANCHOR, unitById } from "@/components/ward-management/ward-sites";
import { WardScreen } from "@/components/ward-management/ward/ward-screen";
import { patientIdentityLine, resolveSubjectPatient } from "@/components/ward-management/ward-patient-resolver";
import type { WardCommandDispatch } from "@/components/ward-management/ward-shared-client";
import { getBedStep } from "./helpers/ward-bed-steps";
import { finishPullSheet } from "./helpers/ward-pull-sheet";
import { FIXTURE_HISTORY } from "./helpers/ward-referral-history";
import { wardReferralInboxEntries } from "@/components/ward-management/referrals/referral-inbox";
import { unitAuthorisation } from "@/components/ward-management/ward-authorisation";

afterEach(() => cleanup());

type Flow = ReturnType<typeof useWardFlow>;
let resolveShownPatient: Flow["resolvePatientIdentity"];

/** Set by the mounted wrapper: reverses every patient-bearing list the screen reads. */
const reorder = { lists: () => {} };

function reversedLists(value: Pick<Flow, "admissions" | "movements" | "patients" | "referrals">) {
  return {
    admissions: [...value.admissions].reverse(),
    movements: [...value.movements].reverse(),
    patients: [...value.patients].reverse(),
    referrals: [...value.referrals].reverse(),
  };
}

/** The real provider underneath; records what the screen sends and can reorder its lists. */
function Recorder({
  events,
  departures,
  children,
}: {
  events: WardFlowEvent[];
  departures?: string[];
  children: ReactNode;
}) {
  const flow = useWardFlow();
  const [reversed, setReversed] = useState(false);
  useEffect(() => {
    reorder.lists = () => setReversed(true);
  });
  const dispatch: WardCommandDispatch = (event) => {
    events.push(event);
    return flow.dispatch(event);
  };
  const recordWardDeparture: Flow["recordWardDeparture"] = (admissionId, ...rest) => {
    departures?.push(admissionId);
    return flow.recordWardDeparture(admissionId, ...rest);
  };
  const value = { ...flow, ...(reversed ? reversedLists(flow) : {}), dispatch, recordWardDeparture };
  return <WardFlowOverride value={value}>{children}</WardFlowOverride>;
}

/** A test-held world (the seed with a fixture tweak), run through the real reducer; can reorder. */
function StateHarness({
  initial,
  events,
  children,
}: {
  initial: WardFlowState;
  events: WardFlowEvent[];
  children: ReactNode;
}) {
  const context = useWardFlow();
  const [state, setState] = useState(initial);
  const [reversed, setReversed] = useState(false);
  useEffect(() => {
    reorder.lists = () => setReversed(true);
    resolveShownPatient = context.resolvePatientIdentity;
  });
  const dispatch = (event: WardFlowEvent) => {
    events.push(event);
    setState((current) => wardFlowReducer(current, event));
    return undefined;
  };
  const shown = reversed ? { ...state, ...reversedLists(state) } : state;
  return (
    <WardFlowOverride
      value={
        {
          ...context,
          ...shown,
          dispatch,
          wardReferralInbox: (unitId) => wardReferralInboxEntries(shown.referrals, unitId),
        } as typeof context
      }
    >
      {children}
    </WardFlowOverride>
  );
}

describe("a bed move stays with the person picked up (Audit 1, #1564)", () => {
  const UNIT = "fsh-adult-secure";

  function umrnOf(stay: WardFlowState["admissions"][number], state: WardFlowState): string {
    const movement = state.movements.find(
      (candidate) =>
        candidate.id === stay.movementId || (stay.referralId !== null && candidate.referralId === stay.referralId),
    );
    const umrn = resolveShownPatient(movement ?? stay).umrn;
    expect(umrn).toMatch(/^UM\d+$/u);
    return umrn;
  }

  /** A ward whose stays have recorded beds, with a free open bed after them. */
  function world() {
    const state = seedWardFlowState();
    const unit = state.units.find((row) => row.id === UNIT)!;
    const occupiedLocked = unit.lockedBeds - unit.allocatableLocked;
    const current = state.admissions.filter((row) => row.unitId === UNIT && bedIsOccupied(row));
    current.forEach((row, index) => {
      row.bedKind = index < occupiedLocked ? "locked" : "open";
      row.bedNumber = index < occupiedLocked ? index + 1 : unit.lockedBeds + 1 + index - occupiedLocked;
    });
    const openStays = current.filter((row) => row.bedKind === "open" && row.state === "occupied");
    expect(openStays.length, "the ward has at least two people in open beds").toBeGreaterThan(1);
    return {
      state,
      moving: openStays[0]!,
      other: openStays[1]!,
      freeOpenBed: Math.max(...current.map((row) => row.bedNumber!)) + 1,
    };
  }

  it("moves patient A after the lists reorder, and the confirm names them with their bed", () => {
    const { state, moving, freeOpenBed } = world();
    const events: WardFlowEvent[] = [];
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <ToastProvider>
          <StateHarness initial={state} events={events}>
            <WardScreen unitId={UNIT} />
          </StateHarness>
        </ToastProvider>
      </WardFlowProvider>,
    );
    fireEvent.click(screen.getByTestId("ward-open-bed-board"));
    fireEvent.click(screen.getByTestId(`ward-board-bed-${moving.bedNumber}`));
    fireEvent.click(getBedStep("Move to another bed"));
    fireEvent.click(screen.getByTestId(`ward-board-bed-${freeOpenBed}`));

    // The confirm identifies the person by name and UMRN with the bed they are in.
    const confirm = screen.getByTestId("ward-board-confirm");
    const fromBed = String(moving.bedNumber).padStart(2, "0");
    expect(confirm).toHaveTextContent(new RegExp(`^Move .+ from bed ${fromBed} to bed `));
    expect(confirm).toHaveTextContent(umrnOf(moving, state));

    act(() => reorder.lists());
    fireEvent.click(screen.getByTestId("ward-board-confirm-send"));

    const moves = events.filter((event) => event.type === "PLACE_IN_BED");
    expect(moves).toHaveLength(1);
    expect(moves[0]).toMatchObject({ admissionId: moving.id, bedNumber: freeOpenBed });
  });

  it("discards the pending confirmation when a different stay is picked", () => {
    const { state, moving, other, freeOpenBed } = world();
    const events: WardFlowEvent[] = [];
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <ToastProvider>
          <StateHarness initial={state} events={events}>
            <WardScreen unitId={UNIT} />
          </StateHarness>
        </ToastProvider>
      </WardFlowProvider>,
    );
    fireEvent.click(screen.getByTestId("ward-open-bed-board"));
    const pickStay = (bedNumber: number) => {
      fireEvent.click(screen.getByTestId(`ward-board-bed-${bedNumber}`));
      fireEvent.click(getBedStep("Move to another bed"));
    };
    const chooseBed = () => fireEvent.click(screen.getByTestId(`ward-board-bed-${freeOpenBed}`));

    pickStay(moving.bedNumber!);
    chooseBed();
    expect(screen.getByTestId("ward-board-confirm")).toHaveTextContent(umrnOf(moving, state));
    fireEvent.click(screen.getByTestId("ward-board-bed-" + moving.bedNumber));
    pickStay(other.bedNumber!);
    expect(screen.queryByTestId("ward-board-confirm")).not.toBeInTheDocument();
    expect(events.filter((event) => event.type === "PLACE_IN_BED")).toEqual([]);

    chooseBed();
    expect(screen.getByTestId("ward-board-confirm")).toHaveTextContent(umrnOf(other, state));
    fireEvent.click(screen.getByTestId("ward-board-confirm-send"));
    expect(events.filter((event) => event.type === "PLACE_IN_BED")).toEqual([
      expect.objectContaining({ admissionId: other.id, bedNumber: freeOpenBed }),
    ]);
  });
});

describe("numbered placement uses Ready beds for the open-first rule (#1669)", () => {
  it.each([true, false])("offers and saves the same placement when the open bed is preparing=%s", async (preparing) => {
    const unitId = "fsh-adult-secure";
    const seed = seedWardFlowState();
    const [former, occupant] = seed.admissions.filter((stay) => stay.unitId === unitId && stay.state === "occupied");
    const state = wardFlowReducer(
      {
        ...seed,
        movements: [],
        referrals: [],
        admissions: [
          { ...former!, bedKind: "open", bedNumber: 2, state: "departed" },
          { ...occupant!, bedKind: "open", bedNumber: 3 },
        ],
        units: seed.units.map((unit) =>
          unit.id !== unitId
            ? unit
            : {
                ...unit,
                beds: 3,
                lockedBeds: 1,
                allocatableLocked: 1,
                allocatable: { ...unit.allocatable, value: 2 },
                empty: { ...unit.empty, value: 2 },
                closedBeds: [],
              },
        ),
        bedReleases: [
          {
            ...seed.bedReleases[0]!,
            unitId,
            admissionId: former!.id,
            state: "discharged",
            preparing,
          },
        ],
      },
      {
        type: "RECEIVE_REFERRAL",
        role: "community",
        now: NOW_ANCHOR,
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
        suburb: { kind: "named", name: "Armadale" },
        source: "community",
        sendingTeamName: "Midland Community Team",
        urgency: 2,
        originSiteCode: "FSH",
        transportNeeded: false,
        ...FIXTURE_HISTORY,
      } as WardFlowEvent,
    );
    expect(state.rejections).toEqual([]);
    const referral = state.referrals[0]!;
    const events: WardFlowEvent[] = [];
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <ToastProvider>
          <StateHarness initial={state} events={events}>
            <WardScreen unitId={unitId} />
          </StateHarness>
        </ToastProvider>
      </WardFlowProvider>,
    );
    fireEvent.click(screen.getByTestId("ward-open-bed-board"));
    fireEvent.click(screen.getByTestId(`ward-board-pick-${referral.id}`));
    const locked = screen.getByTestId("ward-board-bed-1");
    const open = screen.getByTestId("ward-board-bed-2");
    expect(preparing ? locked : open).toHaveAttribute("data-fits", "true");
    expect(preparing ? open : locked).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(preparing ? locked : open);
    fireEvent.click(screen.getByTestId("ward-board-confirm-send"));

    // P-611: the board accepts, then the Pull the bed sheet takes the same numbered bed.
    const bedNumber = preparing ? 1 : 2;
    await finishPullSheet();
    const accept = events.find((event) => event.type === "ACCEPT_REFERRAL");
    expect(accept).toMatchObject({ referralId: referral.id, unitId });
    const pull = events.find((event) => event.type === "RAISE_REFERRAL");
    expect(pull).toMatchObject({ referralId: referral.id, acceptedUnitId: unitId, pullBedNumber: bedNumber });
    const after = [accept!, pull!].reduce(wardFlowReducer, state);
    expect(after.rejections).toEqual([]);
    expect(after.movements).toEqual([
      expect.objectContaining({ referralId: referral.id, stage: "pulled", acceptedUnitId: unitId }),
    ]);
    expect(after.admissions.find((stay) => stay.referralId === referral.id)?.bedNumber).toBe(bedNumber);
  });
});

describe("a discharge stays with the person whose confirm opened (Audit 1, #1564)", () => {
  /** Each occupied tile's button, with the stay it stands for (the tile key is the admission id). */
  function occupiedStays() {
    return within(screen.getByTestId("ward-board-beds"))
      .getAllByRole("listitem")
      .filter((tile) => tile.getAttribute("data-bed-kind") === "occupied")
      .map((tile) => {
        const button = within(tile).getByRole("button");
        return { button, admissionId: button.id.replace(/^ward-board-tile-/u, "") };
      });
  }

  /** Reads the provider's own state, outside the recorder: the stays that have left. */
  function DepartedProbe() {
    const { admissions } = useWardFlow();
    return (
      <span data-testid="model-departed">
        {admissions
          .filter((admission) => admission.state === "departed")
          .map((admission) => admission.id)
          .join(" ")}
      </span>
    );
  }

  it("records patient A's departure after another bed is selected and the lists reorder", () => {
    const seed = seedWardFlowState();
    // D-439: the sample holds involuntary stays, whose discharge waits on an order being revoked, so
    // this case uses a ward whose sample stays are all voluntary.
    const unitId = seed.admissions.find(
      (admission) => admission.state === "occupied" && unitAuthorisation({ id: admission.unitId }) !== "on_register",
    )!.unitId;
    const events: WardFlowEvent[] = [];
    const departures: string[] = [];
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <ToastProvider>
          <Recorder events={events} departures={departures}>
            <WardBoard unitId={unitId} />
          </Recorder>
          <DepartedProbe />
        </ToastProvider>
      </WardFlowProvider>,
    );

    const [a, b] = occupiedStays();
    expect(b, "the ward shows at least two occupied beds").toBeDefined();
    expect(seed.admissions.some((admission) => admission.id === a!.admissionId)).toBe(true);
    fireEvent.click(a!.button);
    fireEvent.click(screen.getByTestId("ward-board-record-leaving-submit"));

    const confirm = () => screen.getByTestId("ward-board-confirm-dialog");
    const who = confirm().querySelector("strong")?.textContent ?? "";
    expect(who).not.toBe("");
    // DA-08: a second identifier (record number, and bed where recorded) beside the name.
    const identity = within(confirm()).getByTestId("ward-board-confirm-identity").textContent ?? "";
    expect(identity).toMatch(/^Check: .*\d{4,}/u);

    // Select a different person behind the dialog, then reorder every list.
    fireEvent.click(occupiedStays().find((stay) => stay.admissionId === b!.admissionId)!.button);
    act(() => reorder.lists());

    expect(confirm().querySelector("strong")).toHaveTextContent(who);
    expect(within(confirm()).getByTestId("ward-board-confirm-identity")).toHaveTextContent(identity);
    fireEvent.change(within(confirm()).getByTestId("ward-board-confirm-destination"), {
      target: { value: LEAVING_DESTINATIONS[0]!.id },
    });
    fireEvent.click(within(confirm()).getByRole("button", { name: "Record discharge" }));

    // The departure was sent for A, and the model shows A left and B still in their bed.
    expect(departures).toEqual([a!.admissionId]);
    const departed = (screen.getByTestId("model-departed").textContent ?? "").split(" ");
    expect(departed).toContain(a!.admissionId);
    expect(departed).not.toContain(b!.admissionId);
  });
});

describe("a referral accept stays with the person whose dialog opened (Audit 1, #1564)", () => {
  const WARD = unitById("gry-older-adult")!;
  const TARGET = "WF-013";

  it("accepts patient A in principle after the lists reorder", async () => {
    // The seed sends this ward one request; a second (a later movement, so the reorder puts it
    // first) makes "the first one in the list" a different person from A.
    const state = seedWardFlowState();
    const other = state.movements.find((movement) => movement.id === "WF-022")!;
    expect(state.movements.indexOf(other)).toBeGreaterThan(state.movements.findIndex((m) => m.id === TARGET));
    other.referredUnitIds = [...other.referredUnitIds, WARD.id];
    const events: WardFlowEvent[] = [];
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <StateHarness initial={state} events={events}>
          <WardScreen unitId={WARD.id} />
        </StateHarness>
      </WardFlowProvider>,
    );
    expect(await screen.findByTestId("ward-accept-WF-022")).toBeInTheDocument();
    fireEvent.click(await screen.findByTestId(`ward-accept-${TARGET}`));
    const dialog = screen.getByTestId("ward-accept-dialog");
    const name = dialog.querySelector("#ward-answer-allocating-movement strong")?.textContent ?? "";
    expect(name).toMatch(/^[^,]+, [^,]+$/u);

    act(() => reorder.lists());

    const stillOpen = screen.getByTestId("ward-accept-dialog");
    expect(stillOpen.querySelector("#ward-answer-allocating-movement strong")).toHaveTextContent(name);
    fireEvent.click(within(stillOpen).getAllByRole("radio")[0]!);
    await act(async () => {
      fireEvent.click(within(stillOpen).getByRole("button", { name: "Accept" }));
      await Promise.resolve();
    });

    const accepts = events.filter((event) => event.type === "ACCEPT_IN_PRINCIPLE");
    expect(accepts).toHaveLength(1);
    expect(accepts[0]).toMatchObject({ movementId: TARGET, unitId: WARD.id });
  });

  // Josh approved 9 Nov 2026: the dialog shows the UMRN beside the name (no bed is allocated here).
  it("the accept-in-principle dialog shows the patient's UMRN beside the name", async () => {
    const state = seedWardFlowState();
    const { umrn } = resolveSubjectPatient(
      state.movements.find((movement) => movement.id === TARGET)!,
      state,
    );
    expect(umrn).toMatch(/\S/u);
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <WardScreen unitId={WARD.id} />
      </WardFlowProvider>,
    );
    fireEvent.click(await screen.findByTestId(`ward-accept-${TARGET}`));
    const patient = screen.getByTestId("ward-accept-dialog").querySelector("#ward-answer-allocating-movement")!;
    expect(patient.querySelector("strong")).toHaveTextContent(/^[^,]+, [^,]+$/u);
    expect(patient).toHaveTextContent(umrn);
  });
});

describe("a bed meeting task marked done stays with its own patient (Audit 1, #1564)", () => {
  afterEach(() => {
    act(() => {
      setWardFeatureFlagOnDevice("role-access", null);
      resetWardAccessStoreForTests();
    });
  });

  /** The chair records the same action on two people, as the agenda does. Set-up only. */
  function RecordOnBoth({ subjects }: { subjects: readonly BedMeetingSubject[] }) {
    const { dispatch } = useWardFlowSelect("dispatch");
    return (
      <button
        type="button"
        data-testid="record-both"
        onClick={() =>
          subjects.forEach((subject) =>
            dispatch({
              type: "RECORD_BED_MEETING_ACTION",
              role: "coordinator",
              now: NOW_ANCHOR,
              subject,
              action: "book_transport",
              owner: "ed",
              dueAt: NOW_ANCHOR + 240,
            }),
          )
        }
      />
    );
  }

  it("completes patient A's action after the lists reorder, and not patient B's", async () => {
    act(() => {
      setWardFeatureFlagOnDevice("role-access", true);
      setWardAccess({ role: "coordinator", scope: { kind: "statewide" } });
    });
    const seed = seedWardFlowState();
    const a: BedMeetingSubject = { kind: "movement", id: "WF-009" };
    // B is last in the list, so the reorder puts B first.
    const b: BedMeetingSubject = { kind: "movement", id: seed.movements.at(-1)!.id };
    expect(b.id).not.toBe(a.id);
    const events: WardFlowEvent[] = [];
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <ToastProvider>
          <Recorder events={events}>
            <RecordOnBoth subjects={[b, a]} />
            <MeetingActionsDue subject={a} />
          </Recorder>
        </ToastProvider>
      </WardFlowProvider>,
    );
    fireEvent.click(screen.getByTestId("record-both"));
    expect(events.filter((event) => event.type === "RECORD_BED_MEETING_ACTION")).toHaveLength(2);
    const markDone = await screen.findByRole("button", { name: "Mark done: Record transport booking" });
    // Josh approved 9 Nov 2026: the card names whose actions these are, name and UMRN (no confirm).
    const line = (subject: BedMeetingSubject) =>
      patientIdentityLine(
        resolveSubjectPatient(
          seed.movements.find((movement) => movement.id === subject.id)!,
          seed,
        ),
      );
    expect(line(a)).not.toBe(line(b));
    const card = screen.getByTestId("meeting-actions-due");
    expect(card).toHaveTextContent(line(a));
    expect(card).not.toHaveTextContent(line(b));

    act(() => reorder.lists());
    fireEvent.click(markDone);

    const done = events.filter((event) => event.type === "COMPLETE_BED_MEETING_ACTION");
    expect(done).toHaveLength(1);
    expect(done[0]).toMatchObject({ subject: a, action: "book_transport" });
  });
});
