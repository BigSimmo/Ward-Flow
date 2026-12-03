import { describe, expect, it } from "vitest";
import { SCHEMA_TYPES, validSharedCommand } from "../backend/ward-flow/command-schemas";
import { EVENT_ROLE } from "@/components/ward-management/ward-flow-events";

describe("shared command wire fields", () => {
  it("covers every accepted command type", () => {
    expect([...SCHEMA_TYPES].sort()).toEqual(Object.keys(EVENT_ROLE).sort());
  });

  it("keeps the desk role and bounded JSON checks before any handler", () => {
    const command = { type: "BOOK_TRANSPORT", movementId: "WF-01", transportLegalStatus: "voluntary" };
    const answered = { ...command, provider: "St John Ambulance", escortRequired: false };
    expect(validSharedCommand({ ...answered, role: "community", actingPlaceId: "synthetic-team" })).toBe(true);
    expect(validSharedCommand({ ...answered, role: "demo" })).toBe(false);
    expect(validSharedCommand({ ...answered, role: "community", added: "x".repeat(4_001) })).toBe(false);
  });

  it("accepts current and older transport envelopes without filling in blank answers", () => {
    const command = {
      type: "BOOK_TRANSPORT",
      role: "community",
      movementId: "WF-01",
      actingPlaceId: "synthetic-team",
      provider: "St John Ambulance",
      escortRequired: false,
      transportLegalStatus: "voluntary",
    };
    expect(validSharedCommand(command)).toBe(true);
    expect(validSharedCommand({ ...command, cadNumber: "", estimatedAt: 720, newClientFact: ["future"] })).toBe(true);
    expect(command).not.toHaveProperty("cadNumber");
    expect(validSharedCommand({ ...command, transportLegalStatus: null })).toBe(false);
    expect(validSharedCommand({ ...command, escortRequired: "false" })).toBe(false);
    expect(validSharedCommand({ ...command, estimatedAt: "12:00" })).toBe(false);
    const withoutEscort: Partial<typeof command> = { ...command };
    delete withoutEscort.escortRequired;
    expect(validSharedCommand(withoutEscort)).toBe(false);
  });

  it("checks observations and their target shape while still leaving domain rules to the handler", () => {
    const command = {
      type: "RECORD_OBSERVATION_LEVEL",
      role: "ward",
      target: { kind: "admission", admissionId: "AD-01", actingUnitId: "synthetic-ward" },
      observation: { level: "general", intervalMinutes: null, reviewAt: null },
    };
    expect(validSharedCommand(command)).toBe(true);
    expect(validSharedCommand({ ...command, target: { kind: "admission", admissionId: "AD-01" } })).toBe(false);
    expect(validSharedCommand({ ...command, target: { kind: "movement", movementId: "WF-01" } })).toBe(true);
    expect(validSharedCommand({ ...command, observation: { ...command.observation, intervalMinutes: "30" } })).toBe(
      false,
    );
  });

  it.each([
    { type: "RECORD_RESTRICTIVE_PRACTICE_START", admissionId: "AD-01", practice: "seclusion", startedAt: 720 },
    { type: "RECORD_RESTRICTIVE_PRACTICE_END", episodeId: "RP-01", endedAt: 750 },
  ])("accepts a supported downtime entry or the original envelope for $type", (entry) => {
    const command = { ...entry, role: "ward", unitId: "synthetic-ward" };
    expect(validSharedCommand(command)).toBe(true);
    expect(validSharedCommand({ ...command, lateEntryReason: "late-post-downtime" })).toBe(true);
    expect(validSharedCommand({ ...command, lateEntryReason: "another reason" })).toBe(false);
    expect(validSharedCommand({ ...command, lateEntryReason: null })).toBe(false);
  });

  it("accepts an omitted or numeric discharge time and rejects a malformed time", () => {
    const command = {
      type: "RECORD_PATIENT_DISCHARGE",
      role: "ward",
      actingUnitId: "synthetic-ward",
      admissionId: "AD-01",
      patientId: "PT-01",
      expectedGeneration: 1,
      expectedRevision: 1,
      leavingDestination: "home",
    };
    expect(validSharedCommand(command)).toBe(true);
    expect(validSharedCommand({ ...command, happenedAt: 720 })).toBe(true);
    expect(validSharedCommand({ ...command, happenedAt: "yesterday" })).toBe(false);
    expect(validSharedCommand({ ...command, happenedAt: null })).toBe(false);
  });

  it("preserves explicit clears and refuses malformed bounded lists", () => {
    expect(
      validSharedCommand({ type: "SET_CLINICALLY_READY", role: "coordinator", admissionId: "AD-01", ready: null }),
    ).toBe(true);
    expect(
      validSharedCommand({
        type: "SET_CLINICALLY_READY",
        role: "coordinator",
        admissionId: "AD-01",
        ready: { since: 720 },
      }),
    ).toBe(false);
    expect(
      validSharedCommand({ type: "ADD_BROADCAST_ALERT_UNITS", role: "coordinator", alertId: "BA-01", unitIds: ["u"] }),
    ).toBe(true);
    expect(
      validSharedCommand({ type: "ADD_BROADCAST_ALERT_UNITS", role: "coordinator", alertId: "BA-01", unitIds: [5] }),
    ).toBe(false);
  });
});
