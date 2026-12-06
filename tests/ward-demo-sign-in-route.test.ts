import { afterEach, describe, expect, it, vi } from "vitest";

import WardFlowSignInPage, { dynamic } from "@/app/bedchart-sign-in/page";
import { FrontDoorPage } from "@/components/ward-management/front-door/front-door-page";
import { WardFlowSignInScreen } from "@/components/ward-flow-sign-in/ward-flow-sign-in-screen";

afterEach(() => vi.unstubAllEnvs());

describe("the BedChart sign-in address", () => {
  it("serves the demo-code form directly when the running site requires it", async () => {
    vi.stubEnv("WARD_FRONT_DOOR", "required");
    vi.stubEnv("NEXT_PUBLIC_WARD_SHARED_ENABLED", "false");
    expect(dynamic).toBe("force-dynamic");
    const page = await WardFlowSignInPage({ searchParams: Promise.resolve({}) });
    expect(page.type).toBe(FrontDoorPage);
    expect(page.props).toMatchObject({ next: "/bedchart", mode: "demo-code", tv: false });
  });

  it.each([
    ["off", "false"],
    ["required", "true"],
  ])("retains the desk sign-in for gate %s and shared %s", async (gate, shared) => {
    vi.stubEnv("WARD_FRONT_DOOR", gate);
    vi.stubEnv("NEXT_PUBLIC_WARD_SHARED_ENABLED", shared);
    expect((await WardFlowSignInPage({ searchParams: Promise.resolve({}) })).type).toBe(WardFlowSignInScreen);
  });
});
