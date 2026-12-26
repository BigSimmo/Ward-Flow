import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { TeamHome } from "@/components/ward-management/community/team-2026/team-home";
import { MidlandPhone } from "@/components/ward-management/community/team-2026/midland-phone";
import { contactSavedLine } from "@/components/ward-management/community/use-community-contact-save";
import {
  CLINICAL_FOLLOW_UP_RESULTS,
  CLINICAL_FOLLOW_UP_WORDS,
  isClinicalFollowUp,
  latestFollowUps,
} from "@/components/ward-management/ward-clinical-follow-up";

/** Clinical sitting 26 Dec 2026, Q25: a phone call counts as follow-up, as its own answer. */
describe("Spoke by phone (clinical sitting 26 Dec 2026, Q25)", () => {
  beforeEach(() => window.localStorage.clear());

  it("is its own answer, second after Seen, and older results still load", () => {
    expect(CLINICAL_FOLLOW_UP_RESULTS.map((r) => CLINICAL_FOLLOW_UP_WORDS[r])).toEqual([
      "Seen",
      "Spoke by phone",
      "Did not attend",
      "Rebooked",
    ]);
    for (const result of ["seen", "phone", "dna", "rebooked"])
      expect(isClinicalFollowUp({ umrn: "UM200288", result })).toBe(true);
    expect(isClinicalFollowUp({ umrn: "UM200288", result: "texted" })).toBe(false);
    expect(latestFollowUps([{ at: 5, followUp: { umrn: "UM200288", result: "phone" } }]).get("UM200288")?.result).toBe(
      "phone",
    );
  });

  it("says what was saved and for whom", () => {
    expect(contactSavedLine({ umrn: "UM200288", result: "phone" }, "Thornbury, Cleo")).toBe(
      "Saved for Thornbury, Cleo: Spoke by phone.",
    );
    expect(contactSavedLine(undefined, "Thornbury, Cleo")).toContain("still needs follow-up");
    expect(contactSavedLine(undefined, undefined)).toContain("does not record patient");
  });

  it("on a phone, Record clears the person from due, and the computer page agrees", () => {
    const { unmount } = render(
      <MidlandPhone section="home" open={vi.fn()} onRecordContact={vi.fn()} onReferFromTeam={vi.fn()} />,
    );
    expect(screen.getByText("7-day follow-up due today")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^Record(?! contact)/ }));
    expect(screen.queryByText("7-day follow-up due today")).toBeNull();
    expect(screen.getByText(/^Contact recorded at/)).toBeInTheDocument();
    unmount();
    render(<TeamHome go={vi.fn()} now="10:00" />);
    expect(screen.queryByText("7-day follow-up due today")).toBeNull();
  });
});
