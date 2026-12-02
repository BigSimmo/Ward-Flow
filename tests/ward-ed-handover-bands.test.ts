import { describe, expect, it } from "vitest";

import { edHandoverBands } from "@/components/ward-management/ed/ed-handover-board";

describe("ED handover bands (D-330)", () => {
  const bands = edHandoverBands(12 * 60);
  const bandOf = (minutes: number | undefined) => bands.filter((band) => band.test(minutes)).map((band) => band.id);

  it("puts a person with no recorded ED arrival in their own band at the top, never the calm one", () => {
    expect(bands[0]?.id).toBe("unrecorded");
    expect(bands[0]?.title).toBe("ED arrival time not recorded");
    expect(bandOf(undefined)).toEqual(["unrecorded"]);
  });

  it("files every recorded wait in exactly one time band", () => {
    expect(bandOf(30)).toEqual(["under"]);
    expect(bandOf(9 * 60)).toEqual(["eight"]);
    expect(bandOf(13 * 60)).toEqual(["over"]);
  });
});
