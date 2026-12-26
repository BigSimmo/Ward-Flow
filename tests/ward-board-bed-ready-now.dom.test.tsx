// The setup file already loads these matchers; importing them here as well lets the commit-time
// per-file type check see them.
import "@testing-library/jest-dom/vitest";
import { fireEvent, screen, within } from "@testing-library/react";
import { renderWithToasts as render } from "./helpers/with-toasts";
import { useLayoutEffect } from "react";
import { describe, expect, it } from "vitest";

import { WardBoard } from "@/components/ward-management/board/ward-board";
import { WARD_ADMISSIONS_ANCHOR, wardAdmissions } from "@/components/ward-management/ward-admissions-seed";
import { useWardFlow, WardFlowProvider } from "@/components/ward-management/ward-flow-provider";

/** Q5 (D-330): "Record discharge" offers an optional, unticked "Bed ready now". Synthetic seed only. */
type Probe = ReturnType<typeof useWardFlow>;
const probeRef: { current: Probe | null } = { current: null };

function ProviderProbe() {
  const flow = useWardFlow();
  useLayoutEffect(() => {
    probeRef.current = flow;
  });
  return null;
}

function unitWithDueDischarge(): string {
  const due = wardAdmissions.find(
    (a) => a.state === "occupied" && a.expectedDischargeAt !== null && a.expectedDischargeAt <= WARD_ADMISSIONS_ANCHOR,
  );
  if (!due) throw new Error("the seed has nobody due to leave today");
  return due.unitId;
}

function readyReleases(unitId: string) {
  return probeRef.current!.bedReleases.filter(
    (release) => release.unitId === unitId && release.state === "discharged" && !release.preparing,
  ).length;
}

function openLeaving(unitId: string) {
  probeRef.current = null;
  render(
    <WardFlowProvider initialNow={WARD_ADMISSIONS_ANCHOR}>
      <ProviderProbe />
      <WardBoard unitId={unitId} />
    </WardFlowProvider>,
  );
  fireEvent.click(screen.getAllByRole("button", { name: /^Record discharge(, |$)/ })[0]);
  const dialog = screen.getByTestId("ward-board-confirm-dialog");
  fireEvent.change(within(dialog).getByTestId("ward-board-confirm-destination"), {
    target: { value: "discharged-to-the-community" },
  });
  const transport = within(dialog).queryByTestId("ward-board-confirm-transport");
  if (transport) fireEvent.click(within(transport).getByRole("radio", { name: "Gone with transport" }));
  return dialog;
}

describe("Record discharge: Bed ready now (Q5)", () => {
  it("starts unticked with its hint, and unticked the bed goes to Being made ready", () => {
    const unitId = unitWithDueDischarge();
    const dialog = openLeaving(unitId);
    const box = within(dialog).getByRole("checkbox", { name: "Bed ready now" });
    expect(box).not.toBeChecked();
    expect(dialog).toHaveTextContent("Leave unticked and the bed shows as Being made ready.");
    expect(dialog).toHaveTextContent("The bed goes to Being made ready.");
    const before = readyReleases(unitId);
    const rejections = probeRef.current!.rejections.length;
    fireEvent.click(within(dialog).getByRole("button", { name: "Record discharge" }));
    expect(probeRef.current!.rejections).toHaveLength(rejections);
    expect(readyReleases(unitId)).toBe(before);
  });

  it("ticked, it records the bed as ready now", () => {
    const unitId = unitWithDueDischarge();
    const dialog = openLeaving(unitId);
    fireEvent.click(within(dialog).getByRole("checkbox", { name: "Bed ready now" }));
    expect(dialog).toHaveTextContent("The bed is ready.");
    const before = readyReleases(unitId);
    const rejections = probeRef.current!.rejections.length;
    fireEvent.click(within(dialog).getByRole("button", { name: "Record discharge" }));
    expect(probeRef.current!.rejections).toHaveLength(rejections);
    expect(readyReleases(unitId)).toBe(before + 1);
  });

  it("names the checklist items still open, as the bed drawer does, and never blocks (REG-96)", () => {
    const dialog = openLeaving(unitWithDueDischarge());
    expect(within(dialog).getByTestId("ward-board-confirm-checklist")).toHaveTextContent(
      /^Still outstanding: .+\. You can still record the discharge\.$/u,
    );
    expect(within(dialog).getByRole("button", { name: "Record discharge" })).toBeEnabled();
  });
});
