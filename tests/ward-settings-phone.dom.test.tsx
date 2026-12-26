import "@testing-library/jest-dom/vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import { SettingsScreen } from "@/components/ward-management/settings/settings-screen";
import { useWardFlow, WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { ED_ACCESS_TARGET_RANGE_MINUTES } from "@/components/ward-management/ward-model";
import { ToastProvider, WF_PHONE_QUERY } from "@/components/wf";
import { publishWardEditBarAvailable } from "@/components/ward-management/shell/ward-drawer-bus";
import { clinicalValueStatusText } from "@/components/ward-management/ward-clinical-values";
import { CLINICAL_VALUE_LIST } from "@/components/ward-management/ward-clinical-value-notes";

/** The summary line the screen shows, from the list itself: a synthetic value is named, never signed off here. */
function signedSummary(): string {
  const unsigned = CLINICAL_VALUE_LIST.filter((entry) => entry.status === "synthetic").length;
  return unsigned === 0
    ? `All ${CLINICAL_VALUE_LIST.length} values are signed for the prototype only.`
    : `${unsigned} of ${CLINICAL_VALUE_LIST.length} values are still synthetic. The rest are signed for the prototype only.`;
}

/**
 * Settings v10 pass 3: the phone is its own design (a compact profile hero, Find a setting, the
 * four settings changed on a phone, then the five areas as rows that open tall sheets), and a
 * rule save answers in the shared wf toast with Undo.
 */

function Probe() {
  const { configuration } = useWardFlow();
  return <span data-testid="probe-ed-target">{configuration.edAccessTargetMinutes}</span>;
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

function asPhone() {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      matches: query === WF_PHONE_QUERY,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
}

afterEach(() => vi.unstubAllGlobals());

describe("Settings: rule save answers with Undo in the wf toast", () => {
  it("saves, offers Undo, and Undo puts the rules back with a recorded save", () => {
    renderSettings();
    const before = screen.getByTestId("probe-ed-target").textContent;
    fireEvent.keyDown(screen.getByRole("spinbutton", { name: "ED wait target" }), { key: "Home" });
    fireEvent.click(screen.getByRole("button", { name: "Save 1 change" }));
    // Save opens a review first (Settings round 3); its Save change button saves.
    fireEvent.click(screen.getByRole("button", { name: "Save change" }));
    expect(screen.getByTestId("probe-ed-target")).toHaveTextContent(String(ED_ACCESS_TARGET_RANGE_MINUTES.min));

    const region = screen.getByTestId("toast-region");
    expect(region).toHaveTextContent(/ED target 24 h to \d+ h, saved and recorded\./);
    act(() => {
      fireEvent.click(within(region).getByRole("button", { name: "Undo" }));
    });
    expect(screen.getByTestId("probe-ed-target")).toHaveTextContent(before ?? "");
    expect(screen.queryByRole("region", { name: "Unsaved rule changes" })).not.toBeInTheDocument();
    expect(region).toHaveTextContent("Rules back as they were. Recorded in the audit.");
  });

  it("Discard offers Undo that brings the draft back", () => {
    renderSettings();
    fireEvent.keyDown(screen.getByRole("spinbutton", { name: "ED wait target" }), { key: "Home" });
    fireEvent.click(screen.getByRole("button", { name: "Discard" }));
    expect(screen.queryByRole("region", { name: "Unsaved rule changes" })).not.toBeInTheDocument();
    fireEvent.click(within(screen.getByTestId("toast-region")).getByRole("button", { name: "Undo" }));
    expect(screen.getByRole("region", { name: "Unsaved rule changes" })).toBeInTheDocument();
  });
});

describe("Settings on a phone", () => {
  it("opens on the compact hero, Find a setting and the areas, with Theme and Buzz in their sheets", () => {
    asPhone();
    renderSettings();
    const page = screen.getByTestId("ward-settings-screen");
    expect(page).toHaveAttribute("data-ward-design", "v10-phone");
    // Q226 (design review, 2 Nov 2026): one spelling of the signed-in name, as written.
    expect(within(page).getByRole("heading", { level: 1 })).toHaveTextContent("Dr S. Orlenby");
    // D-91 (Josh, 31 Oct 2026): the Menu's who-you-are row opens Go to a desk, so the hero has none.
    expect(within(page).queryByRole("button", { name: /Go to a desk/ })).toBeNull();
    expect(within(page).getByRole("combobox", { name: "Find a setting" })).toBeInTheDocument();

    // Settings overhaul (Josh, 16 Nov 2026, D-257): no "On this phone" block and no "Alerts are off"
    // card. Theme and Row density are in Display, and the Alerts row says Off.
    expect(within(page).queryByRole("region", { name: /On this phone/ })).toBeNull();
    expect(within(page).queryByRole("radiogroup", { name: "Theme" })).toBeNull();
    expect(screen.queryByTestId("ward-settings-alerts-act")).toBeNull();
    expect(screen.getByTestId("ward-settings-alerts-off")).toHaveTextContent("Off");

    // The coordinator's own areas in order, then the Admin group (Demo tools on the demo site), and
    // no Help row (Help, the tour and shortcuts live in the Help panel).
    expect(screen.getAllByTestId(/^ward-settings-phone-area-/).map((row) => row.getAttribute("data-testid"))).toEqual(
      ["rules", "alerts", "display", "you", "demo"].map((area) => `ward-settings-phone-area-${area}`),
    );
    expect(within(page).getByRole("region", { name: "Admin" })).toBeInTheDocument();

    fireEvent.click(within(screen.getByTestId("ward-settings-phone-area-display")).getByRole("button"));
    const display = screen.getByRole("dialog", { name: "Display" });
    expect(within(display).getByRole("radiogroup", { name: "Theme" })).toBeInTheDocument();
    // Josh, 31 Oct 2026: the bright-room theme is "Bright light".
    expect(within(display).getByRole("radio", { name: "Bright light" })).toBeInTheDocument();
    expect(within(display).getByRole("radiogroup", { name: "Row density" })).toBeInTheDocument();
    fireEvent.click(within(display).getByRole("button", { name: "Close" }));
    fireEvent.click(within(screen.getByTestId("ward-settings-phone-area-alerts")).getByRole("button"));
    // SA-14 (card 10, 26 Dec 2026): the Buzz sound switch is gone; no buzz ever played it.
    expect(
      within(screen.getByRole("dialog", { name: "Alerts" })).queryByRole("switch", { name: "Buzz sound" }),
    ).toBeNull();
    fireEvent.click(within(screen.getByRole("dialog", { name: "Alerts" })).getByRole("button", { name: "Close" }));

    // Codex review on #1703: Find a setting opens the sheet that now holds Theme.
    fireEvent.change(within(page).getByRole("combobox", { name: "Find a setting" }), { target: { value: "theme" } });
    fireEvent.click(screen.getAllByRole("option", { name: /Theme/ })[0]!);
    expect(
      within(screen.getByRole("dialog", { name: "Display" })).getByRole("radiogroup", { name: "Theme" }),
    ).toBeInTheDocument();
    expect(screen.queryByTestId("ward-settings-phone-area-help")).toBeNull();
    // The desktop band's tab track is not on the phone.
    expect(within(page).queryByRole("tablist", { name: "Settings areas" })).toBeNull();
  });

  it("hides Edit bottom bar when no bottom-bar editor is available (executive desk, preview chrome)", () => {
    asPhone();
    renderSettings();
    fireEvent.click(within(screen.getByTestId("ward-settings-phone-area-display")).getByRole("button"));
    const display = screen.getByRole("dialog", { name: "Display" });
    expect(within(display).queryByTestId("ward-settings-edit-bar")).toBeNull();
  });

  it("holds Edit bottom bar in Display, which closes the sheet and asks the phone menu to open the editor (R3)", () => {
    asPhone();
    act(() => publishWardEditBarAvailable(true));
    renderSettings();
    const asked = vi.fn();
    window.addEventListener("ward-flow-edit-bottom-bar", asked);
    try {
      fireEvent.click(within(screen.getByTestId("ward-settings-phone-area-display")).getByRole("button"));
      const display = screen.getByRole("dialog", { name: "Display" });
      fireEvent.click(within(display).getByTestId("ward-settings-edit-bar"));
      expect(asked).toHaveBeenCalledTimes(1);
      expect(screen.queryByRole("dialog", { name: "Display" })).toBeNull();
    } finally {
      act(() => publishWardEditBarAvailable(false));
      window.removeEventListener("ward-flow-edit-bottom-bar", asked);
    }
  });

  it("opens Rules in a tall sheet whose foot holds Save, and pins a save bar once the sheet closes", () => {
    asPhone();
    renderSettings();
    fireEvent.click(within(screen.getByTestId("ward-settings-phone-area-rules")).getByRole("button"));
    const sheet = screen.getByRole("dialog", { name: "Rules" });
    expect(within(sheet).getByRole("button", { name: "Done" })).toBeInTheDocument();

    fireEvent.keyDown(within(sheet).getByRole("spinbutton", { name: "ED wait target" }), { key: "Home" });
    expect(within(sheet).getByRole("button", { name: "Save 1 change" })).toBeInTheDocument();
    fireEvent.click(within(sheet).getByRole("button", { name: "Close" }));

    const bar = screen.getByRole("region", { name: "Unsaved rule changes" });
    fireEvent.click(within(bar).getByRole("button", { name: "Save 1 change" }));
    fireEvent.click(screen.getByRole("button", { name: "Save change" }));
    expect(screen.getByTestId("probe-ed-target")).toHaveTextContent(String(ED_ACCESS_TARGET_RANGE_MINUTES.min));
    expect(screen.getByTestId("toast-region")).toHaveTextContent(/ED target 24 h to \d+ h, saved and recorded\./);
  });

  // Audit settings-24: the five-column thresholds table is a desk job; the phone says so.
  // Settings by role (Josh, 3 Nov 2026, ST1): the Reference card sits in the coordinator's Rules.
  it("shows Fixed defaults in the Rules sheet and points to a computer for the thresholds table", () => {
    asPhone();
    renderSettings();
    fireEvent.click(within(screen.getByTestId("ward-settings-phone-area-rules")).getByRole("button"));
    expect(screen.getByTestId("ward-settings-thresholds-phone")).toHaveTextContent("tablet or computer");
    expect(screen.queryByRole("region", { name: "Published thresholds" })).toBeNull();
    const defaults = document.querySelector('[data-setting="fixed-defaults"]');
    expect(defaults).not.toBeNull();
    expect(defaults!.closest("[hidden]"), "Fixed defaults are hidden on the phone").toBeNull();
  });

  // Josh, 15 Oct 2026 (phone mockup B): a two-way switch swaps Fixed defaults for the clinical values.
  it("switches the Reference card between Fixed defaults and the clinical values on a phone", () => {
    asPhone();
    renderSettings();
    fireEvent.click(within(screen.getByTestId("ward-settings-phone-area-rules")).getByRole("button"));
    const list = screen.getByRole("radiogroup", { name: "Reference list" });
    expect(within(list).getByRole("radio", { name: /Fixed defaults/ })).toHaveAttribute("aria-checked", "true");
    expect(screen.queryByTestId("ward-settings-clinical-values-phone")).toBeNull();

    fireEvent.click(within(list).getByRole("radio", { name: /Clinical values/ }));
    const values = screen.getByTestId("ward-settings-clinical-values-phone");
    expect(values).toHaveTextContent(signedSummary());
    for (const entry of CLINICAL_VALUE_LIST) {
      const row = within(values).getByTestId(`ward-settings-clinical-value-phone-${entry.id}`);
      expect(row).toHaveTextContent(entry.name);
      expect(row).toHaveTextContent(clinicalValueStatusText(entry));
    }
    expect(document.querySelector('[data-setting="fixed-defaults"]')!.closest("[hidden]")).not.toBeNull();
  });

  it("adds no phone switch or phone list on desktop", () => {
    renderSettings();
    expect(screen.queryByRole("radiogroup", { name: "Reference list" })).toBeNull();
    expect(screen.queryByTestId("ward-settings-clinical-values-phone")).toBeNull();
  });
});
