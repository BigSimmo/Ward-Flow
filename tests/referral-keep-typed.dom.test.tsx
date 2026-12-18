import { renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { useKeepTypedOnAdd } from "@/components/ward-management/referrals/referral-keep-typed";

function slice(over: Record<string, unknown> = {}) {
  return {
    setAgeBand: vi.fn(),
    setCatchmentSuburb: vi.fn(),
    setCatchmentTeam: vi.fn(),
    setCatchmentService: vi.fn(),
    setHomeRegion: vi.fn(),
    setCatchmentConfirmed: vi.fn(),
    setReferralSex: vi.fn(),
    setReferralGender: vi.fn(),
    noPatientChosen: true,
    patientAddedInForm: false,
    activePatientKey: "",
    ageBand: "",
    catchmentSuburb: "",
    catchmentTeam: "",
    catchmentService: "",
    catchmentConfirmed: false,
    homeRegion: "",
    referralSex: "",
    referralGender: "",
    ...over,
  };
}

describe("item 68: typed answers carried only to a person added in the form", () => {
  it("carries an age band typed before a new person is added", () => {
    const first = slice({ ageBand: "Adult" });
    const { rerender, result } = renderHook((s) => useKeepTypedOnAdd(s), { initialProps: first });
    const added = slice({
      ...first,
      noPatientChosen: false,
      patientAddedInForm: true,
      activePatientKey: "new-1",
      ageBand: "",
    });
    rerender(added);
    expect(added.setAgeBand).toHaveBeenCalledWith("Adult");
    expect(result.current).toEqual([]);
  });

  it("carries nothing when a person is chosen first and then a new person is added", () => {
    const first = slice({ ageBand: "Adult" });
    const { rerender } = renderHook((s) => useKeepTypedOnAdd(s), { initialProps: first });
    rerender(slice({ noPatientChosen: false, activePatientKey: "WF-001", ageBand: "Youth" }));
    const added = slice({ noPatientChosen: false, patientAddedInForm: true, activePatientKey: "new-1", ageBand: "" });
    rerender(added);
    expect(added.setAgeBand).not.toHaveBeenCalled();
  });
});
