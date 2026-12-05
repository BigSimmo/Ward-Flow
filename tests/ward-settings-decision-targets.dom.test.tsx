import { act, fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

// Same reason as every sibling settings dom suite: next/link needs an App Router context.
vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import { SettingsScreen } from "@/components/ward-management/settings/settings-screen";
import {
  ACT_NOW_NOTIFICATIONS_STORAGE_KEY,
  getActNowNotificationPreference,
} from "@/components/ward-management/shell/ward-act-now-notifications";
import { useWardFlow, WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { ToastProvider } from "@/components/wf";
import { WARD_ANSWER_TARGET_MINUTES } from "@/components/ward-management/ward-operational-defaults";

/** Stream A, 9 Oct 2026: decision targets are labelled defaults set in Settings; notifications are opt-in. */
function Probe() {
  const { configuration } = useWardFlow();
  return <span data-testid="probe-referral-target">{configuration.referralDecisionTargetMinutes}</span>;
}

function renderSettings() {
  return render(
    <ToastProvider>
      <WardFlowProvider>
        <SettingsScreen />
        <Probe />
      </WardFlowProvider>
    </ToastProvider>,
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
  window.localStorage.removeItem(ACT_NOW_NOTIFICATIONS_STORAGE_KEY);
});

describe("settings: decision targets", () => {
  it("shows three labelled default targets as durations", () => {
    renderSettings();
    // Settings by login (31 Oct 2026): the card is "Deadlines and reply targets".
    const card = screen
      .getByText("Deadlines and reply targets")
      .closest("[data-setting='decision-targets']") as HTMLElement;
    expect(within(card).getByText("Your defaults, not clinical standards")).toBeVisible();
    expect(within(card).getByText("Referral decision")).toBeVisible();
    expect(within(card).getByText("Transfer acceptance")).toBeVisible();
    expect(within(card).getByText("Transport booked")).toBeVisible();
    expect(screen.getByTestId("setting-target-referral_decision")).toHaveTextContent("Range 15 min to 12 h");
  });

  it("saves a changed target into the configuration through the existing Save", () => {
    renderSettings();
    fireEvent.click(screen.getByRole("button", { name: "Increase referral decision target" }));
    expect(screen.getByTestId("probe-referral-target")).toHaveTextContent(String(WARD_ANSWER_TARGET_MINUTES));
    fireEvent.click(screen.getByRole("button", { name: /^Save \d+ changes?$/ }));
    // Save opens a review first (Settings round 3); its Save change button saves.
    fireEvent.click(screen.getByRole("button", { name: /^Save changes?$/ }));
    expect(screen.getByTestId("probe-referral-target")).toHaveTextContent(String(WARD_ANSWER_TARGET_MINUTES + 15));
  });
});

describe("settings: the one Alerts switch", () => {
  const SWITCH = "Alerts on this device";
  function openAlerts() {
    return screen.getByTestId("setting-device-alerts-row");
  }

  it("says when the browser cannot notify, and stays off", async () => {
    vi.stubGlobal("Notification", undefined);
    renderSettings();
    fireEvent.click(screen.getByTestId("ward-settings-jump-alerts"));
    const row = openAlerts();
    expect(row).toHaveTextContent("Not available in this browser");
    await act(async () => {
      fireEvent.click(within(row).getByRole("switch", { name: SWITCH }));
    });
    expect(getActNowNotificationPreference()).toBe(false);
    expect(within(row).getByRole("switch", { name: SWITCH })).not.toBeChecked();
  });

  it("respects a denied permission without turning on", async () => {
    vi.stubGlobal("Notification", { permission: "default", requestPermission: vi.fn(async () => "denied") });
    renderSettings();
    fireEvent.click(screen.getByTestId("ward-settings-jump-alerts"));
    const row = openAlerts();
    await act(async () => {
      fireEvent.click(within(row).getByRole("switch", { name: SWITCH }));
    });
    expect(getActNowNotificationPreference()).toBe(false);
    expect(row).toHaveTextContent("Blocked for this site in the browser");
    expect(screen.getByText("Notifications are blocked for this site in the browser.")).toBeInTheDocument();
  });

  it("turns on when the browser grants permission, and off again", async () => {
    vi.stubGlobal("Notification", { permission: "default", requestPermission: vi.fn(async () => "granted") });
    renderSettings();
    fireEvent.click(screen.getByTestId("ward-settings-jump-alerts"));
    const row = openAlerts();
    await act(async () => {
      fireEvent.click(within(row).getByRole("switch", { name: SWITCH }));
    });
    expect(getActNowNotificationPreference()).toBe(true);
    expect(within(row).getByRole("switch", { name: SWITCH })).toBeChecked();
    expect(screen.getByText("Alerts on while BedChart is open.")).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(within(row).getByRole("switch", { name: SWITCH }));
    });
    expect(getActNowNotificationPreference()).toBe(false);
    expect(screen.getByText("Alerts off on this device.")).toBeInTheDocument();
  });

  it("keeps alerts on for a person who turned Browser notifications on before", () => {
    window.localStorage.setItem(ACT_NOW_NOTIFICATIONS_STORAGE_KEY, "true");
    vi.stubGlobal("Notification", { permission: "granted", requestPermission: vi.fn() });
    renderSettings();
    fireEvent.click(screen.getByTestId("ward-settings-jump-alerts"));
    expect(within(openAlerts()).getByRole("switch", { name: SWITCH })).toBeChecked();
  });

  it("a test alert shows in BedChart even when the browser cannot notify", () => {
    vi.stubGlobal("Notification", undefined);
    renderSettings();
    fireEvent.click(screen.getByTestId("ward-settings-jump-alerts"));
    fireEvent.click(screen.getByRole("button", { name: "Send a test alert" }));
    expect(screen.getByText("Test alert shown here. Nothing needs doing.")).toBeInTheDocument();
  });

  it("a test alert also shows as a browser notification when the browser allows one", () => {
    const shown = vi.fn();
    const FakeNotification = vi.fn(function (this: unknown, title: string, options?: NotificationOptions) {
      shown(title, options?.body);
    });
    Object.assign(FakeNotification, { permission: "granted", requestPermission: vi.fn() });
    vi.stubGlobal("Notification", FakeNotification);
    renderSettings();
    fireEvent.click(screen.getByTestId("ward-settings-jump-alerts"));
    fireEvent.click(screen.getByRole("button", { name: "Send a test alert" }));
    expect(shown).toHaveBeenCalledWith("BedChart test alert", "Synthetic test. Nothing needs doing.");
    expect(screen.getByText("Test alert shown here and in the browser.")).toBeInTheDocument();
  });
});
