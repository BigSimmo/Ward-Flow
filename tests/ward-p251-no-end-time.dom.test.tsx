import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { DelaysScreen } from "@/components/ward-management/delays/delays-screen";
import { NextCrossings } from "@/components/ward-management/delays/waiting-next-crossings";
import { boardRows } from "@/components/ward-management/delays/delays-board-model";
import type { DelayGroup } from "@/components/ward-management/delays/delays-derivations";
import { EdScreen } from "@/components/ward-management/ed/ed-screen";
import { LegalFormsScreen } from "@/components/ward-management/legal-forms/legal-forms-screen";
import { nextStep } from "@/components/ward-management/legal-forms/legal-forms-next-step";
import { PatientTransitOperations } from "@/components/ward-management/patients/patient-transit-operations";
import { PatientSearchPage } from "@/components/ward-management/search/patient-search";
import { isOpen } from "@/components/ward-management/ward-derivations";
import { useWardFlow, WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { legalEndMissing } from "@/components/ward-management/ward-legal-form-progression";
import type { Movement } from "@/components/ward-management/ward-model";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

/**
 * P-251 (Josh, 26 Dec 2026): "A form with no end time shows 'No end time recorded' in amber, on lists
 * and in counts." Synthetic seed journeys only.
 */
afterEach(cleanup);

const open = seedWardFlowState().movements.filter(isOpen);
const missing = open.filter(legalEndMissing);
const WORDS = "No end time recorded";

/** Records forms as ended, or changes nothing, from the test's own button. */
function End({ ids }: { ids: string[] }) {
  const { dispatch, now, movements } = useWardFlow();
  return (
    <button
      type="button"
      onClick={() => {
        for (const movementId of ids) {
          const formCode = movements.find((entry) => entry.id === movementId)!.legalForm!.code;
          dispatch({
            type: "RECORD_LEGAL_FORM_DETAILS",
            role: "coordinator",
            now,
            movementId,
            formCode,
            endedBy: "revoked",
          });
        }
      }}
    >
      end forms
    </button>
  );
}

function renderIn(ui: React.ReactNode, ids: string[] = []) {
  render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <End ids={ids} />
      {ui}
    </WardFlowProvider>,
  );
}

const endForms = () => fireEvent.click(screen.getByRole("button", { name: "end forms" }));

/** The shared amber mark: the words beside the kit's warning glyph. */
function amber(scope: HTMLElement): HTMLElement[] {
  return within(scope)
    .queryAllByText(WORDS)
    .filter((node) => /warning/.test(node.previousElementSibling?.getAttribute("class") ?? ""));
}

describe("which forms are flagged", () => {
  const form = (legalForm: Movement["legalForm"]) => legalEndMissing({ legalForm });
  it("flags a current form with none typed, and no other record", () => {
    expect(form({ code: "1A" })).toBe(true);
    expect(form({ code: "4A", kind: "transport" })).toBe(true);
    expect(form({ code: "1A", dueAt: NOW_ANCHOR })).toBe(false);
    expect(form({ code: "1A", endedBy: "revoked" })).toBe(false);
    expect(form({ code: "1A", endedBy: "replaced" })).toBe(false);
    expect(form({ code: "3E" })).toBe(false);
    expect(form(undefined)).toBe(false);
  });

  it("makes Add the end time the next step once the time written is in", () => {
    const base = { ...missing[0]!, examination: undefined, legalForm: { code: "1A" as const } };
    expect(nextStep({ ...base, formedAt: undefined }, NOW_ANCHOR).action).toBe("written");
    expect(nextStep({ ...base, formedAt: NOW_ANCHOR - 60 }, NOW_ANCHOR)).toMatchObject({
      action: "end-time",
      title: "Add the end time",
    });
    expect(
      nextStep({ ...base, formedAt: NOW_ANCHOR - 60, legalForm: { code: "1A", endedBy: "revoked" } }, NOW_ANCHOR)
        .action,
    ).toBe("none");
  });
});

describe("Legal forms", () => {
  const row = (id: string) => document.querySelector<HTMLElement>(`[data-record-key="${id}"]`)!;

  it("shows amber on each row, and counts them in the headline instead of an all clear", () => {
    const timed = open.filter((movement) => movement.legalForm?.dueAt !== undefined).map((movement) => movement.id);
    expect(timed.length).toBeGreaterThan(0);
    renderIn(<LegalFormsScreen />, timed);
    for (const movement of missing) expect(amber(row(movement.id)), movement.id).toHaveLength(1);
    endForms();
    const act = screen.getByTestId("ward-legal-act");
    expect(act).toHaveTextContent(`${missing.length} forms with no end time recorded`);
    expect(act).toHaveAttribute("data-tone", "warning");
    expect(act).not.toHaveTextContent("None passed");
  });

  it("types the first end time from the step, and the row and count follow", () => {
    const target = missing.find((movement) => nextStep(movement, NOW_ANCHOR).action === "end-time")!;
    expect(target).toBeDefined();
    renderIn(<LegalFormsScreen />);
    fireEvent.click(within(row(target.id)).getByRole("button", { name: /^Add the end time for / }));
    const sheet = screen.getByTestId("ward-legal-extend");
    expect(sheet).toHaveTextContent("Type the end time written on the form");
    fireEvent.change(within(sheet).getByTestId("ward-legal-forms-renew-date"), { target: { value: "31/12/2099" } });
    fireEvent.change(within(sheet).getByTestId("ward-legal-forms-renew-expiry"), { target: { value: "14:30" } });
    fireEvent.click(within(sheet).getByTestId("ward-legal-forms-renew-confirm"));
    expect(amber(row(target.id))).toHaveLength(0);
    expect(screen.getByTestId("ward-legal-figure-none")).toHaveTextContent(`${missing.length - 1} no end time`);
  });

  it("offers it in the panel while another step still leads", () => {
    const target = missing.find((movement) => nextStep(movement, NOW_ANCHOR).action === "written")!;
    renderIn(<LegalFormsScreen />);
    fireEvent.click(within(row(target.id)).getAllByRole("button")[0]!);
    fireEvent.click(screen.getByTestId("ward-legal-add-end-time"));
    expect(screen.getByTestId("ward-legal-extend")).toBeInTheDocument();
  });
});

describe("The patient transit panel (REG-3)", () => {
  it("shows amber for a current form with none typed, and none once it is ended", () => {
    const Panel = ({ movement }: { movement: Movement }) => <PatientTransitOperations movement={movement} />;
    renderIn(<Panel movement={missing[0]!} />);
    expect(amber(document.body)).toHaveLength(1);
    cleanup();
    renderIn(<Panel movement={{ ...missing[0]!, legalForm: { ...missing[0]!.legalForm!, endedBy: "revoked" } }} />);
    expect(amber(document.body)).toHaveLength(0);
  });
});

describe("Waiting, Find and the ED board", () => {
  it("Waiting shows amber beside the form, and none once it is ended", () => {
    const shown = () => missing.filter((movement) => screen.queryByTestId(`delays-row-${movement.id}`));
    renderIn(
      <DelaysScreen />,
      missing.map((movement) => movement.id),
    );
    expect(shown().length).toBeGreaterThan(0);
    for (const movement of shown()) expect(amber(screen.getByTestId(`delays-row-${movement.id}`))).toHaveLength(1);
    endForms();
    for (const movement of shown()) expect(amber(screen.getByTestId(`delays-row-${movement.id}`))).toHaveLength(0);
  });

  it("Waiting's next 4 hours counts them beside the legal times", () => {
    const rows = boardRows([{ movements: missing } as unknown as DelayGroup], NOW_ANCHOR);
    renderIn(<NextCrossings rows={rows} now={NOW_ANCHOR} selectedId={null} onPick={() => undefined} />);
    expect(screen.getByTestId("delays-no-end-time")).toHaveTextContent(`${missing.length}no end time recorded`);
  });

  it("Find shows amber on the list and counts them on Forms with an end time", () => {
    renderIn(<PatientSearchPage />);
    expect(amber(document.body).length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: /forms with an end time/ })).toHaveTextContent(
      `${missing.length} with no end time recorded`,
    );
  });

  it("the ED board shows amber under the form, and none once it is ended", () => {
    const target = missing.find((movement) => movement.originEdId === "peel-ed")!;
    renderIn(<EdScreen edId="peel-ed" />, [target.id]);
    expect(amber(screen.getByTestId(`ward-ed-form-no-end-${target.id}`))).toHaveLength(1);
    endForms();
    expect(screen.queryByTestId(`ward-ed-form-no-end-${target.id}`)).toBeNull();
  });
});
