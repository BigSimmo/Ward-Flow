import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { acceptFacts, clearanceWords, referralLegalWords } from "@/components/ward-management/accept-facts";
import { AcceptFactsList } from "@/components/ward-management/accept-facts-list";
import { LegalNotRecordedNote } from "@/components/ward-management/referrals/legal-not-recorded-note";
import { changedSinceAccepted } from "@/components/ward-management/ward/ward-changed-since-accepted";
import type { Movement } from "@/components/ward-management/ward-model";

/* Clinical sitting 26 Dec 2026, Q4 and REG-110. Synthetic values only. */
afterEach(cleanup);

describe("the five accept facts", () => {
  it("shows all five in one order, and says Not recorded for each missing one", () => {
    render(<AcceptFactsList facts={acceptFacts({})} />);
    const list = screen.getByTestId("accept-facts");
    expect([...list.querySelectorAll("dt")].map((term) => term.textContent)).toEqual([
      "Born",
      "Legal",
      "Risk",
      "Observation",
      "Clearance",
    ]);
    expect([...list.querySelectorAll("dd")].map((value) => value.textContent)).toEqual(Array(5).fill("Not recorded"));
  });

  it("reads the recorded clearance before the referral's, and never calls pending a stop (D-211)", () => {
    expect(clearanceWords({ cleared: false }, { cleared: true })).toBe("Not medically cleared");
    expect(clearanceWords(undefined, { cleared: false })).toBe("Not yet cleared");
    expect(clearanceWords(undefined, undefined)).toBeUndefined();
  });

  it("keeps the referral's own legal words and drops a blank or Not recorded one", () => {
    expect(referralLegalWords("Form 1A")).toBe("Form 1A");
    expect(referralLegalWords("Not recorded")).toBeUndefined();
  });
});

describe("REG-110: Legal status not recorded beside Accept", () => {
  it("shows only when the referral gave none", () => {
    const { rerender } = render(<LegalNotRecordedNote legalStatus={undefined} />);
    expect(screen.getByText("Legal status not recorded")).toBeInTheDocument();
    rerender(<LegalNotRecordedNote legalStatus="Voluntary" />);
    expect(screen.queryByText("Legal status not recorded")).toBeNull();
  });
});

describe("changed since the ward accepted (Q5, Q6)", () => {
  const base = { acceptedAt: 100 } as Movement;

  it("names a later legal change, a sending ward's too, and not one from before (PJ-18)", () => {
    const change = (at: number, by: string) => ({ at, by, from: "Voluntary", to: "Detained" });
    const changed = (at: number, by: string) =>
      changedSinceAccepted({ ...base, statusChanges: [change(at, by)] } as unknown as Movement).map(
        (item) => item.label,
      );
    expect(changed(120, "ed")).toEqual(["Legal status changed"]);
    expect(changed(90, "ed")).toEqual([]);
    // A "ward" entry on a journey is the sending ward's, so the accepting ward is told.
    expect(changed(120, "ward")).toEqual(["Legal status changed"]);
  });

  it("names a later clearance answer, and nothing for a ward that has not accepted", () => {
    expect(changedSinceAccepted(base, { cleared: false, at: 130 })).toEqual([
      { key: "clearance", label: "Medical clearance changed", at: 130 },
    ]);
    expect(changedSinceAccepted({} as Movement, { cleared: false, at: 130 })).toEqual([]);
  });
});
