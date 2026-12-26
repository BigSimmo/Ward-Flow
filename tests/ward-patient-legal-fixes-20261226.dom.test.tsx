import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { ComponentProps } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

const nav = vi.hoisted(() => ({
  pathname: "/bedchart/people/PT-001",
  push: vi.fn(),
  replace: vi.fn(),
  back: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: nav.push, replace: nav.replace, back: nav.back, prefetch: vi.fn() }),
}));

import { ReturnEarlyAlerts } from "@/components/ward-management/out-of-area/return-early-alerts-card";
import { MovementWorkflowActions } from "@/components/ward-management/movements/movement-workflow-actions";
import { LegalFormsScreen } from "@/components/ward-management/legal-forms/legal-forms-screen";
import { ShiftSummary } from "@/components/ward-management/search/census-shift-summary";
import { eligibility, acceptsWaitingForBed } from "@/components/ward-management/ward-eligibility";
import { shortlistVerdict } from "@/components/ward-management/ward-derivations";
import { currentLegalDueAt } from "@/components/ward-management/ward-legal-form-progression";
import { PatientWhyCard } from "@/components/ward-management/patients/patient-now-cards";
import { AddPatientForm } from "@/components/ward-management/patients/add-patient";
import { PatientNowScreen } from "@/components/ward-management/patients/patient-now-screen";
import { patientMode } from "@/components/ward-management/patients/patient-mode";
import { resolvePatientNowRecord } from "@/components/ward-management/patients/patient-now-adapter";
import { finishedStaysNotListed } from "@/components/ward-management/patients/patient-history-count";
import { carerRecorded } from "@/components/ward-management/patients/patient-now-screen-helpers";
import { PatientTransitOperations } from "@/components/ward-management/patients/patient-transit-operations";
import { DowntimeRecordOutage } from "@/components/ward-management/reports/downtime-pack-record-outage";
import { WardAccessScope } from "@/components/ward-management/shell/ward-access";
import { setWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { noteWardRoute, resetWardRouteHistory } from "@/components/ward-management/shell/ward-back";
import { setWardFeatureFlagOnDevice } from "@/components/ward-management/shell/ward-feature-flag-store";
import type { Admission } from "@/components/ward-management/ward-admissions";
import {
  WardFlowProvider,
  useWardFlow,
  type WardFlowContextValue,
} from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState, wardFlowReducer } from "@/components/ward-management/ward-flow-reducer";
import { isValidStoredWardFlowState } from "@/components/ward-management/ward-flow-storage-validation";
import { redactTypedTextForDevice } from "@/components/ward-management/ward-flow-typed-text-scrub";
import { typedTextOf } from "@/components/ward-management/ward-flow-typed-text-ledger";
import type { Movement } from "@/components/ward-management/ward-model";
import { STATEWIDE_COORDINATOR, type WardAccess } from "@/components/ward-management/ward-role-access";
import { WARD_SCENARIOS } from "@/components/ward-management/ward-scenarios";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { ToastProvider } from "@/components/wf";

/* The patient page, legal words and demo fixes of 26 December 2026. Synthetic seed only. */

const seed = seedWardFlowState();

function useDesk(access: WardAccess) {
  setWardFeatureFlagOnDevice("role-access", true);
  setWardAccess(access);
}

afterEach(() => {
  cleanup();
  setWardAccess(STATEWIDE_COORDINATOR);
  setWardFeatureFlagOnDevice("role-access", null);
  resetWardRouteHistory();
  vi.clearAllMocks();
  nav.pathname = "/bedchart/people/PT-001";
});

function show(node: React.ReactNode) {
  return render(
    <ToastProvider>
      <WardFlowProvider initialNow={NOW_ANCHOR}>{node}</WardFlowProvider>
    </ToastProvider>,
  );
}

function Deck({ id, patch }: { id: string; patch: (movement: Movement) => Movement }) {
  const movement = useWardFlow().movements.find((row) => row.id === id)!;
  return <PatientTransitOperations movement={patch(movement)} showMetrics={false} bare />;
}

/** True while leaving the page would ask first. */
function asksBeforeLeaving(): boolean {
  const unload = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(unload);
  return unload.defaultPrevented;
}

const searching = seed.movements.find(
  (row) => !row.closure && ["placement_requested", "destination_review"].includes(row.stage) && !row.acceptedUnitId,
)!;

describe("asking wards from the patient page", () => {
  it("R2-1-6: a ward that already said no says so with its reason, and its tick holds", () => {
    const ward = seed.units.find((unit) => unit.cohort === searching.cohort && !unit.isClosed)!;
    show(
      <Deck
        id={searching.id}
        patch={(movement) => ({
          ...movement,
          referredUnitIds: [],
          declines: [{ unitId: ward.id, reason: "acuity", at: NOW_ANCHOR - 60 }] as unknown as Movement["declines"],
        })}
      />,
    );
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: ward.name } });
    const row = screen.getByText(ward.name).closest("label")!;
    expect(row).toHaveTextContent("Already declined this movement: ");
    const tick = within(row).getByRole("checkbox");
    fireEvent.click(tick);
    expect(tick).toBeChecked();
  });

  it("REG-203: the corrections card has one heading", () => {
    show(<Deck id={searching.id} patch={(movement) => movement} />);
    expect(screen.getAllByText(/^review (and|&) corrections$/i)).toHaveLength(1);
    expect(screen.getByRole("heading", { name: "Review and corrections" })).toBeInTheDocument();
  });
});

describe("a full ward and a desk that cannot pull", () => {
  it("RR-02: a suitable full ward can say yes and wait for a bed", () => {
    const full = seed.units
      .flatMap((unit) => seed.movements.map((movement) => ({ unit, movement })))
      .find(
        ({ unit, movement }) =>
          !unit.isClosed &&
          !movement.closure &&
          !movement.acceptedUnitId &&
          ["placement_requested", "destination_review"].includes(movement.stage) &&
          unit.cohort === movement.cohort &&
          acceptsWaitingForBed(shortlistVerdict(movement, unit, eligibility(movement, unit, NOW_ANCHOR))),
      );
    expect(full, "the seed holds a full ward that fits").toBeDefined();
    const { unit, movement } = full!;
    show(<Deck id={movement.id} patch={(live) => ({ ...live, referredUnitIds: [unit.id] })} />);
    // FE-26 (D-651): the coordinator records the ward's yes; only the ward itself "accepts".
    expect(
      screen.getByRole("button", { name: `Record that ${unit.name} said yes, wait for a bed` }),
    ).not.toHaveAttribute("aria-disabled");
  });

  it("R2-12-07: an ED is not offered the pull or its questions; the coordinator is", () => {
    const waiting = seed.movements.find((row) => !row.closure && row.stage === "accepted_awaiting_bed")!;
    const same = (movement: Movement) => movement;
    show(<Deck id={waiting.id} patch={same} />);
    expect(screen.getAllByRole("button", { name: /Pull the bed/ }).length).toBeGreaterThan(0);
    cleanup();
    useDesk({ role: "ed", scope: { kind: "ed", edId: waiting.originEdId! } });
    nav.pathname = `/bedchart/people/${waiting.id}`;
    show(<Deck id={waiting.id} patch={same} />);
    expect(screen.queryByRole("button", { name: /Pull the bed/ })).not.toBeInTheDocument();
    cleanup();
    show(<PatientNowScreen movementId={waiting.id} />);
    expect(screen.queryByRole("button", { name: /Pull the bed/ })).not.toBeInTheDocument();
  });

  it("R2-13-08: the reason for referral comes first, then the story under its own label", () => {
    render(<PatientWhyCard title="Reason" reason="Synthetic reason" history="Synthetic story" fallback="None" />);
    const card = screen.getByText("Synthetic reason").closest("section, div")!.parentElement!;
    expect(card.textContent).toMatch(/Synthetic reason.*Patient story: Synthetic story/);
  });
});

describe("the end time written on a form", () => {
  const due = Math.min(
    ...seed.movements.filter((row) => !row.closure).map((row) => currentLegalDueAt(row) ?? Number.POSITIVE_INFINITY),
  );

  it("REG-289: Within 3 h counts a form ending inside the first hour", () => {
    const now = due - 30;
    const within3h = seed.movements.filter((row) => {
      const at = row.closure ? undefined : currentLegalDueAt(row);
      return at !== undefined && at > now && at <= now + 180;
    }).length;
    render(
      <ToastProvider>
        <WardFlowProvider initialNow={now}>
          <LegalFormsScreen />
        </WardFlowProvider>
      </ToastProvider>,
    );
    expect(screen.getByTestId("ward-legal-figure-soon")).toHaveTextContent(new RegExp(`^${within3h}\\D`));
  });

  it("REG-138: a form that has ended reads Ended, and is never the next one", () => {
    const rows = (ends: number[]) =>
      ends.map((at, index) => ({ id: `r${index}`, name: `Person ${index}`, formDueAt: at, waitMinutes: null }));
    const summary = (ends: number[]) => (
      <ShiftSummary
        {...({
          rows: rows(ends),
          closedToday: [],
          now: NOW_ANCHOR,
          dayZero: new Date(0),
          highlight: null,
          highlightCounts: {},
          onSelect: () => {},
          onHighlight: () => {},
          onHistory: () => {},
        } as unknown as ComponentProps<typeof ShiftSummary>)}
      />
    );
    const { rerender } = render(summary([NOW_ANCHOR - 60, NOW_ANCHOR + 60]));
    expect(screen.getByText(/^Next /)).toBeInTheDocument();
    rerender(summary([NOW_ANCHOR - 60]));
    expect(screen.getByText("All ended")).toBeInTheDocument();
  });
});

describe("the patient page after a stay or before a journey", () => {
  const departed = seed.admissions.find(
    (stay) =>
      stay.state === "departed" &&
      stay.patientId &&
      !seed.movements.some((row) => row.admissionId === stay.id || row.id === stay.movementId),
  )!;

  it("PJ-08 and R2-15-08: a person who has left reads discharged, and the ended stay is counted", () => {
    show(<PatientNowScreen patientId={departed.patientId!} />);
    const ward = seed.units.find((unit) => unit.id === departed.unitId)!;
    expect(screen.getAllByText(new RegExp(`Discharged from ${ward.name}`)).length).toBeGreaterThan(0);
    expect(screen.getAllByText("Not active").length).toBeGreaterThan(0);
    expect(screen.queryByText("No episodes")).not.toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /History/ })).not.toHaveTextContent("0");
  });

  it("PJ-08: a journey that arrived no longer reads On ward once its stay has ended", () => {
    // The seed's arrived journeys have no stay of their own, so one is linked to a synthetic arrival.
    const stay = seed.admissions.find((row) => row.state === "occupied" && row.patientId && !row.movementId)!;
    const arrived = {
      ...seed.movements.find((row) => !row.closure)!,
      id: "WF-ARRIVED" as Movement["id"],
      patientId: stay.patientId!,
      referralId: undefined,
      stage: "arrived" as const,
      acceptedUnitId: stay.unitId,
      admissionId: stay.id,
    };
    const admissions = seed.admissions.map((row) =>
      row.id === stay.id
        ? {
            ...row,
            state: "departed" as const,
            leftAt: NOW_ANCHOR - 5,
            leavingDestination: "discharged-to-the-community" as const,
          }
        : row,
    );
    const resolved = resolvePatientNowRecord(
      stay.patientId!,
      seed.patients,
      [...seed.movements, arrived],
      seed.referrals,
      admissions,
      seed.units,
      NOW_ANCHOR,
    );
    expect(resolved?.liveMovement?.id).toBe(arrived.id);
    expect(resolved?.liveAdmission).toBeUndefined();
    expect(resolved?.departedAdmission?.id).toBe(stay.id);
    expect(patientMode({ movement: resolved!.liveMovement, admission: resolved!.departedAdmission })).toBe("idle");
  });

  it("R2-15-08: a stay the journey in focus already shows is not counted twice", () => {
    const stay = { id: "AD-1", state: "departed", movementId: "WF-1" } as unknown as Admission;
    expect(finishedStaysNotListed({ stays: [stay] })).toBe(1);
    expect(finishedStaysNotListed({ stays: [stay], liveMovement: { id: "WF-1" } as unknown as Movement })).toBe(0);
    expect(finishedStaysNotListed({ stays: [{ ...stay, state: "occupied" } as Admission] })).toBe(0);
  });

  it("REG-188 and REG-274: an accepted referral shows where from, counts in History and offers the bed", () => {
    show(<PatientNowScreen patientId="PT-008" />);
    expect(screen.getAllByText(/Referred from /).length).toBeGreaterThan(0);
    expect(screen.getByRole("tab", { name: /History/ })).not.toHaveTextContent("0");
    expect(screen.getAllByText("Accepting ward").length).toBeGreaterThan(0);
    fireEvent.click(screen.getAllByRole("button", { name: /Pull the bed/ })[0]!);
    expect(nav.push).toHaveBeenCalledWith(expect.stringMatching(/^\/bedchart\/ward\/.+\?tab=board$/));
    fireEvent.click(screen.getByRole("tab", { name: /History/ }));
    expect(screen.getAllByText(/Accepted by /).length).toBeGreaterThan(0);
  });

  it("REG-274: a desk that may not pull there is not offered the bed", () => {
    useDesk({ role: "ed", scope: { kind: "ed", edId: "rph-ed" } });
    show(<PatientNowScreen patientId="PT-008" />);
    expect(screen.queryByRole("button", { name: /Pull the bed/ })).not.toBeInTheDocument();
  });

  it("R2-13-11: a recorded carer counts, and the two empty answers do not", () => {
    expect(carerRecorded({ supportPersonName: "Synthetic Carer" })).toBe(true);
    expect(carerRecorded({ supportPersonRole: "Parent" })).toBe(true);
    expect(carerRecorded({ supportPersonRole: "No carer or support person" })).toBe(false);
    expect(carerRecorded({ supportPersonRole: "Not asked yet" })).toBe(false);
    expect(carerRecorded({})).toBe(false);
    expect(carerRecorded(undefined)).toBe(false);
  });
});

describe("REG-189: leave started from the bed drawer", () => {
  it("offers the way back to that ward beside Undo", async () => {
    const stay = seed.admissions.find(
      (row) =>
        row.state === "occupied" &&
        row.patientId &&
        row.awayAtEmergencyDepartmentSince === null &&
        !seed.leaveBeds.some((bed) => bed.admissionId === row.id),
    )!;
    window.history.replaceState(null, "", "/bedchart/people/PT-001?leave=1");
    show(<PatientNowScreen patientId={stay.patientId!} />);
    fireEvent.click(await screen.findByRole("button", { name: "Medical trip" }));
    fireEvent.change(screen.getByLabelText("Day"), { target: { value: "1" } });
    fireEvent.change(screen.getByLabelText("Expected back time"), { target: { value: "09:30" } });
    fireEvent.click(screen.getByRole("button", { name: "Record leave" }));
    fireEvent.click(await screen.findByRole("button", { name: "Back to the ward" }));
    expect(nav.push).toHaveBeenCalledWith(`/bedchart/ward/${stay.unitId}`);
  });
});

describe("Add patient", () => {
  const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

  it("REG-44: a birth date after today is not an answer, and the reason sits beside the buttons", () => {
    show(<AddPatientForm />);
    type("Family name", "Synthetic");
    type("Given name", "Person");
    type("UMRN (Unit Medical Record Number)", "UM999991");
    type("Date of birth", "01/01/2099");
    fireEvent.blur(screen.getByLabelText("Date of birth"));
    expect(screen.getByTestId("ward-add-patient-form")).toHaveTextContent("3 of 4 required");
    expect(screen.getByTestId("ward-add-patient-unavailable")).toHaveTextContent(
      "The date of birth is after today. Needed: date of birth",
    );
    expect(screen.getByTestId("ward-add-patient-submit")).toHaveAttribute("aria-disabled", "true");
  });

  it("REG-238: a number in a name is said and never blocks", () => {
    show(<AddPatientForm />);
    type("Family name", "Synth3tic");
    expect(screen.getByText("Name contains a number. Check it is right.")).toBeInTheDocument();
    expect(screen.getByTestId("ward-add-patient-long-text-status")).toHaveTextContent(
      "Family name contains a number. Check it is right.",
    );
    expect(screen.getByTestId("ward-add-patient-form")).toHaveTextContent("1 of 4 required");
  });

  it("REG-238: the saved message shortens a very long name", () => {
    show(<AddPatientForm />);
    type("Family name", "S".repeat(90));
    type("Given name", "Person");
    type("UMRN (Unit Medical Record Number)", "UM999992");
    type("Date of birth", "01/01/1990");
    fireEvent.blur(screen.getByLabelText("Date of birth"));
    fireEvent.click(screen.getByTestId("ward-add-patient-submit"));
    expect(screen.getAllByText(new RegExp(`^S{39}…, Person added`)).length).toBeGreaterThan(0);
  });

  it("REG-189: Cancel steps back to the page it was opened from, or to search with none", () => {
    show(<AddPatientForm />);
    fireEvent.click(screen.getByTestId("ward-add-patient-cancel"));
    expect(nav.back).not.toHaveBeenCalled();
    expect(nav.replace).toHaveBeenCalledWith("/bedchart/search");
    nav.replace.mockClear();
    window.history.pushState(null, "", "/bedchart/people/add");
    noteWardRoute("/bedchart/board");
    noteWardRoute("/bedchart/people/add");
    fireEvent.click(screen.getByTestId("ward-add-patient-cancel"));
    expect(nav.back).toHaveBeenCalledTimes(1);
    expect(nav.replace).not.toHaveBeenCalled();
  });
});

describe("R2-25-04: leaving a form with typed words asks first", () => {
  it("asks for a care plan once something is typed, and not before", () => {
    show(<PatientNowScreen patientId={seed.admissions.find((stay) => stay.state === "occupied")!.patientId!} />);
    fireEvent.click(screen.getByTestId("ward-patient-add-care-plan"));
    expect(asksBeforeLeaving()).toBe(false);
    fireEvent.change(screen.getByLabelText(/Agreed by/), { target: { value: "Synthetic team" } });
    expect(asksBeforeLeaving()).toBe(true);
  });

  it("asks for an outage, a half typed time included", () => {
    show(<DowntimeRecordOutage now={NOW_ANCHOR} onDone={() => {}} />);
    expect(asksBeforeLeaving()).toBe(false);
    fireEvent.change(screen.getByTestId("ward-downtime-outage-from"), { target: { value: "14" } });
    expect(asksBeforeLeaving()).toBe(true);
  });
});

describe("REG-53: a refusal reads in plain words and clears", () => {
  it("shows no event name, and the next accepted step clears it", () => {
    const pulled = seed.movements.find((row) => !row.closure && row.stage === "pulled" && !row.transport)!;
    const held: { api?: WardFlowContextValue } = {};
    function Panel() {
      const flow = useWardFlow();
      // eslint-disable-next-line react-hooks/immutability -- the test reads the live provider.
      held.api = flow;
      const live = flow.movements.find((row) => row.id === pulled.id)!;
      return <MovementWorkflowActions movement={live} />;
    }
    show(<Panel />);
    const real = held.api!;
    expect(real.rejections).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: /expectation review flag/ }));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    // A refusal that lands after the press is this panel's to say.
    act(() => {
      real.dispatch({
        type: "RELEASE_PULL",
        role: "transport" as never,
        now: NOW_ANCHOR,
        movementId: pulled.id,
      } as never);
    });
    expect(held.api!.rejections).toHaveLength(1);
    expect(screen.getByRole("alert").textContent).not.toMatch(/[A-Z]+_[A-Z]+/);
    fireEvent.click(screen.getByRole("button", { name: /expectation review flag/ }));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});

describe("out of area in the demo", () => {
  const away = seed.admissions.find((stay) => stay.state === "occupied" && stay.unitId.startsWith("rph"))!;

  it("R2-3-13: Transport hears a return flagged early, without the name", () => {
    const access: WardAccess = { role: "officer", scope: { kind: "jobs" } };
    let dispatch: WardFlowContextValue["dispatch"] | undefined;
    function Flag() {
      // eslint-disable-next-line react-hooks/globals -- the test drives the live provider.
      dispatch = useWardFlow().dispatch;
      return null;
    }
    show(
      <>
        <Flag />
        <WardAccessScope>
          <ReturnEarlyAlerts desk={{ role: "officer" }} now={NOW_ANCHOR} />
        </WardAccessScope>
      </>,
    );
    act(() => {
      dispatch!({
        type: "FLAG_RETURN_EARLY",
        role: "coordinator",
        now: NOW_ANCHOR,
        admissionId: away.id,
        homeHospital: "BUN",
      });
    });
    act(() => useDesk(access));
    expect(screen.getByTestId("ward-return-early-alert")).toHaveTextContent("a person may be ready to come home to");
  });

  it("R2-3-14: the demo still saves a return whose CAD number is blank", () => {
    const event = {
      type: "RECORD_REPATRIATION" as const,
      role: "coordinator" as const,
      now: NOW_ANCHOR,
      admissionId: away.id,
      homeHospital: "BUN",
      receivingWardAgreed: false,
      mode: "road" as const,
      cadNumber: "",
      transportLegalStatus: "voluntary" as const,
    };
    const after = wardFlowReducer(seedWardFlowState(), event);
    expect(after.repatriations?.at(-1)?.cadNumber).toBe("");
    const copy = redactTypedTextForDevice(after, typedTextOf(event) ?? [], () =>
      WARD_SCENARIOS.map((scenario) => seedWardFlowState(scenario)),
    );
    expect(isValidStoredWardFlowState(JSON.parse(JSON.stringify(copy)))).toBe(true);
  });

  it("R2-3-17: a pull with no referral keeps the movement's home region", () => {
    const state = seedWardFlowState();
    const movement = state.movements.find((row) => {
      if (row.closure || row.stage !== "accepted_awaiting_bed" || !row.acceptedUnitId) return false;
      const next = wardFlowReducer(state, {
        type: "PULL_PATIENT",
        role: "coordinator",
        now: NOW_ANCHOR,
        movementId: row.id,
        unitId: row.acceptedUnitId,
      });
      return next.movements.find(({ id }) => id === row.id)?.stage === "pulled";
    })!;
    const bare = {
      ...state,
      movements: state.movements.map((row) =>
        row.id === movement.id ? { ...row, referralId: undefined, homeRegion: "Kimberley" as const } : row,
      ),
    };
    const after = wardFlowReducer(bare, {
      type: "PULL_PATIENT",
      role: "coordinator",
      now: NOW_ANCHOR,
      movementId: movement.id,
      unitId: movement.acceptedUnitId!,
    });
    expect(after.admissions.find((stay) => stay.movementId === movement.id)?.homeRegion).toBe("Kimberley");
  });
});
