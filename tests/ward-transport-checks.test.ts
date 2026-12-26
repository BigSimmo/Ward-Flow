import { describe, expect, it } from "vitest";

import { seedWardFlowState, wardFlowReducer } from "@/components/ward-management/ward-flow-reducer";
import type { Movement } from "@/components/ward-management/ward-model";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import {
  arrivalGaps,
  collectionGaps,
  holdEndsBeforeEta,
  instantFromEstimatedTimeInputs,
  instantFromEtaText,
  legalNowTransportStatus,
  packRequirement,
  transportExceptionRecord,
  transportAnswersBlockedReason,
  transportAnswersMissing,
  transportBookingDay,
  transportAnswerWarnings,
  transportCadToFollow,
  transportExceptionText,
  transportStatusClashes,
} from "@/components/ward-management/ward-transport-checks";
import {
  PACK_SLOTS,
  packForm,
  packNeedsForms,
  packRequired,
} from "@/components/ward-management/officer/officer-forms-pack";
import { instantFromDateAndTimeInputs } from "@/components/ward-management/legal-forms/legal-forms-view";

/** Audit fixes, 13 Oct 2026 (transport group): the shared transport checks and what the engine records. */
const job = (fields: Partial<Movement>) => fields as unknown as Movement;
/** The live wards the paperwork rule reads for the destination's site. */
const UNITS = seedWardFlowState().units;

describe("transport status from Legal now (A4-7)", () => {
  it("reads voluntary only for a voluntary patient, involuntary for every other status", () => {
    expect(legalNowTransportStatus(job({ legalStatus: "Voluntary" }))).toBe("voluntary");
    expect(legalNowTransportStatus(job({ legalStatus: "Involuntary inpatient" }))).toBe("involuntary");
    expect(legalNowTransportStatus(job({ legalStatus: "Referred for psychiatric examination" }))).toBe("involuntary");
    expect(legalNowTransportStatus(job({}))).toBeUndefined();
  });

  it("flags a booking that disagrees with the form in force", () => {
    const form4c = job({ legalStatus: "Involuntary inpatient" });
    expect(transportStatusClashes(form4c, "voluntary")).toBe(true);
    expect(transportStatusClashes(form4c, "involuntary")).toBe(false);
    expect(transportStatusClashes(form4c, undefined)).toBe(false);
  });
});

describe("forms pack requirement (A4-12)", () => {
  it("needs no pack for a voluntary patient whose booking recorded no status", () => {
    const embleton = job({ legalStatus: "Voluntary", transport: { id: "t", provider: "Ambulance service" } as never });
    expect(packRequirement(embleton)).toBe("not_required");
    expect(packRequired(embleton)).toBe(false);
    expect(packNeedsForms(embleton)).toBe(false);
  });

  it("needs the pack when the form in force is involuntary, even if the booking says voluntary", () => {
    const wrongBooking = job({
      legalStatus: "Involuntary inpatient",
      transport: { id: "t", provider: "Ambulance service", transportLegalStatus: "voluntary" } as never,
    });
    expect(packRequirement(wrongBooking)).toBe("required");
    expect(packNeedsForms(wrongBooking)).toBe(true);
  });

  it("keeps a job with no status anywhere on the pack, but out of the Need forms count", () => {
    const unknown = job({ transport: { id: "t", provider: "Ambulance service" } as never });
    expect(packRequirement(unknown)).toBe("unknown");
    expect(packRequired(unknown)).toBe(true);
    expect(packNeedsForms(unknown)).toBe(false);
  });
});

describe("forms pack Referral or order slot (Josh, 4 Dec 2026)", () => {
  const upload = (formName: string) =>
    ({ id: formName, formName, fileName: "f.pdf", sizeBytes: 1, uploadedAt: 1 }) as never;
  const withForm = (formName: string) => job({ uploadedForms: [upload(formName)] });

  it.each(["1A", "1B", "3B", "3D", "6A"])("fills the slot with Form %s", (code) => {
    expect(packForm(withForm(`Form ${code}`), "legal")?.formName).toBe(`Form ${code}`);
    expect(packForm(withForm(`Form ${code}`), "order")).toBeUndefined();
  });

  it("does not fill the slot with Form 4C, which belongs to the Transport order slot", () => {
    expect(packForm(withForm("Form 4C"), "legal")).toBeUndefined();
    expect(packForm(withForm("Form 4C"), "order")?.formName).toBe("Form 4C");
  });

  it("offers 3B and 6A when uploading to the slot", () => {
    expect(PACK_SLOTS.find((slot) => slot.key === "legal")?.codes).toEqual(["1A", "1B", "3B", "3D", "6A"]);
  });
});

describe("ETA against the bed hold (A4-2)", () => {
  it("returns the hold end only when the ETA falls after it", () => {
    const held = job({ pullExpiresAt: 669 });
    expect(holdEndsBeforeEta(held, 690)).toBe(669);
    expect(holdEndsBeforeEta(held, 660)).toBeUndefined();
    expect(holdEndsBeforeEta(job({}), 690)).toBeUndefined();
  });
});

describe("collection gaps (A4-11, S-2)", () => {
  it("names the missing Form 4A for a pack job and an unrecorded fit to travel", () => {
    expect(collectionGaps(job({ legalStatus: "Involuntary inpatient" }), UNITS)).toEqual([
      "transport_order_missing",
      "fit_to_travel_missing",
    ]);
  });

  it("has nothing open once Form 4A is uploaded and the patient is cleared", () => {
    expect(
      collectionGaps(
        job({
          legalStatus: "Involuntary inpatient",
          medicalClearance: { cleared: true, at: 1 },
          uploadedForms: [
            { id: "f", formName: "Form 4A transport order", fileName: "4a.pdf", sizeBytes: 1, uploadedAt: 1 } as never,
          ],
        }),
        UNITS,
      ),
    ).toEqual([]);
  });

  it("asks only for fit to travel on a voluntary transfer", () => {
    expect(collectionGaps(job({ legalStatus: "Voluntary" }), UNITS)).toEqual(["fit_to_travel_missing"]);
  });
});

describe("recorded exceptions", () => {
  it("accepts known gaps and reasons and refuses anything else", () => {
    const ok = transportExceptionRecord(
      { gaps: ["fit_to_travel_missing"], reason: "urgent_to_follow" },
      5,
      "coordinator",
      "collected",
    );
    expect(ok).toEqual({
      at: 5,
      by: "coordinator",
      step: "collected",
      gaps: ["fit_to_travel_missing"],
      reason: "urgent_to_follow",
    });
    expect(typeof ok === "string" ? ok : transportExceptionText(ok)).toBe(
      "Fit to travel not recorded. Urgent move, record to follow",
    );
    expect(typeof transportExceptionRecord({ gaps: [], reason: "paper_sighted" }, 5, "officer", "collected")).toBe(
      "string",
    );
    expect(
      typeof transportExceptionRecord({ gaps: ["fit_to_travel_missing"], reason: "typed" }, 5, "officer", "collected"),
    ).toBe("string");
  });

  it("stores the booking's exception on the job and refuses a malformed one", () => {
    const state = seedWardFlowState();
    const movement = state.movements.find((candidate) => candidate.id === "WF-011")!;
    const base = {
      type: "BOOK_TRANSPORT" as const,
      role: "coordinator" as const,
      now: NOW_ANCHOR,
      movementId: movement.id,
      provider: "Ambulance service" as const,
      escortRequired: true,
      cadNumber: "CAD-SYN-1",
      transportLegalStatus: "voluntary" as const,
      estimatedAt: NOW_ANCHOR + 30,
    };
    const refused = wardFlowReducer(state, {
      ...base,
      exception: { gaps: ["legal_status_differs"], reason: "nope" as never },
    });
    expect(refused.movements.find((m) => m.id === movement.id)!.transport).toBeUndefined();
    expect(refused.rejections.at(-1)?.reason).toMatch(/exception reason/);

    const booked = wardFlowReducer(state, {
      ...base,
      exception: { gaps: ["legal_status_differs"], reason: "treating_team_confirmed" },
    });
    expect(booked.movements.find((m) => m.id === movement.id)!.transport!.exceptions).toEqual([
      {
        at: NOW_ANCHOR,
        by: "coordinator",
        step: "booked",
        gaps: ["legal_status_differs"],
        reason: "treating_team_confirmed",
      },
    ]);
  });

  it("records a collection with an open check and never blocks it", () => {
    let state = seedWardFlowState();
    state = wardFlowReducer(state, {
      type: "TRANSPORT_EN_ROUTE",
      role: "officer",
      now: NOW_ANCHOR,
      movementId: "WF-005",
    });
    state = wardFlowReducer(state, {
      type: "PATIENT_COLLECTED",
      identityChecked: true,
      role: "officer",
      now: NOW_ANCHOR + 1,
      movementId: "WF-005",
      exception: { gaps: ["transport_order_missing"], reason: "paper_sighted" },
    });
    const movement = state.movements.find((m) => m.id === "WF-005")!;
    expect(movement.stage).toBe("moving");
    expect(movement.transport!.exceptions).toEqual([
      {
        at: NOW_ANCHOR + 1,
        by: "officer",
        step: "collected",
        gaps: ["transport_order_missing"],
        reason: "paper_sighted",
      },
    ]);
  });
});

describe("arrival gaps with no transport leg (audit r1 item 4)", () => {
  it("asks fit to travel only when nobody collected the patient and no clearance is recorded", () => {
    expect(arrivalGaps(job({}))).toEqual(["fit_to_travel_missing"]);
    expect(arrivalGaps(job({ medicalClearance: { cleared: true, at: 0 } }))).toEqual([]);
    expect(arrivalGaps(job({ transport: { collectedAt: 5 } as never }))).toEqual([]);
  });
});

describe("every time box reads a typed clock time by the same rule", () => {
  // Minute 600 of day 2 is 10:00, two days after day zero.
  const now = 2 * 1440 + 600;
  const startOfToday = 2 * 1440;

  it("reads up to three digits on the patient page as minutes from now", () => {
    expect(instantFromEtaText("45", now)).toBe(now + 45);
    expect(instantFromEtaText("~45 min", now)).toBe(now + 45);
    expect(instantFromEtaText("+120m", now)).toBe(now + 120);
  });

  it("reads four digits on the patient page as a clock time, not 930 minutes", () => {
    expect(instantFromEtaText("0930", now)).toBe(startOfToday + 570);
    expect(instantFromEtaText("9:30", now)).toBe(startOfToday + 570);
    expect(instantFromEtaText("09:30 AWST", now)).toBe(startOfToday + 570);
    expect(instantFromEtaText("0930 tomorrow", now)).toBe(startOfToday + 1440 + 570);
  });

  it("refuses rather than guesses on the patient page", () => {
    expect(instantFromEtaText("", now)).toBeUndefined();
    expect(instantFromEtaText("2460", now)).toBeUndefined();
    expect(instantFromEtaText("soon", now)).toBeUndefined();
  });

  it("reads the legal form time box by the same rule", () => {
    const dayZero = new Date("2026-10-01T00:00:00+08:00");
    const expected = instantFromDateAndTimeInputs("2026-10-02", "09:30", dayZero);
    expect(expected).toBe(1440 + 570);
    expect(instantFromDateAndTimeInputs("2026-10-02", "9:30", dayZero)).toBe(expected);
    expect(instantFromDateAndTimeInputs("2026-10-02", "0930", dayZero)).toBe(expected);
    expect(instantFromDateAndTimeInputs("2026-10-02", "930", dayZero)).toBeUndefined();
    expect(instantFromDateAndTimeInputs("2026-10-02", "24:00", dayZero)).toBeUndefined();
  });
});

// Blocker mock-up, Josh approved 26 Oct 2026: the booking popup names the answers still missing.
describe("transport booking answers still missing", () => {
  const blank = {
    provider: undefined,
    escortRequired: undefined,
    cadNumber: "",
    transportLegalStatus: undefined,
    estimatedTime: "",
    estimatedDay: "today",
  } as const;

  // W32 (Josh's card 3, 5 Nov 2026): a blank estimated time warns, so neither it nor the CAD number
  // is an answer still missing.
  it("lists every unanswered question in the popup's order, and the CAD number is not one of them", () => {
    expect(transportAnswersMissing(blank, NOW_ANCHOR)).toEqual(["provider", "escort", "legalStatus"]);
    expect(transportAnswersBlockedReason(blank, NOW_ANCHOR)).toBe(
      "Before booking, choose who is collecting the patient, answer the escort question, state whether the transport is voluntary or involuntary.",
    );
    expect(transportAnswerWarnings(blank)).toEqual(["estimated arrival"]);
    expect(transportAnswerWarnings({ ...blank, estimatedTime: "13:30" })).toEqual([]);
  });

  // Josh, 31 Oct 2026 (yes): the form starts with neither Today nor Tomorrow. Item 44 (30 Nov 2026
  // rulings): a time still to come today is today, so the day is a missing answer only once the
  // typed time has passed today (10:42 here). W32: with no time at all, neither is asked.
  it("asks for the day only when the typed time has passed today and neither is chosen", () => {
    const noDay = { ...blank, estimatedDay: undefined };
    expect(transportAnswersMissing(noDay, NOW_ANCHOR)).toEqual(["provider", "escort", "legalStatus"]);
    expect(transportAnswersMissing({ ...noDay, estimatedTime: "13:30" }, NOW_ANCHOR)).toEqual([
      "provider",
      "escort",
      "legalStatus",
    ]);
    expect(transportBookingDay({ ...noDay, estimatedTime: "13:30" }, NOW_ANCHOR)).toBe("today");
    expect(transportAnswersBlockedReason({ ...noDay, estimatedTime: "09:30" }, NOW_ANCHOR)).toBe(
      "Before booking, choose who is collecting the patient, choose today or tomorrow, answer the escort question, state whether the transport is voluntary or involuntary.",
    );
    expect(transportAnswersMissing({ ...noDay, estimatedTime: "10:42" }, NOW_ANCHOR)).toEqual([
      "provider",
      "day",
      "escort",
      "legalStatus",
    ]);
    expect(transportBookingDay({ estimatedTime: "09:30", estimatedDay: "tomorrow" }, NOW_ANCHOR)).toBe("tomorrow");
    // A day chosen earlier gives way once the time is still to come today.
    expect(transportBookingDay({ estimatedTime: "13:30", estimatedDay: "tomorrow" }, NOW_ANCHOR)).toBe("today");
    expect(instantFromEstimatedTimeInputs("13:30", undefined, NOW_ANCHOR)).toBeUndefined();
  });

  it("books a blank CAD number as CAD to follow, and still refuses a typed placeholder", () => {
    const answered = {
      ...blank,
      provider: "Ambulance (St John)" as never,
      escortRequired: true,
      transportLegalStatus: "involuntary" as never,
      estimatedTime: "13:30",
    };
    expect(transportAnswersMissing(answered, NOW_ANCHOR)).toEqual([]);
    expect(transportAnswersBlockedReason(answered, NOW_ANCHOR)).toBeUndefined();
    expect(transportCadToFollow(answered)).toBe(true);
    expect(transportCadToFollow({ ...answered, provider: "Ward escort" as never })).toBe(false);
    expect(transportCadToFollow({ ...answered, cadNumber: "CAD-2026-0001" })).toBe(false);
    expect(transportAnswersBlockedReason({ ...answered, cadNumber: "TBC" }, NOW_ANCHOR)).toMatch(/placeholder/);
  });
});
