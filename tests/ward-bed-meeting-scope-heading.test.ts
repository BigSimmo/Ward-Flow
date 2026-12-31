// NEW-36: a meeting heading that says "All services" names the service its people figures are for.
import { describe, expect, it } from "vitest";

import { bedMeetingSheetScope } from "@/components/ward-management/capacity/bed-meeting-derivations";

const sheet = (short: object, service: "East Metro" | null = null) =>
  ({ service, capacity: { beds: 304 }, short }) as unknown as Parameters<typeof bedMeetingSheetScope>[0];

describe("bed meeting heading", () => {
  it("names the desk's own service beside All services", () => {
    expect(bedMeetingSheetScope(sheet({ scope: "East Metro" }))).toBe(
      "All services, 304 beds; people waiting: East Metro",
    );
  });

  it("adds nothing for the statewide desk or a one-service sheet", () => {
    expect(bedMeetingSheetScope(sheet({}))).toBe("All services, 304 beds");
    expect(bedMeetingSheetScope(sheet({ scope: "East Metro" }, "East Metro"))).toBe("East Metro, 304 beds");
  });
});
