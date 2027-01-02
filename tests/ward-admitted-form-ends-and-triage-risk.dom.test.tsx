import { createRef, type ReactNode } from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/legal-forms",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

import { wardClinicalRows } from "@/components/ward-management/bed-meeting/tv-clinical-derivations";
import { WardClinicalTvView } from "@/components/ward-management/bed-meeting/tv-clinical-views";
import { LegalFormsScreen } from "@/components/ward-management/legal-forms/legal-forms-screen";
import { PatientGlance } from "@/components/ward-management/patients/patient-glance";
import { formTimeLeft } from "@/components/ward-management/legal-forms/legal-form-time-left";
import { triageGlanceFacts } from "@/components/ward-management/patients/patient-glance-facts";
import { downtimePack, forgetDowntimePack, lastDowntimePack } from "@/components/ward-management/reports/downtime-pack";
import { DowntimePackScreen } from "@/components/ward-management/reports/downtime-pack-screen";
import { ToastProvider } from "@/components/wf";
import { bedListRow } from "@/components/ward-management/ward-bed-list-rows";
import { wardBedItems } from "@/components/ward-management/ward-bed-list-pack-rows";
import { DEFAULT_DUE_SOON_THRESHOLDS, MINUTES_PER_DAY } from "@/components/ward-management/ward-clock";
import { LEAVING_DESTINATIONS } from "@/components/ward-management/ward-admissions";
import { useWardFlow, WardFlowOverride, WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState, type WardFlowState } from "@/components/ward-management/ward-flow-reducer";
import type { LegalForm, LegalStatus } from "@/components/ward-management/ward-model";
import { createPatientResolver } from "@/components/ward-management/ward-patient-resolver";
import { scopeWardFlowState } from "@/components/ward-management/ward-access-state";
import { wardPlaceLookup } from "@/components/ward-management/ward-access-places";
import { isValidSharedWardFlowState } from "@/components/ward-management/ward-shared-state-validation";
import { LEGAL_STATUSES_DIFFER } from "@/components/ward-management/ward-stay-legal";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { WardBedDossierDrawer } from "@/components/ward-management/ward/ward-bed-dossier-drawer";
import type { TriageSignedRecord } from "@/components/ward-management/triage/triage-record";

/**
 * 2 January 2027 audit, faults 9, 10, 12 and 13. A typed end time keeps showing once the person is
 * admitted, the bed panel names both legal statuses when they differ, the downtime pack carries a ward
 * patient's form, and the ward TV never says "Not recorded" beside a signed triage. Synthetic only.
 */
const NOW = NOW_ANCHOR;
const DAY_ZERO = new Date(Date.UTC(2026, 11, 1));
const REFERRED: LegalStatus = "Referred for psychiatric examination";

/** One stay that arrived on `form`, whose patient record holds another status. */
function world(form: LegalForm, stayStatus: LegalStatus = REFERRED, recordStatus = "Involuntary inpatient") {
  const seed = seedWardFlowState();
  const linked = new Set(seed.movements.map((movement) => movement.admissionId));
  const stay = seed.admissions.find(
    (row) => row.state === "occupied" && row.patientId && row.movementId === null && !linked.has(row.id),
  )!;
  const journey = seed.movements.find((movement) => !movement.closure)!;
  const state: WardFlowState = {
    ...seed,
    leaveBeds: seed.leaveBeds.filter((leave) => leave.admissionId !== stay.id),
    patients: seed.patients.map((row) => (row.id === stay.patientId ? { ...row, legalStatus: recordStatus } : row)),
    movements: seed.movements.map((movement) =>
      movement.id === journey.id
        ? {
            ...journey,
            stage: "arrived" as const,
            acceptedUnitId: stay.unitId,
            admissionId: stay.id,
            patientId: stay.patientId!,
            referralId: undefined,
            examination: undefined,
            legalStatus: stayStatus,
            legalForm: form,
            closure: { at: NOW - 60, outcome: "arrived" as const, reason: "Patient arrived at the accepting unit" },
          }
        : movement,
    ),
  };
  const unit = state.units.find((row) => row.id === stay.unitId)!;
  return { state, stay, unit, movement: state.movements.find((row) => row.id === journey.id)! };
}

const on4A = (offset: number): LegalForm => ({ code: "4A", kind: "transport", dueAt: NOW + offset }) as LegalForm;
const on6A = (offset?: number): LegalForm =>
  ({ code: "6A", ...(offset === undefined ? {} : { dueAt: NOW + offset }) }) as LegalForm;

function World({ state, children }: { state: WardFlowState; children: ReactNode }) {
  const flow = useWardFlow();
  return <WardFlowOverride value={{ ...flow, ...state }}>{children}</WardFlowOverride>;
}
const inWorld = (state: WardFlowState, children: ReactNode) =>
  render(
    <WardFlowProvider initialNow={NOW}>
      <World state={state}>{children}</World>
    </WardFlowProvider>,
  );

const figure = (id: string) => Number.parseInt(screen.getByTestId(`ward-legal-figure-${id}`).textContent ?? "", 10);

describe("fault 9: an admitted person's typed end time keeps showing", () => {
  it.each([
    ["Form 4A from arrival", on4A(42), /Ends .+ · within 1 h/u, 1],
    ["Form 6A the ward recorded", on6A(135), /Ends .+ · within 3 h/u, 1],
    ["a time beyond the warnings", on6A(600), /Ends /u, 0],
  ])("Legal forms shows and counts it: %s", (_name, form, words, soon) => {
    const without = { ...form, dueAt: undefined } as LegalForm;
    const first = inWorld(world(without).state, <LegalFormsScreen />);
    const before = figure("soon");
    const upcoming = () => Number(screen.getByText("Upcoming end times").nextElementSibling?.textContent);
    const upcomingBefore = upcoming();
    expect(screen.getByTestId("ward-legal-forms-admitted")).toHaveTextContent("No end time recorded");
    first.unmount();

    inWorld(world(form).state, <LegalFormsScreen />);
    const admitted = screen.getByTestId("ward-legal-forms-admitted");
    expect(admitted).toHaveTextContent(words);
    expect(admitted).not.toHaveTextContent("No end time recorded");
    expect(figure("soon")).toBe(before + soon);
    expect(upcoming()).toBe(upcomingBefore + 1);
    // The figure's own highlight counts the same people.
    if (soon) {
      fireEvent.click(
        within(screen.getByTestId("ward-legal-figure-soon")).queryByRole("button") ??
          screen.getByTestId("ward-legal-figure-soon"),
      );
      expect(screen.getByText(new RegExp(`^${before + soon} of \\d+ highlighted`, "u"))).toBeInTheDocument();
    }
  });

  it("says the one sentence once the typed time has passed, and nothing for a form recorded as ended", () => {
    const passed = inWorld(world(on4A(-5)).state, <LegalFormsScreen />);
    expect(screen.getByTestId("ward-legal-forms-admitted")).toHaveTextContent(
      "Recorded end time passed. Check the paper form.",
    );
    passed.unmount();
    inWorld(world({ ...on6A(30), endedBy: "revoked" }).state, <LegalFormsScreen />);
    expect(screen.getByTestId("ward-legal-forms-admitted")).not.toHaveTextContent(/Ends |within/u);
  });

  it("the patient page and the ward TV say it beside Next form to record", () => {
    const { state, unit, movement, stay } = world(on4A(42));
    const left = formTimeLeft(movement, NOW, DEFAULT_DUE_SOON_THRESHOLDS, DAY_ZERO)!;
    render(<PatientGlance mode="ward" movement={movement} formTimeLeft={left} />);
    expect(screen.getByTestId("ward-patient-glance-legal")).toHaveTextContent(
      `On Form 4A at arrival · ${left.text} · Next form to record`,
    );
    const row = wardClinicalRows({ ...state, unit, now: NOW, dayZero: DAY_ZERO, nameOf: () => "A" }).find(
      (candidate) => candidate.key === stay.id,
    )!;
    expect(row.legal?.text).toContain(`Next form to record, on Form 4A at arrival. ${left.text}`);
    // D-210 item 3: "forms ending soon" counts the soon window, whatever colour the line carries.
    const soonAt = (minutes: number) => {
      const made = world(on4A(minutes));
      return wardClinicalRows({
        ...made.state,
        unit: made.unit,
        now: NOW,
        dayZero: DAY_ZERO,
        nameOf: () => "A",
      }).find((candidate) => candidate.key === made.stay.id)?.legal;
    };
    expect(soonAt(120)).toMatchObject({ tone: "danger", endingSoon: true });
    expect(soonAt(42)?.endingSoon).toBeUndefined();
    expect(soonAt(-5)?.endingSoon).toBeUndefined();
  });
});

const bedOf = ({ state, stay, unit }: ReturnType<typeof world>, criteriaLedOn = true) =>
  wardBedItems({
    ...state,
    unit,
    resolvePatientIdentity: createPatientResolver(state),
    now: NOW,
    criteriaLedOn,
    dayZero: DAY_ZERO,
    wardReferralInbox: () => [],
  }).find((bed) => bed.admissionId === stay.id)!;

describe("fault 10: the bed panel names both legal statuses when they differ", () => {
  it.each([
    ["at arrival on Form 4A", on4A(42), "Next form to record (On Form 4A at arrival)"],
    ["after Form 6A", on6A(), "Form 6A"],
  ])("%s", (_name, form, words) => {
    const at = world(form);
    const bed = bedOf(at);
    // D-64: the tile keeps reading what the criteria card reads.
    expect(bed.legalStatusLabel).toBe("Involuntary inpatient");
    inWorld(
      at.state,
      <WardBedDossierDrawer
        selectedBed={bed.bedNumber}
        bedItem={bed}
        unit={at.unit}
        onClose={() => {}}
        drawerLeavingDestination={LEAVING_DESTINATIONS[0].id}
        setDrawerLeavingDestination={() => {}}
        onRecordLeft={() => {}}
        bedDrawerRef={createRef<HTMLElement>()}
        onKeyDown={() => {}}
      />,
    );
    expect(screen.getByTestId("bed-record-legal-differs")).toHaveTextContent(
      `Patient record: Involuntary inpatient. This stay: ${REFERRED}. ${words}. ${LEGAL_STATUSES_DIFFER}`,
    );
  });

  it("says nothing when the two agree", () => {
    const bed = bedOf(world(on6A(), "Involuntary inpatient"));
    expect(bed.legalDiffers).toBeUndefined();
    expect(bed.legalStatusLabel).toBe("Form 6A Involuntary inpatient");
  });
});

describe("fault 12: the downtime pack carries a ward patient's form and typed end", () => {
  const packOf = ({ state }: ReturnType<typeof world>, bedUnits = state.units) =>
    downtimePack({ ...state, bedUnits, now: NOW, identify: () => "Synthetic person" });

  it.each([
    ["Form 4A", on4A(42)],
    ["Form 6A", on6A(135)],
  ])("%s: on the Legal forms list in end time order, and on the bed row", (_name, form) => {
    const at = world(form);
    const { legalForms } = packOf(at);
    expect(legalForms.find((line) => line.movementId === at.movement.id)?.typedExpiryAt).toBe(form.dueAt);
    const ends = legalForms.map((line) => line.typedExpiryAt ?? Infinity);
    expect(ends).toEqual([...ends].sort((a, b) => a - b));

    const row = bedListRow(bedOf(at) as Parameters<typeof bedListRow>[0], NOW, DAY_ZERO);
    expect(row.formEnd).toMatch(/^Ends /u);
    expect(row.legalStatus).toContain(`Form ${form.code}`);
    expect(row.legalStatus).toContain(LEGAL_STATUSES_DIFFER);
  });

  it("leaves the end blank when none was typed, and another ward's patient off this desk's pack", () => {
    const at = world(on6A());
    expect(packOf(at).legalForms.find((line) => line.movementId === at.movement.id)?.typedExpiryAt).toBeNull();
    expect(bedListRow(bedOf(at) as Parameters<typeof bedListRow>[0], NOW, DAY_ZERO).formEnd).toBe("");
    const others = at.state.units.filter((unit) => unit.id !== at.unit.id);
    expect(packOf(at, others).legalForms.map((line) => line.movementId)).not.toContain(at.movement.id);
  });
});

describe("fault 13: the ward TV shows a signed triage's risks in the patient page's words", () => {
  const signed = (patientId: string, riskFlags: string[], at = NOW - 10): TriageSignedRecord => ({
    patientId,
    at,
    by: "ward",
    urgency: "B",
    outcome: "Accepted",
    legal: "nyr",
    review: "72h",
    riskFlags,
    problems: [],
    actions: [],
    venue: null,
    referralType: null,
  });
  const rowOf = ({ state, unit, stay }: ReturnType<typeof world>, triages: TriageSignedRecord[]) =>
    wardClinicalRows({
      ...state,
      movements: state.movements.map((movement) => ({ ...movement, collectionRiskFlags: undefined })),
      referrals: state.referrals.map((referral) => ({ ...referral, intake: undefined })),
      triages,
      unit,
      now: NOW,
      dayZero: DAY_ZERO,
      nameOf: () => "Synthetic person",
    }).find((row) => row.key === stay.id)!;
  const draw = (row: ReturnType<typeof rowOf>) => {
    render(<WardClinicalTvView rows={[row]} footer={null} />);
    return screen.getByTestId("ward-clinical-row").querySelectorAll("td")[3]!;
  };

  it("shows the last triage, its source and day, and no Not recorded", () => {
    const at = world(on6A());
    const id = at.stay.patientId!;
    const triages = [
      signed(id, ["violence.now.cur"], NOW - MINUTES_PER_DAY),
      signed(id, ["suicide.now.idea", "suicide.bg.att"]),
    ];
    const page = triageGlanceFacts(triages, id, DAY_ZERO).triageRisk!;
    expect(page.words).toContain("Past: Previous suicide attempts");
    const cell = draw(rowOf(at, triages));
    expect(cell).toHaveTextContent(`${page.words}${page.source}`);
    expect(cell).not.toHaveTextContent("Not recorded");
  });

  it("keeps the referral's own answer beside it, and says when the triage marked none", () => {
    const at = world(on6A());
    const row = rowOf(at, [signed(at.stay.patientId!, [])]);
    const cell = draw({ ...row, risks: ["Aggression"] });
    expect(cell).toHaveTextContent("AggressionNo risk flags marked present");
  });

  it("still says Not recorded with no triage", () => {
    expect(draw(rowOf(world(on6A()), []))).toHaveTextContent(/^Not recorded$/u);
  });

  it("a ward TV account is sent the risk marks and day, and none of the triage's other answers", () => {
    const at = world(on6A());
    const other = at.state.admissions.find((row) => row.unitId !== at.unit.id && row.patientId)!;
    const state = {
      ...at.state,
      triages: [signed(at.stay.patientId!, ["suicide.now.idea"]), signed(other.patientId!, ["violence.now.cur"])],
    };
    const { state: wall } = scopeWardFlowState(
      state,
      { role: "ward", scope: { kind: "tv", unitId: at.unit.id } },
      { now: NOW, places: wardPlaceLookup(state.units) },
    );
    expect(wall.triages).toEqual([
      {
        patientId: at.stay.patientId,
        at: NOW - 10,
        riskFlags: ["suicide.now.idea"],
        by: "ward",
        urgency: "G",
        outcome: "No further action",
        legal: "nyr",
        review: "24h",
      },
    ]);
    expect(isValidSharedWardFlowState(JSON.parse(JSON.stringify(wall)))).toBe(true);
  });
});

/** D-569: the outage pack prints the last signed triage's risks beside the referral's, each with its source. */
describe("the downtime pack's risks", () => {
  it("reads the signed triage for a ward bed and keeps the referral's answer", () => {
    const base = seedWardFlowState();
    const stay = base.admissions.find((entry) => entry.state === "occupied" && entry.patientId)!;
    const triages: TriageSignedRecord[] = [
      {
        patientId: stay.patientId!,
        at: NOW - 10,
        by: "ward",
        urgency: "B",
        outcome: "Accepted",
        legal: "vol",
        review: "24h",
        riskFlags: ["suicide.now.idea"],
      },
    ];
    const packWith = (signed: TriageSignedRecord[]) => {
      function Pack() {
        const flow = useWardFlow();
        return (
          <WardFlowOverride value={{ ...flow, triages: signed }}>
            <DowntimePackScreen />
          </WardFlowOverride>
        );
      }
      render(
        <ToastProvider>
          <WardFlowProvider initialNow={NOW}>
            <Pack />
          </WardFlowProvider>
        </ToastProvider>,
      );
      const words = JSON.stringify(lastDowntimePack());
      cleanup();
      forgetDowntimePack();
      return words;
    };
    expect(packWith([])).not.toContain("(triage, ");
    const pack = packWith(triages);
    expect(pack).toMatch(/Risks: Suicidal ideas \(triage, \d+ \w+\)/u);
    expect(pack).toMatch(/\(referral, /u);
  });
});
