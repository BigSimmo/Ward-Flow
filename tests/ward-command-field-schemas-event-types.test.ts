import { describe, expect, it } from "vitest";
import type { z } from "zod";
import { commandFieldSchemas } from "../backend/ward-flow/command-field-schemas";
import type { WardFlowEvent } from "@/components/ward-management/ward-flow-events";

/*
 * 5 Dec 2026 audit, the type-level half of the server field check test. Every event the app can
 * send is a `WardFlowEvent`. For each type the server names a field shape for, the event's own type
 * must satisfy it. If a schema requires a field the event type leaves optional (or does not have),
 * a screen that leaves it out would have its save refused and lost, and `npm run typecheck` fails here
 * naming the type. The runtime half is ward-command-field-schemas-emitted-events.test.ts.
 */
type Schemas = typeof commandFieldSchemas;
type EventOf<T extends WardFlowEvent["type"]> = Extract<WardFlowEvent, { type: T }>;
// Named fields only: a loose schema's open index signature is not a field the event must carry.
type NamedKeys<T> = keyof {
  [K in keyof T as string extends K ? never : number extends K ? never : K]: 0;
};
type RequiredKeys<T> = { [K in NamedKeys<T>]: object extends Pick<T, K> ? never : K }[NamedKeys<T>];
type Mismatch = {
  [T in keyof Schemas]: T extends WardFlowEvent["type"]
    ? // Fully assignable, or (for a structured value such as the referral draft, an interface the
      // schema reads as a plain record) at least every field the schema requires is one the event
      // type requires too.
      EventOf<T> extends z.input<Schemas[T]>
      ? never
      : [Exclude<RequiredKeys<z.input<Schemas[T]>>, RequiredKeys<EventOf<T>>>] extends [never]
        ? never
        : T
    : T;
}[keyof Schemas];

// A type listed here is a type whose event type and server schema disagree. Must stay never.
const noMismatch: [Mismatch] extends [never] ? true : Mismatch = true;

describe("server field schemas agree with the event types the app sends", () => {
  it("has no schema that requires more than its event type guarantees", () => {
    expect(noMismatch).toBe(true);
    expect(Object.keys(commandFieldSchemas).length).toBeGreaterThan(100);
  });
});
