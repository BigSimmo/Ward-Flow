import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { BED_PULL_UNDONE_REASON } from "@/components/ward-management/ward-undone-pull";

describe("undone bed pull closure reason", () => {
  it("matches the reason the engine writes when a bed pull is undone", () => {
    const engine = readFileSync("src/components/ward-management/ward-flow-placement-events.ts", "utf8");
    expect(engine).toContain(`reason: ${JSON.stringify(BED_PULL_UNDONE_REASON)}`);
  });
});
