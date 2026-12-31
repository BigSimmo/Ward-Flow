import { describe, it } from "vitest";
import { dueAtSweepCodes, runDueAtSweep } from "./helpers/ward-legal-figure-sweep";

// Shard 1 of 16 of the dueAt provenance sweep; see helpers/ward-legal-figure-sweep.ts.
// Shards 1 to 8 run supplyDueAt=false and shards 9 to 16 supplyDueAt=true, each for code group 1 of 8,
// so the two passes run in parallel files (Josh, 31 Dec 2026). Together the 16 files run exactly the
// cases the 8 two-pass files ran.
// Each case allows 600 s: under CI coverage the sweeps ran past 300 s on 26 Oct 2026 (#874, #872).
const codes = dueAtSweepCodes(0);

describe("Mental Health Act figures cannot return to the ward model", () => {
  it(`every dueAt the sweep produces, of any code, through any event, traces to a value this file supplied (Forms ${codes.join(", ")}; supplyDueAt=false)`, () => {
    runDueAtSweep(false, codes);
  }, 600_000);
});
