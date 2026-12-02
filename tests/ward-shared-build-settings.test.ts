import { describe, expect, it } from "vitest";

import { assertSharedBuildSettings, sharedBuildSettingProblems } from "@/lib/ward-shared-build-settings";

/** CB-5 (front-end audit, 5 Nov 2026): a shared build without its sign-in settings stops with a plain message. */
const READY = {
  NEXT_PUBLIC_WARD_SHARED_ENABLED: "true",
  NEXT_PUBLIC_WARD_API_BASE_URL: "https://api.example.invalid",
  NEXT_PUBLIC_WARD_SUPABASE_URL: "https://zakzoemeedfepxcstsou.supabase.co",
  NEXT_PUBLIC_WARD_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_synthetic",
};

describe("shared build settings (CB-5)", () => {
  it("asks nothing of a demo build", () => {
    expect(sharedBuildSettingProblems({})).toEqual([]);
    expect(sharedBuildSettingProblems({ NEXT_PUBLIC_WARD_SHARED_ENABLED: "false" })).toEqual([]);
    expect(() => assertSharedBuildSettings({})).not.toThrow();
  });

  it("accepts a complete shared build, and plain http API loopback only in development", () => {
    expect(sharedBuildSettingProblems(READY)).toEqual([]);
    expect(
      sharedBuildSettingProblems({
        ...READY,
        NEXT_PUBLIC_WARD_SUPABASE_URL: "https://zakzoemeedfepxcstsou.supabase.co/",
      }),
    ).toEqual([]);
    const loopbackApi = {
      ...READY,
      NEXT_PUBLIC_WARD_API_BASE_URL: "http://127.0.0.1:8787",
    };
    expect(sharedBuildSettingProblems({ ...loopbackApi, NODE_ENV: "development" })).toEqual([]);
    // `next build` runs with NODE_ENV=production, where the CSP blocks plain http (security-headers.ts).
    for (const NODE_ENV of ["production", undefined]) {
      expect(sharedBuildSettingProblems({ ...loopbackApi, NODE_ENV })).toEqual([
        "NEXT_PUBLIC_WARD_API_BASE_URL must start with https:// (plain http to this computer is allowed only in development).",
      ]);
    }
    // [M2-gap]: Supabase URL is pinned to the Ward Flow synthetic project origin even in development.
    for (const badSupabaseUrl of [
      "https://other.supabase.co",
      "https://auth.example.invalid",
      "https://zakzoemeedfepxcstsou.supabase.co/extra",
    ]) {
      expect(sharedBuildSettingProblems({ ...READY, NEXT_PUBLIC_WARD_SUPABASE_URL: badSupabaseUrl })).toEqual([
        "NEXT_PUBLIC_WARD_SUPABASE_URL must match the pinned Ward Flow Supabase origin.",
      ]);
    }
    expect(
      sharedBuildSettingProblems({
        ...READY,
        NODE_ENV: "development",
        NEXT_PUBLIC_WARD_SUPABASE_URL: "http://localhost:54321",
      }),
    ).toEqual([
      "NEXT_PUBLIC_WARD_SUPABASE_URL must start with https:// (plain http to this computer is allowed only in development).",
    ]);
  });

  it("names every missing or unusable setting, never its value", () => {
    const problems = sharedBuildSettingProblems({
      NEXT_PUBLIC_WARD_SHARED_ENABLED: "true",
      NEXT_PUBLIC_WARD_API_BASE_URL: "http://api.example.invalid",
      NEXT_PUBLIC_WARD_SUPABASE_URL: "not an address",
      NEXT_PUBLIC_WARD_SUPABASE_PUBLISHABLE_KEY: " ",
    });
    expect(problems).toEqual([
      "NEXT_PUBLIC_WARD_API_BASE_URL must start with https:// (plain http to this computer is allowed only in development).",
      "NEXT_PUBLIC_WARD_SUPABASE_URL is not a web address.",
      "NEXT_PUBLIC_WARD_SUPABASE_PUBLISHABLE_KEY is not set.",
    ]);
    expect(sharedBuildSettingProblems({ NEXT_PUBLIC_WARD_SHARED_ENABLED: "true" })).toHaveLength(3);
    expect(
      sharedBuildSettingProblems({
        ...READY,
        NEXT_PUBLIC_WARD_API_BASE_URL: "https://user:secret@api.example.invalid",
      }),
    ).toEqual(["NEXT_PUBLIC_WARD_API_BASE_URL must not carry a user name or password."]);
  });

  it("stops the build with one message that lists the problems", () => {
    expect(() => assertSharedBuildSettings({ ...READY, NEXT_PUBLIC_WARD_SUPABASE_PUBLISHABLE_KEY: "" })).toThrow(
      /cannot sign anyone in:\n- NEXT_PUBLIC_WARD_SUPABASE_PUBLISHABLE_KEY is not set\./,
    );
    let message = "";
    try {
      assertSharedBuildSettings({ ...READY, NEXT_PUBLIC_WARD_API_BASE_URL: "https://user:secret@api.example.invalid" });
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).not.toContain("secret");
  });
});
