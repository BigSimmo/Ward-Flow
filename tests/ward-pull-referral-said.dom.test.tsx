// Clinical sitting 26 Dec 2026, Q4 (S4, R2-13-06): the bed pull sheet says which legal form the referral
// named and leaves the legal status for staff to choose. D-188: a fact is filled in only from a record
// that holds it, so an ED board with no form never answers "No form" over the referral. Synthetic only.
import { cleanup, render, screen, within } from "@testing-library/react";
import { useState, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import { acceptedReferralsAwaitingPull } from "@/components/ward-management/referrals/accepted-ward-referral";
import { startsAcceptedJourneyAtEd } from "@/components/ward-management/referrals/accepted-awaiting-pull";
import { PullAcceptedReferral } from "@/components/ward-management/referrals/pull-accepted-referral";
import { isWaitingInEd } from "@/components/ward-management/ward-ed-presence";
import { WardFlowOverride, WardFlowProvider, useWardFlow } from "@/components/ward-management/ward-flow-provider";
import type { Movement } from "@/components/ward-management/ward-model";
import { allEmergencyDepartments, NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { ToastProvider } from "@/components/wf";

afterEach(cleanup);

/** The first accepted ED referral, its Legal status answer set, and (when asked) an ED board wait for the person. */
function Sheet({ said, edWait, wardTransfer }: { said: string; edWait?: Partial<Movement>; wardTransfer?: true }) {
  const flow = useWardFlow();
  const [scene] = useState(() => {
    const found = acceptedReferralsAwaitingPull(flow.referrals, flow.units, flow.movements).find(
      (entry) => entry.startsJourney && startsAcceptedJourneyAtEd(entry.referral.source) && entry.referral.intake,
    )!;
    const referral = {
      ...found.referral,
      intake: { ...found.referral.intake!, legalStatus: said },
      ...(wardTransfer ? { source: "psychiatric_ward" as const, originUnitId: found.unitId } : {}),
    };
    const ed = allEmergencyDepartments().find((place) => place.siteCode === referral.originSiteCode)!;
    const template = flow.movements.find((movement) => isWaitingInEd(movement))!;
    const wait = {
      ...template,
      id: "WF-TEST-WAIT",
      patientId: referral.patientId,
      referralId: undefined,
      originEdId: ed.id,
      legalForm: undefined,
      ...edWait,
    } as Movement;
    return { item: { ...found, referral }, movements: edWait ? [...flow.movements, wait] : flow.movements };
  });
  return (
    <WardFlowOverride value={{ ...flow, movements: scene.movements }}>
      <PullAcceptedReferral item={scene.item} onDone={() => {}} />
    </WardFlowOverride>
  );
}

function open(props: Parameters<typeof Sheet>[0]) {
  render(
    <ToastProvider>
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <Sheet {...props} />
      </WardFlowProvider>
    </ToastProvider>,
  );
}

const checked = () =>
  within(screen.getByTestId("ward-pull-accepted-legal-status"))
    .getAllByRole<HTMLInputElement>("radio")
    .filter((radio) => radio.checked);
const form = () => screen.getByTestId<HTMLSelectElement>("ward-pull-accepted-legal-form");

describe("bed pull sheet: what the referral said (sitting Q4)", () => {
  it("never opens with No form when the ED board has none and the referral named one", () => {
    open({ said: "Form 3A", edWait: { legalStatus: "Voluntary" } });
    expect(form().value).toBe("");
    expect(checked()).toEqual([]);
    expect(screen.getByTestId("ward-pull-accepted-legal-status")).toHaveTextContent(
      "Referral said: Form 3A. Choose the legal status.",
    );
    expect(screen.getByTestId("ward-pull-accepted-confirm")).toHaveAttribute("aria-disabled", "true");
  });

  it("asks for the status when only the referral names a form", () => {
    open({ said: "Form 3A" });
    expect(checked()).toEqual([]);
    // S4: the referral's form is shown, never chosen, when there is no ED record.
    expect(form().value).toBe("");
    expect(screen.getByTestId("ward-pull-accepted-legal-status")).toHaveTextContent(
      "Referral said: Form 3A. Choose the legal status.",
    );
  });

  it("fills the sending ward's form on a ward-to-ward transfer and asks to confirm it (D-562 item 9)", () => {
    open({ said: "Form 3A", wardTransfer: true });
    expect(form().value).toBe("3A");
    // The status is still the desk's to choose: none is worked out from the form (WT-06).
    expect(checked()).toEqual([]);
    expect(screen.getByTestId("ward-pull-accepted-confirm-form")).toHaveTextContent("Confirm it is still current.");
  });

  it("keeps the ED board's own No form when the referral said Voluntary", () => {
    open({ said: "Voluntary", edWait: { legalStatus: "Voluntary" } });
    expect(checked()).toHaveLength(1);
    expect(form().selectedOptions[0]).toHaveTextContent("No form");
    expect(screen.queryByText(/Referral said/u)).toBeNull();
  });

  it("shows recorded sex and gender, and the referral's risks, with the placement", () => {
    open({ said: "Voluntary" });
    expect(screen.getByTestId("ward-pull-accepted-sex-gender")).toHaveTextContent(/from the patient record$/u);
    expect(screen.getByTestId("ward-pull-accepted-risk")).not.toBeEmptyDOMElement();
  });
});
