import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ToastProvider } from "@/components/wf";
import type { Admission } from "@/components/ward-management/ward-admissions";
import { MINUTES_PER_DAY, dayOf } from "@/components/ward-management/ward-clock";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import type { BedRelease } from "@/components/ward-management/ward-model";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import type { BedItem } from "@/components/ward-management/ward/ward-bed-tone";
import {
  leavingTomorrowRows,
  leavingTomorrowTitle,
} from "@/components/ward-management/ward/ward-coming-and-going-rows";
import { WardScreen } from "@/components/ward-management/ward/ward-screen";

/** Card 31 (R2-5-01, R2-5-02). Synthetic names only. */
const midnight = dayOf(NOW_ANCHOR) * MINUTES_PER_DAY;
const at = (hour: number, day = 0) => midnight + day * MINUTES_PER_DAY + hour * 60;
const release = (id: string, expectedAt: number): BedRelease => ({
  id,
  unitId: "w",
  admissionId: `AD-${id}`,
  state: "expected",
  expectedAt,
  waitingOn: null,
  blocker: null,
  blockedBy: null,
  preparing: false,
  preparationNote: null,
  confirmedAt: 0,
  confirmedBy: "Ward",
});
const releases = [
  release("late", at(15, 1)),
  release("early", at(10, 1)),
  release("today", at(16)),
  release("later", at(10, 2)),
];
const beds = [{ admissionId: "AD-early", bedNumber: "08", patientAlias: "Ferrowmoor, Alaric" }] as unknown as BedItem[];
const settled = { state: "done", at: 0, by: "ward" } as const;
const admissions = [
  {
    id: "AD-early",
    dischargeChecks: {
      community_follow_up: settled,
      medicines: settled,
      legal_status: settled,
      safety_plan: settled,
      carer_told: settled,
      belongings: settled,
    },
  },
] as unknown as Admission[];

describe("tomorrow's leavers on Ward home", () => {
  it("names them from midday the day before, with the leaving time and the open checklist items", () => {
    expect(leavingTomorrowRows(releases, admissions, beds, at(11))).toEqual([]);
    const rows = leavingTomorrowRows(releases, admissions, beds, at(12));
    expect(rows.map((row) => row.key)).toEqual(["tomorrow-early", "tomorrow-late"]);
    expect(rows[0]).toMatchObject({
      name: "Ferrowmoor, Alaric",
      when: "10:00 am",
      lines: ["Bed 08 · Expected", "Still outstanding: GP letter sent"],
      action: null,
    });
  });

  it("keeps them listed overnight, without calling that day tomorrow", () => {
    expect(leavingTomorrowRows(releases, admissions, beds, at(2, 1))).toHaveLength(2);
    expect(leavingTomorrowTitle(at(13))).toBe("Expected to leave tomorrow");
    expect(leavingTomorrowTitle(at(2, 1))).toBe("Expected to leave from 07:00");
  });
});

describe("This shift on Ward home", () => {
  it("opens from its own link while decisions are still due", async () => {
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <ToastProvider>
          <WardScreen unitId="rph-adult-secure" />
        </ToastProvider>
      </WardFlowProvider>,
    );
    expect(await screen.findByTestId("ward-hero-act-now")).not.toHaveTextContent("Open this shift");
    fireEvent.click(screen.getByRole("button", { name: "This shift" }));
    expect(await screen.findByTestId("ward-shift-sheet")).toBeInTheDocument();
  });
});
