import { afterEach, describe, expect, it, vi } from "vitest";
import { deviceStorage } from "@/components/ward-management/ward-auth-link";

describe("deviceStorage resilience ([L15a])", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("never throws when window is undefined (SSR/node)", () => {
    expect(typeof window).toBe("undefined");
    expect(() => deviceStorage.setItem("k", "v")).not.toThrow();
    expect(deviceStorage.getItem("k")).toBeNull();
    expect(() => deviceStorage.removeItem("k")).not.toThrow();
  });

  it("never throws when localStorage throws QuotaExceededError or SecurityError", () => {
    vi.stubGlobal("window", {
      localStorage: {
        getItem() {
          throw new Error("SecurityError");
        },
        setItem() {
          throw new Error("QuotaExceededError");
        },
        removeItem() {
          throw new Error("SecurityError");
        },
      },
    });
    expect(() => deviceStorage.setItem("k", "v")).not.toThrow();
    expect(deviceStorage.getItem("k")).toBeNull();
    expect(() => deviceStorage.removeItem("k")).not.toThrow();
  });
});
