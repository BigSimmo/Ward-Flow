import { render, screen, within } from "@testing-library/react";
import { createRef } from "react";
import { describe, expect, it } from "vitest";

import { patientHref } from "@/components/ward-management/shell/ward-patient-href";
import { wardMovements } from "@/components/ward-management/ward-movements";
import { allUnits, NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { WardArrivalsCorridor } from "@/components/ward-management/ward/ward-arrivals-corridor";
import type { ResolvedPatientInfo } from "@/components/ward-management/ward-patient-resolver";
import { GENERAL_OBSERVATION, observationAt } from "../src/components/ward-management/ward-observation";

/**
 * Audit A1-5 (13 Oct 2026): the arrivals cards used to tag every secure patient "HDU / Close
 * Observation", read from the bed's security alone. Only a recorded observation level is shown.
 */
const SECURE = wardMovements.find((movement) => movement.security === "Secure")!;

function renderCard(overrides: Partial<typeof SECURE>, identity: Partial<ResolvedPatientInfo> = {}) {
  const movement = { ...SECURE, ...overrides };
  render(
    <WardArrivalsCorridor
      unit={allUnits()[0]!}
      accepted={[movement]}
      now={NOW_ANCHOR}
      resolvePatientIdentity={() => ({ displayName: "Synthetic Person", ...identity }) as ResolvedPatientInfo}
      releaseOpenFor={undefined}
      toggleRelease={() => undefined}
      releaseReason={undefined}
      setReleaseReason={() => undefined}
      submitRelease={() => undefined}
      lastActionRejection={undefined}
      dispatch={() => undefined}
      setCheckToken={() => undefined}
      priorRejectionCountRef={createRef<number>() as React.MutableRefObject<number>}
      rejections={[]}
      overrideReasonForm={() => null}
    />,
  );
  return screen.getByTestId(`ward-accepted-${movement.id}`);
}

describe("arrivals cards show only a recorded observation level (A1-5)", () => {
  it("adds no observation tag to a secure patient with none recorded", () => {
    const card = renderCard({ observation: GENERAL_OBSERVATION, highAcuity: false });
    expect(card).not.toHaveTextContent(/HDU|Close Observation|specialling|High-acuity/);
  });

  it("shows a constant observation level only when it is recorded", () => {
    expect(renderCard({ observation: observationAt("within_sight"), highAcuity: false })).toHaveTextContent(
      "Constant within sight (1:1)",
    );
  });

  it("shows a recorded Intermittent level with its interval", () => {
    expect(renderCard({ observation: observationAt("intermittent"), highAcuity: false })).toHaveTextContent(
      "Intermittent, every 15 minutes",
    );
  });

  it("keeps High-acuity nursing beside a recorded level (R2-13-03)", () => {
    const card = renderCard({ observation: observationAt("within_sight"), highAcuity: true });
    expect(card).toHaveTextContent("Constant within sight (1:1)");
    expect(card).toHaveTextContent("High-acuity nursing");
  });

  it("opens the patient page from the name (R2-13-03, clinical sitting 26 Dec 2026)", () => {
    const patient = { id: "PT-SYNTH" } as unknown as ResolvedPatientInfo["patient"];
    renderCard({}, { displayName: "Synthetic Person", formalName: "PERSON, Synthetic", patient });
    expect(screen.getByRole("link", { name: "PERSON, Synthetic" })).toHaveAttribute("href", patientHref("PT-SYNTH"));
  });
});

describe("arrivals names open the record (A-F8)", () => {
  it("links the name to the person's record", () => {
    const patient = { id: "synthetic-1" } as unknown as ResolvedPatientInfo["patient"];
    const card = renderCard({}, { patient, formalName: "Synthetic Person" });
    expect(within(card).getByRole("link", { name: "Synthetic Person" })).toHaveAttribute(
      "href",
      patientHref("synthetic-1"),
    );
  });

  it("leaves a name with no record as plain text", () => {
    const card = renderCard({}, { formalName: "Synthetic Person" });
    expect(within(card).queryByRole("link")).toBeNull();
  });
});
