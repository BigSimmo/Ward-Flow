import { describe, expect, it } from "vitest";
import type { z } from "zod";
import { commandFieldSchemas } from "../backend/ward-flow/command-field-schemas";
import { validSharedCommand } from "../backend/ward-flow/command-schemas";
import { EVENT_ROLE, type WardFlowEvent } from "@/components/ward-management/ward-flow-events";
import { seedWardFlowState, wardFlowReducer } from "@/components/ward-management/ward-flow-reducer";
import { WARD_SCENARIOS } from "@/components/ward-management/ward-scenarios";
import { nextEvent, seededRandom } from "./helpers/ward-engine-fuzz";

/*
 * 5 Dec 2026 audit: about 940 lines of server field checks (command-field-schemas.ts) were never
 * tested against what the app sends. This runs every event type the engine fuzz generator can send
 * (its sweep steps visit every builder across any 16 consecutive seeds) through the server's own
 * check, as its permitted desk, and names each type the server would refuse with the field at fault.
 * A refused event is a save that is lost, so a missing required field is caught here, not on a ward.
 */
/**
 * Types where the server is stricter than the event type ON PURPOSE. SET_CONFIGURATION: the server
 * requires `baseConfiguration` (R16, 30 Nov 2026 audit: the clash check needs the settings the draft
 * started from), and the one real sender, settings-screen.tsx, always sends it. The generator omits
 * it because the engine alone still accepts the older shape.
 */
const SERVER_REQUIRES_MORE_ON_PURPOSE = new Set<string>(["SET_CONFIGURATION"]);
const SEEDS = 16;
const STEPS = 100;

describe("every event the app emits passes the server field checks", () => {
  it("accepts one event of every type, as a permitted desk", () => {
    const seen = new Map<string, number>();
    const problems = new Map<string, string>();
    for (let seed = 1; seed <= SEEDS; seed += 1) {
      const random = seededRandom(seed);
      let state = seedWardFlowState(WARD_SCENARIOS[seed % WARD_SCENARIOS.length]);
      for (let step = 0; step < STEPS; step += 1) {
        const generated = nextEvent(state, random, step, seed, STEPS);
        // The fuzz generator sometimes tries an unpermitted desk on purpose; the server's desk check
        // is covered elsewhere, so this test reads the field shapes as the permitted desk.
        const roles = EVENT_ROLE[generated.type] as readonly string[];
        const event = (roles.includes(generated.role) ? generated : { ...generated, role: roles[0] }) as WardFlowEvent;
        const next = wardFlowReducer(state, event);
        // The generator also sends malformed events on purpose, to prove the engine refuses them. Only
        // an event the engine ACCEPTS is a real command: the server must not refuse one of those.
        const accepted = next.rejections.length === state.rejections.length;
        if (accepted) seen.set(event.type, (seen.get(event.type) ?? 0) + 1);
        if (
          accepted &&
          !SERVER_REQUIRES_MORE_ON_PURPOSE.has(event.type) &&
          !validSharedCommand(JSON.parse(JSON.stringify(event)))
        ) {
          const schema = (commandFieldSchemas as Record<string, z.ZodType | undefined>)[event.type];
          const parsed = schema?.safeParse(JSON.parse(JSON.stringify(event)));
          const detail =
            parsed && !parsed.success
              ? parsed.error.issues
                  .map((issue: z.core.$ZodIssue) => `${issue.path.join(".") || "(event)"}: ${issue.message}`)
                  .join("; ")
              : "refused by the general bound";
          if (!problems.has(event.type)) problems.set(event.type, detail);
        }
        state = next;
      }
    }
    expect([...problems].map(([type, detail]) => `${type} -> ${detail}`)).toEqual([]);
    // A type the generator never gets the engine to accept is not proved here; the type-level check
    // in ward-command-field-schemas-event-types.test.ts covers every type.
    expect(seen.size).toBeGreaterThan(100);
  });
});
