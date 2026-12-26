import { render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { FrontDoorOffline } from "@/components/ward-management/front-door/front-door-offline";

/** P9: /sign-in is outside /bedchart, so it registers the offline worker for itself alone. */
describe("the front door's offline worker", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    Reflect.deleteProperty(navigator, "serviceWorker");
  });

  const withWorkers = (register: () => Promise<unknown>) =>
    Object.defineProperty(navigator, "serviceWorker", { configurable: true, value: { register } });

  it("registers for /sign-in only, and a refusal changes nothing", async () => {
    const register = vi.fn(async () => Promise.reject(new Error("blocked")));
    withWorkers(register);
    const { container } = render(<FrontDoorOffline />);
    expect(register).toHaveBeenCalledExactlyOnceWith("/ward-flow-push-sw.js", {
      scope: "/sign-in",
      updateViaCache: "none",
    });
    expect(container.innerHTML).toBe("");
  });

  it("stays off on the dev server, and in a browser without workers", () => {
    render(<FrontDoorOffline />);
    vi.stubEnv("NODE_ENV", "development");
    const register = vi.fn(async () => ({}));
    withWorkers(register);
    render(<FrontDoorOffline />);
    expect(register).not.toHaveBeenCalled();
  });
});
