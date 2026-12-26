import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const navigation = vi.hoisted(() => ({ pathname: "/bedchart" }));
vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`NEXT_REDIRECT ${url}`);
  },
  usePathname: () => navigation.pathname,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
// Signing needs a whole form filled in; what is checked here is only whose name it carries.
vi.mock("@/components/ward-management/triage/triage-risk-state", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/components/ward-management/triage/triage-risk-state")>()),
  requirements: () => [{ section: "rev", label: "Synthetic check", ok: true, blocks: true }],
  triageSignedFields: (state: { person: { id: string } }) => ({
    patientId: state.person.id,
    urgency: "C",
    outcome: "Accepted",
    legal: "cto",
    review: "72h",
    riskFlags: [],
    problems: [],
    actions: [],
    venue: "ed",
    referralType: "self",
  }),
}));

import { EdScreen } from "@/components/ward-management/ed/ed-screen";
import { MovementsScreen } from "@/components/ward-management/movements/movements-screen";
import { PatientNowScreen } from "@/components/ward-management/patients/patient-now-screen";
import {
  RestrictivePracticeDateFields,
  useRestrictivePracticeTime,
} from "@/components/ward-management/restrictive-practice/restrictive-practice-time-fields";
import { TriageScreen } from "@/components/ward-management/triage/triage-risk-form";
import { MINUTES_PER_DAY } from "@/components/ward-management/ward-clock";
import { isWaitingInEd } from "@/components/ward-management/ward-ed-presence";
import { WardFlowOverride, WardFlowProvider, useWardFlow } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { WARD_FLOW_ROLE_LABELS } from "@/components/ward-management/ward-flow-roles";
import type { Movement } from "@/components/ward-management/ward-model";
import {
  OBSERVATION_LEVELS,
  isConstantObservation,
  observationAt,
  observationSummary,
} from "@/components/ward-management/ward-observation";
import { resolveSubjectPatient } from "@/components/ward-management/ward-patient-resolver";
import { setDeskRole } from "@/components/ward-management/ward-role-gate";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { ToastProvider } from "@/components/wf";

/*
 * RR-30, R2-46-14, R2-46-02, R2-46-03 and R2-46-07 (22 and 23 Dec 2026 audits): facts these screens
 * show that could vanish, or name the wrong desk, with every other test still passing. Each test here
 * failed when its rule was removed on purpose. The engine half is in
 * ward-safety-rulings-engine-guard.test.ts. Synthetic data only.
 */

const seed = seedWardFlowState();

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  act(() => setDeskRole("coordinator", ""));
});

function onAPhone() {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: /max-width/u.test(query),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
}

/** The live demo state with one journey changed, so a state the sample day lacks can be drawn. */
function Patched({ id, over, children }: { id?: string; over?: Partial<Movement>; children: ReactNode }) {
  const flow = useWardFlow();
  const movements = flow.movements.map((movement) => (movement.id === id ? { ...movement, ...over } : movement));
  return <WardFlowOverride value={{ ...flow, movements }}>{children}</WardFlowOverride>;
}

function show(children: ReactNode, id?: string, over?: Partial<Movement>) {
  return render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <ToastProvider>
        <Patched id={id} over={over}>
          {children}
        </Patched>
      </ToastProvider>
    </WardFlowProvider>,
  );
}

describe("D-470 item 2: a constant observation level shows once, as the chip beside the name", () => {
  const target = seed.movements.find(
    (movement) =>
      !movement.closure &&
      isWaitingInEd(movement) &&
      movement.patientId !== undefined &&
      movement.observation.level === "general",
  )!;
  const draw = (level: (typeof OBSERVATION_LEVELS)[number]) => {
    navigation.pathname = `/bedchart/people/${target.id}`;
    show(<PatientNowScreen movementId={target.id} />, target.id, { observation: observationAt(level) });
    const words = observationSummary(observationAt(level));
    const summary = screen.getByRole("region", { name: "Patient summary" });
    return {
      chips: [...summary.querySelectorAll("[class*='ptTag']")].filter((chip) => chip.textContent === words).length,
      timesSaid: (summary.textContent ?? "").split(words).length - 1,
    };
  };

  it.each(OBSERVATION_LEVELS.filter((level) => isConstantObservation(observationAt(level))))("%s", (level) => {
    expect(draw(level)).toEqual({ chips: 1, timesSaid: 1 });
  });

  it("any other level stays in the status row only", () => {
    expect(draw("general")).toEqual({ chips: 0, timesSaid: 1 });
  });
});

describe("D-128 item 3: an accepted person's ED sheet lists what is outstanding", () => {
  const target = seed.movements.find(
    (movement) => !movement.closure && movement.acceptedUnitId !== undefined && isWaitingInEd(movement),
  )!;
  const open = (over: Partial<Movement>) => {
    navigation.pathname = `/bedchart/ed/${target.originEdId}`;
    show(<EdScreen edId={target.originEdId!} />, target.id, {
      contrabandSearchDone: undefined,
      medicationChartDone: undefined,
      legalFormReceivedAt: undefined,
      legalForm: { code: "1A", kind: "examination" },
      ...over,
    });
    fireEvent.click(screen.getByTestId(`ward-ed-row-name-${target.id}`));
  };

  it("shows the search, medication chart and legal form as not done", () => {
    open({});
    const list = screen.getByTestId("ward-ed-admission-checklist");
    for (const words of [/search/iu, /medication chart/iu, /legal form/iu]) {
      const line = within(list)
        .getAllByRole("listitem")
        .find((item) => words.test(item.textContent ?? ""));
      expect(line, String(words)).toBeDefined();
      expect(line, String(words)).toHaveAttribute("data-state", "outstanding");
    }
  });

  it("does not show the list before a ward has accepted", () => {
    open({ acceptedUnitId: undefined });
    expect(screen.queryByTestId("ward-ed-admission-checklist")).toBeNull();
  });
});

describe("D-210 item 2: the ED's own list names a person whose typed end time has passed", () => {
  const waiting = seed.movements.filter((movement) => !movement.closure && isWaitingInEd(movement));
  // One person each team owns: the ED list must not depend on whose task the row is.
  const targets = [...new Set(waiting.map((movement) => movement.owner))].map((owner) =>
    waiting.find((movement) => movement.owner === owner)!,
  );

  it.each(targets.map((movement) => [movement.owner, movement] as const))("owned by %s", (_owner, target) => {
    navigation.pathname = `/bedchart/ed/${target.originEdId}`;
    const draw = (dueAt: number) => {
      show(<EdScreen edId={target.originEdId!} />, target.id, {
        legalStatus: "Referred for psychiatric examination",
        legalForm: { code: "1A", kind: "examination", dueAt },
      });
      fireEvent.click(screen.getByRole("radio", { name: /^My list/u }));
      // Q10 (clinical sitting 26 Dec 2026): one wording for a passed end time everywhere.
      return within(screen.getByTestId("ward-ed-my-list-needs")).queryAllByText(/^Recorded end time passed/u);
    };
    expect(draw(NOW_ANCHOR - 5)).toHaveLength(1);
    cleanup();
    expect(draw(NOW_ANCHOR + 2 * MINUTES_PER_DAY)).toHaveLength(0);
  });
});

describe("D-214 item 3 and D-375: the Movements list marks a legal status that does not match", () => {
  const list = (id: string, over: Partial<Movement>) => {
    navigation.pathname = "/bedchart/movements";
    show(<MovementsScreen />, id, over);
    const all = screen.queryByRole("button", { name: /^Show all \d+$/u });
    if (all) fireEvent.click(all);
  };

  it("draws the mismatch mark on the row it belongs to", () => {
    const flagged = seed.movements.find((movement) => movement.legalMismatch !== undefined && !movement.closure)!;
    list(flagged.id, {});
    expect(screen.getAllByTestId(`ward-legal-mismatch-chip-${flagged.id}`)).toHaveLength(1);
  });

  it("draws Statuses differ when the journey and the patient record hold different statuses, and not when they match", () => {
    const target = seed.movements.find(
      (movement) =>
        !movement.closure && resolveSubjectPatient(movement, seed).patient?.legalStatus === "Involuntary inpatient",
    )!;
    list(target.id, { legalStatus: "Voluntary" });
    expect(screen.getAllByTestId(`ward-statuses-differ-chip-${target.id}`)).toHaveLength(1);
    cleanup();
    list(target.id, { legalStatus: "Involuntary inpatient" });
    expect(screen.queryByTestId(`ward-statuses-differ-chip-${target.id}`)).toBeNull();
  });
});

describe("D-204: a triage names the desk that signs it", () => {
  it.each(["ward", "ed", "coordinator"] as const)("signed on the %s desk", async (role) => {
    navigation.pathname = "/bedchart/triage/new";
    act(() => setDeskRole(role, navigation.pathname));
    show(<TriageScreen patientId={seed.patients[0]!.id} />);
    fireEvent.click(screen.getAllByRole("button", { name: "Sign and send" })[0]!);
    fireEvent.click(await screen.findByRole("button", { name: "Sign" }));
    expect(await screen.findByTestId("triage-signed-tag")).toHaveTextContent(`by ${WARD_FLOW_ROLE_LABELS[role]}`);
  });
});

describe("F-108: Withdraw referral is offered on the patient page only to a desk that may withdraw", () => {
  const target = seed.movements.find(
    (movement) => !movement.closure && movement.stage === "destination_review" && !movement.acceptedUnitId,
  )!;

  it.each([
    ["coordinator", "Withdraw referral", "Review and corrections"],
    ["bed_manager", "Review and corrections", "Withdraw referral"],
  ] as const)("the %s desk reads %s", (role, shown, hidden) => {
    onAPhone();
    navigation.pathname = `/bedchart/people/${target.id}`;
    act(() => setDeskRole(role, navigation.pathname));
    show(<PatientNowScreen movementId={target.id} />);
    expect(screen.getAllByText(shown, { exact: true }).length).toBeGreaterThan(0);
    expect(screen.queryByText(hidden, { exact: true })).toBeNull();
  });
});

describe("D-432: a start time later than now says it records as yesterday", () => {
  function StartTime() {
    // 10:00 am on a board day.
    const time = useRestrictivePracticeTime(3 * MINUTES_PER_DAY + 10 * 60, undefined, true);
    return (
      <>
        <input aria-label="Started at" value={time.text} onChange={(event) => time.setText(event.target.value)} />
        <RestrictivePracticeDateFields label="Started at" time={time} />
      </>
    );
  }

  it("warns for 11 pm typed at 10 am, and says nothing for 9 am", () => {
    show(<StartTime />);
    const box = screen.getByLabelText("Started at");
    fireEvent.change(box, { target: { value: "23:00" } });
    expect(screen.getByTestId("ward-rp-rolled-back")).toHaveTextContent(
      /^Records as .*yesterday.*Add a date if that is wrong\.$/u,
    );
    fireEvent.change(box, { target: { value: "09:00" } });
    expect(screen.queryByTestId("ward-rp-rolled-back")).toBeNull();
  });
});
