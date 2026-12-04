import { describe, expect, it } from "vitest";
import { validSharedCommand } from "../backend/ward-flow/command-schemas";

/** R16 (30 Nov 2026 audit): the shared server refuses a whole-settings save that carries no starting base. */
describe("R16: SET_CONFIGURATION needs its base on the shared server", () => {
  const command = { type: "SET_CONFIGURATION", role: "coordinator", now: 642, payload: {} };
  it("refuses a save with no base configuration", () => {
    expect(validSharedCommand(command)).toBe(false);
  });
  it("accepts a save that carries the base it started from", () => {
    expect(validSharedCommand({ ...command, baseConfiguration: {} })).toBe(true);
  });
});
