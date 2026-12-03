import { act, fireEvent, render, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AlertsPhoneOffLine, phoneOffLineWords } from "@/components/ward-management/alerts/alerts-phone-off-line";
import { WardPhoneAlertsPrompt } from "@/components/ward-management/shell/ward-phone-alerts-prompt";
import {
  PhonePushAccessContext,
  type PhonePushAccess,
  type PhonePushState,
} from "@/components/ward-management/shell/ward-phone-push";
import { ToastProvider } from "@/components/wf";

/** D-339 item 1: the sign-in prompt and the Alerts line. D-339 item 2: the privacy label is gone. */

const hook = vi.hoisted(() => ({ state: "off" as string, setPhone: vi.fn(async () => "on" as const) }));
vi.mock("@/components/ward-management/shell/ward-phone-push-switch", () => ({
  usePhonePush: () => [hook.state, hook.setPhone],
}));
vi.mock("@/components/ward-management/shell/ward-act-now-notifications", () => ({
  enableActNowNotifications: vi.fn(async () => "granted"),
  notificationSupport: () => "granted",
  setActNowNotificationPreference: vi.fn(),
}));

const connected: PhonePushAccess = {
  kind: "connected",
  api: {} as never,
};

function prompt(state: PhonePushState, access: PhonePushAccess = connected) {
  hook.state = state;
  const tree = (a: PhonePushAccess) =>
    createElement(
      ToastProvider,
      null,
      createElement(PhonePushAccessContext.Provider, { value: a }, createElement(WardPhoneAlertsPrompt)),
    );
  const view = render(tree(access));
  return { view, tree };
}

beforeEach(() => {
  hook.setPhone.mockClear();
});
afterEach(() => vi.clearAllMocks());

describe("the sign-in prompt", () => {
  it("asks once when this device is not subscribed, and Turn on uses the switch-on path", async () => {
    prompt("off");
    expect(await screen.findByText("Turn phone alerts on for this desk?")).toBeTruthy();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Turn on" }));
    });
    expect(hook.setPhone).toHaveBeenCalledWith(true);
  });

  it("Not now hides it for this sign-in, and a new sign-in asks again", async () => {
    const { view, tree } = prompt("off");
    expect(await screen.findByText("Turn phone alerts on for this desk?")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Not now" }));
    expect(screen.queryByText("Turn phone alerts on for this desk?")).toBeNull();
    view.rerender(tree(connected));
    expect(screen.queryByText("Turn phone alerts on for this desk?")).toBeNull();
    // Idle lock: signed out, then signed in again.
    view.rerender(tree({ kind: "signed-out" }));
    view.rerender(tree(connected));
    expect(await screen.findByText("Turn phone alerts on for this desk?")).toBeTruthy();
  });

  it.each<[PhonePushState]>([["on"], ["denied"], ["unsupported"], ["checking"], ["local"], ["server-off"]])(
    "does not ask when the state is %s",
    (state) => {
      prompt(state);
      expect(screen.queryByText("Turn phone alerts on for this desk?")).toBeNull();
    },
  );

  it.each<[PhonePushAccess]>([[{ kind: "signed-out" }], [{ kind: "role" }], [{ kind: "local" }]])(
    "does not ask a desk that is not signed in to a push role (%j)",
    (access) => {
      prompt("off", access);
      expect(screen.queryByText("Turn phone alerts on for this desk?")).toBeNull();
    },
  );

  it("an iPhone tab gets the Home Screen words, not a Turn on button", async () => {
    prompt("install");
    expect(await screen.findByText(/tap Share, then Add to Home Screen/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Turn on" })).toBeNull();
  });
});

describe("the Alerts line", () => {
  it("says phone alerts are off, with a Turn on button", async () => {
    hook.state = "off";
    render(createElement(ToastProvider, null, createElement(AlertsPhoneOffLine)));
    expect(screen.getByText("Phone alerts are off on this device.")).toBeTruthy();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Turn on" }));
    });
    expect(hook.setPhone).toHaveBeenCalledWith(true);
  });

  it("states: blocked, iPhone tab, and hidden otherwise", () => {
    expect(phoneOffLineWords("denied")).toBe("Phone alerts are blocked in this browser's settings.");
    expect(phoneOffLineWords("install")).toMatch(/Add to Home Screen/);
    for (const state of ["on", "local", "signed-out", "role", "unsupported", "checking", "busy", "server-off"])
      expect(phoneOffLineWords(state)).toBeNull();
  });

  it("renders nothing when alerts are on", () => {
    hook.state = "on";
    render(createElement(ToastProvider, null, createElement(AlertsPhoneOffLine)));
    expect(screen.queryByTestId("alerts-phone-off-line")).toBeNull();
  });
});

describe("the privacy label (D-339 item 2)", () => {
  const files = [
    "search/census-print.tsx",
    "search/patient-census.ts",
    "search/patient-census-view.tsx",
    "search/patient-search.tsx",
    "patients/patient-glance.tsx",
    "patients/patient-flight-header.tsx",
    "patients/patient-now-screen.tsx",
  ];
  it.each(files)("%s no longer reads or shows a confidential flag", (file) => {
    const source = readFileSync(join(process.cwd(), "src/components/ward-management", file), "utf8");
    expect(source).not.toMatch(/\.confidential|confidential\?:|confidential:/);
    expect(source).not.toMatch(/>\s*Restricted\s*<|text: "Restricted record"|>\s*Confidential\s*</);
  });
});
